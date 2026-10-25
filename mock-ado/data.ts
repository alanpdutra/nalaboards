/**
 * Synthetic Azure DevOps data: one org, one project, three teams with sprints,
 * and work items with a full revision history. Everything is fictional and
 * generated from a fixed seed, so runs are reproducible.
 */

export const MOCK_ORG = 'nalalabs-demo';
export const MOCK_PAT = 'mock-pat';
export const MOCK_PROJECT = { id: 'a1b2c3d4-0000-4000-8000-000000000001', name: 'demo' };

const DAY = 24 * 60 * 60 * 1000;

export interface MockTeam { id: string; name: string; areaPath: string }
export interface MockIteration { id: string; name: string; path: string; teamId: string; start: Date; finish: Date }
export interface MockRevision { rev: number; by: string; date: Date; fields: Record<string, { oldValue?: unknown; newValue?: unknown }> }
export interface MockWorkItem {
  id: number;
  type: 'Product Backlog Item' | 'Task' | 'Bug';
  title: string;
  areaPath: string;
  iterationPath: string;
  fields: Record<string, unknown>;
  revisions: MockRevision[];
}

export const TEAMS: MockTeam[] = [
  { id: 'a1b2c3d4-0000-4000-8000-0000000000a1', name: 'Equipe Alfa', areaPath: 'demo\\Alfa' },
  { id: 'a1b2c3d4-0000-4000-8000-0000000000b2', name: 'Equipe Beta', areaPath: 'demo\\Beta' },
  { id: 'a1b2c3d4-0000-4000-8000-0000000000c3', name: 'Equipe Gama', areaPath: 'demo\\Gama' },
];

const PEOPLE = [
  'Ana Souza', 'Bruno Lima', 'Carla Mendes', 'Diego Rocha',
  'Elisa Prado', 'Fábio Nunes', 'Gabriela Torres', 'Heitor Alves',
];

const PBI_TITLES = [
  'Tela de login com SSO', 'Exportar relatório em PDF', 'Filtro avançado de processos',
  'Notificações por e-mail', 'Painel de indicadores', 'Histórico de alterações',
  'Upload de anexos', 'Busca por número do processo', 'Perfil do usuário',
  'Integração com calendário', 'Auditoria de acessos', 'Modo escuro',
];
const TASK_TITLES = ['Implementar backend', 'Criar tela', 'Escrever testes', 'Revisar código', 'Deploy em homologação'];

const PBI_FLOW = ['New', 'Approved', 'Committed', 'Done'];
const TASK_FLOW = ['To Do', 'In Progress', 'Done'];
const BUG_FLOW = ['New', 'Committed', 'Done'];

// mulberry32: tiny deterministic PRNG
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class MockAdoStore {
  teams = TEAMS;
  iterations: MockIteration[] = [];
  workItems = new Map<number, MockWorkItem>();
  private rand: () => number;
  private nextId = 1000;

  constructor(private now: Date = new Date(), seed = 42) {
    this.rand = rng(seed);
    this.buildIterations();
    this.buildWorkItems();
  }

  private pick<T>(list: T[]): T {
    return list[Math.floor(this.rand() * list.length)];
  }

  /** Two-week sprints per team: previous, current and next. */
  private buildIterations() {
    this.teams.forEach((team, teamIdx) => {
      for (let i = -1; i <= 1; i++) {
        const start = new Date(this.now.getTime() + (i * 14 - 7) * DAY);
        const finish = new Date(start.getTime() + 13 * DAY);
        const name = `Sprint ${10 + i}`;
        this.iterations.push({
          id: `a1b2c3d4-0000-4000-9000-0000000000${teamIdx}${i + 2}`,
          name,
          path: `${team.areaPath}\\${name}`,
          teamId: team.id,
          start,
          finish,
        });
      }
    });
  }

  private buildWorkItems() {
    for (const iteration of this.iterations) {
      // future sprint: planned items only, no history beyond creation
      if (iteration.start > this.now) continue;
      const team = this.teams.find(t => t.id === iteration.teamId)!;
      const pbiCount = 3 + Math.floor(this.rand() * 2);
      for (let p = 0; p < pbiCount; p++) {
        const pbi = this.createItem('Product Backlog Item', this.pick(PBI_TITLES), team, iteration);
        this.progress(pbi, iteration);
        for (let t = 0; t < 3; t++) {
          const task = this.createItem('Task', `${TASK_TITLES[t]} - ${pbi.title}`, team, iteration);
          this.progress(task, iteration);
        }
      }
      if (this.rand() > 0.4) {
        const bug = this.createItem('Bug', `Erro ao salvar em ${this.pick(PBI_TITLES)}`, team, iteration);
        this.progress(bug, iteration);
      }
    }
  }

  private flowFor(type: MockWorkItem['type']) {
    return type === 'Task' ? TASK_FLOW : type === 'Bug' ? BUG_FLOW : PBI_FLOW;
  }

  private createItem(type: MockWorkItem['type'], title: string, team: MockTeam, iteration: MockIteration): MockWorkItem {
    const id = this.nextId++;
    const by = this.pick(PEOPLE);
    const created = new Date(iteration.start.getTime() + this.rand() * DAY);
    const fields: Record<string, unknown> = {
      'System.Id': id,
      'System.TeamProject': MOCK_PROJECT.name,
      'System.AreaPath': team.areaPath,
      'System.IterationPath': iteration.path,
      'System.WorkItemType': type,
      'System.Title': title,
      'System.State': this.flowFor(type)[0],
      'System.CreatedBy': { displayName: by },
      'System.CreatedDate': created.toISOString(),
      'System.ChangedDate': created.toISOString(),
      'System.Description': `<p>Descrição fictícia de <b>${title}</b>.</p>`,
    };
    if (type === 'Task') fields['Microsoft.VSTS.Scheduling.RemainingWork'] = 2 + Math.floor(this.rand() * 6);
    else fields['Microsoft.VSTS.Scheduling.Effort'] = this.pick([1, 2, 3, 5, 8]);
    if (type === 'Product Backlog Item') fields['Microsoft.VSTS.Common.AcceptanceCriteria'] = '<ul><li>Critério fictício</li></ul>';

    const item: MockWorkItem = { id, type, title, areaPath: team.areaPath, iterationPath: iteration.path, fields, revisions: [] };
    const initial: MockRevision['fields'] = {};
    for (const [k, v] of Object.entries(fields)) initial[k] = { newValue: v };
    item.revisions.push({ rev: 1, by, date: created, fields: initial });
    this.workItems.set(id, item);
    return item;
  }

  /** Apply a change as a new revision, like ADO does. */
  applyChange(item: MockWorkItem, by: string, date: Date, changes: Record<string, unknown>) {
    const fields: MockRevision['fields'] = {};
    for (const [k, v] of Object.entries(changes)) {
      fields[k] = { oldValue: item.fields[k], newValue: v };
      item.fields[k] = v;
    }
    const prevDate = item.fields['System.ChangedDate'];
    fields['System.ChangedDate'] = { oldValue: prevDate, newValue: date.toISOString() };
    item.fields['System.ChangedDate'] = date.toISOString();
    item.revisions.push({ rev: item.revisions.length + 1, by, date, fields });
  }

  /** Simulate a sprint's worth of history up to "now". */
  private progress(item: MockWorkItem, iteration: MockIteration) {
    const end = Math.min(this.now.getTime(), iteration.finish.getTime());
    const flow = this.flowFor(item.type);
    const isPast = iteration.finish < this.now;
    const targetStep = isPast ? flow.length - 1 : Math.floor(this.rand() * flow.length);
    let t = (item.revisions[0].date as Date).getTime();
    const assignee = this.pick(PEOPLE);

    t += this.rand() * DAY;
    if (t < end) this.applyChange(item, this.pick(PEOPLE), new Date(t), { 'System.AssignedTo': { displayName: assignee } });

    for (let step = 1; step <= targetStep; step++) {
      t += (0.5 + this.rand() * 2) * DAY;
      if (t >= end) break;
      const change: Record<string, unknown> = { 'System.State': flow[step] };
      if (item.type === 'Task') {
        const remaining = item.fields['Microsoft.VSTS.Scheduling.RemainingWork'] as number;
        // Done tasks always end at 0 — exercises the "0 is a real value" case
        change['Microsoft.VSTS.Scheduling.RemainingWork'] =
          flow[step] === 'Done' ? 0 : Math.max(1, remaining - 1 - Math.floor(this.rand() * 2));
      }
      this.applyChange(item, assignee, new Date(t), change);
    }
  }

  /** Advance a few open items by one state at the current time (POST /_mock/tick). */
  tick(count = 3, at: Date = new Date()) {
    const open = [...this.workItems.values()].filter(i => {
      const flow = this.flowFor(i.type);
      return i.fields['System.State'] !== flow[flow.length - 1];
    });
    const touched: number[] = [];
    for (let n = 0; n < count && open.length > 0; n++) {
      const item = open.splice(Math.floor(this.rand() * open.length), 1)[0];
      const flow = this.flowFor(item.type);
      const next = flow[flow.indexOf(item.fields['System.State'] as string) + 1];
      const change: Record<string, unknown> = { 'System.State': next };
      if (item.type === 'Task' && next === 'Done') change['Microsoft.VSTS.Scheduling.RemainingWork'] = 0;
      this.applyChange(item, this.pick(PEOPLE), at, change);
      touched.push(item.id);
    }
    return touched;
  }
}
