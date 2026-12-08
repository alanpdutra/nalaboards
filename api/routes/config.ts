import type { MonitoringConfig } from '@prisma/client';
import { Router } from 'express';
import { sendError } from '../lib/http.js';
import { prisma } from '../lib/prisma.js';

const router = Router();

interface ConfigBody {
  organization?: string;
  patToken?: string;
  selectedProjects?: string[] | string;
  selectedTeams?: string[] | string;
  selectedIterations?: string[] | string;
  monitoredFields?: string[] | string;
  workItemTypes?: string[] | string;
  pollingInterval?: number | string;
}

/** Never send the PAT to the browser; the ADO routes use the stored one server-side. */
function withoutPat({ patToken, ...config }: MonitoringConfig) {
  return { ...config, hasPatToken: !!patToken };
}

const asJson = (value: string[] | string | undefined) => (Array.isArray(value) ? JSON.stringify(value) : value);

router.get('/', async (_req, res) => {
  try {
    const config = await prisma.monitoringConfig.findFirst();
    res.json(config ? withoutPat(config) : null);
  } catch (error) {
    sendError(res, error);
  }
});

router.post('/', async (req, res) => {
  const body = req.body as ConfigBody;
  try {
    const existing = await prisma.monitoringConfig.findFirst();
    // An empty PAT field means "keep the stored one".
    const patToken = body.patToken || existing?.patToken;
    if (!body.organization || !patToken) {
      res.status(400).json({ error: 'Organization and PAT are required' });
      return;
    }
    const data = {
      organization: body.organization,
      patToken,
      selectedProjects: asJson(body.selectedProjects),
      selectedTeams: asJson(body.selectedTeams),
      selectedIterations: asJson(body.selectedIterations),
      monitoredFields: asJson(body.monitoredFields),
      workItemTypes: asJson(body.workItemTypes),
      pollingInterval: body.pollingInterval ? Number(body.pollingInterval) : undefined,
    };
    const saved = existing
      ? await prisma.monitoringConfig.update({ where: { id: existing.id }, data })
      : await prisma.monitoringConfig.create({ data });
    res.json(withoutPat(saved));
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
