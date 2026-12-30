import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/");
  const databaseReady = Boolean(process.env.DATABASE_URL?.trim());
  return <main className="login-screen">
    <section className="login-art"><div className="logo-light">ACIM · GESTÃO DA EXECUÇÃO</div><div><h1>Do objetivo à entrega, com clareza.</h1><p>Um ciclo de planejamento, rotina e acompanhamento construído com as equipes.</p></div><div className="logo-light">OS QUATRO PILARES DA EXECUÇÃO</div></section>
    <section className="login-form-side"><div><p className="eyebrow">ÁREA DE TRABALHO</p><h2>Acesse sua conta</h2>{databaseReady ? <><p className="muted">Entre com as credenciais fornecidas pela administração da ACIM.</p><LoginForm /></> : <div className="alert" role="status">O PostgreSQL ainda não está conectado. Configure <code>DATABASE_URL</code> com a URL do banco Neon e reinicie o servidor para habilitar o acesso.</div>}</div></section>
  </main>;
}
