#!/usr/bin/env bash

set -uo pipefail

required_vars=(
  WATCHDOG_CONTROL_SUPABASE_URL
  WATCHDOG_CONTROL_SUPABASE_KEY
  WATCHDOG_CONTROL_EMAIL
  WATCHDOG_CONTROL_PASSWORD
)

for var_name in "${required_vars[@]}"; do
  if [[ -z "${!var_name:-}" ]]; then
    echo "::error::Missing required secret: ${var_name}"
    exit 1
  fi
done

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required on the runner"
  exit 1
fi

control_url="${WATCHDOG_CONTROL_SUPABASE_URL%/}"
control_key="${WATCHDOG_CONTROL_SUPABASE_KEY}"

auth_file="$(mktemp)"
services_file="$(mktemp)"
trap 'rm -f "${auth_file}" "${services_file}"' EXIT

auth_payload="$(
  jq -n \
    --arg email "${WATCHDOG_CONTROL_EMAIL}" \
    --arg password "${WATCHDOG_CONTROL_PASSWORD}" \
    '{email: $email, password: $password}'
)"

auth_http_code="$(
  curl \
    --silent \
    --show-error \
    --connect-timeout 10 \
    --max-time 30 \
    --output "${auth_file}" \
    --write-out "%{http_code}" \
    --request POST \
    "${control_url}/auth/v1/token?grant_type=password" \
    -H "apikey: ${control_key}" \
    -H "Content-Type: application/json" \
    --data "${auth_payload}" \
    || printf "000"
)"

if [[ ! "${auth_http_code}" =~ ^2[0-9][0-9]$ ]]; then
  echo "::error::Could not authenticate with control DB. HTTP ${auth_http_code}"
  exit 1
fi

access_token="$(jq -r '.access_token // empty' "${auth_file}")"

if [[ -z "${access_token}" ]]; then
  echo "::error::Control DB auth response did not include an access token"
  exit 1
fi

services_url="${control_url}/rest/v1/watchdog_services?select=id,service_id,display_name,target_url,supabase_anon_key,expected_path,expected_body_pattern&enabled=eq.true&order=service_id.asc"

services_http_code="$(
  curl \
    --silent \
    --show-error \
    --connect-timeout 10 \
    --max-time 30 \
    --output "${services_file}" \
    --write-out "%{http_code}" \
    "${services_url}" \
    -H "apikey: ${control_key}" \
    -H "Authorization: Bearer ${access_token}" \
    -H "Accept: application/json" \
    || printf "000"
)"

if [[ ! "${services_http_code}" =~ ^2[0-9][0-9]$ ]]; then
  echo "::error::Could not read watchdog_services. HTTP ${services_http_code}"
  exit 1
fi

service_count="$(jq 'length' "${services_file}")"

if [[ "${service_count}" -eq 0 ]]; then
  echo "::error::No active services configured in watchdog_services"
  exit 1
fi

echo "Active services: ${service_count}"

failures=0
max_attempts=3

upsert_status() {
  local service_row_id="$1"
  local status="$2"
  local http_status="$3"
  local latency_ms="$4"
  local message="$5"
  local payload
  local status_file
  local status_http_code

  payload="$(
    jq -n \
      --argjson service_id "${service_row_id}" \
      --arg status "${status}" \
      --argjson http_status "${http_status}" \
      --argjson latency_ms "${latency_ms}" \
      --arg message "${message}" \
      '[{
        service_id: $service_id,
        status: $status,
        checked_at: (now | todateiso8601),
        http_status: $http_status,
        latency_ms: $latency_ms,
        message: $message
      }]'
  )"

  status_file="$(mktemp)"
  status_http_code="$(
    curl \
      --silent \
      --show-error \
      --connect-timeout 10 \
      --max-time 30 \
      --output "${status_file}" \
      --write-out "%{http_code}" \
      --request POST \
      "${control_url}/rest/v1/watchdog_service_status?on_conflict=service_id" \
      -H "apikey: ${control_key}" \
      -H "Authorization: Bearer ${access_token}" \
      -H "Content-Type: application/json" \
      -H "Prefer: resolution=merge-duplicates" \
      --data "${payload}" \
      || printf "000"
  )"

  rm -f "${status_file}"

  if [[ ! "${status_http_code}" =~ ^2[0-9][0-9]$ ]]; then
    echo "::warning::Could not write status for service row ${service_row_id}. HTTP ${status_http_code}"
  fi
}

while IFS= read -r service_json; do
  service_row_id="$(jq -r '.id' <<< "${service_json}")"
  service_id="$(jq -r '.service_id' <<< "${service_json}")"
  display_name="$(jq -r '.display_name' <<< "${service_json}")"
  target_url="$(jq -r '.target_url' <<< "${service_json}")"
  service_key="$(jq -r '.supabase_anon_key' <<< "${service_json}")"
  expected_path="$(jq -r '.expected_path // "/rest/v1/healthcheck?select=id&id=eq.1&limit=1"' <<< "${service_json}")"
  expected_pattern="$(jq -r '.expected_body_pattern // "\"id\"[[:space:]]*:[[:space:]]*1"' <<< "${service_json}")"
  endpoint="${target_url%/}${expected_path}"
  passed=0
  final_http_code=0
  final_latency_ms=0
  final_message="failed"

  echo "Project: ${service_id}"
  echo "Name: ${display_name}"

  for attempt in $(seq 1 "${max_attempts}"); do
    response_file="$(mktemp)"

    metrics="$(
      curl \
        --silent \
        --show-error \
        --connect-timeout 10 \
        --max-time 30 \
        --output "${response_file}" \
        --write-out "%{http_code} %{time_total}" \
        "${endpoint}" \
        -H "apikey: ${service_key}" \
        -H "Authorization: Bearer ${service_key}" \
        -H "Accept: application/json" \
        || printf "000 0"
    )"

    http_code="$(awk '{print $1}' <<< "${metrics}")"
    total_time="$(awk '{print $2}' <<< "${metrics}")"
    latency_ms="$(awk -v seconds="${total_time}" 'BEGIN { printf "%d", seconds * 1000 }')"
    if [[ "${http_code}" =~ ^[0-9]+$ ]]; then
      final_http_code=$((10#${http_code}))
    else
      final_http_code=0
    fi
    final_latency_ms="${latency_ms}"

    echo "Attempt: ${attempt}/${max_attempts}"
    echo "HTTP: ${http_code}"
    echo "Latency: ${total_time}s"

    if [[ "${http_code}" =~ ^2[0-9][0-9]$ ]] &&
       grep -Eq "${expected_pattern}" "${response_file}"; then
      echo "Result: OK"
      passed=1
      final_message="Response matched expected pattern"
      rm -f "${response_file}"
      break
    fi

    final_message="HTTP ${http_code} or response body did not match expected pattern"

    rm -f "${response_file}"

    if [[ "${attempt}" -lt "${max_attempts}" ]]; then
      sleep_seconds=$((attempt * 10))
      echo "Retrying in ${sleep_seconds}s..."
      sleep "${sleep_seconds}"
    fi
  done

  if [[ "${passed}" -ne 1 ]]; then
    echo "::error::${service_id} failed after ${max_attempts} attempts"
    upsert_status "${service_row_id}" "red" "${final_http_code}" "${final_latency_ms}" "${final_message}"
    failures=$((failures + 1))
  else
    upsert_status "${service_row_id}" "green" "${final_http_code}" "${final_latency_ms}" "${final_message}"
  fi
done < <(jq -c '.[]' "${services_file}")

if [[ "${failures}" -gt 0 ]]; then
  echo "::error::${failures} service check(s) failed"
  exit 1
fi

echo "All service checks passed"
