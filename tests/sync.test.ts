import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../api/app';
import { prisma } from '../api/lib/prisma';
import { pollingService } from '../api/services/polling';
import { adoService } from '../api/services/ado';
import { TEAMS } from '../mock-ado/data';
import { mockConfigPayload, resetDb, startMockAdo } from './helpers';

let mock: Awaited<ReturnType<typeof startMockAdo>>;

beforeAll(async () => { mock = await startMockAdo(); });
afterAll(async () => { await mock.close(); });
beforeEach(async () => {
  await resetDb();
  await request(mock.url).post('/_mock/reset');
});

describe('manual sync against the mock ADO', () => {
  it('imports work items and their change history', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);

    const res = await request(app).post('/api/polling');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const items = await prisma.workItem.findMany();
    const changes = await prisma.workItemChange.findMany();
    expect(items.length).toBeGreaterThan(0);
    expect(changes.length).toBeGreaterThan(0);

    // Every item maps to one of the configured teams via its area path
    const teamIds = new Set(TEAMS.map(t => t.id));
    expect(items.every(i => i.team && teamIds.has(i.team))).toBe(true);

    // Only monitored fields are recorded
    const fields = new Set(changes.map(c => c.fieldName));
    expect([...fields].sort()).toEqual(['Microsoft.VSTS.Scheduling.RemainingWork', 'System.AssignedTo', 'System.State']);

    const config = await prisma.monitoringConfig.findFirst();
    expect(config?.lastPoll).toBeTruthy();
  });

  it('records Remaining Work reaching 0 as "0", not as an empty value', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);
    await request(app).post('/api/polling').expect(200);

    const toZero = await prisma.workItemChange.findMany({
      where: { fieldName: 'Microsoft.VSTS.Scheduling.RemainingWork', newValue: '0' },
    });
    expect(toZero.length).toBeGreaterThan(0);

    const blank = await prisma.workItemChange.count({
      where: { fieldName: 'Microsoft.VSTS.Scheduling.RemainingWork', newValue: '' },
    });
    expect(blank).toBe(0);
  });

  it('does not duplicate changes on a second sync, and picks up new ones', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);
    await request(app).post('/api/polling').expect(200);
    const first = await prisma.workItemChange.count();

    await request(app).post('/api/polling').expect(200);
    expect(await prisma.workItemChange.count()).toBe(first);

    const tick = await request(mock.url).post('/_mock/tick?count=4');
    expect(tick.body.touched.length).toBeGreaterThan(0);

    await request(app).post('/api/polling').expect(200);
    expect(await prisma.workItemChange.count()).toBeGreaterThan(first);
  });
});

describe('sync failures', () => {
  it('reports rejected credentials to the caller instead of pretending success', async () => {
    await request(app).post('/api/config').send(mockConfigPayload({ patToken: 'expired-pat' })).expect(200);

    const res = await request(app).post('/api/polling');
    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toMatch(/401/);

    expect(await prisma.workItem.count()).toBe(0);
  });

  it('backs off after a failed automatic poll instead of retrying every cron tick', async () => {
    // lastPoll set so the "no data yet, manual sync first" guard doesn't short-circuit
    await request(app).post('/api/config').send(mockConfigPayload({ patToken: 'expired-pat' })).expect(200);
    await prisma.monitoringConfig.updateMany({ data: { lastPoll: new Date(Date.now() - 3600_000) } });
    await prisma.workItem.create({
      data: { adoId: 1, project: 'demo', workItemType: 'Task', title: 'seed' },
    });

    const getTeams = vi.spyOn(adoService, 'getTeams');
    try {
      const first = await pollingService.pollAllConfigs(false);
      expect(first.errors).toHaveLength(1);
      expect(getTeams).toHaveBeenCalledTimes(1);

      const second = await pollingService.pollAllConfigs(false);
      expect(second.errors).toHaveLength(0);
      expect(getTeams).toHaveBeenCalledTimes(1); // skipped: still inside the interval
    } finally {
      getTeams.mockRestore();
    }
  });
});
