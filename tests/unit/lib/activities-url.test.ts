import { describe, it, expect } from 'vitest';
import {
  buildHref, getStatus, clearFiltersHref, activeFilterChips, presetChanges, activePreset,
  groupByDay, canGroupByDay, dueParts, STATUS_TABS,
} from '@/lib/activities-url';
import { addDaysIso, weekRangeIso } from '@/lib/activity-time-windows';

const TODAY = '2026-12-24'; // a Thursday

describe('activities-url', () => {
  it('defaults to pending and maps every legacy status param', () => {
    expect(getStatus({})).toBe('pending');
    expect(getStatus({ completed: 'false' })).toBe('pending');
    expect(getStatus({ completed: 'true' })).toBe('completed');
    expect(getStatus({ completed: 'all' })).toBe('all');
    expect(getStatus({ outcome: 'failed' })).toBe('failed');
    expect(getStatus({ outcome: 'skipped' })).toBe('skipped');
  });

  it('status tab links keep other filters and swap completed/outcome', () => {
    const cur = { city: 'Osasco', type: 'call', outcome: 'failed' };
    const failedToAll = buildHref(cur, STATUS_TABS.find((t) => t.key === 'all')!.changes);
    expect(failedToAll).toBe('/activities?type=call&city=Osasco&completed=all');
    const toSkipped = buildHref({ completed: 'true', city: 'Osasco' }, STATUS_TABS.find((t) => t.key === 'skipped')!.changes);
    expect(toSkipped).toBe('/activities?city=Osasco&outcome=skipped');
  });

  it('builds hrefs from URLSearchParams and drops unknown params', () => {
    expect(buildHref(new URLSearchParams('segment=X&foo=1'), { city: 'A B' })).toBe('/activities?segment=X&city=A+B');
    expect(buildHref({}, {})).toBe('/activities');
  });

  it('renders one removable chip per filter and removal drops only that param', () => {
    const p = { segment: 'Padaria', city: 'Osasco', state: 'SP', leadSearch: 'elyon', dateFrom: TODAY, dateTo: TODAY, timeFrom: '06:00', timeTo: '12:00', showArchived: 'true', sortBy: 'subject', type: 'call', completed: 'false' };
    const chips = activeFilterChips(p, { today: TODAY });
    expect(chips.map((c) => c.label)).toEqual([
      'Lead: elyon', 'Segmento: Padaria', 'Cidade: Osasco', 'UF: SP', 'Hoje', 'Manhã', 'Inclui arquivados', 'Ordem: Assunto (A-Z)',
    ]);
    const city = chips.find((c) => c.key === 'city')!;
    const href = buildHref(p, city.remove);
    expect(href).not.toContain('city=');
    expect(href).toContain('segment=Padaria');
    expect(href).toContain('type=call');
    const date = chips.find((c) => c.key === 'date')!;
    const h2 = buildHref(p, date.remove);
    expect(h2).not.toContain('dateFrom');
    expect(h2).not.toContain('dateTo');
  });

  it('clear-all keeps only the status tab', () => {
    expect(clearFiltersHref({ completed: 'true', city: 'X', type: 'call', segment: 'Y' })).toBe('/activities?completed=true');
    expect(clearFiltersHref({ outcome: 'failed', city: 'X' })).toBe('/activities?outcome=failed');
    expect(clearFiltersHref({ city: 'X' })).toBe('/activities');
  });

  it('date presets round-trip', () => {
    expect(weekRangeIso(TODAY)).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(weekRangeIso('2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    for (const k of ['today', 'overdue', 'week'] as const) {
      const ch = presetChanges(k, TODAY);
      const p = Object.fromEntries(Object.entries(ch).filter(([, v]) => v)) as Record<string, string>;
      expect(activePreset(p, TODAY)).toBe(k);
    }
    expect(presetChanges('overdue', TODAY)).toMatchObject({ dateTo: '2026-12-23', completed: 'false' });
  });

  it('groups by day with overdue first and falls back to flat for non-date sorts', () => {
    expect(canGroupByDay(undefined)).toBe(true);
    expect(canGroupByDay('dueDate-desc')).toBe(true);
    expect(canGroupByDay('subject')).toBe(false);
    expect(canGroupByDay('created-desc')).toBe(false);
    const mk = (id: string, due: string | null, extra = {}) => ({ id, dueDate: due, completed: false, ...extra });
    const groups = groupByDay([
      mk('a', '2026-12-15T00:00:00.000Z'),
      mk('b', '2026-12-23T00:00:00.000Z'),
      mk('c', '2026-12-24T00:00:00.000Z'),
      mk('d', '2026-12-25T00:00:00.000Z'),
      mk('e', '2026-12-20T00:00:00.000Z', { completed: true }),
      mk('f', null),
    ], TODAY);
    expect(groups.map((g) => [g.label, g.tone, g.items.length])).toEqual([
      ['Atrasadas', 'overdue', 2], ['Hoje', 'today', 1], ['Amanhã', 'normal', 1], ['Domingo, 20/12', 'normal', 1], ['Sem data', 'normal', 1],
    ]);
  });

  it('reads date-only as UTC day and timed values in São Paulo time', () => {
    expect(dueParts('2026-12-24T00:00:00.000Z')).toEqual({ day: '2026-12-24', time: null });
    expect(dueParts('2026-12-24T02:30:00.000Z')).toEqual({ day: '2026-12-23', time: '23:30' });
    expect(dueParts('2026-12-24T14:00:00.000Z')).toEqual({ day: '2026-12-24', time: '11:00' });
  });
});
