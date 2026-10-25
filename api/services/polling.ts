import { prisma } from '../lib/prisma';
import { adoService } from './ado';
import { logger } from './logger';
import { parseISO, isAfter } from 'date-fns';

export class PollingService {
  // Last failed attempt per config. lastPoll only advances on success, so without
  // this a failing config (e.g. expired PAT) would be retried on every cron tick.
  private lastFailure = new Map<number, Date>();

  async pollAllConfigs(isManual: boolean = false): Promise<{ errors: string[] }> {
    logger.log('INFO', "Starting scheduled poll...", { isManual });
    const configs = await prisma.monitoringConfig.findMany();
    const errors: string[] = [];
    for (const config of configs) {
        if (!isManual) {
            const intervalMs = (config.pollingInterval || 300) * 1000;
            const failedAt = this.lastFailure.get(config.id);
            const lastAttempt = [config.lastPoll, failedAt]
                .filter((d): d is Date => !!d)
                .sort((a, b) => b.getTime() - a.getTime())[0];
            if (lastAttempt) {
                const nextPoll = new Date(lastAttempt.getTime() + intervalMs);
                if (new Date() < nextPoll) {
                    logger.log('INFO', `Skipping poll for config ${config.id}: Next poll at ${nextPoll.toISOString()}`);
                    continue;
                }
            }
        }
        const error = await this.pollConfig(config, isManual);
        if (error) errors.push(error);
    }
    logger.log('INFO', "Poll finished.", { errors: errors.length });
    return { errors };
  }

  /** Returns an error message when the sync failed, null on success. */
  async pollConfig(config: any, isManual: boolean = false): Promise<string | null> {
    if (!config.patToken || !config.organization) return 'Organization and PAT are not configured';

    try {
        const projects = config.selectedProjects ? JSON.parse(config.selectedProjects) : [];
        const types = config.workItemTypes ? JSON.parse(config.workItemTypes) : [];
        const monitoredFields = config.monitoredFields ? JSON.parse(config.monitoredFields) : [];
        const iterations = config.selectedIterations ? JSON.parse(config.selectedIterations) : [];
        
        // Use lastPoll date or default to 30 days ago if never polled
        const lastPoll = config.lastPoll ? new Date(config.lastPoll) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        const selectedTeams = config.selectedTeams ? JSON.parse(config.selectedTeams) : [];

        for (const project of projects) {
            // Check if we have any data for this project
            const existingItems = await prisma.workItem.count({ where: { project } });
            
            // If no data and not manual, skip
            if (existingItems === 0 && !isManual) {
                logger.log('INFO', `Skipping auto-sync for ${project} (no existing data). Manual sync required first.`);
                continue;
            }

            // Fetch Team Area Paths for this project
            const teamAreaPaths = new Map<string, string>(); // AreaPath -> TeamID
            
            // We need to find which of the selectedTeams belong to this project.
            const projectTeams = await adoService.getTeams(config.organization, project, config.patToken);
            const projectSelectedTeams = projectTeams.filter((t: any) => selectedTeams.includes(t.id));

            logger.log('INFO', `Project ${project}: Found ${projectSelectedTeams.length} configured teams out of ${selectedTeams.length} total selected.`);

            for (const team of projectSelectedTeams) {
                const teamValues = await adoService.getTeamFieldValues(config.organization, project, team.id, config.patToken);
                if (teamValues && teamValues.values) {
                    for (const val of teamValues.values) {
                        // val.value is the Area Path (e.g. "Project\Team")
                        teamAreaPaths.set(val.value, team.id);
                        logger.log('INFO', `Mapped Team '${team.name}' to Area Path '${val.value}' (Include Children: ${val.includeChildren})`);
                    }
                }
            }

            await this.syncScope(config, project, types, iterations, monitoredFields, lastPoll, teamAreaPaths);
        }
        
        // Update lastPoll only if we actually tried to sync something or if it was manual
        // Actually, if we skipped all projects, maybe we shouldn't update lastPoll?
        // But if we updated some, we should.
        // For simplicity, let's update it. If user didn't sync manually, lastPoll stays old, which is fine.
        // Wait, if I skip, I shouldn't update lastPoll, otherwise next time it might think it's up to date?
        // Actually lastPoll is used for "since" query.
        
        await prisma.monitoringConfig.update({
            where: { id: config.id },
            data: { lastPoll: new Date() }
        });
        this.lastFailure.delete(config.id);
        return null;

    } catch (e: any) {
        logger.log('ERROR', `Error polling config ${config.id}`, { error: e.message });
        this.lastFailure.set(config.id, new Date());
        const status = e.response?.status;
        if (status === 401 || status === 403) {
            return `Azure DevOps rejected the credentials (HTTP ${status}). Check the PAT on the Configuration page.`;
        }
        return `Sync failed: ${e.message}`;
    }
  }

  async syncScope(config: any, project: string, types: string[], iterations: string[], monitoredFields: string[], since: Date, teamAreaPaths: Map<string, string>) {
      logger.log('INFO', `Syncing project: ${project}`, { since: since.toISOString() });
      
      // Split iterations into new and existing to determine sync strategy
      const existingIterations: string[] = [];
      const newIterations: string[] = [];

      // Check DB for each iteration
      for (const iter of iterations) {
          // Check if we have any work items for this iteration in this project
          const count = await prisma.workItem.count({
              where: {
                  project: project,
                  iteration: iter
              }
          });
          
          if (count > 0) {
              existingIterations.push(iter);
          } else {
              newIterations.push(iter);
          }
      }

      logger.log('INFO', `Project ${project}: ${existingIterations.length} existing iterations (sync since ${since.toISOString()}), ${newIterations.length} new iterations (full sync).`);

      let allItems: any[] = [];

      // 1. Fetch items for existing iterations (using since date)
      if (existingIterations.length > 0) {
          const existingItems = await adoService.getChangedWorkItems(
              config.organization, 
              project, 
              types, 
              existingIterations,
              since,
              config.patToken
          );
          allItems = allItems.concat(existingItems);
      }

      // 2. Fetch items for new iterations (full history - no date filter)
      if (newIterations.length > 0) {
           logger.log('INFO', `Fetching full history for new iterations: ${newIterations.join(', ')}`);
           const newItems = await adoService.getChangedWorkItems(
              config.organization, 
              project, 
              types, 
              newIterations,
              null, // No date filter for new iterations
              config.patToken
          );
          allItems = allItems.concat(newItems);
      }
      
      // Deduplicate items by ID
      const uniqueItemsMap = new Map();
      for (const item of allItems) {
          uniqueItemsMap.set(item.id, item);
      }
      const items = Array.from(uniqueItemsMap.values());
      const newIterationsSet = new Set(newIterations);

      logger.log('INFO', `Found ${items.length} total unique items to process in ${project}`);

      const ids = items.map((i: any) => i.id);
      if (ids.length === 0) return;

      const details = await adoService.getWorkItemsDetails(config.organization, project, ids, config.patToken);
      
      let updatesCount = 0;
      let changesCount = 0;

      for (const item of details) {
          // Determine Team
          const areaPath = item.fields['System.AreaPath'];
          const itemIteration = item.fields['System.IterationPath'];
          const isNewIterationItem = newIterationsSet.has(itemIteration);
          
          let teamId = null;
          
          // Debug Area Path matching
          // logger.log('INFO', `Matching AreaPath '${areaPath}' against ${teamAreaPaths.size} configured teams`);

          // Exact match
          if (teamAreaPaths.has(areaPath)) {
              teamId = teamAreaPaths.get(areaPath);
          } else {
              // Prefix match (for includeChildren scenarios - simple implementation)
              // We check if any configured area path is a prefix of the item's area path
              // Sort by length descending to match the most specific path first
              const sortedPaths = Array.from(teamAreaPaths.keys()).sort((a, b) => b.length - a.length);
              
              for (const path of sortedPaths) {
                  // Check for "Path" or "Path\SubPath"
                  if (areaPath === path || areaPath.startsWith(path + '\\')) {
                      teamId = teamAreaPaths.get(path);
                      break; 
                  }
              }
          }
          
          if (!teamId) {
             // logger.log('WARN', `Could not map AreaPath '${areaPath}' to any configured team.`);
          }

          // ... (rest of the logic)
          const changedDate = parseISO(item.fields['System.ChangedDate']);
          
          // Upsert WorkItem
          const workItemData = {
              adoId: item.id,
              project: item.fields['System.TeamProject'],
              team: teamId, 
              iteration: item.fields['System.IterationPath'],
              workItemType: item.fields['System.WorkItemType'],
              title: item.fields['System.Title'],
              state: item.fields['System.State'],
              assignedTo: item.fields['System.AssignedTo']?.displayName || item.fields['System.AssignedTo'] || null,
              remainingWork: item.fields['Microsoft.VSTS.Scheduling.RemainingWork'] || null,
              effort: item.fields['Microsoft.VSTS.Scheduling.Effort'] || item.fields['Microsoft.VSTS.Scheduling.StoryPoints'] || null,
          };

          const dbItem = await prisma.workItem.upsert({
              where: { adoId: item.id },
              update: { ...workItemData, updatedAt: new Date() }, 
              create: workItemData
          });
          updatesCount++;

          // Fetch updates history
          const updates = await adoService.getWorkItemUpdates(config.organization, item.id, config.patToken);
          
          logger.log('INFO', `Item ${item.id} has ${updates.length} updates`);

          for (const update of updates) {
              const updateDateStr = update.fields?.['System.ChangedDate']?.newValue || update.revisedDate;
              if (!updateDateStr) continue;
              
              const updateDate = parseISO(updateDateStr);
              
              const isRecent = isNewIterationItem || isAfter(updateDate, since);
              // logger.log('INFO', `Checking update for ${item.id}: Date=${updateDateStr}, Since=${since.toISOString()}, IsRecent=${isRecent}`);

              if (isRecent) {
                  // Process fields
                  if (update.fields) {
                      for (const [fieldName, change] of Object.entries(update.fields) as [string, any][]) {
                          // logger.log('INFO', `Checking field ${fieldName}. Monitored: ${monitoredFields.join(',')}`);
                          if (monitoredFields.includes(fieldName) || monitoredFields.length === 0) {
                              
                              const formatValue = (val: any) => {
                                  // 0 and false are real values (e.g. Remaining Work 1 -> 0)
                                  if (val === null || val === undefined) return '';
                                  if (typeof val === 'object') {
                                      return val.displayName || val.name || JSON.stringify(val);
                                  }
                                  return String(val);
                              };

                              // Check for duplicates before creating
                              const existingChange = await prisma.workItemChange.findFirst({
                                  where: {
                                      workItemId: dbItem.id,
                                      fieldName: fieldName,
                                      changedAt: updateDate
                                  }
                              });

                              if (!existingChange) {
                                  await prisma.workItemChange.create({
                                      data: {
                                          workItemId: dbItem.id,
                                          fieldName: fieldName,
                                          oldValue: formatValue(change.oldValue),
                                          newValue: formatValue(change.newValue),
                                          changedBy: update.revisedBy?.displayName || update.revisedBy?.name || 'System', 
                                          changedAt: updateDate,
                                          changeType: 'update'
                                      }
                                  });
                                  changesCount++;
                              }
                          }
                      }
                  }
              }
          }
      }
      logger.log('INFO', `Synced ${project}: ${updatesCount} items updated, ${changesCount} changes recorded.`);
  }
}

export const pollingService = new PollingService();
