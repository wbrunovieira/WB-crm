/**
 * /deals URL contract: every legacy param keeps working, the UI sort keys are translated
 * to what the backend accepts (B3/B4), and chips/clear links touch only their own param.
 */
import { describe, it, expect } from 'vitest';
import {
  activeFilterChips, buildHref, clearFiltersHref, focusApplies, getFocus, getStatus, getView, monthLabel,
  periodLabel, selectedMonth, shiftMonth, toBackendQuery, toBackendSort, valueBucketOf, valueRangeLabel,
} from '@/lib/deals-url';

const TODAY = '2026-12-29';

describe('getStatus / getView', () => {
  it('no status param means the "Todos" tab (legacy default)', () => {
    expect(getStatus({})).toBe('all');
    expect(getStatus({ status: 'open' })).toBe('open');
    expect(getStatus({ status: 'bogus' })).toBe('all');
  });

  it('view defaults to list', () => {
    expect(getView({})).toBe('list');
    expect(getView({ view: 'kanban' })).toBe('kanban');
  });
});

describe('buildHref', () => {
  it('keeps known params, applies changes and drops unknown keys', () => {
    // Arrange
    const current = new URLSearchParams('status=open&search=site&junk=1');

    // Act
    const href = buildHref(current, { valueRange: '0-500', search: null });

    // Assert
    expect(href).toBe('/deals?status=open&valueRange=0-500');
  });

  it('returns the bare path when nothing is left', () => {
    expect(buildHref({ focus: 'stalled' }, { focus: null })).toBe('/deals');
  });
});

describe('clearFiltersHref', () => {
  it('keeps status, view, month, pipeline and display mode; clears filters', () => {
    const href = clearFiltersHref({
      status: 'won', view: 'list', closedMonth: '2026-11', pipelineId: 'p1', displayMode: 'cards',
      search: 'x', valueRange: '0-500', owner: 'mine', focus: 'stalled', stageId: 's1', groupBy: 'stage',
    });
    expect(href).toBe('/deals?view=list&status=won&closedMonth=2026-11&displayMode=cards&pipelineId=p1');
  });
});

describe('toBackendSort / toBackendQuery', () => {
  it('maps every UI sort key to a valid backend field and order', () => {
    expect(toBackendSort('createdAt')).toEqual({ sortBy: 'createdAt', sortOrder: 'desc' });
    expect(toBackendSort('value-desc')).toEqual({ sortBy: 'value', sortOrder: 'desc' });
    expect(toBackendSort('value-asc')).toEqual({ sortBy: 'value', sortOrder: 'asc' });
    expect(toBackendSort('title')).toEqual({ sortBy: 'title', sortOrder: 'asc' });
    expect(toBackendSort('expectedCloseDate')).toEqual({ sortBy: 'expectedCloseDate', sortOrder: 'asc' });
    expect(toBackendSort('updated')).toEqual({ sortBy: 'updatedAt', sortOrder: 'asc' });
    expect(toBackendSort('next')).toBeNull();
    expect(toBackendSort(undefined)).toBeNull();
  });

  it('never sends "value-desc" as a column name (the bug that emptied the page)', () => {
    const qs = toBackendQuery({ sortBy: 'value-desc' });
    expect(qs.get('sortBy')).toBe('value');
    expect(qs.get('sortOrder')).toBe('desc');
  });

  it('passes the list filters through and keeps stage/focus client-side', () => {
    const qs = toBackendQuery({
      status: 'open', search: 'site', valueRange: '500-1500', owner: 'u1', closedMonth: '2026-11', stageId: 's1', focus: 'stalled',
    });
    expect(Object.fromEntries(qs)).toEqual({ status: 'open', search: 'site', valueRange: '500-1500', owner: 'u1', closedMonth: '2026-11' });
  });

  it('omits status on the Todos tab and "all" owner/value', () => {
    expect(toBackendQuery({ owner: 'all', valueRange: 'all' }).toString()).toBe('');
  });

  it('kanban always asks for open deals and ignores the month', () => {
    const qs = toBackendQuery({ view: 'kanban', status: 'won', closedMonth: '2026-11' });
    expect(qs.get('status')).toBe('open');
    expect(qs.has('closedMonth')).toBe(false);
  });
});

describe('value ranges', () => {
  it('labels the new buckets and legacy bookmarks', () => {
    expect(valueRangeLabel('500-1500')).toBe('R$ 500 – 1.500');
    expect(valueRangeLabel('0-10000')).toBe('Até R$ 10.000');
    expect(valueRangeLabel('100000+')).toBe('Acima de R$ 100.000');
    expect(valueRangeLabel('200-900')).toBe('R$ 200 – 900');
    expect(valueRangeLabel('weird')).toBe('weird');
  });

  it('puts a value in the same bucket the filter uses', () => {
    expect(valueBucketOf(180).value).toBe('0-500');
    expect(valueBucketOf(500).value).toBe('500-1500');
    expect(valueBucketOf(3000).value).toBe('3000-100000000');
  });
});

describe('quick filters', () => {
  it('only accepts known focus keys', () => {
    expect(getFocus({ focus: 'stalled' })).toBe('stalled');
    expect(getFocus({ focus: 'nope' })).toBeNull();
  });

  it('apply on Abertos, Todos and kanban, not on Ganhos/Perdidos', () => {
    expect(focusApplies({})).toBe(true);
    expect(focusApplies({ status: 'open' })).toBe(true);
    expect(focusApplies({ status: 'won' })).toBe(false);
    expect(focusApplies({ status: 'won', view: 'kanban' })).toBe(true);
  });
});

describe('months', () => {
  it('shifts across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('labels months in pt-BR', () => {
    expect(monthLabel('2026-12')).toBe('Dezembro 2026');
  });

  it('defaults to the current month and accepts "all"', () => {
    expect(selectedMonth({}, TODAY)).toBe('2026-12');
    expect(selectedMonth({ closedMonth: 'all' }, TODAY)).toBe('all');
    expect(selectedMonth({ closedMonth: '2026-10' }, TODAY)).toBe('2026-10');
    expect(selectedMonth({ closedMonth: 'garbage' }, TODAY)).toBe('2026-12');
  });

  it('names the period the figures cover', () => {
    expect(periodLabel({}, TODAY)).toBe('Dezembro 2026');
    expect(periodLabel({ closedMonth: 'all' }, TODAY)).toBe('Todos os meses');
    expect(periodLabel({ status: 'won' }, TODAY)).toBe('Todo o período');
    expect(periodLabel({ status: 'open' }, TODAY)).toBe('Agora');
  });
});

describe('activeFilterChips', () => {
  it('builds one chip per applied filter, each removing only its own param', () => {
    // Arrange
    const params = { status: 'open', search: 'site', focus: 'overdue-close', stageId: 's1', valueRange: '0-10000', owner: 'mine', groupBy: 'stage' };

    // Act
    const chips = activeFilterChips(params, { ownerLabel: () => 'Apenas meus', stageLabel: () => 'Proposta' });

    // Assert
    expect(chips.map((c) => c.label)).toEqual([
      'Busca: site', 'Previsão vencida', 'Estágio: Proposta', 'Valor: Até R$ 10.000', 'Apenas meus', 'Agrupado por estágio',
    ]);
    expect(buildHref(params, chips.find((c) => c.key === 'valueRange')!.remove)).toBe(
      '/deals?status=open&search=site&groupBy=stage&owner=mine&stageId=s1&focus=overdue-close',
    );
  });

  it('hides the focus chip where quick filters do not apply, and list-only chips in kanban', () => {
    expect(activeFilterChips({ status: 'won', focus: 'stalled' })).toEqual([]);
    expect(activeFilterChips({ view: 'kanban', stageId: 's1', groupBy: 'stage' })).toEqual([]);
  });

  it('falls back to generic labels without context', () => {
    const chips = activeFilterChips({ owner: 'u1', stageId: 's1' });
    expect(chips.map((c) => c.label)).toEqual(['Estágio: selecionado', 'Responsável']);
  });
});

describe('invalid closedMonth', () => {
  it.each(['abc', '2026-13', '2026-1'])('%s falls back to the current month and is not sent to the API', (closedMonth) => {
    expect(selectedMonth({ closedMonth }, '2026-12-29')).toBe('2026-12');
    expect(toBackendQuery({ closedMonth }).has('closedMonth')).toBe(false);
  });
});
