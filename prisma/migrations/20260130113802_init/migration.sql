-- CreateTable
CREATE TABLE "work_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ado_id" INTEGER NOT NULL,
    "project" TEXT NOT NULL,
    "team" TEXT,
    "iteration" TEXT,
    "work_item_type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "state" TEXT,
    "assigned_to" TEXT,
    "remaining_work" REAL,
    "effort" REAL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "work_item_changes" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "work_item_id" INTEGER NOT NULL,
    "field_name" TEXT NOT NULL,
    "old_value" TEXT,
    "new_value" TEXT,
    "changed_by" TEXT NOT NULL,
    "changed_at" DATETIME NOT NULL,
    "change_type" TEXT NOT NULL,
    CONSTRAINT "work_item_changes_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "monitoring_config" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "organization" TEXT NOT NULL,
    "pat_token" TEXT NOT NULL,
    "selected_projects" TEXT,
    "selected_teams" TEXT,
    "selected_iterations" TEXT,
    "monitored_fields" TEXT,
    "work_item_types" TEXT,
    "polling_interval" INTEGER NOT NULL DEFAULT 300,
    "last_poll" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "work_items_ado_id_key" ON "work_items"("ado_id");

-- CreateIndex
CREATE INDEX "work_items_project_idx" ON "work_items"("project");

-- CreateIndex
CREATE INDEX "work_items_team_idx" ON "work_items"("team");

-- CreateIndex
CREATE INDEX "work_items_iteration_idx" ON "work_items"("iteration");

-- CreateIndex
CREATE INDEX "work_items_updated_at_idx" ON "work_items"("updated_at");

-- CreateIndex
CREATE INDEX "work_item_changes_work_item_id_idx" ON "work_item_changes"("work_item_id");

-- CreateIndex
CREATE INDEX "work_item_changes_field_name_idx" ON "work_item_changes"("field_name");

-- CreateIndex
CREATE INDEX "work_item_changes_changed_at_idx" ON "work_item_changes"("changed_at");

-- CreateIndex
CREATE INDEX "work_item_changes_changed_by_idx" ON "work_item_changes"("changed_by");
