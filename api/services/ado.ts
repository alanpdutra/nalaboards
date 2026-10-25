import axios from 'axios';
import { format } from 'date-fns';
import { logger } from './logger.js';

const ADO_API_VERSION = '7.1';

// Override with ADO_BASE_URL to point at the local mock (see mock-ado/)
const adoBaseUrl = () => (process.env.ADO_BASE_URL || 'https://dev.azure.com').replace(/\/$/, '');

export class AdoService {
  private getAuthHeader(pat: string) {
    return `Basic ${Buffer.from(`:${pat}`).toString('base64')}`;
  }

  async validatePat(organization: string, pat: string) {
    try {
        await this.getProjects(organization, pat);
        return true;
    } catch (e) {
        return false;
    }
  }

  async getProjects(organization: string, pat: string) {
    const url = `${adoBaseUrl()}/${organization}/_apis/projects?api-version=${ADO_API_VERSION}`;
    try {
        logger.log('REQUEST', `Fetching projects from ${url}`);
        const response = await axios.get(url, {
            headers: { Authorization: this.getAuthHeader(pat) }
        });
        logger.log('INFO', `Fetched ${response.data.count} projects`, { count: response.data.count });
        return response.data.value;
    } catch (e: any) {
        logger.log('ERROR', `Error fetching projects`, { error: e.message, response: e.response?.data });
        throw e;
    }
  }

  async getTeams(organization: string, projectId: string, pat: string) {
    const url = `${adoBaseUrl()}/${organization}/_apis/projects/${projectId}/teams?api-version=${ADO_API_VERSION}`;
    try {
        const response = await axios.get(url, {
            headers: { Authorization: this.getAuthHeader(pat) }
        });
        return response.data.value;
    } catch (e: any) {
        logger.log('ERROR', `Error fetching teams`, { error: e.message });
        throw e;
    }
  }

  async getIterations(organization: string, project: string, team: string, pat: string) {
    const url = `${adoBaseUrl()}/${organization}/${project}/${team}/_apis/work/teamsettings/iterations?api-version=${ADO_API_VERSION}`;
    try {
        const response = await axios.get(url, {
            headers: { Authorization: this.getAuthHeader(pat) }
        });
        return response.data.value;
    } catch (e: any) {
        logger.log('ERROR', `Error fetching iterations`, { error: e.message });
        throw e;
    }
  }

  async getTeamFieldValues(organization: string, project: string, team: string, pat: string) {
    const url = `${adoBaseUrl()}/${organization}/${project}/${team}/_apis/work/teamsettings/teamfieldvalues?api-version=7.0`;
    try {
        const response = await axios.get(url, {
            headers: { Authorization: this.getAuthHeader(pat) }
        });
        return response.data;
    } catch (e: any) {
        logger.log('ERROR', `Error fetching team field values`, { error: e.message });
        return null;
    }
  }
  
  async getChangedWorkItems(organization: string, project: string, workItemTypes: string[], iterations: string[], since: Date | null, pat: string) {
    const url = `${adoBaseUrl()}/${organization}/${project}/_apis/wit/wiql?api-version=${ADO_API_VERSION}`;
    
    // ADO Error: "You cannot supply a time with the date when running a query using date precision."
    // This happens because [System.ChangedDate] is treated as a Date in some contexts or locales.
    // To avoid this, we use the date part only (yyyy-MM-dd).
    // The PollingService will filter the specific updates based on the exact timestamp.
    
    // Use UTC date string to avoid timezone issues (yyyy-MM-dd)
    // ADO uses @today or explicit date literals.
    // If we just want changed items, maybe filtering by date is tricky if timezones are involved.
    // Use date-fns format
     // const dateStr = format(since, 'MM/dd/yyyy');
     let whereClause = `[System.TeamProject] = '${project}'`;

     if (since) {
        const year = since.getFullYear();
        const month = String(since.getMonth() + 1).padStart(2, '0');
        const day = String(since.getDate()).padStart(2, '0');
        const dateStr = `${month}/${day}/${year}`;
        
        console.log("DATE DEBUG V5:", { since, dateStr });
        whereClause += ` AND [System.ChangedDate] >= '${dateStr}'`;
     }
    
    if (workItemTypes && workItemTypes.length > 0) {
        const typesStr = workItemTypes.map(t => `'${t}'`).join(',');
        whereClause += ` AND [System.WorkItemType] IN (${typesStr})`;
    }

    if (iterations && iterations.length > 0) {
        const iterationsStr = iterations.map(i => `'${i}'`).join(',');
        whereClause += ` AND [System.IterationPath] IN (${iterationsStr})`;
    }

    const query = {
        query: `SELECT [System.Id], [System.ChangedDate], [System.Title] FROM WorkItems WHERE ${whereClause} ORDER BY [System.ChangedDate] DESC`
    };

    try {
        logger.log('REQUEST', `WIQL Query to ${url}`, { query: query.query });
        const response = await axios.post(url, query, {
            headers: { Authorization: this.getAuthHeader(pat) }
        });
        const items = response.data.workItems;
        logger.log('INFO', `WIQL returned ${items.length} items`, { count: items.length, sampleIds: items.slice(0, 5).map((i:any) => i.id) });
        return items;
    } catch (e: any) {
        logger.log('ERROR', 'Error fetching changed items', { 
            error: e.message, 
            response: e.response?.data, 
            query: query.query,
            status: e.response?.status
        });
        throw e;
    }
  }

  async getWorkItemsDetails(organization: string, project: string, ids: number[], pat: string) {
      if (ids.length === 0) return [];
      
      const batchSize = 200;
      let allItems: any[] = [];
      
      logger.log('INFO', `Fetching details for ${ids.length} items`);

      try {
          for (let i = 0; i < ids.length; i += batchSize) {
              const chunk = ids.slice(i, i + batchSize);
              const idsStr = chunk.join(',');
              const url = `${adoBaseUrl()}/${organization}/${project}/_apis/wit/workitems?ids=${idsStr}&api-version=${ADO_API_VERSION}&$expand=all`;
              
              const response = await axios.get(url, {
                  headers: { Authorization: this.getAuthHeader(pat) }
              });
              allItems = allItems.concat(response.data.value);
          }
          logger.log('INFO', `Fetched details for ${allItems.length} items`);
          return allItems;
      } catch (e: any) {
          logger.log('ERROR', 'Error fetching item details', { error: e.message });
          throw e;
      }
  }
  
  async getWorkItemUpdates(organization: string, id: number, pat: string) {
      const url = `${adoBaseUrl()}/${organization}/_apis/wit/workitems/${id}/updates?api-version=${ADO_API_VERSION}`;
      try {
          const response = await axios.get(url, {
              headers: { Authorization: this.getAuthHeader(pat) }
          });
          return response.data.value;
      } catch (e: any) {
          logger.log('ERROR', `Error fetching updates for item ${id}`, { error: e.message });
          throw e;
      }
  }
  async getWorkItem(organization: string, id: number, pat: string) {
      const url = `${adoBaseUrl()}/${organization}/_apis/wit/workitems/${id}?api-version=${ADO_API_VERSION}&$expand=all`;
      try {
          const response = await axios.get(url, {
              headers: { Authorization: this.getAuthHeader(pat) }
          });
          return response.data;
      } catch (e: any) {
          logger.log('ERROR', `Error fetching work item ${id}`, { error: e.message });
          throw e;
      }
  }
}

export const adoService = new AdoService();
