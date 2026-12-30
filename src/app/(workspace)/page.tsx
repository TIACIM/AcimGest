import Link from "next/link";
import { and, count, desc, eq, inArray, lt, ne } from "drizzle-orm";
import { ArrowRight, CircleCheck, CircleDashed, Clock3, Flag, Goal, TriangleAlert } from "lucide-react";
import { getDb } from "@/db";
import { activities, goals, indicators, objectives, departments } from "@/db/schema";
import { departmentScope, requireUser } from "@/server/authz";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function countRows(table: any, scope: number[] | null) {
  const condition = scope ? inArray(table.departmentId, scope) : undefined;
  const [row] = await getDb().select({ total: count() }).from(table).where(condition);
  return Number(row?.total ?? 0);
}

export default async function DashboardPage() {
  const user = await requireUser(); const scope = await departmentScope(user); const db = getDb();
  const [objectiveCount, goalCount, activityCount, indicatorCount] = await Promise.all([
    countRows(objectives, scope), countRows(goals, scope), countRows(activities, scope), countRows(indicators, scope),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const scopeFilter = scope ? inArray(activities.departmentId, scope) : undefined;
  const [lateActivities] = await db.select({ total: count() }).from(activities).where(and(scopeFilter, lt(activities.dueOn, today), ne(activities.status, "done"), ne(activities.status, "cancelled")));
  const [openGoals] = await db.select({ total: count() }).from(goals).where(and(scope ? inArray(goals.departmentId, scope) : undefined, ne(goals.status, "done"), ne(goals.status, "cancelled")));
  const departmentsList = await db.select().from(departments).where(and(eq(departments.active, true), scope ? inArray(departments.id, scope) : undefined)).orderBy(departments.name).limit(8);
  const latestActivities = await db.select().from(activities).where(scopeFilter).orderBy(desc(activities.id)).limit(6);
  const metrics = [["Objetivos", objectiveCount, "pilar 1", Flag], ["Metas", goalCount, "desdobramento", Goal], ["Atividades", activityCount, "execução", CircleCheck], ["Indicadores", indicatorCount, "pilar 4", CircleDashed]] as const;
  return <>
    <div className="page-title-row"><div><p className="eyebrow">CICLO CONTÍNUO · OBJETIVO → PLANO → ROTINA → ACOMPANHAMENTO</p><h1 className="page-title">Visão geral</h1><p className="page-description">Olá, {user.name}. Acompanhe o que sua área registrou e escolha o próximo passo.</p></div><Link className="button-primary" href="/objetivos">Revisar objetivos <ArrowRight size={16} /></Link></div>
    <section className="metric-grid">{metrics.map(([label, value, note, Icon]) => <article className="metric-card" key={label}><div style={{ display: "flex", justifyContent: "space-between" }}><span className="metric-label">{label}</span><Icon size={18} color="#087749" /></div><div className="metric-value">{value}</div><div className="metric-note">{note} · dados registrados</div></article>)}</section>
    <section className="dashboard-grid"><article className="card card-pad"><div className="card-heading"><h2>Atividades recentes</h2><Link className="muted" href="/atividades">Abrir plano <ArrowRight size={14} style={{ verticalAlign: "-3px" }} /></Link></div>{latestActivities.length ? <div className="list-stack">{latestActivities.map((activity) => <div className="list-row" key={activity.id}><div><div className="row-title">{activity.title}</div><div className="row-subtitle">Prazo {activity.dueOn || "não definido"}</div></div><span className={`badge${activity.status === "late" || activity.status === "blocked" ? " badge-danger" : ""}`}>{activity.status.replaceAll("_", " ")}</span></div>)}</div> : <div className="empty-state"><strong>Nenhuma atividade cadastrada</strong><p>Quando as metas forem desdobradas, as atividades aparecerão neste painel.</p></div>}</article>
      <article className="card card-pad"><div className="card-heading"><h2>Pontos de atenção</h2><TriangleAlert size={17} color="#b67c09" /></div><div className="list-stack"><div className="list-row"><span className="row-title">Atividades fora do prazo</span><span className={`badge${Number(lateActivities?.total) ? " badge-danger" : " badge-neutral"}`}>{lateActivities?.total ?? 0}</span></div><div className="list-row"><span className="row-title">Metas ainda abertas</span><span className="badge badge-warn">{openGoals?.total ?? 0}</span></div><div className="list-row"><span className="row-title">Indicadores sem atualização</span><span className="badge badge-neutral">Consulte o acompanhamento</span></div></div><p className="row-subtitle" style={{ marginTop: 15 }}><Clock3 size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Sem registro não significa resultado zero.</p></article></section>
    <section className="card card-pad" style={{ marginTop: 16 }}><div className="card-heading"><h2>Departamentos</h2><Link className="muted" href="/admin">Configurar <ArrowRight size={14} style={{ verticalAlign: "-3px" }} /></Link></div>{departmentsList.length ? <div className="list-stack">{departmentsList.map((department) => <div className="list-row" key={department.id}><div><div className="row-title">{department.name}</div><div className="row-subtitle">{department.description || "Sem descrição cadastrada"}</div></div><Link className="button-secondary" href={`/objetivos?departmentId=${department.id}`}>Abrir área</Link></div>)}</div> : <div className="empty-state"><strong>Cadastre os departamentos da ACIM</strong><p>Não usamos nomes nem números fictícios. A administração pode iniciar a configuração.</p><Link href="/admin" className="button-primary" style={{ marginTop: 12 }}>Abrir administração</Link></div>}</section>
    <section className="hint" style={{ marginTop: 16 }}><b>Como ler este painel.</b> Objetivos dão direção; metas definem resultados com período e responsável; métodos são ações concretas. O progresso das atividades não substitui os resultados dos indicadores.</section>
  </>;
}
