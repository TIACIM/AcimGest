import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../src/server/password.ts";
import { hasRole, planningRoles, roles } from "../src/server/roles.ts";
import { resourceConfig } from "../src/server/resource-config.ts";
import { resourceSchemas } from "../src/server/validators.ts";

test("senha PBKDF2 é verificável, salted e não aceita credencial incorreta", () => {
  const first = hashPassword("senha-institucional-forte-2027");
  const second = hashPassword("senha-institucional-forte-2027");
  assert.notEqual(first, second);
  assert.equal(verifyPassword("senha-institucional-forte-2027", first), true);
  assert.equal(verifyPassword("senha-errada", first), false);
  assert.equal(verifyPassword("x", "inválido"), false);
});

test("perfis são fechados e funções de planejamento não incluem consulta executiva", () => {
  assert.deepEqual(roles, ["admin", "people", "manager", "staff", "superintendent", "president"]);
  assert.equal(hasRole("manager", planningRoles), true);
  assert.equal(hasRole("staff", planningRoles), false);
  assert.equal(hasRole("unknown", roles), false);
  assert.equal(hasRole("staff", resourceConfig.feedback.createRoles), false);
  assert.equal(hasRole("manager", resourceConfig.feedback.createRoles), true);
  assert.deepEqual(resourceConfig.objectives.deleteRoles, []);
});

test("validação exige relações e não aceita unidade de indicador ausente", () => {
  assert.equal(resourceSchemas.activities.safeParse({ title: "Entrega", goalId: 1, ownerId: 2, dueOn: "2027-02-01" }).success, false);
  assert.equal(resourceSchemas.indicators.safeParse({ departmentId: 1, name: "Prazo", definition: "", method: "Sistema", unit: "dias", periodicity: "mensal", source: "CRM", direction: "lower" }).success, true);
  assert.equal(resourceSchemas.indicators.safeParse({ departmentId: 1, name: "Prazo", definition: "", method: "Sistema", unit: "", periodicity: "mensal", source: "CRM", direction: "lower" }).success, false);
});
