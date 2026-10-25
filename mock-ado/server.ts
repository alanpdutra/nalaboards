/**
 * Fake Azure DevOps REST API covering exactly the endpoints api/services/ado.ts calls.
 *
 *   npm run mock:ado          -> http://localhost:4010 (org "nalalabs-demo", PAT "mock-pat")
 *   POST /_mock/tick?count=5  -> moves some open items forward (new changes for the next sync)
 *   POST /_mock/reset         -> regenerates the dataset
 */
import express, { type Request, type Response, type NextFunction } from 'express';
import { pathToFileURL } from 'url';
import { MockAdoStore, MOCK_ORG, MOCK_PAT, MOCK_PROJECT, type MockWorkItem } from './data.js';

export interface MockAdoOptions { org?: string; pat?: string; now?: Date }

export function createMockAdoApp(options: MockAdoOptions = {}) {
  const org = options.org ?? MOCK_ORG;
  const pat = options.pat ?? MOCK_PAT;
  let store = new MockAdoStore(options.now);
  const app = express();
  app.use(express.json());

  // --- control endpoints (not part of ADO) ---
  app.post('/_mock/tick', (req, res) => {
    const touched = store.tick(Number(req.query.count) || 3);
    res.json({ touched });
  });
  app.post('/_mock/reset', (_req, res) => {
    store = new MockAdoStore(options.now);
    res.json({ ok: true });
  });
  app.get('/_mock/info', (_req, res) => {
    res.json({ org, pat, project: MOCK_PROJECT.name, workItems: store.workItems.size, iterations: store.iterations.map(i => i.path) });
  });

  // --- auth, like ADO: Basic base64(":<PAT>") ---
  app.use('/:org', (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const given = Buffer.from(header.replace(/^Basic /, ''), 'base64').toString().replace(/^:/, '');
    if (given !== pat) {
      res.status(401).send('Unauthorized: PAT invalid or expired');
      return;
    }
    if (req.params.org !== org) {
      res.status(404).json({ message: `Organization '${req.params.org}' not found` });
      return;
    }
    next();
  });

  const findTeam = (key: string) => store.teams.find(t => t.id === key || t.name === key);
  const projectMatches = (key: string) => key === MOCK_PROJECT.id || key === MOCK_PROJECT.name;

  app.get('/:org/_apis/projects', (_req, res) => {
    res.json({ count: 1, value: [{ ...MOCK_PROJECT, state: 'wellFormed' }] });
  });

  app.get('/:org/_apis/projects/:project/teams', (req, res) => {
    if (!projectMatches(req.params.project)) { res.status(404).json({ message: 'Project not found' }); return; }
    const value = store.teams.map(t => ({ id: t.id, name: t.name, projectName: MOCK_PROJECT.name, projectId: MOCK_PROJECT.id }));
    res.json({ count: value.length, value });
  });

  app.get('/:org/:project/:team/_apis/work/teamsettings/iterations', (req, res) => {
    const team = findTeam(req.params.team);
    if (!team || !projectMatches(req.params.project)) { res.status(404).json({ message: 'Team not found' }); return; }
    const now = Date.now();
    const value = store.iterations.filter(i => i.teamId === team.id).map(i => ({
      id: i.id,
      name: i.name,
      path: i.path,
      attributes: {
        startDate: i.start.toISOString(),
        finishDate: i.finish.toISOString(),
        timeFrame: i.finish.getTime() < now ? 'past' : i.start.getTime() > now ? 'future' : 'current',
      },
    }));
    res.json({ count: value.length, value });
  });

  app.get('/:org/:project/:team/_apis/work/teamsettings/teamfieldvalues', (req, res) => {
    const team = findTeam(req.params.team);
    if (!team) { res.status(404).json({ message: 'Team not found' }); return; }
    res.json({ field: { referenceName: 'System.AreaPath' }, defaultValue: team.areaPath, values: [{ value: team.areaPath, includeChildren: true }] });
  });

  // Minimal WIQL: understands the clauses AdoService.getChangedWorkItems builds
  app.post('/:org/:project/_apis/wit/wiql', (req, res) => {
    const query: string = req.body?.query || '';
    const inList = (field: string) => {
      const m = query.match(new RegExp(`\\[${field.replace('.', '\\.')}\\] IN \\(([^)]*)\\)`));
      return m ? [...m[1].matchAll(/'([^']*)'/g)].map(x => x[1]) : null;
    };
    const types = inList('System.WorkItemType');
    const iterations = inList('System.IterationPath');
    const since = query.match(/\[System\.ChangedDate\] >= '(\d{2})\/(\d{2})\/(\d{4})'/);
    const sinceDate = since ? new Date(Number(since[3]), Number(since[1]) - 1, Number(since[2])) : null;
    if (/\d{2}:\d{2}/.test(query.match(/ChangedDate\] >= '([^']*)'/)?.[1] || '')) {
      res.status(400).json({ message: 'You cannot supply a time with the date when running a query using date precision.' });
      return;
    }

    const items = [...store.workItems.values()].filter((i: MockWorkItem) =>
      projectMatches(req.params.project) &&
      (!types || types.includes(i.type)) &&
      (!iterations || iterations.includes(i.iterationPath)) &&
      (!sinceDate || new Date(i.fields['System.ChangedDate'] as string) >= sinceDate),
    ).sort((a, b) => String(b.fields['System.ChangedDate']).localeCompare(String(a.fields['System.ChangedDate'])));

    res.json({ queryType: 'flat', workItems: items.map(i => ({ id: i.id, url: `/_apis/wit/workItems/${i.id}` })) });
  });

  const toApi = (i: MockWorkItem) => ({
    id: i.id,
    rev: i.revisions.length,
    fields: { ...i.fields },
    url: `/_apis/wit/workItems/${i.id}`,
    _links: { html: { href: `https://dev.azure.com/${org}/${MOCK_PROJECT.name}/_workitems/edit/${i.id}` } },
  });

  app.get('/:org/:project/_apis/wit/workitems', (req, res) => {
    const ids = String(req.query.ids || '').split(',').map(Number).filter(Boolean);
    if (ids.length > 200) { res.status(400).json({ message: 'Too many ids (max 200)' }); return; }
    const value = ids.map(id => store.workItems.get(id)).filter(Boolean).map(i => toApi(i!));
    res.json({ count: value.length, value });
  });

  app.get('/:org/_apis/wit/workitems/:id/updates', (req, res) => {
    const item = store.workItems.get(Number(req.params.id));
    if (!item) { res.status(404).json({ message: 'Work item not found' }); return; }
    const value = item.revisions.map((r, idx) => ({
      id: idx + 1,
      workItemId: item.id,
      rev: r.rev,
      revisedBy: { displayName: r.by },
      revisedDate: r.date.toISOString(),
      fields: r.fields,
    }));
    res.json({ count: value.length, value });
  });

  app.get('/:org/_apis/wit/workitems/:id', (req, res) => {
    const item = store.workItems.get(Number(req.params.id));
    if (!item) { res.status(404).json({ message: 'Work item not found' }); return; }
    res.json(toApi(item));
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.MOCK_ADO_PORT) || 4010;
  createMockAdoApp().listen(port, () => {
    console.log(`Mock Azure DevOps on http://localhost:${port}  (org: ${MOCK_ORG}, PAT: ${MOCK_PAT})`);
  });
}
