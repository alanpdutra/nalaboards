/** Subset of the Azure DevOps REST API payloads used by the app. */

export interface AdoList<T> {
  count: number;
  value: T[];
}

export interface AdoProject {
  id: string;
  name: string;
}

export interface AdoTeam {
  id: string;
  name: string;
  projectId?: string;
}

export interface AdoIteration {
  id: string;
  name: string;
  path: string;
  attributes?: { startDate?: string; finishDate?: string; timeFrame?: string };
}

export interface AdoTeamFieldValues {
  defaultValue?: string;
  values: { value: string; includeChildren: boolean }[];
}

export interface AdoWorkItemRef {
  id: number;
  url?: string;
}

export interface AdoIdentity {
  displayName?: string;
  uniqueName?: string;
  name?: string;
}

/** Field values are loosely typed by Azure DevOps: strings, numbers or identities. */
export type AdoFieldValue = string | number | boolean | AdoIdentity | null | undefined;

export interface AdoWorkItem {
  id: number;
  rev: number;
  fields: Record<string, AdoFieldValue>;
  url?: string;
}

export interface AdoFieldChange {
  oldValue?: AdoFieldValue;
  newValue?: AdoFieldValue;
}

export interface AdoWorkItemUpdate {
  id: number;
  rev: number;
  revisedBy?: AdoIdentity;
  revisedDate?: string;
  fields?: Record<string, AdoFieldChange>;
}
