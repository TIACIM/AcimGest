export const roles = ["admin", "people", "manager", "staff", "superintendent", "president"] as const;
export type Role = (typeof roles)[number];

export const roleLabels: Record<Role, string> = {
  admin: "Administrador/TI",
  people: "Gestão de Pessoas",
  manager: "Gestora",
  staff: "Colaborador",
  superintendent: "Superintendência",
  president: "Presidência",
};

export const globalRoles: Role[] = ["admin", "people", "superintendent", "president"];
export const planningRoles: Role[] = ["admin", "people", "manager"];

export function hasRole(role: string, allowed: readonly string[]) {
  return allowed.includes(role as Role);
}
