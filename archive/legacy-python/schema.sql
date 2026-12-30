PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','people','manager','staff','superintendent','president')),
 active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 csrf TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS departments (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS memberships (
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
 PRIMARY KEY(user_id, department_id)
);
CREATE TABLE IF NOT EXISTS cycles (
 id INTEGER PRIMARY KEY, year INTEGER NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS objectives (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), cycle_id INTEGER NOT NULL REFERENCES cycles(id),
 title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', result TEXT NOT NULL DEFAULT '', change_needed TEXT NOT NULL DEFAULT '',
 target TEXT NOT NULL DEFAULT '', deadline TEXT NOT NULL DEFAULT '', why TEXT NOT NULL DEFAULT '', acim_alignment TEXT NOT NULL DEFAULT '',
 member_impact TEXT NOT NULL DEFAULT '', owner_id INTEGER REFERENCES users(id), status TEXT NOT NULL DEFAULT 'draft',
 smart TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS goals (
 id INTEGER PRIMARY KEY, objective_id INTEGER NOT NULL REFERENCES objectives(id) ON DELETE CASCADE,
 parent_id INTEGER REFERENCES goals(id), title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', period TEXT NOT NULL DEFAULT 'quarter',
 expected TEXT NOT NULL DEFAULT '', unit TEXT NOT NULL DEFAULT '', owner_id INTEGER REFERENCES users(id), starts_on TEXT NOT NULL DEFAULT '',
 due_on TEXT NOT NULL DEFAULT '', completion_criteria TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'planned'
);
CREATE TABLE IF NOT EXISTS activities (
 id INTEGER PRIMARY KEY, goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE, title TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '', owner_id INTEGER NOT NULL REFERENCES users(id), starts_on TEXT NOT NULL DEFAULT '', due_on TEXT NOT NULL DEFAULT '',
 priority TEXT NOT NULL DEFAULT 'normal', method TEXT NOT NULL DEFAULT '', resources TEXT NOT NULL DEFAULT '', completion_criteria TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'not_started', important INTEGER NOT NULL DEFAULT 1, urgent INTEGER NOT NULL DEFAULT 0,
 evidence TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS indicators (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), objective_id INTEGER REFERENCES objectives(id), goal_id INTEGER REFERENCES goals(id),
 name TEXT NOT NULL, definition TEXT NOT NULL DEFAULT '', method TEXT NOT NULL DEFAULT '', unit TEXT NOT NULL DEFAULT '', periodicity TEXT NOT NULL DEFAULT 'monthly',
 owner_id INTEGER REFERENCES users(id), source TEXT NOT NULL DEFAULT '', direction TEXT NOT NULL DEFAULT 'higher', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS indicator_values (
 id INTEGER PRIMARY KEY, indicator_id INTEGER NOT NULL REFERENCES indicators(id) ON DELETE CASCADE, period TEXT NOT NULL,
 expected TEXT NOT NULL DEFAULT '', actual TEXT NOT NULL DEFAULT '', analysis TEXT NOT NULL DEFAULT '', created_by INTEGER REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(indicator_id, period)
);
CREATE TABLE IF NOT EXISTS actions (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), goal_id INTEGER REFERENCES goals(id), title TEXT NOT NULL,
 context TEXT NOT NULL DEFAULT '', factors TEXT NOT NULL DEFAULT '', different_action TEXT NOT NULL DEFAULT '', owner_id INTEGER REFERENCES users(id),
 due_on TEXT NOT NULL DEFAULT '', resources TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', outcome TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS processes (
 id INTEGER PRIMARY KEY, pillar INTEGER NOT NULL CHECK(pillar BETWEEN 1 AND 4), department_id INTEGER REFERENCES departments(id),
 title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created_by INTEGER NOT NULL REFERENCES users(id), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS process_steps (
 id INTEGER PRIMARY KEY, process_id INTEGER NOT NULL REFERENCES processes(id) ON DELETE CASCADE, position INTEGER NOT NULL,
 what TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT '', when_text TEXT NOT NULL DEFAULT '', tool TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS process_versions (
 id INTEGER PRIMARY KEY, process_id INTEGER NOT NULL REFERENCES processes(id) ON DELETE CASCADE, version INTEGER NOT NULL,
 snapshot TEXT NOT NULL, author_id INTEGER NOT NULL REFERENCES users(id), reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS meetings (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), kind TEXT NOT NULL, held_on TEXT NOT NULL,
 title TEXT NOT NULL, participants TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', decisions TEXT NOT NULL DEFAULT '', next_steps TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS daily_priorities (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), activity_id INTEGER REFERENCES activities(id), day TEXT NOT NULL,
 position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 3), note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', UNIQUE(user_id, day, position)
);
CREATE TABLE IF NOT EXISTS feedback (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), author_id INTEGER NOT NULL REFERENCES users(id), recipient_id INTEGER REFERENCES users(id),
 held_on TEXT NOT NULL, situation TEXT NOT NULL, behavior TEXT NOT NULL, impact TEXT NOT NULL, agreement TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS recognitions (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), recipient_id INTEGER REFERENCES users(id), created_by INTEGER NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, contribution TEXT NOT NULL, criteria TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS dependencies (
 id INTEGER PRIMARY KEY, requester_department_id INTEGER NOT NULL REFERENCES departments(id), owner_department_id INTEGER NOT NULL REFERENCES departments(id),
 requester_id INTEGER REFERENCES users(id), owner_id INTEGER REFERENCES users(id), description TEXT NOT NULL, due_on TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending', confirmed_at TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS understandings (
 id INTEGER PRIMARY KEY, objective_id INTEGER NOT NULL REFERENCES objectives(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id),
 understanding TEXT NOT NULL, contribution TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, clarified INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recurring_tasks (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), title TEXT NOT NULL, frequency TEXT NOT NULL,
 owner_id INTEGER NOT NULL REFERENCES users(id), substitute_id INTEGER REFERENCES users(id), checklist TEXT NOT NULL DEFAULT '', steps TEXT NOT NULL DEFAULT '',
 minutes INTEGER, support_docs TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS weekly_reviews (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), week TEXT NOT NULL, activities_done TEXT NOT NULL DEFAULT '',
 ongoing TEXT NOT NULL DEFAULT '', late TEXT NOT NULL DEFAULT '', blocked TEXT NOT NULL DEFAULT '', analysis TEXT NOT NULL DEFAULT '', next_steps TEXT NOT NULL DEFAULT '', author_id INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS quarterly_reviews (
 id INTEGER PRIMARY KEY, department_id INTEGER NOT NULL REFERENCES departments(id), cycle_id INTEGER NOT NULL REFERENCES cycles(id), quarter INTEGER NOT NULL,
 held_on TEXT NOT NULL, participants TEXT NOT NULL DEFAULT '', results TEXT NOT NULL DEFAULT '', difficulties TEXT NOT NULL DEFAULT '', changes TEXT NOT NULL DEFAULT '', rationale TEXT NOT NULL DEFAULT '', next_steps TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS audit_log (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, details TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_obj_dept_cycle ON objectives(department_id, cycle_id);
CREATE INDEX IF NOT EXISTS idx_activity_due ON activities(due_on, status);
CREATE INDEX IF NOT EXISTS idx_indicator_period ON indicator_values(indicator_id, period);
