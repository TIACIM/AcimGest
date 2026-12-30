import {
  AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(),
  sessionVersion: integer("session_version").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("users_email_unique").on(t.email), check("users_role_check", sql`${t.role} in ('admin','people','manager','staff','superintendent','president')`)]);

export const departments = pgTable("departments", {
  id: serial("id").primaryKey(), name: text("name").notNull(), description: text("description").notNull().default(""),
  active: boolean("active").notNull().default(true), createdAt: createdAt(),
}, (t) => [uniqueIndex("departments_name_unique").on(t.name)]);

export const memberships = pgTable("memberships", {
  id: serial("id").primaryKey(), userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  departmentId: integer("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  title: text("title").notNull().default(""), createdAt: createdAt(),
}, (t) => [uniqueIndex("membership_user_department_unique").on(t.userId, t.departmentId)]);

export const cycles = pgTable("cycles", {
  id: serial("id").primaryKey(), year: integer("year").notNull(), status: text("status").notNull().default("open"), createdAt: createdAt(),
}, (t) => [uniqueIndex("cycles_year_unique").on(t.year)]);

export const objectives = pgTable("objectives", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id),
  cycleId: integer("cycle_id").notNull().references(() => cycles.id), title: text("title").notNull(), description: text("description").notNull().default(""),
  result: text("result").notNull().default(""), changeNeeded: text("change_needed").notNull().default(""), target: text("target").notNull().default(""),
  deadline: text("deadline").notNull().default(""), why: text("why").notNull().default(""), acimAlignment: text("acim_alignment").notNull().default(""),
  memberImpact: text("member_impact").notNull().default(""), ownerId: integer("owner_id").references(() => users.id), status: text("status").notNull().default("draft"),
  smart: jsonb("smart").$type<Record<string, boolean>>().notNull().default({}), createdAt: createdAt(), updatedAt: updatedAt(),
}, (t) => [index("objectives_department_cycle_idx").on(t.departmentId, t.cycleId)]);

export const goals = pgTable("goals", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id),
  objectiveId: integer("objective_id").notNull().references(() => objectives.id, { onDelete: "cascade" }), parentId: integer("parent_id").references((): AnyPgColumn => goals.id, { onDelete: "set null" }),
  title: text("title").notNull(), description: text("description").notNull().default(""), period: text("period").notNull(),
  expected: text("expected").notNull(), unit: text("unit").notNull().default(""), ownerId: integer("owner_id").notNull().references(() => users.id),
  startsOn: text("starts_on").notNull().default(""), dueOn: text("due_on").notNull(), completionCriteria: text("completion_criteria").notNull().default(""),
  status: text("status").notNull().default("planned"),
}, (t) => [index("goals_department_objective_idx").on(t.departmentId, t.objectiveId), index("goals_parent_idx").on(t.parentId)]);

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id),
  goalId: integer("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }), title: text("title").notNull(),
  description: text("description").notNull().default(""), ownerId: integer("owner_id").notNull().references(() => users.id),
  startsOn: text("starts_on").notNull().default(""), dueOn: text("due_on").notNull(), priority: text("priority").notNull().default("normal"),
  method: text("method").notNull().default(""), whereText: text("where_text").notNull().default(""), howMuch: text("how_much").notNull().default(""),
  resources: text("resources").notNull().default(""), completionCriteria: text("completion_criteria").notNull().default(""),
  status: text("status").notNull().default("not_started"), important: boolean("important").notNull().default(true), urgent: boolean("urgent").notNull().default(false),
  evidence: text("evidence").notNull().default(""), updatedAt: updatedAt(),
}, (t) => [index("activities_dept_due_idx").on(t.departmentId, t.dueOn, t.status), index("activities_owner_idx").on(t.ownerId)]);

export const indicators = pgTable("indicators", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id),
  objectiveId: integer("objective_id").references(() => objectives.id), goalId: integer("goal_id").references(() => goals.id), name: text("name").notNull(),
  definition: text("definition").notNull().default(""), method: text("method").notNull(), unit: text("unit").notNull(), periodicity: text("periodicity").notNull(),
  ownerId: integer("owner_id").references(() => users.id), source: text("source").notNull(), direction: text("direction").notNull(),
  active: boolean("active").notNull().default(true),
}, (t) => [index("indicators_department_idx").on(t.departmentId)]);

export const indicatorValues = pgTable("indicator_values", {
  id: serial("id").primaryKey(), indicatorId: integer("indicator_id").notNull().references(() => indicators.id, { onDelete: "cascade" }),
  period: text("period").notNull(), expected: text("expected").notNull().default(""), actual: text("actual").notNull().default(""),
  analysis: text("analysis").notNull().default(""), createdBy: integer("created_by").references(() => users.id), createdAt: createdAt(),
}, (t) => [uniqueIndex("indicator_period_unique").on(t.indicatorId, t.period)]);

export const actions = pgTable("actions", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), goalId: integer("goal_id").references(() => goals.id),
  title: text("title").notNull(), context: text("context").notNull().default(""), factors: text("factors").notNull().default(""),
  differentAction: text("different_action").notNull().default(""), ownerId: integer("owner_id").references(() => users.id), dueOn: text("due_on").notNull().default(""),
  resources: text("resources").notNull().default(""), status: text("status").notNull().default("open"), outcome: text("outcome").notNull().default(""),
});

export const processes = pgTable("processes", {
  id: serial("id").primaryKey(), pillar: integer("pillar").notNull(), departmentId: integer("department_id").references(() => departments.id),
  title: text("title").notNull(), status: text("status").notNull().default("draft"), createdBy: integer("created_by").notNull().references(() => users.id), updatedAt: updatedAt(),
});
export const processSteps = pgTable("process_steps", {
  id: serial("id").primaryKey(), processId: integer("process_id").notNull().references(() => processes.id, { onDelete: "cascade" }), position: integer("position").notNull(),
  what: text("what").notNull().default(""), owner: text("owner").notNull().default(""), whenText: text("when_text").notNull().default(""), tool: text("tool").notNull().default(""),
}, (t) => [uniqueIndex("process_step_position_unique").on(t.processId, t.position)]);
export const processVersions = pgTable("process_versions", {
  id: serial("id").primaryKey(), processId: integer("process_id").notNull().references(() => processes.id, { onDelete: "cascade" }), version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(), authorId: integer("author_id").notNull().references(() => users.id), reason: text("reason").notNull().default(""), createdAt: createdAt(),
}, (t) => [uniqueIndex("process_version_unique").on(t.processId, t.version)]);

export const meetings = pgTable("meetings", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), kind: text("kind").notNull(), heldOn: text("held_on").notNull(),
  title: text("title").notNull(), participants: text("participants").notNull().default(""), notes: text("notes").notNull().default(""), decisions: text("decisions").notNull().default(""),
  nextSteps: text("next_steps").notNull().default(""),
});
export const dailyPriorities = pgTable("daily_priorities", {
  id: serial("id").primaryKey(), userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), activityId: integer("activity_id").references(() => activities.id),
  day: text("day").notNull(), position: integer("position").notNull(), note: text("note").notNull().default(""), status: text("status").notNull().default("open"),
}, (t) => [uniqueIndex("daily_priority_user_day_position_unique").on(t.userId, t.day, t.position)]);
export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), authorId: integer("author_id").notNull().references(() => users.id),
  recipientId: integer("recipient_id").references(() => users.id), heldOn: text("held_on").notNull(), situation: text("situation").notNull(), behavior: text("behavior").notNull(),
  impact: text("impact").notNull(), agreement: text("agreement").notNull().default(""),
});
export const recognitions = pgTable("recognitions", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), recipientId: integer("recipient_id").references(() => users.id),
  createdBy: integer("created_by").notNull().references(() => users.id), createdAt: createdAt(), contribution: text("contribution").notNull(), criteria: text("criteria").notNull().default(""), kind: text("kind").notNull().default("recognition"), period: text("period").notNull().default(""),
});
export const dependencies = pgTable("dependencies", {
  id: serial("id").primaryKey(), requesterDepartmentId: integer("requester_department_id").notNull().references(() => departments.id),
  ownerDepartmentId: integer("owner_department_id").notNull().references(() => departments.id), requesterId: integer("requester_id").references(() => users.id),
  ownerId: integer("owner_id").references(() => users.id), description: text("description").notNull(), dueOn: text("due_on").notNull().default(""),
  status: text("status").notNull().default("pending"), confirmedAt: text("confirmed_at").notNull().default(""),
}, (t) => [index("dependencies_requester_dept_idx").on(t.requesterDepartmentId), index("dependencies_owner_dept_idx").on(t.ownerDepartmentId)]);
export const understandings = pgTable("understandings", {
  id: serial("id").primaryKey(), objectiveId: integer("objective_id").notNull().references(() => objectives.id, { onDelete: "cascade" }),
  departmentId: integer("department_id").notNull().references(() => departments.id),
  userId: integer("user_id").notNull().references(() => users.id), understanding: text("understanding").notNull(), contribution: text("contribution").notNull(),
  createdAt: createdAt(), clarified: boolean("clarified").notNull().default(false),
});
export const recurringTasks = pgTable("recurring_tasks", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), title: text("title").notNull(), frequency: text("frequency").notNull(),
  ownerId: integer("owner_id").notNull().references(() => users.id), substituteId: integer("substitute_id").references(() => users.id), checklist: text("checklist").notNull().default(""),
  steps: text("steps").notNull().default(""), minutes: integer("minutes"), supportDocs: text("support_docs").notNull().default(""), active: boolean("active").notNull().default(true),
});
export const weeklyReviews = pgTable("weekly_reviews", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), week: text("week").notNull(),
  activitiesDone: text("activities_done").notNull().default(""), ongoing: text("ongoing").notNull().default(""), late: text("late").notNull().default(""),
  blocked: text("blocked").notNull().default(""), analysis: text("analysis").notNull().default(""), nextSteps: text("next_steps").notNull().default(""), authorId: integer("author_id").references(() => users.id),
});
export const quarterlyReviews = pgTable("quarterly_reviews", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), cycleId: integer("cycle_id").notNull().references(() => cycles.id),
  quarter: integer("quarter").notNull(), heldOn: text("held_on").notNull(), participants: text("participants").notNull().default(""), results: text("results").notNull().default(""),
  difficulties: text("difficulties").notNull().default(""), changes: text("changes").notNull().default(""), rationale: text("rationale").notNull().default(""), nextSteps: text("next_steps").notNull().default(""),
});
export const institutionalEvents = pgTable("institutional_events", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").references(() => departments.id), title: text("title").notNull(), kind: text("kind").notNull(),
  startsAt: text("starts_at").notNull(), endsAt: text("ends_at").notNull(), details: text("details").notNull().default(""), createdBy: integer("created_by").notNull().references(() => users.id),
});
export const agendaBlocks = pgTable("agenda_blocks", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), ownerId: integer("owner_id").references(() => users.id),
  activityId: integer("activity_id").references(() => activities.id), title: text("title").notNull(), kind: text("kind").notNull(), startsAt: text("starts_at").notNull(),
  endsAt: text("ends_at").notNull(), notes: text("notes").notNull().default(""), createdBy: integer("created_by").notNull().references(() => users.id),
});
export const communicationAgreements = pgTable("communication_agreements", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), channel: text("channel").notNull(),
  guidance: text("guidance").notNull(), focusStart: text("focus_start").notNull().default(""), focusEnd: text("focus_end").notNull().default(""), updatedBy: integer("updated_by").notNull().references(() => users.id),
});
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(), userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }), kind: text("kind").notNull(),
  title: text("title").notNull(), message: text("message").notNull().default(""), href: text("href").notNull().default(""), readAt: timestamp("read_at", { withTimezone: true }), createdAt: createdAt(),
}, (t) => [index("notifications_user_unread_idx").on(t.userId, t.readAt)]);
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(), userId: integer("user_id").references(() => users.id), action: text("action").notNull(), entity: text("entity").notNull(),
  entityId: integer("entity_id"), details: text("details").notNull().default(""), createdAt: createdAt(),
}, (t) => [index("audit_created_at_idx").on(t.createdAt)]);
export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(), keyHash: text("key_hash").notNull(), attemptedAt: createdAt(), succeeded: boolean("succeeded").notNull().default(false),
}, (t) => [index("login_attempts_key_date_idx").on(t.keyHash, t.attemptedAt)]);
export const fileAssets = pgTable("file_assets", {
  id: serial("id").primaryKey(), departmentId: integer("department_id").notNull().references(() => departments.id), ownerId: integer("owner_id").notNull().references(() => users.id),
  entity: text("entity").notNull(), entityId: integer("entity_id").notNull(), pathname: text("pathname").notNull(), contentType: text("content_type").notNull(),
  filename: text("filename").notNull(), size: integer("size").notNull(), createdAt: createdAt(),
});

export const schema = {
  users, departments, memberships, cycles, objectives, goals, activities, indicators, indicatorValues, actions, processes, processSteps,
  processVersions, meetings, dailyPriorities, feedback, recognitions, dependencies, understandings, recurringTasks, weeklyReviews,
  quarterlyReviews, institutionalEvents, agendaBlocks, communicationAgreements, notifications, auditLog, loginAttempts, fileAssets,
};
