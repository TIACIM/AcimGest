import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/authz";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser();
  return <AppShell user={user}>{children}</AppShell>;
}
