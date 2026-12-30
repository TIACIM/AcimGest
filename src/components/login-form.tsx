"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return <form action={action}>
    {state?.error && <p className="alert" role="alert">{state.error}</p>}
    <div className="form-field"><label htmlFor="email">E-mail</label><input className="input" id="email" name="email" type="email" autoComplete="username" required /></div>
    <div className="form-field"><label htmlFor="password">Senha</label><input className="input" id="password" name="password" type="password" autoComplete="current-password" required /></div>
    <button className="button-primary" type="submit" disabled={pending}>{pending ? "Entrando…" : "Entrar no sistema"}</button>
    <p className="muted" style={{ fontSize: 12 }}>Se precisar redefinir o acesso, solicite ao Administrador/TI da ACIM.</p>
  </form>;
}
