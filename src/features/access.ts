const planners = ["admin", "people", "manager"];

export const resourceAccess: Record<string, { create: string[]; update: string[]; delete: string[] }> = {
  departments: { create: ["admin"], update: ["admin"], delete: ["admin"] },
  cycles: { create: ["admin"], update: ["admin"], delete: ["admin"] },
  objectives: { create: planners, update: planners, delete: [] },
  goals: { create: planners, update: planners, delete: [] },
  activities: { create: planners, update: [...planners, "staff"], delete: [] },
  indicators: { create: planners, update: planners, delete: ["admin"] },
  indicatorValues: { create: [...planners, "staff"], update: planners, delete: ["admin"] },
  actions: { create: planners, update: planners, delete: ["admin"] },
  processes: { create: planners, update: planners, delete: [] },
  meetings: { create: planners, update: planners, delete: ["admin"] },
  dailyPriorities: { create: [...planners, "staff"], update: [...planners, "staff"], delete: ["admin"] },
  feedback: { create: planners, update: planners, delete: ["admin"] },
  recognitions: { create: planners, update: planners, delete: ["admin"] },
  dependencies: { create: planners, update: planners, delete: ["admin"] },
  understandings: { create: [...planners, "staff"], update: [...planners, "staff"], delete: ["admin"] },
  recurringTasks: { create: planners, update: planners, delete: ["admin"] },
  weeklyReviews: { create: planners, update: planners, delete: ["admin"] },
  quarterlyReviews: { create: planners, update: planners, delete: ["admin"] },
  institutionalEvents: { create: planners, update: planners, delete: ["admin"] },
  agendaBlocks: { create: [...planners, "staff"], update: [...planners, "staff"], delete: ["admin"] },
  communicationAgreements: { create: planners, update: planners, delete: ["admin"] },
};

export function canResourceAction(resource: string, role: string, action: "create" | "update" | "delete") {
  return resourceAccess[resource]?.[action].includes(role) ?? false;
}
