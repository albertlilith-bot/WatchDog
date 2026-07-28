"use client";

import {
  Activity as ActivityIcon,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Layers3,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { formatLatency, formatRelativeDate, normalizeUrl } from "@/lib/format";
import { createWatchdogClient } from "@/lib/supabase";
import type { ServiceDraft, ServiceStatus, WatchdogService, Workspace } from "@/lib/types";

const ALL_WORKSPACES = "all";
const DEFAULT_EXPECTED_PATH = "/rest/v1/healthcheck?select=id&id=eq.1&limit=1";
const DEFAULT_PATTERN = '"id"[[:space:]]*:[[:space:]]*1';

const emptyDraft: ServiceDraft = {
  recordId: "",
  workspaceId: "",
  serviceId: "",
  displayName: "",
  targetUrl: "",
  anonKey: "",
  notes: "",
  expectedPath: DEFAULT_EXPECTED_PATH,
  enabled: true,
};

export function WatchdogApp() {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [controlUrl, setControlUrl] = useState("");
  const [controlKey, setControlKey] = useState("");
  const [showControlKey, setShowControlKey] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState(ALL_WORKSPACES);
  const [services, setServices] = useState<WatchdogService[]>([]);
  const [statuses, setStatuses] = useState<ServiceStatus[]>([]);
  const [search, setSearch] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState<ServiceDraft>(emptyDraft);
  const [showServiceKey, setShowServiceKey] = useState(false);

  useEffect(() => {
    const savedUrl = localStorage.getItem("watchdog.controlUrl")
      || process.env.NEXT_PUBLIC_WATCHDOG_CONTROL_SUPABASE_URL
      || "";
    const savedKey = localStorage.getItem("watchdog.controlKey")
      || process.env.NEXT_PUBLIC_WATCHDOG_CONTROL_SUPABASE_KEY
      || "";
    const savedWorkspace = localStorage.getItem("watchdog.workspaceId") || ALL_WORKSPACES;

    setControlUrl(savedUrl);
    setControlKey(savedKey);
    setSelectedWorkspaceId(savedWorkspace);

    if (savedUrl && savedKey) {
      void connect(savedUrl, savedKey);
    }
  }, []);

  useEffect(() => {
    if (!client) return undefined;

    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        void loadData(client, nextSession);
      }
    });

    return () => data.subscription.unsubscribe();
  }, [client]);

  const statusByServiceId = useMemo(() => {
    return new Map(statuses.map((item) => [item.service_id, item]));
  }, [statuses]);

  const visibleServices = useMemo(() => {
    const scoped = selectedWorkspaceId === ALL_WORKSPACES
      ? services
      : services.filter((service) => String(service.workspace_id) === selectedWorkspaceId);
    const query = search.trim().toLowerCase();

    if (!query) return scoped;

    return scoped.filter((service) => {
      const workspace = workspaces.find((item) => item.id === service.workspace_id);
      return [
        service.display_name,
        service.service_id,
        service.target_url,
        workspace?.name,
        workspace?.slug,
      ].join(" ").toLowerCase().includes(query);
    });
  }, [search, selectedWorkspaceId, services, workspaces]);

  const metrics = useMemo(() => {
    const green = visibleServices.filter((service) => statusByServiceId.get(service.id)?.status === "green").length;
    const red = visibleServices.filter((service) => statusByServiceId.get(service.id)?.status === "red").length;
    const unknown = visibleServices.length - green - red;

    return {
      total: visibleServices.length,
      active: visibleServices.filter((service) => service.enabled).length,
      green,
      red,
      unknown,
    };
  }, [statusByServiceId, visibleServices]);

  async function connect(urlValue = controlUrl, keyValue = controlKey) {
    const normalizedUrl = normalizeUrl(urlValue);
    const trimmedKey = keyValue.trim();

    if (!normalizedUrl || !trimmedKey) {
      setErrorMessage("Faltan la URL y la publishable key del control plane.");
      return;
    }

    setBusy(true);
    setErrorMessage("");
    setStatusMessage("Conectando con el control plane...");

    try {
      const nextClient = createWatchdogClient(normalizedUrl, trimmedKey);
      const { data, error } = await nextClient.auth.getSession();

      if (error) throw error;

      localStorage.setItem("watchdog.controlUrl", normalizedUrl);
      localStorage.setItem("watchdog.controlKey", trimmedKey);
      setControlUrl(normalizedUrl);
      setControlKey(trimmedKey);
      setClient(nextClient);
      setSession(data.session);
      setStatusMessage("Control plane conectado.");

      if (data.session) {
        await loadData(nextClient, data.session);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function signIn() {
    if (!client) {
      await connect();
      return;
    }

    setBusy(true);
    setErrorMessage("");
    setStatusMessage("Iniciando sesion...");

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      setSession(data.session);
      setStatusMessage("Sesion iniciada.");

      if (data.session) {
        await loadData(client, data.session);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function signUp() {
    if (!client) {
      await connect();
      return;
    }

    setBusy(true);
    setErrorMessage("");
    setStatusMessage("Creando usuario...");

    try {
      const { error } = await client.auth.signUp({
        email: email.trim(),
        password,
      });

      if (error) throw error;
      setStatusMessage("Usuario creado. Revisa el email si Supabase requiere confirmacion.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    setSession(null);
    setWorkspaces([]);
    setServices([]);
    setStatuses([]);
    setStatusMessage("Sesion cerrada.");
  }

  async function loadData(activeClient = client, activeSession = session) {
    if (!activeClient || !activeSession) return;

    setBusy(true);
    setErrorMessage("");

    try {
      const { data: workspaceData, error: workspaceError } = await activeClient
        .from("watchdog_workspaces")
        .select("id, slug, name, created_by")
        .order("name", { ascending: true });

      if (workspaceError) throw workspaceError;

      await ensureOwnerMemberships(activeClient, activeSession, workspaceData ?? []);

      const { data: serviceData, error: serviceError } = await activeClient
        .from("watchdog_services")
        .select("*")
        .order("display_name", { ascending: true });

      if (serviceError) throw serviceError;

      const { data: statusData, error: statusError } = await activeClient
        .from("watchdog_service_status")
        .select("*");

      setWorkspaces((workspaceData ?? []) as Workspace[]);
      setServices((serviceData ?? []) as WatchdogService[]);

      if (statusError) {
        setStatuses([]);
        setErrorMessage(`La tabla de semaforos no esta disponible: ${statusError.message}`);
      } else {
        setStatuses((statusData ?? []) as ServiceStatus[]);
      }

      if (selectedWorkspaceId !== ALL_WORKSPACES) {
        const stillVisible = (workspaceData ?? []).some((workspace) => String(workspace.id) === selectedWorkspaceId);
        if (!stillVisible) setSelectedWorkspaceId(ALL_WORKSPACES);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function ensureOwnerMemberships(
    activeClient: SupabaseClient,
    activeSession: Session,
    workspaceData: Workspace[],
  ) {
    const ownWorkspaces = workspaceData.filter((workspace) => workspace.created_by === activeSession.user.id);
    if (!ownWorkspaces.length) return;

    const { error } = await activeClient
      .from("watchdog_members")
      .upsert(
        ownWorkspaces.map((workspace) => ({
          workspace_id: workspace.id,
          user_id: activeSession.user.id,
          role: "owner",
          label: activeSession.user.email || workspace.name,
        })),
        {
          onConflict: "workspace_id,user_id",
          ignoreDuplicates: true,
        },
      );

    if (error) throw error;
  }

  async function createWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !session) return;

    const form = new FormData(event.currentTarget);
    const slug = String(form.get("workspaceSlug") || "").trim();
    const name = String(form.get("workspaceName") || "").trim();

    if (!slug || !name) {
      setErrorMessage("Faltan datos del workspace.");
      return;
    }

    setBusy(true);
    setErrorMessage("");

    try {
      const { data, error } = await client
        .from("watchdog_workspaces")
        .insert({ slug, name })
        .select("id")
        .single();

      if (error) throw error;

      const { error: memberError } = await client
        .from("watchdog_members")
        .insert({
          workspace_id: data.id,
          user_id: session.user.id,
          role: "owner",
          label: session.user.email || name,
        });

      if (memberError) throw memberError;

      setSelectedWorkspaceId(String(data.id));
      localStorage.setItem("watchdog.workspaceId", String(data.id));
      setStatusMessage("Workspace creado.");
      event.currentTarget.reset();
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  function openServiceDrawer(service?: WatchdogService) {
    setShowServiceKey(false);

    if (service) {
      setDraft({
        recordId: String(service.id),
        workspaceId: String(service.workspace_id),
        serviceId: service.service_id,
        displayName: service.display_name,
        targetUrl: service.target_url,
        anonKey: service.supabase_anon_key,
        notes: service.notes || "",
        expectedPath: service.expected_path || DEFAULT_EXPECTED_PATH,
        enabled: service.enabled,
      });
    } else {
      const workspaceId = selectedWorkspaceId === ALL_WORKSPACES
        ? String(workspaces[0]?.id || "")
        : selectedWorkspaceId;
      setDraft({ ...emptyDraft, workspaceId });
    }

    setDrawerOpen(true);
  }

  async function saveService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !session) return;

    if (!draft.workspaceId) {
      setErrorMessage("Selecciona un workspace para el servicio.");
      return;
    }

    const payload = {
      workspace_id: Number(draft.workspaceId),
      service_id: draft.serviceId.trim(),
      display_name: draft.displayName.trim(),
      provider: "supabase",
      check_type: "supabase_rest_healthcheck",
      target_url: normalizeUrl(draft.targetUrl),
      supabase_anon_key: draft.anonKey.trim(),
      notes: draft.notes.trim() || null,
      expected_path: draft.expectedPath.trim() || DEFAULT_EXPECTED_PATH,
      expected_body_pattern: DEFAULT_PATTERN,
      schedule_label: "daily",
      enabled: draft.enabled,
    };

    setBusy(true);
    setErrorMessage("");

    try {
      const request = draft.recordId
        ? client.from("watchdog_services").update(payload).eq("id", draft.recordId)
        : client.from("watchdog_services").insert(payload);
      const { error } = await request;

      if (error) throw error;

      setStatusMessage("Servicio guardado.");
      setDrawerOpen(false);
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function deleteService(service: WatchdogService) {
    if (!client) return;
    const ok = window.confirm(`Borrar ${service.display_name}?`);
    if (!ok) return;

    setBusy(true);
    setErrorMessage("");

    try {
      const { error } = await client.from("watchdog_services").delete().eq("id", service.id);
      if (error) throw error;
      setStatusMessage("Servicio borrado.");
      await loadData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function testService(service: WatchdogService) {
    if (!client) return;

    setBusy(true);
    setErrorMessage("");
    setStatusMessage(`Probando ${service.display_name}...`);

    const startedAt = performance.now();
    let httpStatus = 0;
    let latencyMs = 0;
    let passed = false;
    let message = "Check failed";

    try {
      const response = await fetch(`${normalizeUrl(service.target_url)}${service.expected_path || DEFAULT_EXPECTED_PATH}`, {
        headers: {
          apikey: service.supabase_anon_key,
          Authorization: `Bearer ${service.supabase_anon_key}`,
          Accept: "application/json",
        },
      });
      const body = await response.text();
      httpStatus = response.status;
      latencyMs = Math.round(performance.now() - startedAt);
      passed = response.ok && /"id"\s*:\s*1/.test(body);
      message = passed ? "Response matched expected pattern" : "HTTP or body did not match expected pattern";
    } catch (error) {
      latencyMs = Math.round(performance.now() - startedAt);
      message = error instanceof Error ? error.message : String(error);
    }

    const nextStatus: ServiceStatus = {
      service_id: service.id,
      status: passed ? "green" : "red",
      checked_at: new Date().toISOString(),
      http_status: httpStatus,
      latency_ms: latencyMs,
      message,
    };

    try {
      const { error } = await client
        .from("watchdog_service_status")
        .upsert(nextStatus, { onConflict: "service_id" });

      if (error) throw error;

      setStatuses((current) => {
        const withoutCurrent = current.filter((item) => item.service_id !== service.id);
        return [...withoutCurrent, nextStatus];
      });
      setStatusMessage(`${service.display_name}: ${passed ? "verde" : "rojo"}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  function changeWorkspace(value: string) {
    setSelectedWorkspaceId(value);
    localStorage.setItem("watchdog.workspaceId", value);
  }

  function resetConnection() {
    localStorage.removeItem("watchdog.controlUrl");
    localStorage.removeItem("watchdog.controlKey");
    localStorage.removeItem("watchdog.workspaceId");
    setClient(null);
    setSession(null);
    setControlUrl("");
    setControlKey("");
    setWorkspaces([]);
    setServices([]);
    setStatuses([]);
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Control plane</p>
          <h1>Infra Watchdog</h1>
        </div>
        <div className="header-actions">
          <StatusPill tone={session ? "green" : client ? "amber" : "neutral"}>
            {session ? "Sesion activa" : client ? "Conectado" : "Sin conexion"}
          </StatusPill>
          <button className="icon-button" type="button" onClick={() => void loadData()} disabled={!session || busy} title="Actualizar">
            <RefreshCw size={18} />
          </button>
          {session ? (
            <button className="secondary-button" type="button" onClick={() => void signOut()}>
              <LogOut size={16} />
              Salir
            </button>
          ) : null}
        </div>
      </header>

      {(statusMessage || errorMessage) ? (
        <div className={`notice ${errorMessage ? "notice-error" : "notice-ok"}`}>
          {errorMessage ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{errorMessage || statusMessage}</span>
        </div>
      ) : null}

      {!session ? (
        <section className="setup-grid">
          <div className="panel">
            <div className="panel-title">
              <Settings size={18} />
              <h2>Control plane</h2>
            </div>
            <div className="form-stack">
              <label>
                Supabase URL
                <input value={controlUrl} onChange={(event) => setControlUrl(event.target.value)} placeholder="https://xxxx.supabase.co" />
              </label>
              <label>
                Publishable / anon key
                <div className="secret-input">
                  <input
                    value={controlKey}
                    onChange={(event) => setControlKey(event.target.value)}
                    type={showControlKey ? "text" : "password"}
                    spellCheck={false}
                  />
                  <button className="ghost-button" type="button" onClick={() => setShowControlKey((value) => !value)}>
                    {showControlKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    {showControlKey ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </label>
              <div className="button-row">
                <button type="button" onClick={() => void connect()} disabled={busy}>Conectar</button>
                <button className="secondary-button" type="button" onClick={resetConnection}>Limpiar</button>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-title">
              <ShieldCheck size={18} />
              <h2>Acceso</h2>
            </div>
            <div className="form-stack">
              <label>
                Email
                <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" />
              </label>
              <label>
                Password
                <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" />
              </label>
              <div className="button-row">
                <button type="button" onClick={() => void signIn()} disabled={!client || busy}>Entrar</button>
                <button className="secondary-button" type="button" onClick={() => void signUp()} disabled={!client || busy}>Crear usuario</button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="dashboard">
          <div className="control-summary">
            <div>
              <p className="eyebrow">Conectado a</p>
              <h2>{controlUrl}</h2>
              <p>{session.user.email}</p>
            </div>
            <div className="summary-secret">
              <KeyRound size={16} />
              <span>********</span>
            </div>
          </div>

          <div className="metric-grid">
            <MetricCard icon={<Gauge size={18} />} label="Servicios visibles" value={metrics.total} />
            <MetricCard icon={<CheckCircle2 size={18} />} label="Verdes" value={metrics.green} tone="green" />
            <MetricCard icon={<XCircle size={18} />} label="Rojos" value={metrics.red} tone="red" />
            <MetricCard icon={<ActivityIcon size={18} />} label="Sin check" value={metrics.unknown} tone="amber" />
          </div>

          <div className="workspace-toolbar">
            <label>
              Workspace
              <select value={selectedWorkspaceId} onChange={(event) => changeWorkspace(event.target.value)}>
                <option value={ALL_WORKSPACES}>Todos los workspaces</option>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name} ({workspace.slug})
                  </option>
                ))}
              </select>
            </label>
            <form className="workspace-create" onSubmit={(event) => void createWorkspace(event)}>
              <input name="workspaceSlug" placeholder="workspace-id" pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]" />
              <input name="workspaceName" placeholder="Nombre" />
              <button className="secondary-button" type="submit" disabled={busy}>
                <Layers3 size={16} />
                Crear workspace
              </button>
            </form>
          </div>

          <div className="panel services-panel">
            <div className="services-head">
              <div>
                <p className="eyebrow">Monitorizacion</p>
                <h2>Servicios Supabase</h2>
              </div>
              <button type="button" onClick={() => openServiceDrawer()} disabled={!workspaces.length || busy}>
                <Plus size={16} />
                Anadir servicio
              </button>
            </div>

            <div className="search-row">
              <Search size={16} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por servicio, URL o workspace" />
            </div>

            {visibleServices.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Semaforo</th>
                      <th>Servicio</th>
                      <th>Workspace</th>
                      <th>URL</th>
                      <th>Ultimo check</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleServices.map((service) => {
                      const status = statusByServiceId.get(service.id);
                      const workspace = workspaces.find((item) => item.id === service.workspace_id);

                      return (
                        <tr key={service.id}>
                          <td><TrafficLight status={status?.status || "unknown"} /></td>
                          <td>
                            <strong>{service.display_name}</strong>
                            <span className="muted-code">{service.service_id}</span>
                          </td>
                          <td>{workspace ? `${workspace.name} (${workspace.slug})` : "Sin workspace"}</td>
                          <td className="url-cell">{service.target_url}</td>
                          <td>
                            <span>{formatRelativeDate(status?.checked_at || null)}</span>
                            <span className="muted-code">
                              HTTP {status?.http_status ?? "-"} · {formatLatency(status?.latency_ms ?? null)}
                            </span>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button className="secondary-button" type="button" onClick={() => void testService(service)} disabled={busy}>
                                <Play size={15} />
                                Test
                              </button>
                              <button className="secondary-button" type="button" onClick={() => openServiceDrawer(service)}>
                                Editar
                              </button>
                              <button className="danger-button" type="button" onClick={() => void deleteService(service)}>
                                Borrar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <Layers3 size={28} />
                <strong>Sin servicios en esta vista</strong>
                <span>Anade un proyecto Supabase para que aparezca en la siguiente ejecucion.</span>
              </div>
            )}
          </div>
        </section>
      )}

      {drawerOpen ? (
        <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDrawerOpen(false);
        }}>
          <aside className="drawer" aria-modal="true" role="dialog">
            <div className="drawer-head">
              <div>
                <p className="eyebrow">{draft.recordId ? "Editar" : "Nuevo"}</p>
                <h2>Servicio Supabase</h2>
              </div>
              <button className="icon-button" type="button" onClick={() => setDrawerOpen(false)} title="Cerrar">
                <X size={18} />
              </button>
            </div>
            <form className="drawer-body" onSubmit={(event) => void saveService(event)}>
              <label>
                Workspace
                <select value={draft.workspaceId} onChange={(event) => setDraft((current) => ({ ...current, workspaceId: event.target.value }))}>
                  {workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name} ({workspace.slug})
                    </option>
                  ))}
                </select>
              </label>
              <div className="two-columns">
                <label>
                  ID
                  <input
                    value={draft.serviceId}
                    onChange={(event) => setDraft((current) => ({ ...current, serviceId: event.target.value }))}
                    required
                    pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]"
                  />
                </label>
                <label>
                  Nombre
                  <input
                    value={draft.displayName}
                    onChange={(event) => setDraft((current) => ({ ...current, displayName: event.target.value }))}
                    required
                  />
                </label>
              </div>
              <label>
                URL Supabase
                <input
                  value={draft.targetUrl}
                  onChange={(event) => setDraft((current) => ({ ...current, targetUrl: event.target.value }))}
                  required
                  placeholder="https://xxxx.supabase.co"
                />
              </label>
              <label>
                Anon / publishable key
                <div className="secret-input">
                  <input
                    value={draft.anonKey}
                    onChange={(event) => setDraft((current) => ({ ...current, anonKey: event.target.value }))}
                    type={showServiceKey ? "text" : "password"}
                    required
                    spellCheck={false}
                  />
                  <button className="ghost-button" type="button" onClick={() => setShowServiceKey((value) => !value)}>
                    {showServiceKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    {showServiceKey ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </label>
              <label>
                Notas
                <textarea value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} />
              </label>
              <div className="two-columns">
                <label>
                  Path esperado
                  <input value={draft.expectedPath} onChange={(event) => setDraft((current) => ({ ...current, expectedPath: event.target.value }))} />
                </label>
                <label>
                  Estado
                  <select value={String(draft.enabled)} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.value === "true" }))}>
                    <option value="true">Activo</option>
                    <option value="false">Pausado</option>
                  </select>
                </label>
              </div>
              <div className="drawer-actions">
                <button type="submit" disabled={busy}>Guardar</button>
                <button className="secondary-button" type="button" onClick={() => setDraft(emptyDraft)}>Limpiar</button>
              </div>
            </form>
          </aside>
        </div>
      ) : null}
    </main>
  );
}

function MetricCard({
  icon,
  label,
  value,
  tone = "neutral",
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone?: "neutral" | "green" | "red" | "amber";
}) {
  return (
    <div className={`metric-card metric-${tone}`}>
      <div>{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusPill({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: "neutral" | "green" | "red" | "amber";
}) {
  return <span className={`status-pill status-${tone}`}>{children}</span>;
}

function TrafficLight({ status }: { status: "green" | "red" | "unknown" }) {
  const label = status === "green" ? "Verde" : status === "red" ? "Rojo" : "Sin check";
  return (
    <span className={`traffic traffic-${status}`}>
      <span aria-hidden="true" />
      {label}
    </span>
  );
}
