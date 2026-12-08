import axios from 'axios';
import { errorMessage, httpBody, httpStatus } from '../lib/errors.js';
import type {
  AdoIteration,
  AdoList,
  AdoProject,
  AdoTeam,
  AdoTeamFieldValues,
  AdoWorkItem,
  AdoWorkItemRef,
  AdoWorkItemUpdate,
} from '../types/ado.js';
import { logger } from './logger.js';

const API_VERSION = '7.1';
const DETAILS_BATCH_SIZE = 200; // work items API limit per call

// ADO_BASE_URL points to the simulated Azure DevOps (mock-ado/) in development and tests.
const baseUrl = () => (process.env.ADO_BASE_URL || 'https://dev.azure.com').replace(/\/$/, '');

/** Quotes a literal for a WIQL query, escaping single quotes. */
export function wiqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Date in the format WIQL accepts with day precision (MM/dd/yyyy). */
export function wiqlDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${month}/${day}/${date.getFullYear()}`;
}

export function buildChangedItemsQuery(
  project: string,
  workItemTypes: string[],
  iterations: string[],
  since: Date | null,
): string {
  const where = [`[System.TeamProject] = ${wiqlLiteral(project)}`];
  // ADO rejects a time component in this comparison; the exact timestamp filter is
  // applied later, revision by revision, in the PollingService.
  if (since) where.push(`[System.ChangedDate] >= ${wiqlLiteral(wiqlDate(since))}`);
  if (workItemTypes.length > 0) {
    where.push(`[System.WorkItemType] IN (${workItemTypes.map(wiqlLiteral).join(',')})`);
  }
  if (iterations.length > 0) {
    where.push(`[System.IterationPath] IN (${iterations.map(wiqlLiteral).join(',')})`);
  }
  return (
    'SELECT [System.Id], [System.ChangedDate], [System.Title] FROM WorkItems ' +
    `WHERE ${where.join(' AND ')} ORDER BY [System.ChangedDate] DESC`
  );
}

export class AdoService {
  private headers(pat: string) {
    return { Authorization: `Basic ${Buffer.from(`:${pat}`).toString('base64')}` };
  }

  private async get<T>(url: string, pat: string, context: string): Promise<T> {
    try {
      const response = await axios.get<T>(url, { headers: this.headers(pat) });
      return response.data;
    } catch (error) {
      logger.log('ERROR', `Error fetching ${context}`, {
        error: errorMessage(error),
        status: httpStatus(error),
      });
      throw error;
    }
  }

  async validatePat(organization: string, pat: string): Promise<boolean> {
    try {
      await this.getProjects(organization, pat);
      return true;
    } catch {
      return false;
    }
  }

  async getProjects(organization: string, pat: string): Promise<AdoProject[]> {
    const url = `${baseUrl()}/${organization}/_apis/projects?api-version=${API_VERSION}`;
    const data = await this.get<AdoList<AdoProject>>(url, pat, 'projects');
    logger.log('INFO', `Fetched ${data.count} projects`);
    return data.value;
  }

  async getTeams(organization: string, projectId: string, pat: string): Promise<AdoTeam[]> {
    const url = `${baseUrl()}/${organization}/_apis/projects/${projectId}/teams?api-version=${API_VERSION}`;
    return (await this.get<AdoList<AdoTeam>>(url, pat, 'teams')).value;
  }

  async getIterations(organization: string, project: string, team: string, pat: string): Promise<AdoIteration[]> {
    const url = `${baseUrl()}/${organization}/${project}/${team}/_apis/work/teamsettings/iterations?api-version=${API_VERSION}`;
    return (await this.get<AdoList<AdoIteration>>(url, pat, 'iterations')).value;
  }

  /** Area paths of a team, or null when they cannot be read (not fatal for a sync). */
  async getTeamFieldValues(
    organization: string,
    project: string,
    team: string,
    pat: string,
  ): Promise<AdoTeamFieldValues | null> {
    const url = `${baseUrl()}/${organization}/${project}/${team}/_apis/work/teamsettings/teamfieldvalues?api-version=7.0`;
    try {
      return await this.get<AdoTeamFieldValues>(url, pat, 'team field values');
    } catch {
      return null;
    }
  }

  async getChangedWorkItems(
    organization: string,
    project: string,
    workItemTypes: string[],
    iterations: string[],
    since: Date | null,
    pat: string,
  ): Promise<AdoWorkItemRef[]> {
    const url = `${baseUrl()}/${organization}/${project}/_apis/wit/wiql?api-version=${API_VERSION}`;
    const query = buildChangedItemsQuery(project, workItemTypes, iterations, since);
    try {
      logger.log('REQUEST', 'WIQL query', { query });
      const response = await axios.post<{ workItems: AdoWorkItemRef[] }>(url, { query }, { headers: this.headers(pat) });
      const items = response.data.workItems;
      logger.log('INFO', `WIQL returned ${items.length} items`);
      return items;
    } catch (error) {
      logger.log('ERROR', 'Error running WIQL query', {
        error: errorMessage(error),
        status: httpStatus(error),
        response: httpBody(error),
        query,
      });
      throw error;
    }
  }

  async getWorkItemsDetails(organization: string, project: string, ids: number[], pat: string): Promise<AdoWorkItem[]> {
    const items: AdoWorkItem[] = [];
    for (let i = 0; i < ids.length; i += DETAILS_BATCH_SIZE) {
      const batch = ids.slice(i, i + DETAILS_BATCH_SIZE).join(',');
      const url = `${baseUrl()}/${organization}/${project}/_apis/wit/workitems?ids=${batch}&api-version=${API_VERSION}&$expand=all`;
      items.push(...(await this.get<AdoList<AdoWorkItem>>(url, pat, 'work item details')).value);
    }
    return items;
  }

  async getWorkItemUpdates(organization: string, id: number, pat: string): Promise<AdoWorkItemUpdate[]> {
    const url = `${baseUrl()}/${organization}/_apis/wit/workitems/${id}/updates?api-version=${API_VERSION}`;
    return (await this.get<AdoList<AdoWorkItemUpdate>>(url, pat, `updates of work item ${id}`)).value;
  }

  async getWorkItem(organization: string, id: number, pat: string): Promise<AdoWorkItem> {
    const url = `${baseUrl()}/${organization}/_apis/wit/workitems/${id}?api-version=${API_VERSION}&$expand=all`;
    return this.get<AdoWorkItem>(url, pat, `work item ${id}`);
  }
}

export const adoService = new AdoService();
