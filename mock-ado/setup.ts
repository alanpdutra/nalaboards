/**
 * Points the local app at the mock ADO: writes a MonitoringConfig into the
 * database from DATABASE_URL (npm run mock:setup uses ./mock.db).
 */
import { prisma } from '../api/lib/prisma.js';
import { MOCK_ORG, MOCK_PAT, MOCK_PROJECT, TEAMS } from './data.js';

const data = {
  organization: MOCK_ORG,
  patToken: MOCK_PAT,
  selectedProjects: JSON.stringify([MOCK_PROJECT.name]),
  selectedTeams: JSON.stringify(TEAMS.map(t => t.id)),
  selectedIterations: JSON.stringify(TEAMS.flatMap(t => [9, 10, 11].map(n => `${t.areaPath}\\Sprint ${n}`))),
  monitoredFields: JSON.stringify(['System.State', 'System.AssignedTo', 'Microsoft.VSTS.Scheduling.RemainingWork', 'Microsoft.VSTS.Scheduling.Effort']),
  workItemTypes: JSON.stringify(['Product Backlog Item', 'Task', 'Bug']),
  pollingInterval: 300,
  lastPoll: null,
};

const existing = await prisma.monitoringConfig.findFirst();
if (existing) await prisma.monitoringConfig.update({ where: { id: existing.id }, data });
else await prisma.monitoringConfig.create({ data });

console.log(`Config saved to ${process.env.DATABASE_URL}. Run "npm run dev:mock", open http://localhost:5173/dashboard and click "Sync Now".`);
await prisma.$disconnect();
