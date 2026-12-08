import { describe, expect, it } from 'vitest';
import { changesOrderBy } from '../api/routes/data';
import { buildChangedItemsQuery, wiqlDate, wiqlLiteral } from '../api/services/ado';
import { formatValue, parseList, resolveTeam } from '../api/services/polling';

describe('WIQL', () => {
  it('escapes single quotes in literals', () => {
    expect(wiqlLiteral("O'Brien")).toBe("'O''Brien'");
  });

  it('formats dates with day precision', () => {
    expect(wiqlDate(new Date(2026, 0, 5, 23, 59))).toBe('01/05/2026');
  });

  it('builds the changed items query with every filter', () => {
    const query = buildChangedItemsQuery('demo', ['Bug', 'Task'], ["demo\\Alfa\\Sprint 1"], new Date(2026, 2, 1));
    expect(query).toContain("[System.TeamProject] = 'demo'");
    expect(query).toContain("[System.ChangedDate] >= '03/01/2026'");
    expect(query).toContain("[System.WorkItemType] IN ('Bug','Task')");
    expect(query).toContain("[System.IterationPath] IN ('demo\\Alfa\\Sprint 1')");
  });

  it('omits optional filters', () => {
    const query = buildChangedItemsQuery('demo', [], [], null);
    expect(query).not.toContain('ChangedDate] >=');
    expect(query).not.toContain('IN (');
  });
});

describe('polling helpers', () => {
  it('keeps 0 and false as real values', () => {
    expect(formatValue(0)).toBe('0');
    expect(formatValue(false)).toBe('false');
    expect(formatValue(null)).toBe('');
    expect(formatValue({ displayName: 'Ana Souza' })).toBe('Ana Souza');
  });

  it('parses stored JSON lists defensively', () => {
    expect(parseList(null)).toEqual([]);
    expect(parseList('["a","b"]')).toEqual(['a', 'b']);
    expect(parseList('{"a":1}')).toEqual([]);
  });

  it('maps an area path to the most specific team', () => {
    const paths = new Map([
      ['demo', 'root'],
      ['demo\\Alfa', 'alfa'],
    ]);
    expect(resolveTeam('demo\\Alfa', paths)).toBe('alfa');
    expect(resolveTeam('demo\\Alfa\\Mobile', paths)).toBe('alfa');
    expect(resolveTeam('demo\\Beta', paths)).toBe('root');
    expect(resolveTeam('outro', paths)).toBeNull();
  });
});

describe('changes sorting', () => {
  it('sorts by change or work item fields, always newest first as tiebreak', () => {
    expect(changesOrderBy('changedBy', 'asc')).toEqual([{ changedBy: 'asc' }, { changedAt: 'desc' }]);
    expect(changesOrderBy('title', 'desc')).toEqual([{ workItem: { title: 'desc' } }, { changedAt: 'desc' }]);
    expect(changesOrderBy('nope', 'asc')).toEqual([{ changedAt: 'desc' }]);
  });
});
