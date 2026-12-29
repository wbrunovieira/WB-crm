/**
 * /deals list logic: no false "no activity" alarms (B1), figures never mix statuses (B5),
 * stage order follows the pipeline (B8), "needs action first" default order and grouping.
 */
import { describe, it, expect } from 'vitest';
import {
  compareNeedsAction, dealSignals, groupDeals, idleLabel, matchesFocus, matchesSearch, relativeDueLabel, shortDate,
  sortDeals, stageBar, summarizeDeals, terminalStageIds, type StageInfo,
} from '@/lib/deals-summary';
import type { DealListItem } from '@/types/deal';

const TODAY = '2026-12-29';

const STAGES: StageInfo[] = [
  { id: 'qual', name: 'Qualificação', order: 1, probability: 10, pipelineId: 'p1' },
  { id: 'prop', name: 'Proposta', order: 2, probability: 30, pipelineId: 'p1' },
  { id: 'neg', name: 'Negociação', order: 3, probability: 60, pipelineId: 'p1' },
  { id: 'won', name: 'Ganho', order: 4, probability: 100, pipelineId: 'p1' },
  { id: 'lost', name: 'Perdido', order: 5, probability: 0, pipelineId: 'p1' },
];

let seq = 0;
function deal(overrides: Partial<DealListItem> = {}): DealListItem {
  const stageId = overrides.stage?.id ?? 'qual';
  const st = STAGES.find((s) => s.id === stageId)!;
  seq += 1;
  return {
    id: `d${seq}`,
    title: `Deal ${seq}`,
    value: 1000,
    currency: 'BRL',
    status: 'open',
    expectedCloseDate: null,
    closedAt: null,
    contact: null,
    organization: null,
    createdAt: '2026-12-01T12:00:00Z',
    updatedAt: '2026-12-28T12:00:00Z',
    nextActivity: { id: `a${seq}`, subject: 'Retorno', type: 'call', dueDate: '2026-12-30T13:00:00Z' },
    ...overrides,
    stage: { id: st.id, name: st.name, probability: st.probability, pipeline: { id: 'p1', name: 'Vendas' } },
  };
}

describe('dealSignals', () => {
  it('does NOT flag "no activity" when the API did not send the field (B1)', () => {
    const s = dealSignals(deal({ nextActivity: undefined }), TODAY);
    expect(s.noActivity).toBe(false);
    expect(s.tone).toBe('none');
  });

  it('flags an open deal whose next activity is explicitly null', () => {
    const s = dealSignals(deal({ nextActivity: null }), TODAY);
    expect(s.noActivity).toBe(true);
    expect(s.tone).toBe('alert');
  });

  it('detects overdue activity, overdue close, closing this month and stalled', () => {
    const s = dealSignals(
      deal({
        nextActivity: { id: 'a', subject: 'x', type: 'call', dueDate: '2026-12-20T13:00:00Z' },
        expectedCloseDate: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00Z',
      }),
      TODAY,
    );
    expect(s).toMatchObject({ activityOverdue: true, closeOverdue: true, stalled: true, idleDays: 28, tone: 'alert' });
    expect(dealSignals(deal({ expectedCloseDate: '2026-12-31T00:00:00.000Z' }), TODAY).closingThisMonth).toBe(true);
  });

  it('marks stalled deals amber and won deals green; closed deals never alert', () => {
    expect(dealSignals(deal({ updatedAt: '2026-12-01T12:00:00Z' }), TODAY).tone).toBe('stalled');
    expect(dealSignals(deal({ status: 'won', nextActivity: null }), TODAY).tone).toBe('won');
    expect(dealSignals(deal({ status: 'lost', nextActivity: null }), TODAY).tone).toBe('none');
  });

  it('handles a missing updatedAt', () => {
    expect(dealSignals(deal({ updatedAt: undefined }), TODAY).idleDays).toBeNull();
  });
});

describe('matchesFocus / matchesSearch', () => {
  it('filters open deals by each quick filter', () => {
    const none = deal({ nextActivity: null });
    const late = deal({ expectedCloseDate: '2026-12-01T00:00:00.000Z' });
    const soon = deal({ expectedCloseDate: '2026-12-31T00:00:00.000Z' });
    const stale = deal({ updatedAt: '2026-11-01T12:00:00Z' });
    const won = deal({ status: 'won', nextActivity: null });
    const all = [none, late, soon, stale, won];
    expect(all.filter((d) => matchesFocus(d, 'no-activity', TODAY))).toEqual([none]);
    expect(all.filter((d) => matchesFocus(d, 'overdue-close', TODAY))).toEqual([late]);
    expect(all.filter((d) => matchesFocus(d, 'closing-month', TODAY))).toEqual([soon]);
    expect(all.filter((d) => matchesFocus(d, 'stalled', TODAY))).toEqual([stale]);
    expect(all.filter((d) => matchesFocus(d, null, TODAY))).toHaveLength(5);
  });

  it('searches title, company and contact', () => {
    const d = deal({ title: 'Site', organization: { id: 'o', name: 'Padaria Pão' }, contact: { id: 'c', name: 'Marcos' } });
    expect(matchesSearch(d, 'padaria')).toBe(true);
    expect(matchesSearch(d, 'marc')).toBe(true);
    expect(matchesSearch(d, 'zzz')).toBe(false);
    expect(matchesSearch(d, undefined)).toBe(true);
  });
});

describe('sortDeals', () => {
  it('default: no activity first, then overdue, then soonest; closed after, newest close first', () => {
    // Arrange
    const later = deal({ title: 'later', nextActivity: { id: 'a', subject: 's', type: 'call', dueDate: '2027-01-10T13:00:00Z' } });
    const sooner = deal({ title: 'sooner', nextActivity: { id: 'b', subject: 's', type: 'call', dueDate: '2026-12-30T13:00:00Z' } });
    const overdue = deal({ title: 'overdue', nextActivity: { id: 'c', subject: 's', type: 'call', dueDate: '2026-12-01T13:00:00Z' } });
    const none = deal({ title: 'none', nextActivity: null });
    const wonOld = deal({ title: 'wonOld', status: 'won', closedAt: '2026-12-02T12:00:00Z' });
    const wonNew = deal({ title: 'wonNew', status: 'won', closedAt: '2026-12-20T12:00:00Z' });

    // Act
    const out = sortDeals([wonOld, later, sooner, wonNew, overdue, none], undefined, TODAY);

    // Assert
    expect(out.map((d) => d.title)).toEqual(['none', 'overdue', 'sooner', 'later', 'wonNew', 'wonOld']);
  });

  it('keeps the server order for an explicit backend sort', () => {
    const a = deal({ value: 1 }), b = deal({ value: 9 });
    expect(sortDeals([a, b], 'value-asc', TODAY)).toEqual([a, b]);
  });

  it('breaks ties by overdue close and then by staleness', () => {
    const cmp = compareNeedsAction(TODAY);
    const base = { nextActivity: null };
    const closeLate = deal({ ...base, expectedCloseDate: '2026-12-01T00:00:00.000Z' });
    const stale = deal({ ...base, updatedAt: '2026-11-01T12:00:00Z' });
    const fresh = deal({ ...base });
    expect([fresh, stale, closeLate].sort(cmp)).toEqual([closeLate, stale, fresh]);
  });
});

describe('summarizeDeals', () => {
  it('keeps open, won and lost apart and weights open value by stage probability (B5)', () => {
    // Arrange
    const deals = [
      deal({ value: 1000, stage: { id: 'qual' } as DealListItem['stage'] }),
      deal({ value: 2000, stage: { id: 'neg' } as DealListItem['stage'] }),
      deal({ value: 500, status: 'won' }),
      deal({ value: 300, status: 'won' }),
      deal({ value: 7000, status: 'lost' }),
    ];

    // Act
    const sum = summarizeDeals(deals, 'BRL', STAGES);

    // Assert
    expect(sum.open).toEqual({ count: 2, total: 3000, weighted: 100 + 1200 });
    expect(sum.won).toEqual({ count: 2, total: 800, avg: 400 });
    expect(sum.lost).toEqual({ count: 1, total: 7000 });
    expect(sum.winRate).toBeCloseTo(2 / 3);
  });

  it('has no win rate when nothing closed', () => {
    expect(summarizeDeals([deal()], 'BRL', STAGES).winRate).toBeNull();
  });
});

describe('stage order (B8)', () => {
  it('treats the last 100 %/0 % stages as terminal', () => {
    expect(Array.from(terminalStageIds(STAGES)).sort()).toEqual(['lost', 'won']);
  });

  it('builds the bar in pipeline order', () => {
    const deals = [
      deal({ stage: { id: 'neg' } as DealListItem['stage'], value: 5000 }),
      deal({ stage: { id: 'qual' } as DealListItem['stage'], value: 100 }),
      deal({ stage: { id: 'won' } as DealListItem['stage'] }),
      deal({ stage: { id: 'qual' } as DealListItem['stage'], value: 200 }),
    ];
    expect(stageBar(deals, 'BRL', STAGES).map((b) => [b.stage.name, b.count, b.total])).toEqual([
      ['Qualificação', 2, 300],
      ['Negociação', 1, 5000],
      ['Ganho', 1, 1000],
    ]);
  });

  it('includes open deals sitting in a terminal stage (reopened), so the bar adds up', () => {
    const list = [deal(), deal({ stage: { id: 'won' } as DealListItem['stage'] })];
    expect(stageBar(list, 'BRL', STAGES).map((b) => b.stage.id)).toEqual(['qual', 'won']);
  });

  it('default order does not depend on the input order when only some deals have a due date', () => {
    const next = (dueDate: string | null) => ({ id: 'x', subject: 's', type: 'call', dueDate }) as DealListItem['nextActivity'];
    const soon = deal({ nextActivity: next('2026-12-30T13:00:00Z') });
    const none = deal({ nextActivity: next(null), updatedAt: '2026-12-20T12:00:00Z' });
    const late = deal({ nextActivity: next('2027-01-28T13:00:00Z'), updatedAt: '2026-12-10T12:00:00Z' });
    const expected = [soon.id, late.id, none.id];
    for (const input of [[soon, none, late], [late, none, soon], [none, late, soon], [none, soon, late]]) {
      expect(sortDeals(input, undefined, TODAY).map((d) => d.id)).toEqual(expected);
    }
  });
});

describe('groupDeals', () => {
  it('groups by stage in pipeline order (not by total value)', () => {
    const deals = [
      deal({ stage: { id: 'lost' } as DealListItem['stage'], status: 'lost', value: 99999 }),
      deal({ stage: { id: 'prop' } as DealListItem['stage'] }),
      deal({ stage: { id: 'qual' } as DealListItem['stage'] }),
    ];
    expect(groupDeals(deals, 'stage', 'BRL', STAGES).map((g) => g.label)).toEqual(['Qualificação', 'Proposta', 'Perdido']);
  });

  it('groups by status Aberto → Ganho → Perdido', () => {
    const deals = [deal({ status: 'lost' }), deal({ status: 'won' }), deal()];
    const groups = groupDeals(deals, 'status', 'BRL', STAGES);
    expect(groups.map((g) => [g.label, g.tone])).toEqual([['Abertos', 'open'], ['Ganhos', 'won'], ['Perdidos', 'lost']]);
  });

  it('groups by the new value buckets in ascending order (B6)', () => {
    const deals = [deal({ value: 3000 }), deal({ value: 180 }), deal({ value: 900 })];
    expect(groupDeals(deals, 'value', 'BRL', STAGES).map((g) => g.label)).toEqual(['Até R$ 500', 'R$ 500 – 1.500', 'Acima de R$ 3.000']);
  });

  it('prefixes the pipeline name when several pipelines are mixed', () => {
    const a = deal();
    const b = { ...deal({ stage: { id: 'prop' } as DealListItem['stage'] }), stage: { id: 'x', name: 'Briefing', pipeline: { id: 'p2', name: 'Parcerias' } } };
    expect(groupDeals([a, b], 'stage', 'BRL', STAGES).map((g) => g.label)).toEqual(['Vendas · Qualificação', 'Parcerias · Briefing']);
  });
});

describe('labels', () => {
  it('relative due dates', () => {
    expect(relativeDueLabel('2026-12-29T17:00:00Z', TODAY)).toBe('hoje 14:00');
    expect(relativeDueLabel('2026-12-30T00:00:00.000Z', TODAY)).toBe('amanhã');
    expect(relativeDueLabel('2026-12-28T15:00:00Z', TODAY)).toBe('ontem');
    expect(relativeDueLabel('2026-12-20T15:00:00Z', TODAY)).toBe('há 9 dias');
    expect(relativeDueLabel('2027-01-01T12:00:00Z', TODAY)).toMatch(/^sex 09:00$/);
    expect(relativeDueLabel('2027-02-10T00:00:00.000Z', TODAY)).toBe('10/02/27');
    expect(relativeDueLabel('2026-12-10T00:00:00.000Z', '2026-11-29')).toBe('10/12');
  });

  it('idle and short dates', () => {
    expect(idleLabel(null)).toBe('—');
    expect(idleLabel(0)).toBe('hoje');
    expect(idleLabel(3)).toBe('há 3 d');
    expect(shortDate('2026-12-05')).toBe('05/12/26');
  });
});
