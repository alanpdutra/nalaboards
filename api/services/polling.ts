import type { MonitoringConfig } from '@prisma/client';
import { isAfter, parseISO } from 'date-fns';
import { errorMessage, httpStatus } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { AdoFieldValue, AdoWorkItem, AdoWorkItemUpdate } from '../types/ado.js';
import { adoService } from './ado.js';
import { logger } from './logger.js';

const DEFAULT_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

/** Area path -> team id. */
export type TeamAreaPaths = Map<string, string>;

export interface SyncScope {
  project: string;
  types: string[];
  iterations: string[];
  monitoredFields: string[];
  since: Date;
  teamAreaPaths: TeamAreaPaths;
}

export function parseList(json: string | null): string[] {
  if (!json) return [];
  const parsed: unknown = JSON.parse(json);
  return Array.isArray(parsed) ? parsed.map(String) : [];
}

/** Text stored for a field value. 0 and false are real values (e.g. Remaining Work 1 -> 0). */
export function formatValue(value: AdoFieldValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return value.displayName || value.name || JSON.stringify(value);
  return String(value);
}

/** Team owning an area path: exact match first, then the most specific parent path. */
export function resolveTeam(areaPath: string, teamAreaPaths: TeamAreaPaths): string | null {
  const exact = teamAreaPaths.get(areaPath);
  if (exact) return exact;
  const parents = [...teamAreaPaths.keys()].sort((a, b) => b.length - a.length);
  const parent = parents.find(path => areaPath.startsWith(`${path}\\`));
  return parent ? (teamAreaPaths.get(parent) ?? null) : null;
}

function asText(value: AdoFieldValue): string | null {
  return value === null || value === undefined ? null : formatValue(value);
}

function asNumber(value: AdoFieldValue): number | null {
  return typeof value === 'number' ? value : null;
}

export class PollingService {
  // Last failed attempt per config. lastPoll only advances on success, so without this
  // a failing config (e.g. expired PAT) would be retried on every cron tick.
  private lastFailure = new Map<number, Date>();

  async pollAllConfigs(isManual = false): Promise<{ errors: string[] }> {
    logger.log('INFO', 'Starting poll', { isManual });
    const errors: string[] = [];
    for (const config of await prisma.monitoringConfig.findMany()) {
      if (!isManual && !this.isDue(config)) continue;
      const error = await this.pollConfig(config, isManual);
      if (error) errors.push(error);
    }
    logger.log('INFO', 'Poll finished', { errors: errors.length });
    return { errors };
  }

  private isDue(config: MonitoringConfig): boolean {
    const intervalMs = (config.pollingInterval || 300) * 1000;
    const attempts = [config.lastPoll, this.lastFailure.get(config.id)].filter((d): d is Date => !!d);
    if (attempts.length === 0) return true;
    const lastAttempt = Math.max(...attempts.map(d => d.getTime()));
    const nextPoll = new Date(lastAttempt + intervalMs);
    if (new Date() < nextPoll) {
      logger.log('INFO', `Skipping config ${config.id}: next poll at ${nextPoll.toISOString()}`);
      return false;
    }
    return true;
  }

  /** Returns an error message when the sync fails, null on success. */
  async pollConfig(config: MonitoringConfig, isManual = false): Promise<string | null> {
    if (!config.patToken || !config.organization) return 'Organization and PAT are not configured';

    try {
      const since = config.lastPoll ?? new Date(Date.now() - DEFAULT_LOOKBACK_MS);
      const selectedTeams = parseList(config.selectedTeams);

      for (const project of parseList(config.selectedProjects)) {
        // The first sync of a project is always manual; the scheduler only keeps it up to date.
        if (!isManual && (await prisma.workItem.count({ where: { project } })) === 0) {
          logger.log('INFO', `Skipping auto-sync for ${project}: no data yet, run a manual sync first`);
          continue;
        }
        await this.syncScope(config, {
          project,
          types: parseList(config.workItemTypes),
          iterations: parseList(config.selectedIterations),
          monitoredFields: parseList(config.monitoredFields),
          since,
          teamAreaPaths: await this.teamAreaPaths(config, project, selectedTeams),
        });
      }

      await prisma.monitoringConfig.update({ where: { id: config.id }, data: { lastPoll: new Date() } });
      this.lastFailure.delete(config.id);
      return null;
    } catch (error) {
      logger.log('ERROR', `Error polling config ${config.id}`, { error: errorMessage(error) });
      this.lastFailure.set(config.id, new Date());
      const status = httpStatus(error);
      if (status === 401 || status === 403) {
        return `Azure DevOps rejected the credentials (HTTP ${status}). Check the PAT on the Configuration page.`;
      }
      return `Sync failed: ${errorMessage(error)}`;
    }
  }

  private async teamAreaPaths(config: MonitoringConfig, project: string, selectedTeams: string[]): Promise<TeamAreaPaths> {
    const map: TeamAreaPaths = new Map();
    const teams = (await adoService.getTeams(config.organization, project, config.patToken)).filter(t =>
      selectedTeams.includes(t.id),
    );
    for (const team of teams) {
      const values = await adoService.getTeamFieldValues(config.organization, project, team.id, config.patToken);
      for (const { value } of values?.values ?? []) map.set(value, team.id);
    }
    logger.log('INFO', `Project ${project}: ${teams.length} selected teams, ${map.size} area paths`);
    return map;
  }

  async syncScope(config: MonitoringConfig, scope: SyncScope): Promise<void> {
    const { project, types, iterations, since } = scope;

    // Iterations already in the database sync incrementally; new ones bring their full history.
    const known: string[] = [];
    const fresh: string[] = [];
    for (const iteration of iterations) {
      const count = await prisma.workItem.count({ where: { project, iteration } });
      (count > 0 ? known : fresh).push(iteration);
    }
    logger.log('INFO', `Syncing ${project}: ${known.length} known iterations, ${fresh.length} new`);

    const refs = [
      ...(known.length ? await adoService.getChangedWorkItems(config.organization, project, types, known, since, config.patToken) : []),
      ...(fresh.length ? await adoService.getChangedWorkItems(config.organization, project, types, fresh, null, config.patToken) : []),
    ];
    const ids = [...new Set(refs.map(r => r.id))];
    if (ids.length === 0) return;

    const details = await adoService.getWorkItemsDetails(config.organization, project, ids, config.patToken);
    const freshSet = new Set(fresh);
    let changes = 0;
    for (const item of details) {
      changes += await this.syncWorkItem(config, item, scope, freshSet);
    }
    logger.log('INFO', `Synced ${project}: ${details.length} items, ${changes} new changes`);
  }

  private async syncWorkItem(
    config: MonitoringConfig,
    item: AdoWorkItem,
    scope: SyncScope,
    freshIterations: Set<string>,
  ): Promise<number> {
    const f = item.fields;
    const iteration = asText(f['System.IterationPath']);
    const data = {
      adoId: item.id,
      project: formatValue(f['System.TeamProject']),
      team: resolveTeam(formatValue(f['System.AreaPath']), scope.teamAreaPaths),
      iteration,
      workItemType: formatValue(f['System.WorkItemType']),
      title: formatValue(f['System.Title']),
      state: asText(f['System.State']),
      assignedTo: asText(f['System.AssignedTo']),
      remainingWork: asNumber(f['Microsoft.VSTS.Scheduling.RemainingWork']),
      effort: asNumber(f['Microsoft.VSTS.Scheduling.Effort']) ?? asNumber(f['Microsoft.VSTS.Scheduling.StoryPoints']),
    };
    const dbItem = await prisma.workItem.upsert({ where: { adoId: item.id }, update: data, create: data });

    const fullHistory = iteration !== null && freshIterations.has(iteration);
    const updates = await adoService.getWorkItemUpdates(config.organization, item.id, config.patToken);
    let created = 0;
    for (const update of updates) {
      created += await this.recordUpdate(dbItem.id, update, scope, fullHistory);
    }
    return created;
  }

  private async recordUpdate(
    workItemId: number,
    update: AdoWorkItemUpdate,
    scope: SyncScope,
    fullHistory: boolean,
  ): Promise<number> {
    const when = update.fields?.['System.ChangedDate']?.newValue ?? update.revisedDate;
    if (typeof when !== 'string' || !update.fields) return 0;
    const changedAt = parseISO(when);
    if (!fullHistory && !isAfter(changedAt, scope.since)) return 0;

    let created = 0;
    for (const [fieldName, change] of Object.entries(update.fields)) {
      if (scope.monitoredFields.length > 0 && !scope.monitoredFields.includes(fieldName)) continue;
      const exists = await prisma.workItemChange.findFirst({ where: { workItemId, fieldName, changedAt } });
      if (exists) continue;
      await prisma.workItemChange.create({
        data: {
          workItemId,
          fieldName,
          oldValue: formatValue(change.oldValue),
          newValue: formatValue(change.newValue),
          changedBy: update.revisedBy?.displayName || update.revisedBy?.name || 'System',
          changedAt,
          changeType: 'update',
        },
      });
      created++;
    }
    return created;
  }
}

export const pollingService = new PollingService();
