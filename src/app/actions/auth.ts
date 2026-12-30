"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";

export async function loginAction(_previous: { error?: string } | null, formData: FormData) {
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/",
    });
  } catch (cause) {
    if (cause instanceof AuthError) return { error: "E-mail ou senha inválidos. Se o acesso foi bloqueado, aguarde 15 minutos." };
    throw cause;
  }
  return { error: "Não foi possível entrar." };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
  redirect("/login");
}
