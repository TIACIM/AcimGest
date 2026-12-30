import * as tables from "@/db/schema";
import type { ResourceName } from "@/server/validators";

export const resourceConfig: Record<ResourceName, { table: unknown; departmentField?: string; createRoles: string[]; updateRoles: string[]; deleteRoles: string[]; searchable: string[] }> = {
  departments: { table: tables.departments, createRoles: ["admin"], updateRoles: ["admin"], deleteRoles: ["admin"], searchable: ["name", "description"] },
  cycles: { table: tables.cycles, createRoles: ["admin"], updateRoles: ["admin"], deleteRoles: ["admin"], searchable: ["year", "status"] },
  objectives: { table: tables.objectives, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: [], searchable: ["title", "description", "status"] },
  goals: { table: tables.goals, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: [], searchable: ["title", "description", "status"] },
  activities: { table: tables.activities, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager", "staff"], deleteRoles: [], searchable: ["title", "description", "status"] },
  indicators: { table: tables.indicators, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["name", "definition"] },
  indicatorValues: { table: tables.indicatorValues, createRoles: ["admin", "people", "manager", "staff"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["period", "analysis"] },
  actions: { table: tables.actions, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["title", "context", "status"] },
  processes: { table: tables.processes, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: [], searchable: ["title", "status"] },
  meetings: { table: tables.meetings, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["title", "kind", "notes"] },
  dailyPriorities: { table: tables.dailyPriorities, createRoles: ["admin", "people", "manager", "staff"], updateRoles: ["admin", "people", "manager", "staff"], deleteRoles: ["admin"], searchable: ["day", "note", "status"] },
  feedback: { table: tables.feedback, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["situation", "behavior", "impact"] },
  recognitions: { table: tables.recognitions, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["contribution", "criteria"] },
  dependencies: { table: tables.dependencies, createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["description", "status"] },
  understandings: { table: tables.understandings, departmentField: "departmentId", createRoles: ["admin", "people", "manager", "staff"], updateRoles: ["admin", "people", "manager", "staff"], deleteRoles: ["admin"], searchable: ["understanding", "contribution"] },
  recurringTasks: { table: tables.recurringTasks, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["title", "frequency", "steps"] },
  weeklyReviews: { table: tables.weeklyReviews, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["week", "analysis", "nextSteps"] },
  quarterlyReviews: { table: tables.quarterlyReviews, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["heldOn", "results", "changes"] },
  institutionalEvents: { table: tables.institutionalEvents, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["title", "kind", "startsAt"] },
  agendaBlocks: { table: tables.agendaBlocks, departmentField: "departmentId", createRoles: ["admin", "people", "manager", "staff"], updateRoles: ["admin", "people", "manager", "staff"], deleteRoles: ["admin"], searchable: ["title", "kind", "startsAt"] },
  communicationAgreements: { table: tables.communicationAgreements, departmentField: "departmentId", createRoles: ["admin", "people", "manager"], updateRoles: ["admin", "people", "manager"], deleteRoles: ["admin"], searchable: ["channel", "guidance"] },
};
