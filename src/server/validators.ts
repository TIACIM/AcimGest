import { z } from "zod";
import { roles } from "@/server/roles";

const id = z.coerce.number().int().positive();
const maybeId = z.union([z.literal(""), z.coerce.number().int().positive()]).optional();
const text = (max = 5000) => z.string().trim().max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(""));

export const userCreateSchema = z.object({
  name: text(160).min(2), email: z.email().max(254), password: z.string().min(12).max(200), role: z.enum(roles),
  departmentIds: z.array(id).max(30).default([]),
});

export const resourceSchemas = {
  departments: z.object({ name: text(160).min(2), description: text(), active: z.boolean().default(true) }),
  cycles: z.object({ year: z.coerce.number().int().min(2000).max(2200), status: z.enum(["open", "closed", "archived"]).default("open") }),
  objectives: z.object({ departmentId: id, cycleId: id, title: text(240).min(3), description: text(), result: text(), changeNeeded: text(), target: text(1000), deadline: date, why: text(), acimAlignment: text(), memberImpact: text(), ownerId: maybeId, status: z.enum(["draft", "building", "validation", "approved", "active", "done", "paused", "archived"]).default("draft"), smart: z.record(z.string(), z.boolean()).default({}) }),
  goals: z.object({ departmentId: id, objectiveId: id, parentId: maybeId, title: text(240).min(3), description: text(), period: z.enum(["quarter", "month", "other"]), expected: text(1000).min(1), unit: text(80), ownerId: id, startsOn: date, dueOn: date, completionCriteria: text(), status: z.enum(["planned", "in_progress", "done", "paused", "cancelled"]).default("planned") }),
  activities: z.object({ departmentId: id, goalId: id, title: text(240).min(3), description: text(), ownerId: id, startsOn: date, dueOn: date, priority: z.enum(["low", "normal", "high"]).default("normal"), method: text(), whereText: text(), howMuch: text(), resources: text(), completionCriteria: text(), status: z.enum(["not_started", "in_progress", "done", "late", "blocked", "cancelled"]).default("not_started"), important: z.boolean().default(true), urgent: z.boolean().default(false), evidence: text() }),
  indicators: z.object({ departmentId: id, objectiveId: maybeId, goalId: maybeId, name: text(200).min(2), definition: text(), method: text().min(2), unit: text(80).min(1), periodicity: text(80).min(1), ownerId: maybeId, source: text(1000).min(1), direction: z.enum(["higher", "lower", "range"]), active: z.boolean().default(true) }),
  indicatorValues: z.object({ indicatorId: id, period: text(40).min(4), expected: text(200), actual: text(200), analysis: text() }),
  actions: z.object({ departmentId: id, goalId: maybeId, title: text(240).min(3), context: text(), factors: text(), differentAction: text().min(2), ownerId: maybeId, dueOn: date, resources: text(), status: z.enum(["open", "in_progress", "done", "cancelled"]).default("open"), outcome: text() }),
  processes: z.object({ pillar: z.coerce.number().int().min(1).max(4), departmentId: maybeId, title: text(240).min(3), status: z.enum(["draft", "review", "approved", "published", "archived"]).default("draft") }),
  meetings: z.object({ departmentId: id, kind: text(80).min(2), heldOn: date, title: text(240).min(2), participants: text(), notes: text(), decisions: text(), nextSteps: text() }),
  dailyPriorities: z.object({ activityId: maybeId, day: date, position: z.coerce.number().int().min(1).max(3), note: text(500), status: z.enum(["open", "done", "pending"]).default("open") }),
  feedback: z.object({ departmentId: id, recipientId: maybeId, heldOn: date, situation: text().min(2), behavior: text().min(2), impact: text().min(2), agreement: text() }),
  recognitions: z.object({ departmentId: id, recipientId: maybeId, contribution: text().min(2), criteria: text(), kind: z.enum(["recognition", "employee_of_month"]).default("recognition"), period: text(7) }),
  dependencies: z.object({ requesterDepartmentId: id, ownerDepartmentId: id, requesterId: maybeId, ownerId: maybeId, description: text().min(2), dueOn: date, status: z.enum(["pending", "confirmed", "late", "done"]).default("pending") }),
  understandings: z.object({ objectiveId: id, understanding: text().min(2), contribution: text().min(2) }),
  recurringTasks: z.object({ departmentId: id, title: text(240).min(2), frequency: text(100).min(1), ownerId: id, substituteId: maybeId, checklist: text(), steps: text(), minutes: z.coerce.number().int().nonnegative().optional(), supportDocs: text(), active: z.boolean().default(true) }),
  weeklyReviews: z.object({ departmentId: id, week: text(12).min(6), activitiesDone: text(), ongoing: text(), late: text(), blocked: text(), analysis: text(), nextSteps: text() }),
  quarterlyReviews: z.object({ departmentId: id, cycleId: id, quarter: z.coerce.number().int().min(1).max(4), heldOn: date, participants: text(), results: text(), difficulties: text(), changes: text(), rationale: text(), nextSteps: text() }),
  institutionalEvents: z.object({ departmentId: maybeId, title: text(240).min(2), kind: text(80).min(2), startsAt: text(60).min(8), endsAt: text(60).min(8), details: text() }),
  agendaBlocks: z.object({ departmentId: id, ownerId: maybeId, activityId: maybeId, title: text(240).min(2), kind: z.enum(["activity", "meeting", "operation", "focus", "contingency"]), startsAt: text(60).min(8), endsAt: text(60).min(8), notes: text() }),
  communicationAgreements: z.object({ departmentId: id, channel: text(100).min(2), guidance: text().min(2), focusStart: text(10), focusEnd: text(10) }),
} as const;

export type ResourceName = keyof typeof resourceSchemas;
export const resourceNames = Object.keys(resourceSchemas) as ResourceName[];
export function isResourceName(value: string): value is ResourceName {
  return resourceNames.includes(value as ResourceName);
}
