import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createMockAdoApp, type MockAdoOptions } from '../mock-ado/server';
import { MOCK_ORG, MOCK_PAT, MOCK_PROJECT, TEAMS } from '../mock-ado/data';
import { prisma } from '../api/lib/prisma';

/** Starts the fake ADO on a free port and points AdoService at it. */
export async function startMockAdo(options: MockAdoOptions = {}) {
  const server: Server = await new Promise(resolve => {
    const s = createMockAdoApp(options).listen(0, () => resolve(s));
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ADO_BASE_URL = url;
  return { url, close: () => new Promise<void>(r => server.close(() => r())) };
}

export async function resetDb() {
  await prisma.workItemChange.deleteMany();
  await prisma.workItem.deleteMany();
  await prisma.monitoringConfig.deleteMany();
}

export const MONITORED_FIELDS = ['System.State', 'System.AssignedTo', 'Microsoft.VSTS.Scheduling.RemainingWork'];

/** Config payload the way the Config page posts it, monitoring the mock's two started sprints. */
export function mockConfigPayload(overrides: Record<string, unknown> = {}) {
  return {
    organization: MOCK_ORG,
    patToken: MOCK_PAT,
    selectedProjects: [MOCK_PROJECT.name],
    selectedTeams: TEAMS.map(t => t.id),
    selectedIterations: TEAMS.flatMap(t => [`${t.areaPath}\\Sprint 9`, `${t.areaPath}\\Sprint 10`]),
    monitoredFields: MONITORED_FIELDS,
    workItemTypes: ['Product Backlog Item', 'Task', 'Bug'],
    pollingInterval: 900,
    ...overrides,
  };
}
