/** Shapes returned by the NalaBoards API (/api). */

export interface MonitoringConfig {
  id: number;
  organization: string;
  hasPatToken: boolean;
  selectedProjects: string | null;
  selectedTeams: string | null;
  selectedIterations: string | null;
  monitoredFields: string | null;
  workItemTypes: string | null;
  pollingInterval: number;
  lastPoll: string | null;
}

export interface AdoProject {
  id: string;
  name: string;
}

export interface AdoTeam {
  id: string;
  name: string;
}

export interface ConfiguredTeam extends AdoTeam {
  projectName: string;
}

export interface AdoIteration {
  id: string;
  name: string;
  path: string;
  attributes?: { startDate?: string; finishDate?: string };
}

export interface WorkItem {
  id: number;
  adoId: number;
  project: string;
  team: string | null;
  iteration: string | null;
  workItemType: string;
  title: string;
  state: string | null;
  assignedTo: string | null;
}

export interface WorkItemChange {
  id: number;
  workItemId: number;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  changedBy: string;
  changedAt: string;
  workItem: WorkItem;
}

export interface Paginated<T> {
  data: T[];
  pagination: { total: number; page: number; limit: number; pages: number };
}

export interface Stats {
  totalChanges: number;
  uniqueWorkItems: number;
  changesByType: { name: string; value: number }[];
  changesByDay: { date: string; count: number }[];
  topContributors: { name: string; count: number }[];
}

export interface AdoIdentity {
  displayName?: string;
  uniqueName?: string;
  name?: string;
  imageUrl?: string;
}

export type AdoFieldValue = string | number | boolean | AdoIdentity | null | undefined;

export interface AdoWorkItem {
  id: number;
  rev: number;
  fields: Record<string, AdoFieldValue>;
  _links?: { html?: { href: string } };
}

export interface AdoWorkItemUpdate {
  id: number;
  rev: number;
  revisedBy?: AdoIdentity;
  revisedDate?: string;
  fields?: Record<string, { oldValue?: AdoFieldValue; newValue?: AdoFieldValue }>;
}

/** Parses the JSON lists stored in the config ("[\"a\",\"b\"]"). */
export function parseList(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
