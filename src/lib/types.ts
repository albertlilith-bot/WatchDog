export type Workspace = {
  id: number;
  slug: string;
  name: string;
  created_by: string | null;
};

export type WatchdogService = {
  id: number;
  workspace_id: number;
  service_id: string;
  display_name: string;
  provider: "supabase";
  check_type: "supabase_rest_healthcheck";
  target_url: string;
  supabase_anon_key: string;
  notes: string | null;
  expected_path: string;
  expected_body_pattern: string;
  schedule_label: "daily";
  enabled: boolean;
  created_at?: string;
  updated_at?: string;
};

export type ServiceStatus = {
  service_id: number;
  status: "green" | "red" | "unknown";
  checked_at: string | null;
  http_status: number | null;
  latency_ms: number | null;
  message: string | null;
  updated_at?: string;
};

export type ServiceDraft = {
  recordId: string;
  workspaceId: string;
  serviceId: string;
  displayName: string;
  targetUrl: string;
  anonKey: string;
  notes: string;
  expectedPath: string;
  enabled: boolean;
};
