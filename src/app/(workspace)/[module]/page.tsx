import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { WorkspaceClient } from "@/features/workspace/workspace-client";
import { modules } from "@/features/modules";
import { requireUser } from "@/server/authz";

type Props = { params: Promise<{ module: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { module } = await params;
  return { title: modules[module]?.title ?? "Módulo" };
}

export default async function ModulePage({ params }: Props) {
  const { module } = await params;
  if (!modules[module]) notFound();
  const user = await requireUser();
  if (modules[module].adminOnly && user.role !== "admin") notFound();
  if (module === "feedback" && !["admin", "people", "manager"].includes(user.role)) notFound();
  return <WorkspaceClient moduleKey={module} role={user.role} />;
}
