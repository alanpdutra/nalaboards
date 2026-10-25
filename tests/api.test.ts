import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../api/app';
import { prisma } from '../api/lib/prisma';
import { MOCK_PAT } from '../mock-ado/data';
import { mockConfigPayload, resetDb, startMockAdo } from './helpers';

let mock: Awaited<ReturnType<typeof startMockAdo>>;

beforeAll(async () => { mock = await startMockAdo(); });
afterAll(async () => { await mock.close(); });
beforeEach(resetDb);

describe('config never leaks the PAT', () => {
  it('GET /api/config omits the token and only flags that one exists', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);

    const res = await request(app).get('/api/config').expect(200);
    expect(res.body).not.toHaveProperty('patToken');
    expect(res.body.hasPatToken).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(MOCK_PAT);
  });

  it('POST /api/config response omits the token too', async () => {
    const res = await request(app).post('/api/config').send(mockConfigPayload()).expect(200);
    expect(res.body).not.toHaveProperty('patToken');
  });

  it('saving with a blank PAT keeps the stored one', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);
    await request(app).post('/api/config').send(mockConfigPayload({ patToken: '', pollingInterval: 600 })).expect(200);

    const stored = await prisma.monitoringConfig.findFirst();
    expect(stored?.patToken).toBe(MOCK_PAT);
    expect(stored?.pollingInterval).toBe(600);
  });

  it('ADO proxy routes fall back to the stored PAT', async () => {
    await request(app).post('/api/config').send(mockConfigPayload()).expect(200);

    const projects = await request(app).get('/api/ado/projects').expect(200);
    expect(projects.body.projects[0].name).toBe('demo');

    const validate = await request(app).post('/api/auth/validate').send({ organization: 'nalalabs-demo' }).expect(200);
    expect(validate.body.valid).toBe(true);
  });
});

describe('GET /api/data/stats', () => {
  async function seed() {
    const pbi = await prisma.workItem.create({ data: { adoId: 1, project: 'demo', team: 't1', iteration: 'demo\\S1', workItemType: 'Product Backlog Item', title: 'PBI' } });
    const task = await prisma.workItem.create({ data: { adoId: 2, project: 'demo', team: 't1', iteration: 'demo\\S1', workItemType: 'Task', title: 'Task' } });
    // Old data on purpose (as if the last sync was months ago): 1 PBI change, 3 Task changes
    const day = (d: number) => new Date(Date.UTC(2026, 1, d, 12));
    const rows = [
      { workItemId: pbi.id, changedAt: day(10) },
      { workItemId: task.id, changedAt: day(10) },
      { workItemId: task.id, changedAt: day(11) },
      { workItemId: task.id, changedAt: day(12) },
    ];
    for (const r of rows) {
      await prisma.workItemChange.create({ data: { ...r, fieldName: 'System.State', oldValue: 'a', newValue: 'b', changedBy: 'Ana Souza', changeType: 'update' } });
    }
  }

  it('counts changes (not work items) per type', async () => {
    await seed();
    const res = await request(app).get('/api/data/stats').expect(200);

    expect(res.body.totalChanges).toBe(4);
    expect(res.body.changesByType).toEqual([
      { name: 'Task', value: 3 },
      { name: 'Product Backlog Item', value: 1 },
    ]);
    const sum = res.body.changesByType.reduce((acc: number, t: { value: number }) => acc + t.value, 0);
    expect(sum).toBe(res.body.totalChanges);
  });

  it('still plots activity when the data is older than 30 days', async () => {
    await seed();
    const res = await request(app).get('/api/data/stats').expect(200);
    expect(res.body.changesByDay).toEqual([
      { date: '2026-02-10', count: 2 },
      { date: '2026-02-11', count: 1 },
      { date: '2026-02-12', count: 1 },
    ]);
  });

  it('plots the whole sprint when filtered by iteration', async () => {
    await seed();
    const res = await request(app).get('/api/data/stats').query({ iteration: 'demo\\S1' }).expect(200);
    expect(res.body.changesByDay.reduce((a: number, d: { count: number }) => a + d.count, 0)).toBe(4);
  });
});
