"use client";
/* eslint react-hooks/set-state-in-effect: off */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, FilePlus2, Pencil, Plus, Printer, RefreshCw, Search, Trash2, X } from "lucide-react";
import { modules, type FieldOption, type FormField, type ResourceTab } from "@/features/modules";
import { canResourceAction } from "@/features/access";
import { logoutAction } from "@/app/actions/auth";

type Row = Record<string, unknown> & { id: number };
type Options = Record<string, FieldOption[]>;
type UserRow = { id: number; name: string; email: string; role: string; active: boolean; departmentId: number | null; departmentName: string | null };

const displayValue = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "Sem informação";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export function WorkspaceClient({ moduleKey, role }: { moduleKey: string; role: string }) {
  const config = modules[moduleKey];
  const [tabIndex, setTabIndex] = useState(0);
  if (!config) return <NotFound />;
  if (config.adminOnly && role !== "admin") return <NoAccess />;
  if (config.special === "notifications") return <NotificationsView />;
  if (config.special === "account") return <AccountView />;
  if (config.special) return <ReportsView mode={config.special} />;
  if (moduleKey === "processos") return <ProcessWorkspace role={role} />;
  const tab = config.tabs[tabIndex];
  return <ModulePanel config={config} tab={tab} role={role} onTab={setTabIndex} activeTab={tabIndex} isAdminModule={moduleKey === "admin"} />;
}

function ProcessWorkspace({ role }: { role: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("processId"));
    setSelected(Number.isSafeInteger(id) && id > 0 ? id : null);
  }, []);
  if (selected) return <ProcessEditor id={selected} onBack={() => { setSelected(null); window.history.replaceState(null, "", "/processos"); }} />;
  const config = modules.processos;
  return <ModulePanel config={config} tab={config.tabs[0]} role={role} activeTab={0} onTab={() => undefined} />;
}

function ProcessEditor({ id, onBack }: { id: number; onBack: () => void }) {
  type Step = { id?: number; position: number; what: string; owner: string; whenText: string; tool: string };
  const [title, setTitle] = useState(""); const [status, setStatus] = useState("draft"); const [steps, setSteps] = useState<Step[]>([]);
  const [versions, setVersions] = useState<{ version: number; reason: string; createdAt: string }[]>([]); const [reason, setReason] = useState("Revisão do processo"); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true); const response = await fetch(`/api/processes/${id}/steps`, { cache: "no-store" }); const result = await response.json();
    if (!response.ok) setError(result.error?.message ?? "Não foi possível abrir o processo.");
    else { setTitle(result.data.process.title); setStatus(result.data.process.status); setSteps(result.data.steps); setVersions(result.data.versions); }
    setBusy(false);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  async function save() {
    setError(""); const response = await fetch(`/api/processes/${id}/steps`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ steps, status, reason }) }); const result = await response.json();
    if (!response.ok) { setError(result.error?.message ?? "Falha ao salvar."); return; }
    setNotice("Versão salva no histórico."); await load();
  }
  async function addStep() {
    const response = await fetch(`/api/processes/${id}/steps`, { method: "POST" }); const result = await response.json();
    if (!response.ok) setError(result.error?.message ?? "Não foi possível incluir etapa."); else { setNotice("Etapa incluída."); await load(); }
  }
  async function removeStep(position: number) {
    if (!window.confirm(`Remover a etapa ${position}? Uma versão ficará no histórico.`)) return;
    const response = await fetch(`/api/processes/${id}/steps?position=${position}`, { method: "DELETE" }); const result = await response.json();
    if (!response.ok) setError(result.error?.message ?? "Não foi possível remover etapa."); else { setNotice("Etapa removida e versão registrada."); await load(); }
  }
  const update = (position: number, key: keyof Step, value: string) => setSteps((items) => items.map((step) => step.position === position ? { ...step, [key]: value } : step));
  return <><div className="page-title-row"><div><p className="eyebrow">NOSSO PROCESSO · VERSIONADO</p><h1 className="page-title">{title || "Carregando processo…"}</h1><p className="page-description">Etapas, responsáveis e ferramentas definidos com a equipe.</p></div><div style={{ display: "flex", gap: 8 }}><button className="button-secondary no-print" onClick={onBack}>Voltar</button><button className="button-secondary no-print" onClick={() => window.print()}><Printer size={15} />Imprimir / PDF</button><button className="button-primary no-print" onClick={() => void save()}>Salvar versão</button></div></div>{error && <p className="alert">{error}</p>}{notice && <p className="success">{notice}</p>}<section className="card card-pad"><div className="form-grid" style={{ marginBottom: 14 }}><div className="form-field"><label>Situação do processo</label><select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>{["draft", "review", "approved", "published", "archived"].map((value) => <option key={value}>{value}</option>)}</select></div><div className="form-field"><label>Justificativa da versão</label><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></div></div>{busy ? <div className="empty-state">Carregando etapas…</div> : <><div className="process-step-grid"><div className="step-head">Etapa</div><div className="step-head">O que fazer</div><div className="step-head">Responsável</div><div className="step-head">Quando</div><div className="step-head">Modelo ou ferramenta</div><div /></div>{steps.map((step) => <div className="process-step-grid" key={step.id ?? step.position} style={{ marginTop: 8 }}><span className="badge">{step.position}</span><textarea className="textarea" aria-label={`Etapa ${step.position} · o que fazer`} value={step.what} onChange={(e) => update(step.position, "what", e.target.value)} /><input className="input" aria-label={`Etapa ${step.position} · responsável`} value={step.owner} onChange={(e) => update(step.position, "owner", e.target.value)} /><input className="input" aria-label={`Etapa ${step.position} · quando`} value={step.whenText} onChange={(e) => update(step.position, "whenText", e.target.value)} /><input className="input" aria-label={`Etapa ${step.position} · ferramenta`} value={step.tool} onChange={(e) => update(step.position, "tool", e.target.value)} /><button className="inline-icon no-print" title="Remover etapa" onClick={() => void removeStep(step.position)}><Trash2 size={14} /></button></div>)}<button className="button-secondary no-print" style={{ marginTop: 14 }} onClick={() => void addStep()}><Plus size={15} />Adicionar etapa</button></>}</section><section className="card card-pad" style={{ marginTop: 14 }}><h2>Histórico de versões</h2>{versions.length ? <div className="list-stack" style={{ marginTop: 10 }}>{versions.map((version) => <div className="list-row" key={version.version}><b>v{version.version}</b><span className="muted">{new Date(version.createdAt).toLocaleString("pt-BR")}</span><span>{version.reason}</span></div>)}</div> : <p className="muted">Nenhuma versão registrada.</p>}</section></>;
}

function ModulePanel({ config, tab, role, onTab, activeTab, isAdminModule = false }: { config: (typeof modules)[string]; tab: ResourceTab; role: string; onTab: (i: number) => void; activeTab: number; isAdminModule?: boolean }) {
  const [rows, setRows] = useState<Row[]>([]); const [options, setOptions] = useState<Options>({}); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Row | null>(null); const [creating, setCreating] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [res, opts] = await Promise.all([fetch(`/api/${tab.resource}?limit=100`, { cache: "no-store" }), fetch("/api/options", { cache: "no-store" })]);
      const result = await res.json(); const optionResult = await opts.json();
      if (!res.ok) throw new Error(result.error?.message ?? "Não foi possível consultar os registros.");
      setRows(result.data as Row[]); setOptions(optionResult.data ?? {});
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao carregar os dados."); }
    finally { setLoading(false); }
  }, [tab.resource]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("pt-BR");
    if (!needle) return rows;
    return rows.filter((row) => tab.columns.some((key) => displayValue(row[key]).toLocaleLowerCase("pt-BR").includes(needle)));
  }, [rows, search, tab.columns]);
  async function save(form: Record<string, unknown>) {
    const payload: Record<string, unknown> = {};
    for (const field of tab.fields) {
      if (field.name.startsWith("smart.")) {
        const key = field.name.slice(6); const smart = (payload.smart as Record<string, boolean> | undefined) ?? {};
        smart[key] = Boolean(form[field.name]); payload.smart = smart; continue;
      }
      payload[field.name] = form[field.name] ?? "";
    }
    const response = await fetch(editing ? `/api/${tab.resource}/${editing.id}` : `/api/${tab.resource}`, { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Não foi possível salvar.");
    setEditing(null); setCreating(false); setNotice(editing ? "Registro atualizado." : "Registro salvo."); await load();
  }
  async function remove(row: Row) {
    if (!window.confirm("Remover este registro? Essa ação não pode ser desfeita.")) return;
    const response = await fetch(`/api/${tab.resource}/${row.id}`, { method: "DELETE" }); const result = await response.json();
    if (!response.ok) { setError(result.error?.message ?? "Não foi possível remover."); return; }
    setNotice("Registro removido."); await load();
  }
  const canCreate = canResourceAction(tab.resource, role, "create");
  const canUpdate = canResourceAction(tab.resource, role, "update");
  const canDelete = canResourceAction(tab.resource, role, "delete");
  return <>
    <div className="page-title-row"><div><p className="eyebrow">{config.eyebrow}</p><h1 className="page-title">{config.title}</h1><p className="page-description">{config.description}</p></div>{canCreate && <button className="button-primary" onClick={() => { setEditing(null); setCreating(true); setError(""); }}><Plus size={16} />Novo registro</button>}</div>
    {config.tabs.length > 1 && <div className="tabs">{config.tabs.map((item, index) => <button className={`tab${index === activeTab ? " active" : ""}`} onClick={() => onTab(index)} key={item.resource}>{item.label}</button>)}</div>}
    {notice && <p className="success" role="status">{notice}</p>}{error && <p className="alert" role="alert">{error}</p>}
    <div className="card card-pad"><div className="toolbar"><div><h2>{tab.label}</h2><p className="row-subtitle">{tab.description}</p></div><div style={{ display: "flex", gap: 7 }}><label className="search-input" style={{ display: "flex", alignItems: "center", gap: 7 }}><Search size={15} /><input aria-label="Buscar registros" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar nesta lista" style={{ width: 190, border: 0, outline: 0 }} /></label><button className="button-secondary" title="Atualizar lista" onClick={() => void load()}><RefreshCw size={15} /></button></div></div>
      {loading ? <div className="empty-state"><strong>Carregando registros…</strong></div> : filtered.length ? <div className="table-wrap"><table className="data-table"><thead><tr>{tab.columns.map((column) => <th key={column}>{tab.fields.find((f) => f.name === column)?.label ?? column}</th>)}<th>Ações</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}>{tab.columns.map((column) => <td key={column}>{column === "status" ? <span className="badge">{displayValue(row[column]).replaceAll("_", " ")}</span> : <span>{displayValue(row[column])}</span>}</td>)}<td><div className="table-actions">{tab.resource === "processes" && <Link className="inline-icon" title="Abrir construtor" href={`/processos?processId=${row.id}`}><ArrowRight size={14} /></Link>}{canUpdate && <button className="inline-icon" title="Editar" onClick={() => { setEditing(row); setCreating(false); }}><Pencil size={14} /></button>}{canDelete && <button className="inline-icon" title="Remover" onClick={() => void remove(row)}><Trash2 size={14} /></button>}</div></td></tr>)}</tbody></table></div> : <div className="empty-state"><FilePlus2 size={22} color="#087749" /><strong>Sem informação registrada</strong><p>Cadastre dados validados pela ACIM. Nenhum valor de demonstração é tratado como oficial.</p>{canCreate && <button className="button-secondary" style={{ marginTop: 11 }} onClick={() => setCreating(true)}>Criar primeiro registro</button>}</div>}
    </div>
    {(creating || editing) && <RecordDialog title={editing ? "Editar registro" : "Novo registro"} fields={tab.fields} options={options} initial={editing ?? undefined} resource={tab.resource} onClose={() => { setCreating(false); setEditing(null); }} onSave={save} />}
    {isAdminModule && role === "admin" && <UserAdmin />}
  </>;
}

function RecordDialog({ title, fields, options, initial, resource, onClose, onSave }: { title: string; fields: FormField[]; options: Options; initial?: Row; resource: string; onClose: () => void; onSave: (data: Record<string, unknown>) => Promise<void> }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const result: Record<string, unknown> = {};
    for (const field of fields) result[field.name] = field.name.startsWith("smart.") ? Boolean((initial?.smart as Record<string, boolean> | undefined)?.[field.name.slice(6)]) : initial?.[field.name] ?? (field.type === "checkbox" ? field.name === "important" : "");
    return result;
  });
  const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try { await onSave(values); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar."); }
    finally { setSaving(false); }
  }
  const departmentId = Number(initial?.departmentId ?? initial?.requesterDepartmentId ?? 0);
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div className="modal-head"><div><p className="eyebrow">FORMULÁRIO</p><h2 id="dialog-title">{title}</h2></div><button className="inline-icon" aria-label="Fechar" onClick={onClose}><X size={16} /></button></div>{error && <p className="alert">{error}</p>}<form className="form-grid modal-form" onSubmit={submit}>{fields.map((item) => <FieldInput key={item.name} field={item} options={options} value={values[item.name]} onChange={(value) => setValues((old) => ({ ...old, [item.name]: value }))} />)}<div className="form-actions"><button className="button-primary" type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar"}</button><button className="button-secondary" type="button" onClick={onClose}>Cancelar</button></div></form>{initial?.id && departmentId > 0 && <FileAttachments entity={resource} entityId={initial.id} departmentId={departmentId} />}</section></div>;
}

function FieldInput({ field, options, value, onChange }: { field: FormField; options: Options; value: unknown; onChange: (value: unknown) => void }) {
  const id = `field-${field.name.replaceAll(".", "-")}`;
  if (field.type === "checkbox") return <label className="check-field"><input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />{field.label}</label>;
  const common = { id, name: field.name, required: field.required, value: String(value ?? ""), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => onChange(event.target.value) };
  return <div className={`form-field${field.wide ? " form-field-wide" : ""}`}><label htmlFor={id}>{field.label}</label>{field.type === "textarea" ? <textarea className="textarea" {...common} rows={3} /> : field.type === "select" ? <select className="select" {...common}><option value="">Selecione…</option>{(field.options ?? (field.optionKey ? options[field.optionKey] : undefined) ?? []).map((option) => <option value={option.id} key={option.id}>{option.label}</option>)}</select> : <input className="input" type={field.type ?? "text"} {...common} placeholder={field.placeholder} />}</div>;
}

function FileAttachments({ entity, entityId, departmentId }: { entity: string; entityId: number; departmentId: number }) {
  const [files, setFiles] = useState<Row[]>([]); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const response = await fetch(`/api/files?entity=${encodeURIComponent(entity)}&entityId=${entityId}&departmentId=${departmentId}`, { cache: "no-store" }); const result = await response.json(); if (!response.ok) setError(result.error?.message ?? "Falha ao listar anexos."); else setFiles(result.data); }, [departmentId, entity, entityId]);
  useEffect(() => { void load(); }, [load]);
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return; setBusy(true); setError("");
    const form = new FormData(); form.set("file", file); form.set("entity", entity); form.set("entityId", String(entityId)); form.set("departmentId", String(departmentId));
    const response = await fetch("/api/files", { method: "POST", body: form }); const result = await response.json();
    if (!response.ok) setError(result.error?.message ?? "Não foi possível enviar o arquivo."); else await load();
    event.target.value = ""; setBusy(false);
  }
  async function remove(id: number) { if (!window.confirm("Excluir este anexo?")) return; const response = await fetch(`/api/files/${id}`, { method: "DELETE" }); if (!response.ok) setError("Não foi possível excluir o arquivo."); else await load(); }
  return <section style={{ borderTop: "1px solid var(--line)", marginTop: 18, paddingTop: 15 }}><div className="card-heading"><h2>Anexos</h2><label className="button-secondary" style={{ cursor: "pointer" }}>{busy ? "Enviando…" : "Adicionar arquivo"}<input hidden type="file" accept=".pdf,.docx,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp" disabled={busy} onChange={(e) => void upload(e)} /></label></div>{error && <p className="alert">{error}</p>}{files.length ? <div className="list-stack">{files.map((file) => <div className="list-row" key={file.id}><a className="row-title" href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">{String(file.filename)}</a><span className="row-subtitle">{Math.ceil(Number(file.size) / 1024)} KB</span><button className="inline-icon" title="Excluir anexo" onClick={() => void remove(file.id)}><Trash2 size={14} /></button></div>)}</div> : <p className="muted" style={{ fontSize: 12 }}>Nenhum anexo registrado.</p>}</section>;
}

function UserAdmin() {
  const [users, setUsers] = useState<UserRow[]>([]); const [options, setOptions] = useState<Options>({}); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "staff", departmentIds: [] as number[] });
  const load = useCallback(async () => {
    const [res, opts] = await Promise.all([fetch("/api/users", { cache: "no-store" }), fetch("/api/options", { cache: "no-store" })]);
    const result = await res.json(); const optionResult = await opts.json();
    if (!res.ok) { setError(result.error?.message ?? "Falha ao carregar usuários."); return; }
    setUsers(result.data); setOptions(optionResult.data ?? {});
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function create(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    const response = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); const result = await response.json();
    if (!response.ok) { setError(result.error?.message ?? "Não foi possível criar o usuário."); return; }
    setNotice("Usuário criado. A senha inicial deve ser compartilhada por canal seguro."); setForm({ name: "", email: "", password: "", role: "staff", departmentIds: [] }); await load();
  }
  return <section className="card card-pad" style={{ marginTop: 18 }}><div className="card-heading"><h2>Usuários e acessos</h2></div><p className="row-subtitle">Desative contas para preservar os registros e a trilha de auditoria. A administração pode redefinir senhas.</p>{error && <p className="alert">{error}</p>}{notice && <p className="success">{notice}</p>}<div className="table-wrap" style={{ margin: "13px 0" }}><table className="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Departamento</th><th>Situação</th><th></th></tr></thead><tbody>{users.map((user) => <tr key={`${user.id}-${user.departmentId}`}><td>{user.name}</td><td>{user.email}</td><td>{user.role}</td><td>{user.departmentName ?? "Sem vínculo"}</td><td>{user.active ? "Ativo" : "Desativado"}</td><td>{user.active && <div style={{ display: "flex", gap: 6 }}><button className="button-secondary" onClick={async () => { const password = window.prompt(`Nova senha temporária para ${user.name} (12 ou mais caracteres):`); if (!password) return; if (password.length < 12) { setError("A senha precisa ter ao menos 12 caracteres."); return; } const response = await fetch(`/api/users/${user.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }); const result = await response.json(); if (!response.ok) setError(result.error?.message ?? "Não foi possível redefinir a senha."); else { setError(""); setNotice("Senha redefinida. Compartilhe a senha temporária por um canal seguro."); } }}>Redefinir senha</button><button className="button-secondary" onClick={async () => { const response = await fetch(`/api/users/${user.id}`, { method: "DELETE" }); if (!response.ok) { const result = await response.json(); setError(result.error?.message ?? "Não foi possível desativar a conta."); } else { setNotice("Conta desativada."); await load(); } }}>Desativar</button></div>}</td></tr>)}</tbody></table></div><form className="form-grid" onSubmit={create}><div className="form-field"><label>Nome</label><input className="input" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div><div className="form-field"><label>E-mail</label><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div><div className="form-field"><label>Senha inicial (12 ou mais caracteres)</label><input className="input" type="password" minLength={12} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div><div className="form-field"><label>Perfil</label><select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{["admin", "people", "manager", "staff", "superintendent", "president"].map((role) => <option value={role} key={role}>{role}</option>)}</select></div><div className="form-field form-field-wide"><label>Departamentos</label><select className="select" multiple value={form.departmentIds.map(String)} onChange={(e) => setForm({ ...form, departmentIds: Array.from(e.target.selectedOptions, (option) => Number(option.value)) })}>{(options.departments ?? []).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></div><div className="form-actions"><button className="button-primary" type="submit">Criar usuário</button></div></form></section>;
}

function ReportsView({ mode }: { mode: "reports" | "map" }) {
  const [options, setOptions] = useState<Options>({}); const [departmentId, setDepartmentId] = useState(""); const [week, setWeek] = useState(""); const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<Record<string, Row[]>>({}); const [busy, setBusy] = useState(true); const [error, setError] = useState("");
  useEffect(() => { setWeek(currentIsoWeek()); void fetch("/api/options").then((r) => r.json()).then((r) => setOptions(r.data ?? {})); }, []);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const names = ["objectives", "goals", "activities", "indicators", "indicatorValues", "actions", "dependencies", "recognitions", "weeklyReviews"];
      const entries = await Promise.all(names.map(async (resource) => { const r = await fetch(`/api/${resource}?limit=100${departmentId && resource !== "dependencies" ? `&departmentId=${departmentId}` : ""}`, { cache: "no-store" }); const json = await r.json(); if (!r.ok) throw new Error(json.error?.message ?? "Falha no relatório."); return [resource, json.data as Row[]] as const; }));
      setData(Object.fromEntries(entries));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao consultar os registros."); }
    finally { setBusy(false); }
  }, [departmentId]);
  useEffect(() => { void load(); }, [load]);
  const weekRange = mode === "map" ? isoWeekRange(week) : calendarMonthRange(month);
  const activitiesInWeek = (data.activities ?? []).filter((row) => {
    if (!weekRange) return false;
    const starts = typeof row.startsOn === "string" && row.startsOn ? row.startsOn : typeof row.dueOn === "string" ? row.dueOn : "";
    const ends = typeof row.dueOn === "string" && row.dueOn ? row.dueOn : starts;
    return Boolean(starts && starts <= weekRange.end && ends >= weekRange.start);
  });
  const risks = activitiesInWeek.filter((row) => ["late", "blocked"].includes(String(row.status)));
  const completed = activitiesInWeek.filter((row) => row.status === "done");
  const weeklyNextSteps = mode === "map"
    ? (data.weeklyReviews ?? []).filter((row) => row.week === week).map((row) => `${row.departmentId}: ${row.nextSteps}`).filter((value) => !value.endsWith(": "))
    : (data.actions ?? []).filter((row) => row.dueOn && String(row.dueOn).startsWith(month)).map((row) => `${row.title} · ${row.status} · ${row.outcome || "sem resultado informado"}`);
  const title = mode === "map" ? "Mapa mental semanal" : "Relatório executivo";
  return <><div className="page-title-row"><div><p className="eyebrow">{mode === "map" ? "RESULTADOS DA SEMANA" : "CONSOLIDAÇÃO DA EXECUÇÃO"}</p><h1 className="page-title">{title}</h1><p className="page-description">Somente registros persistidos. Sem dados suficientes, o relatório mostra a lacuna em vez de preencher números.</p></div><button className="button-primary no-print" onClick={() => window.print()}><Printer size={16} />Imprimir / salvar PDF</button></div><section className="card card-pad no-print"><div className="form-grid"><div className="form-field"><label>{mode === "map" ? "Semana" : "Mês de referência"}</label>{mode === "map" ? <input className="input" type="week" value={week} onChange={(e) => setWeek(e.target.value)} /> : <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}</div><div className="form-field"><label>Departamento</label><select className="select" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}><option value="">Todos os departamentos permitidos</option>{(options.departments ?? []).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></div></div></section>{error && <p className="alert" style={{ marginTop: 12 }}>{error}</p>}{busy ? <p className="card card-pad" style={{ marginTop: 14 }}>Carregando dados…</p> : <><section className="card card-pad" style={{ marginTop: 14 }}><div className="mindmap-grid"><div className="mindmap-center">{mode === "map" ? "Semana" : "Mês"}<br />{mode === "map" ? week || "—" : month || "—"}<small style={{ display: "block", fontWeight: 400 }}>ACIM · execução</small></div><div className="mindmap-branches"><Branch title="Objetivos" items={(data.objectives ?? []).map((r) => `${r.title} · ${r.status}`)} /><Branch title="Metas" items={(data.goals ?? []).map((r) => `${r.title} · esperado ${r.expected} ${r.unit ?? ""}`)} /><Branch title={mode === "map" ? "Atividades da semana" : "Atividades do mês"} items={activitiesInWeek.map((r) => `${r.title} · ${r.status} · prazo ${r.dueOn || "sem prazo"}`)} /><Branch title="Atividades concluídas" items={completed.map((r) => String(r.title))} /><Branch title="Atrasos e bloqueios" items={risks.map((r) => `${r.title} · ${r.status}`)} /><Branch title="Indicadores · previsto x realizado" items={(data.indicators ?? []).map((indicator) => { const values = (data.indicatorValues ?? []).filter((value) => value.indicatorId === indicator.id && (mode === "map" || String(value.period).startsWith(month))); const latest = values.sort((a, b) => String(b.period).localeCompare(String(a.period)))[0]; return latest ? `${indicator.name} (${indicator.unit}) · previsto ${latest.expected}, realizado ${latest.actual} · ${latest.period} · ${latest.analysis || ""}` : `${indicator.name} · sem informação registrada para ${mode === "map" ? week : month}`; })} /><Branch title="Planos de ação" items={(data.actions ?? []).map((r) => `${r.title} · ${r.status} · ${r.dueOn || "sem prazo"}`)} /><Branch title="Reconhecimentos e conquistas" items={(data.recognitions ?? []).map((r) => `${r.kind === "employee_of_month" ? "Colaborador do mês" : "Reconhecimento"} · ${r.contribution}`)} /><Branch title="Dependências" items={(data.dependencies ?? []).filter((r) => !departmentId || r.requesterDepartmentId === Number(departmentId) || r.ownerDepartmentId === Number(departmentId)).map((r) => `${r.description} · ${r.status}`)} /><Branch title="Próximos passos" items={weeklyNextSteps} /></div></div></section><section className="card card-pad" style={{ marginTop: 14 }}><div className="card-heading"><h2>Resumo por departamento</h2><span className="badge">Dados registrados</span></div>{(options.departments ?? []).filter((d) => !departmentId || d.id === Number(departmentId)).length ? (options.departments ?? []).filter((d) => !departmentId || d.id === Number(departmentId)).map((d) => { const deptObjectives = (data.objectives ?? []).filter((r) => r.departmentId === d.id); const deptActivities = (data.activities ?? []).filter((r) => r.departmentId === d.id && (mode === "map" || String(r.dueOn || r.startsOn || "").startsWith(month))); const late = deptActivities.filter((r) => ["late", "blocked"].includes(String(r.status))); return <article className="list-row" key={d.id}><div><div className="row-title">{d.label}</div><div className="row-subtitle">{deptObjectives.length} objetivo(s) · {deptActivities.length} atividade(s) · {late.length} em risco</div></div><span className={`badge${late.length ? " badge-danger" : " badge-neutral"}`}>{late.length ? "Requer acompanhamento" : "Sem alerta registrado"}</span></article>; }) : <div className="empty-state"><strong>Sem departamentos cadastrados</strong><p>O relatório não cria valores estimados nem nomes de demonstração.</p></div>}</section></>}</>;
}

function isoWeekRange(value: string): { start: string; end: string } | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]); const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const weekday = jan4.getUTCDay() || 7;
  const monday = new Date(jan4); monday.setUTCDate(jan4.getUTCDate() - weekday + 1 + (week - 1) * 7);
  const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
  const date = (day: Date) => day.toISOString().slice(0, 10);
  return { start: date(monday), end: date(sunday) };
}

function calendarMonthRange(value: string): { start: string; end: string } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]); const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const pad = (day: number) => String(day).padStart(2, "0");
  return { start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}` };
}

function currentIsoWeek() {
  const today = new Date();
  const date = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const year = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  const firstWeekday = firstThursday.getUTCDay() || 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 4 - firstWeekday);
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / 604800000);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function Branch({ title, items }: { title: string; items: string[] }) {
  return <article className="mindmap-branch"><h3>{title}</h3>{items.length ? items.map((item, index) => <p key={`${item}-${index}`}>• {item}</p>) : <p className="muted">Sem informação registrada.</p>}</article>;
}
function NotFound() { return <div className="empty-state"><strong>Módulo não encontrado</strong><p>Confira o menu de navegação.</p></div>; }
function NoAccess() { return <div className="empty-state"><strong>Acesso restrito</strong><p>Seu perfil não pode abrir este módulo.</p></div>; }

function NotificationsView() {
  const [items, setItems] = useState<Row[]>([]); const [error, setError] = useState("");
  const load = useCallback(async () => { const response = await fetch("/api/notifications", { cache: "no-store" }); const result = await response.json(); if (!response.ok) setError(result.error?.message ?? "Não foi possível consultar avisos."); else setItems(result.data); }, []);
  useEffect(() => { void load(); }, [load]);
  async function markRead(id: number) { const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" }); if (!response.ok) setError("Não foi possível atualizar a notificação."); else await load(); }
  return <><div className="page-title-row"><div><p className="eyebrow">AVISOS DO SISTEMA</p><h1 className="page-title">Notificações</h1><p className="page-description">Atribuições e atualizações relevantes para sua conta.</p></div></div>{error && <p className="alert">{error}</p>}<section className="card card-pad">{items.length ? <div className="list-stack">{items.map((item) => <article className="list-row" key={item.id}><div><div className="row-title">{String(item.title)}</div><div className="row-subtitle">{String(item.message || "")} · {String(item.kind)}</div></div>{item.readAt ? <span className="badge badge-neutral">Lida</span> : <button className="button-secondary" onClick={() => void markRead(item.id)}>Marcar como lida</button>}</article>)}</div> : <div className="empty-state"><strong>Nenhum aviso pendente</strong><p>Não existem notificações registradas para esta conta.</p></div>}</section></>;
}

function AccountView() {
  const [currentPassword, setCurrent] = useState(""); const [newPassword, setNext] = useState(""); const [error, setError] = useState(""); const [changed, setChanged] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const response = await fetch("/api/account/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) }); const result = await response.json();
    if (!response.ok) setError(result.error?.message ?? "Não foi possível alterar a senha."); else setChanged(true);
    setBusy(false);
  }
  return <><div className="page-title-row"><div><p className="eyebrow">ACESSO E SEGURANÇA</p><h1 className="page-title">Minha conta</h1><p className="page-description">A senha deve ser pessoal e ter pelo menos 12 caracteres.</p></div></div><section className="card card-pad" style={{ maxWidth: 620 }}><h2>Alterar senha</h2>{error && <p className="alert" style={{ marginTop: 12 }}>{error}</p>}{changed ? <div className="success" style={{ marginTop: 12 }}><p>Senha alterada. Entre novamente para continuar.</p><form action={logoutAction}><button className="button-primary">Sair e entrar com a nova senha</button></form></div> : <form className="form-grid" style={{ marginTop: 13 }} onSubmit={submit}><div className="form-field form-field-wide"><label>Senha atual</label><input className="input" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrent(e.target.value)} /></div><div className="form-field form-field-wide"><label>Nova senha</label><input className="input" type="password" minLength={12} autoComplete="new-password" required value={newPassword} onChange={(e) => setNext(e.target.value)} /></div><div className="form-actions"><button className="button-primary" disabled={busy}>{busy ? "Salvando…" : "Atualizar senha"}</button></div></form>}</section></>;
}
