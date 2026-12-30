"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ArrowDownUp, Bell, BookOpenCheck, CalendarDays, ChartNoAxesCombined, CheckSquare, ClipboardList, FileBarChart2, Flag, Gauge, Goal, LogOut, MessageCircle, Network, Settings2, Sparkles } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { roleLabels } from "@/server/roles";

const groups = [
  { title: "Execução", links: [
    ["Visão geral", "/", Gauge], ["Objetivos", "/objetivos", Goal], ["Metas", "/metas", Flag], ["Atividades", "/atividades", Activity],
  ] },
  { title: "Ritmo da equipe", links: [
    ["Rotina diária", "/rotina", CalendarDays], ["Agenda semanal", "/agenda", CalendarDays], ["Calendário ACIM", "/calendario", CalendarDays], ["Dependências", "/dependencias", ArrowDownUp], ["Reuniões", "/reunioes", MessageCircle], ["Tarefas recorrentes", "/tarefas-recorrentes", CheckSquare], ["Combinados de comunicação", "/combinados", MessageCircle],
  ] },
  { title: "Acompanhamento", links: [
    ["Indicadores", "/indicadores", ChartNoAxesCombined], ["Planos de ação", "/acoes", ClipboardList], ["Processos", "/processos", BookOpenCheck], ["Mapa semanal", "/mapa-semanal", Network], ["Relatório executivo", "/relatorios", FileBarChart2],
  ] },
  { title: "Pessoas e gestão", links: [
    ["Reconhecimentos", "/reconhecimentos", Sparkles], ["Feedback S-C-I", "/feedback", MessageCircle], ["Notificações", "/notificacoes", Bell], ["Minha conta", "/conta", Settings2], ["Administração", "/admin", Settings2],
  ] },
];

type Props = { user: { name: string; email: string; role: string } };
export function AppShell({ user, children }: React.PropsWithChildren<Props>) {
  const path = usePathname();
  const links = groups.map((group) => ({ ...group, links: group.links.filter(([label]) => label !== "Administração" || ["admin"].includes(user.role)).filter(([label]) => label !== "Feedback S-C-I" || ["admin", "people", "manager"].includes(user.role)) }));
  return <div className="app-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark">A</span><span className="brand-copy">ACIM <small>4 PILARES DA EXECUÇÃO</small></span></Link>
      <div className="nav-scroll">{links.map((group) => <div className="nav-group" key={group.title}><div className="nav-title">{group.title}</div>{group.links.map(([label, href, Icon]) => {
        const I = Icon as typeof Gauge; const active = path === href || (href !== "/" && path.startsWith(`${href}/`));
        return <Link className={`nav-link${active ? " active" : ""}`} href={href as string} key={href as string}><I size={16} strokeWidth={1.8} /><span>{label as string}</span></Link>;
      })}</div>)}</div>
      <div className="sidebar-foot"><div className="account-line" title={user.email}><b>{user.name}</b> · {roleLabels[user.role as keyof typeof roleLabels] ?? user.role}</div><form action={logoutAction}><button className="logout" type="submit"><LogOut size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />Sair</button></form></div>
    </aside>
    <div className="main-area"><header className="topbar"><span className="topbar-label">Gestão da execução</span><span className="topbar-date">{new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" }).format(new Date())}</span></header><main className="content">{children}</main></div>
  </div>;
}
