import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

type LegacyRow = Record<string, unknown>;
type ExportData = Record<string, LegacyRow[]>;
const source = process.argv[2];
if (!source) throw new Error("Informe o caminho do JSON exportado pelo script Python de migração.");
const payload = JSON.parse(await readFile(source, "utf8")) as ExportData;
const mapping: Record<string, keyof typeof schema> = {
  users: "users", departments: "departments", memberships: "memberships", cycles: "cycles", objectives: "objectives", goals: "goals", activities: "activities",
  indicators: "indicators", indicator_values: "indicatorValues", actions: "actions", processes: "processes", process_steps: "processSteps", process_versions: "processVersions",
  meetings: "meetings", daily_priorities: "dailyPriorities", feedback: "feedback", recognitions: "recognitions", dependencies: "dependencies", understandings: "understandings",
  recurring_tasks: "recurringTasks", weekly_reviews: "weeklyReviews", quarterly_reviews: "quarterlyReviews", audit_log: "auditLog",
};
const toCamel = (value: string) => value.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const boolFields = new Set(["active", "important", "urgent", "succeeded", "clarified"]);
const jsonFields = new Set(["smart", "snapshot"]);
const timestampFields = new Set(["createdAt", "updatedAt", "attemptedAt"]);
const db = getDb();
await db.transaction(async (tx) => {
  for (const [oldName, newName] of Object.entries(mapping)) {
    const rows = payload[oldName] ?? [];
    if (!rows.length) continue;
    // This importer only reads a private local export produced by the paired script.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = tx as any;
    const table = schema[newName] as never;
    for (const oldRow of rows) {
      const mapped: Record<string, unknown> = {};
      for (const [oldKey, original] of Object.entries(oldRow)) {
        const key = toCamel(oldKey);
        if (newName === "memberships" && key === "id") continue;
        let value = original;
        if (boolFields.has(key) && value !== null) value = Boolean(value);
        if (jsonFields.has(key) && typeof value === "string") value = JSON.parse(value);
        if (timestampFields.has(key) && typeof value === "string") value = new Date(`${value.replace(" ", "T")}Z`);
        mapped[key] = value;
      }
      if (newName === "goals") {
        const [objective] = await tx.select({ departmentId: schema.objectives.departmentId }).from(schema.objectives).where(sql`${schema.objectives.id} = ${mapped.objectiveId}`).limit(1);
        mapped.departmentId ??= objective?.departmentId;
      }
      if (newName === "activities") {
        const [goal] = await tx.select({ departmentId: schema.goals.departmentId }).from(schema.goals).where(sql`${schema.goals.id} = ${mapped.goalId}`).limit(1);
        mapped.departmentId ??= goal?.departmentId;
      }
      if (newName === "understandings") {
        const [objective] = await tx.select({ departmentId: schema.objectives.departmentId }).from(schema.objectives).where(sql`${schema.objectives.id} = ${mapped.objectiveId}`).limit(1);
        mapped.departmentId ??= objective?.departmentId;
      }
      await dynamicDb.insert(table).values(mapped).onConflictDoNothing();
    }
    if (rows.some((row) => row.id !== undefined)) {
      await tx.execute(sql`select setval(pg_get_serial_sequence(${oldName}, 'id'), greatest(coalesce((select max(id) from ${sql.identifier(oldName)}), 1), 1), true)`);
    }
    console.log(`Migrados ${rows.length} registro(s) de ${oldName}.`);
  }
});
console.log("Migração concluída. Revise contagens e vínculos antes de liberar o novo sistema.");
