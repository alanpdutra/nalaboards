import { Router, type Request, type Response } from 'express'
import { prisma } from '../lib/prisma.js'

const router = Router()

router.get('/', async (req: Request, res: Response): Promise<void> => {
    try {
        const config = await prisma.monitoringConfig.findFirst();
        if (!config) {
            res.json(null);
            return;
        }
        // Never send the PAT to the browser; ADO routes use the stored one server-side
        const { patToken, ...safeConfig } = config;
        res.json({ ...safeConfig, hasPatToken: !!patToken });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.post('/', async (req: Request, res: Response): Promise<void> => {
    const data = req.body;
    try {
        const existing = await prisma.monitoringConfig.findFirst();
        
        // Helper to stringify if array
        const str = (val: any) => Array.isArray(val) ? JSON.stringify(val) : val;

        const cleanData = {
            organization: data.organization,
            // Empty PAT field means "keep the stored one"
            patToken: data.patToken || existing?.patToken,
            selectedProjects: str(data.selectedProjects),
            selectedTeams: str(data.selectedTeams),
            selectedIterations: str(data.selectedIterations),
            monitoredFields: str(data.monitoredFields),
            workItemTypes: str(data.workItemTypes),
            pollingInterval: data.pollingInterval ? Number(data.pollingInterval) : undefined
        };

        if (existing) {
            const { patToken, ...updated } = await prisma.monitoringConfig.update({
                where: { id: existing.id },
                data: cleanData
            });
            res.json({ ...updated, hasPatToken: !!patToken });
        } else {
             const { patToken, ...created } = await prisma.monitoringConfig.create({
                data: cleanData as any // Types might be strict
            });
            res.json({ ...created, hasPatToken: !!patToken });
        }
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
