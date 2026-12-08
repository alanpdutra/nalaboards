import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { queryList, queryParam, sendError } from '../lib/http.js';
import { prisma } from '../lib/prisma.js';

const router = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
const CHANGE_SORT_FIELDS = ['changedAt', 'changedBy', 'fieldName', 'oldValue', 'newValue'] as const;
const WORK_ITEM_SORT_FIELDS = ['workItemType', 'title', 'adoId', 'team', 'iteration'] as const;

type ChangeSortField = (typeof CHANGE_SORT_FIELDS)[number];
type WorkItemSortField = (typeof WORK_ITEM_SORT_FIELDS)[number];

const isChangeField = (f: string): f is ChangeSortField => (CHANGE_SORT_FIELDS as readonly string[]).includes(f);
const isWorkItemField = (f: string): f is WorkItemSortField => (WORK_ITEM_SORT_FIELDS as readonly string[]).includes(f);

export function changesOrderBy(
  sortBy: string | undefined,
  sortOrder: string | undefined,
): Prisma.WorkItemChangeOrderByWithRelationInput[] {
  const latestFirst: Prisma.WorkItemChangeOrderByWithRelationInput = { changedAt: 'desc' };
  const direction: Prisma.SortOrder = sortOrder === 'asc' ? 'asc' : 'desc';
  if (sortBy && isChangeField(sortBy)) return [{ [sortBy]: direction }, latestFirst];
  if (sortBy && isWorkItemField(sortBy)) return [{ workItem: { [sortBy]: direction } }, latestFirst];
  return [latestFirst];
}

/** Filter on the related work item (team, sprint, type), shared by /changes and /stats. */
function workItemFilter(team?: string, iteration?: string, types?: string[]): Prisma.WorkItemWhereInput | undefined {
  if (!team && !iteration && !types) return undefined;
  return {
    ...(team && { team }),
    ...(iteration && { iteration }),
    ...(types && { workItemType: { in: types } }),
  };
}

router.get('/work-items', async (req, res) => {
  try {
    const project = queryParam(req, 'project');
    const team = queryParam(req, 'team');
    const iteration = queryParam(req, 'iteration');
    const type = queryParam(req, 'type');
    const items = await prisma.workItem.findMany({
      where: {
        ...(project && { project }),
        ...(team && { team }),
        ...(iteration && { iteration }),
        ...(type && { workItemType: type }),
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(items);
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/changes', async (req, res) => {
  try {
    const page = Number(queryParam(req, 'page') ?? 1);
    const limit = Number(queryParam(req, 'limit') ?? 50);
    const workItemIds = queryList(req, 'workItemIds')?.map(Number);
    const workItemId = queryParam(req, 'workItemId');
    const fields = queryList(req, 'fields');
    const field = queryParam(req, 'field');
    const changedBy = queryList(req, 'changedBy');
    const startDate = queryParam(req, 'startDate');
    const endDate = queryParam(req, 'endDate');

    const where: Prisma.WorkItemChangeWhereInput = {
      ...(workItemIds ? { workItemId: { in: workItemIds } } : workItemId && { workItemId: Number(workItemId) }),
      ...(fields ? { fieldName: { in: fields } } : field && { fieldName: field }),
      ...(changedBy && { changedBy: { in: changedBy } }),
      ...((startDate || endDate) && {
        changedAt: {
          ...(startDate && { gte: new Date(startDate) }),
          ...(endDate && { lte: new Date(endDate) }),
        },
      }),
    };
    const workItem = workItemFilter(queryParam(req, 'team'), queryParam(req, 'iteration'), queryList(req, 'types'));
    if (workItem) where.workItem = workItem;

    const [changes, total] = await Promise.all([
      prisma.workItemChange.findMany({
        where,
        include: { workItem: true },
        orderBy: changesOrderBy(queryParam(req, 'sortBy'), queryParam(req, 'sortOrder')),
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.workItemChange.count({ where }),
    ]);

    res.json({ data: changes, pagination: { total, page, limit, pages: Math.ceil(total / limit) } });
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/options', async (_req, res) => {
  try {
    const [types, users, fields] = await Promise.all([
      prisma.workItem.findMany({ select: { workItemType: true }, distinct: ['workItemType'] }),
      prisma.workItemChange.findMany({ select: { changedBy: true }, distinct: ['changedBy'] }),
      prisma.workItemChange.findMany({ select: { fieldName: true }, distinct: ['fieldName'] }),
    ]);
    const label = (field: string) => field.replace('System.', '').replace('Microsoft.VSTS.Scheduling.', '');
    res.json({
      types: types.map(t => ({ label: t.workItemType, value: t.workItemType })),
      changedBy: users.map(u => ({ label: u.changedBy, value: u.changedBy })),
      fields: fields.map(f => ({ label: label(f.fieldName), value: f.fieldName })),
    });
  } catch (error) {
    sendError(res, error);
  }
});

router.post('/clear', async (_req, res) => {
  try {
    await prisma.workItemChange.deleteMany();
    await prisma.workItem.deleteMany();
    // Forget the last poll so the next sync starts from scratch.
    await prisma.monitoringConfig.updateMany({ data: { lastPoll: null } });
    res.json({ success: true, message: 'Database cleared' });
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/stats', async (req, res) => {
  try {
    const iteration = queryParam(req, 'iteration');
    const workItem = workItemFilter(queryParam(req, 'team'), iteration);
    const where: Prisma.WorkItemChangeWhereInput = workItem ? { workItem } : {};

    const [totalChanges, touchedItems, rows, contributors] = await Promise.all([
      prisma.workItemChange.count({ where }),
      prisma.workItemChange.groupBy({ by: ['workItemId'], where }),
      // Prisma can't group by a relation field, so type and day are aggregated here.
      prisma.workItemChange.findMany({
        where,
        select: { changedAt: true, workItem: { select: { workItemType: true } } },
      }),
      prisma.workItemChange.groupBy({
        by: ['changedBy'],
        where,
        _count: { _all: true },
        orderBy: { _count: { changedBy: 'desc' } },
        take: 5,
      }),
    ]);

    const byType = new Map<string, number>();
    for (const row of rows) byType.set(row.workItem.workItemType, (byType.get(row.workItem.workItemType) ?? 0) + 1);

    // "Activity over time": a sprint filter already bounds the range; otherwise show the
    // 30 days up to the latest recorded change (not "now", so older data still plots).
    let recent = rows;
    if (!iteration && rows.length > 0) {
      const windowStart = Math.max(...rows.map(r => r.changedAt.getTime())) - 30 * DAY_MS;
      recent = rows.filter(r => r.changedAt.getTime() >= windowStart);
    }
    const byDay = new Map<string, number>();
    for (const row of recent) {
      const day = row.changedAt.toISOString().slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }

    res.json({
      totalChanges,
      uniqueWorkItems: touchedItems.length,
      changesByType: [...byType].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
      changesByDay: [...byDay].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)),
      topContributors: contributors.map(c => ({ name: c.changedBy, count: c._count._all })),
    });
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
