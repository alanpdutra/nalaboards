import { Router, type Request, type Response } from 'express'
import { adoService } from '../services/ado.js'
import { prisma } from '../lib/prisma.js'

const router = Router()

// The browser never receives the stored PAT, so fall back to the saved config
// whenever the request doesn't carry its own credentials (e.g. while validating a new PAT).
async function resolveCredentials(query: any) {
    let { organization, patToken } = query;
    if (!organization || !patToken) {
        const config = await prisma.monitoringConfig.findFirst();
        organization = organization || config?.organization;
        patToken = patToken || config?.patToken;
    }
    return { ...query, organization, patToken };
}

router.get('/projects', async (req: Request, res: Response): Promise<void> => {
    const { organization, patToken } = await resolveCredentials(req.query);
    if (!organization || !patToken) {
        res.status(400).json({ error: 'Missing credentials' });
        return;
    }
    try {
        const projects = await adoService.getProjects(organization, patToken);
        res.json({ projects });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/teams', async (req: Request, res: Response): Promise<void> => {
    const { organization, patToken, projectId } = await resolveCredentials(req.query);
    if (!organization || !patToken || !projectId) {
         res.status(400).json({ error: 'Missing params' });
         return;
    }
    try {
        const teams = await adoService.getTeams(organization, projectId, patToken);
        res.json({ teams });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/iterations', async (req: Request, res: Response): Promise<void> => {
    const { organization, patToken, project, team } = await resolveCredentials(req.query);
     if (!organization || !patToken || !project || !team) {
         res.status(400).json({ error: 'Missing params' });
         return;
    }
    try {
        const iterations = await adoService.getIterations(organization, project, team, patToken);
        res.json({ iterations });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/work-items/:id', async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { organization, patToken } = await resolveCredentials(req.query);
    
    if (!organization || !patToken) {
        res.status(400).json({ error: 'Missing credentials' });
        return;
    }

    try {
        const item = await adoService.getWorkItem(organization, Number(id), patToken);
        res.json(item);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/work-items/:id/updates', async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { organization, patToken } = await resolveCredentials(req.query);
    
    if (!organization || !patToken) {
        res.status(400).json({ error: 'Missing credentials' });
        return;
    }

    try {
        const updates = await adoService.getWorkItemUpdates(organization, Number(id), patToken);
        res.json(updates);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
