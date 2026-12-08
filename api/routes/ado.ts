import { Router, type Request, type Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { queryParam, sendError } from '../lib/http.js';
import { adoService } from '../services/ado.js';

const router = Router();

interface Credentials {
  organization: string;
  patToken: string;
}

// The browser never receives the stored PAT, so fall back to the saved config
// whenever the request doesn't carry its own credentials (e.g. while validating a new PAT).
async function credentials(req: Request, res: Response): Promise<Credentials | null> {
  let organization = queryParam(req, 'organization');
  let patToken = queryParam(req, 'patToken');
  if (!organization || !patToken) {
    const config = await prisma.monitoringConfig.findFirst();
    organization ??= config?.organization;
    patToken ??= config?.patToken;
  }
  if (!organization || !patToken) {
    res.status(400).json({ error: 'Missing credentials' });
    return null;
  }
  return { organization, patToken };
}

function required(req: Request, res: Response, ...names: string[]): string[] | null {
  const values = names.map(name => queryParam(req, name));
  if (values.some(v => v === undefined)) {
    res.status(400).json({ error: `Missing params: ${names.join(', ')}` });
    return null;
  }
  return values as string[];
}

router.get('/projects', async (req, res) => {
  const creds = await credentials(req, res);
  if (!creds) return;
  try {
    res.json({ projects: await adoService.getProjects(creds.organization, creds.patToken) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/teams', async (req, res) => {
  const creds = await credentials(req, res);
  const params = creds && required(req, res, 'projectId');
  if (!creds || !params) return;
  try {
    res.json({ teams: await adoService.getTeams(creds.organization, params[0], creds.patToken) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/iterations', async (req, res) => {
  const creds = await credentials(req, res);
  const params = creds && required(req, res, 'project', 'team');
  if (!creds || !params) return;
  const [project, team] = params;
  try {
    res.json({ iterations: await adoService.getIterations(creds.organization, project, team, creds.patToken) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/work-items/:id', async (req, res) => {
  const creds = await credentials(req, res);
  if (!creds) return;
  try {
    res.json(await adoService.getWorkItem(creds.organization, Number(req.params.id), creds.patToken));
  } catch (error) {
    sendError(res, error);
  }
});

router.get('/work-items/:id/updates', async (req, res) => {
  const creds = await credentials(req, res);
  if (!creds) return;
  try {
    res.json(await adoService.getWorkItemUpdates(creds.organization, Number(req.params.id), creds.patToken));
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
