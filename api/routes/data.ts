import { Router, type Request, type Response } from 'express'
import { prisma } from '../lib/prisma.js'

const router = Router()

router.get('/work-items', async (req: Request, res: Response): Promise<void> => {
    try {
        const { project, team, iteration, type } = req.query as any;
        const where: any = {};
        if (project) where.project = project;
        if (team) where.team = team;
        if (iteration) where.iteration = iteration;
        if (type) where.workItemType = type;

        const items = await prisma.workItem.findMany({ 
            where,
            orderBy: { updatedAt: 'desc' }
        });
        res.json(items);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/changes', async (req: Request, res: Response): Promise<void> => {
    try {
        const { workItemId, startDate, endDate, field, page = 1, limit = 50, workItemIds, changedBy, types, fields, iteration, sortBy, sortOrder } = req.query as any;
        const where: any = {};
        
        if (workItemId) where.workItemId = Number(workItemId);
        
        // Multi-select filters
        if (workItemIds) {
            where.workItemId = { in: workItemIds.split(',').map(Number) };
        }
        
        if (changedBy) {
            where.changedBy = { in: changedBy.split(',') };
        }
        
        if (fields) {
            where.fieldName = { in: fields.split(',') };
        } else if (field) {
            where.fieldName = field;
        }

        // Work Item Filters (Type and Iteration)
        if (types || iteration || req.query.team) {
            where.workItem = {};
            
            if (types) {
                where.workItem.workItemType = { in: types.split(',') };
            }
            
            if (iteration) {
                where.workItem.iteration = iteration;
            }

            if (req.query.team) {
                where.workItem.team = req.query.team;
            }
        }

        if (startDate || endDate) {
            where.changedAt = {};
            if (startDate) where.changedAt.gte = new Date(startDate);
            if (endDate) where.changedAt.lte = new Date(endDate);
        }

        const skip = (Number(page) - 1) * Number(limit);
        const take = Number(limit);

        // Sorting
        let orderBy: any = { changedAt: 'desc' };

        if (sortBy) {
            const direction = sortOrder === 'asc' ? 'asc' : 'desc';
            const secondary = { changedAt: 'desc' };
            
            if (['changedAt', 'changedBy', 'fieldName', 'oldValue', 'newValue'].includes(sortBy)) {
                orderBy = [
                    { [sortBy]: direction },
                    secondary
                ];
            } else if (['workItemType', 'title', 'adoId', 'team', 'iteration'].includes(sortBy)) {
                // Nested sort for work item fields
                if (sortBy === 'adoId') {
                    orderBy = [{ workItem: { adoId: direction } }, secondary];
                } else if (sortBy === 'workItemType') {
                    orderBy = [{ workItem: { workItemType: direction } }, secondary];
                } else if (sortBy === 'title') {
                    orderBy = [{ workItem: { title: direction } }, secondary];
                } else if (sortBy === 'team') {
                    orderBy = [{ workItem: { team: direction } }, secondary];
                } else if (sortBy === 'iteration') {
                    orderBy = [{ workItem: { iteration: direction } }, secondary];
                }
            }
        }

        const [changes, total] = await Promise.all([
            prisma.workItemChange.findMany({ 
                where,
                include: { workItem: true },
                orderBy,
                skip,
                take
            }),
            prisma.workItemChange.count({ where })
        ]);

        res.json({
            data: changes,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                pages: Math.ceil(total / Number(limit))
            }
        });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/options', async (req: Request, res: Response): Promise<void> => {
    try {
        // Fetch distinct values for filters
        const [types, users, fields] = await Promise.all([
            prisma.workItem.findMany({
                select: { workItemType: true },
                distinct: ['workItemType']
            }),
            prisma.workItemChange.findMany({
                select: { changedBy: true },
                distinct: ['changedBy']
            }),
            prisma.workItemChange.findMany({
                select: { fieldName: true },
                distinct: ['fieldName']
            })
        ]);

        const formatField = (f: string) => f.replace('System.', '').replace('Microsoft.VSTS.Scheduling.', '');

        res.json({
            types: types.map(t => ({ label: t.workItemType, value: t.workItemType })),
            changedBy: users.map(u => ({ label: u.changedBy, value: u.changedBy })),
            fields: fields.map(f => ({ label: formatField(f.fieldName), value: f.fieldName }))
        });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/clear', async (req: Request, res: Response): Promise<void> => {
    try {
        await prisma.workItemChange.deleteMany();
        await prisma.workItem.deleteMany();
        // Reset last poll date so it re-syncs everything if needed, OR user can manually sync
        await prisma.monitoringConfig.updateMany({
            data: { lastPoll: null }
        });
        
        res.json({ success: true, message: 'Database cleared' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/stats', async (req: Request, res: Response): Promise<void> => {
    try {
        const { iteration, team } = req.query as any;
        const where: any = {};

        if (iteration || team) {
            where.workItem = {};
            if (iteration) where.workItem.iteration = iteration;
            if (team) where.workItem.team = team;
        }

        const [totalChanges, uniqueWorkItems, changeRows, topContributorsRaw] = await Promise.all([
            prisma.workItemChange.count({ where }),
            prisma.workItemChange.groupBy({
                by: ['workItemId'],
                where,
                _count: true
            }).then(res => res.length),
            // Prisma can't groupBy a relation field, so aggregate type + day in JS
            prisma.workItemChange.findMany({
                where,
                select: { changedAt: true, workItem: { select: { workItemType: true } } }
            }),
            prisma.workItemChange.groupBy({
                by: ['changedBy'],
                where,
                _count: { _all: true },
                orderBy: {
                    _count: { changedBy: 'desc' }
                },
                take: 5
            })
        ]);

        const changesByTypeMap = new Map<string, number>();
        changeRows.forEach(c => {
            const type = c.workItem.workItemType;
            changesByTypeMap.set(type, (changesByTypeMap.get(type) || 0) + 1);
        });
        const changesByType = Array.from(changesByTypeMap.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

        // "Changes Over Time": a sprint filter already bounds the range; otherwise show
        // the 30 days up to the latest recorded change (not "now", so stale data still plots)
        let recentChanges = changeRows;
        if (!iteration && changeRows.length > 0) {
            const latest = Math.max(...changeRows.map(c => c.changedAt.getTime()));
            const windowStart = latest - 30 * 24 * 60 * 60 * 1000;
            recentChanges = changeRows.filter(c => c.changedAt.getTime() >= windowStart);
        }

        const changesByDayMap = new Map<string, number>();
        recentChanges.forEach(c => {
            const date = c.changedAt.toISOString().split('T')[0]; // YYYY-MM-DD
            changesByDayMap.set(date, (changesByDayMap.get(date) || 0) + 1);
        });
        
        const changesByDay = Array.from(changesByDayMap.entries())
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

        res.json({
            totalChanges,
            uniqueWorkItems,
            changesByType,
            changesByDay,
            topContributors: (topContributorsRaw as any[]).map(c => ({ name: c.changedBy, count: c._count._all }))
        });

    } catch (e: any) {
        console.error("Stats Error:", e);
        res.status(500).json({ error: e.message });
    }
});

export default router;
