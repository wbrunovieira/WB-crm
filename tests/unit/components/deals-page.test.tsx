/**
 * /deals components: status tabs, quick filters, empty state, summary strip, the list's
 * sections (won/lost collapsed), the single schedule modal (B7) and the row menu actions.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { DealListItem } from '@/types/deal';
import type { StageInfo } from '@/lib/deals-summary';

const nav = vi.hoisted(() => ({ search: '', push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/deals',
  useRouter: () => ({ push: nav.push, replace: nav.replace, refresh: nav.refresh }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'admin', accessToken: 't' } } }) }));
const mutations = vi.hoisted(() => ({ update: vi.fn(() => Promise.resolve({})), remove: vi.fn(() => Promise.resolve({})), stage: vi.fn(() => Promise.resolve({})) }));
vi.mock('@/hooks/deals/use-deals', () => ({
  useUpdateDeal: () => ({ mutateAsync: mutations.update, isPending: false }),
  useDeleteDeal: () => ({ mutateAsync: mutations.remove, isPending: false }),
  useUpdateDealStage: () => ({ mutateAsync: mutations.stage, isPending: false }),
}));
vi.mock('@/hooks/pipelines/use-pipelines', () => ({ usePipelines: () => ({ data: [], isLoading: false }) }));
vi.mock('@/lib/api-client', () => ({ apiFetch: () => Promise.resolve([]) }));
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/activities/ScheduleNextActivityModal', () => ({
  ScheduleNextActivityModal: ({ previousActivity }: { previousActivity: { dealTitle: string } }) => (
    <div role="dialog" aria-label="Agendar próxima atividade">{previousActivity.dealTitle}</div>
  ),
}));

import { DealsStatusTabs } from '@/components/deals/DealsStatusTabs';
import { DealsQuickFilters } from '@/components/deals/DealsQuickFilters';
import { DealsEmptyState } from '@/components/deals/DealsEmptyState';
import { DealsSummaryStrip } from '@/components/deals/DealsSummaryStrip';
import { DealsList, type DealsListProps } from '@/components/deals/DealsList';
import { DealActionsProvider } from '@/components/deals/DealActions';
import { DealRowMenu } from '@/components/deals/DealRowMenu';
import { DealsKanban } from '@/components/deals/DealsKanban';
import { DealsSearch } from '@/components/deals/DealsSearch';
import { DealStageSelect } from '@/components/deals/DealStageSelect';
import { activeFilterChips } from '@/lib/deals-url';

const TODAY = '2026-12-29';
const STAGES: StageInfo[] = [
  { id: 'qual', name: 'Qualificação', order: 1, probability: 10, pipelineId: 'p1' },
  { id: 'prop', name: 'Proposta', order: 2, probability: 30, pipelineId: 'p1' },
  { id: 'won', name: 'Ganho', order: 3, probability: 100, pipelineId: 'p1' },
  { id: 'lost', name: 'Perdido', order: 4, probability: 0, pipelineId: 'p1' },
];

function deal(id: string, o: Partial<DealListItem> & { stageId?: string } = {}): DealListItem {
  const st = STAGES.find((s) => s.id === (o.stageId ?? 'qual'))!;
  return {
    id, title: `Negócio ${id}`, value: 1000, currency: 'BRL', status: 'open', expectedCloseDate: null, closedAt: null,
    contact: { id: `c-${id}`, name: `Contato ${id}` }, organization: { id: `o-${id}`, name: `Empresa ${id}` },
    createdAt: '2026-12-01T12:00:00Z', updatedAt: '2026-12-28T12:00:00Z',
    nextActivity: { id: `a-${id}`, subject: `Retorno ${id}`, type: 'call', dueDate: '2026-12-30T13:00:00Z' },
    ...o,
    stage: { id: st.id, name: st.name, probability: st.probability, pipeline: { id: 'p1', name: 'Vendas' } },
  };
}

beforeEach(() => {
  nav.search = '';
  nav.push.mockClear();
  nav.refresh.mockClear();
  mutations.update.mockClear();
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

describe('DealsStatusTabs', () => {
  it('marks Todos current by default and keeps other params; won/lost drop the quick filter and the stage', () => {
    render(<DealsStatusTabs params={{ search: 'site', focus: 'stalled', stageId: 'prop' }} />);
    expect(screen.getByRole('link', { name: /Todos/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Abertos/ })).toHaveAttribute('href', '/deals?search=site&stageId=prop&focus=stalled&status=open');
    expect(screen.getByRole('link', { name: /Ganhos/ })).toHaveAttribute('href', '/deals?search=site&status=won');
    expect(screen.getByRole('link', { name: /Todos/ })).toHaveAttribute('href', '/deals?search=site&stageId=prop&focus=stalled');
  });
});

describe('DealsQuickFilters', () => {
  it('is a pressed-state group; the active one links to "off", others switch focus', () => {
    render(<DealsQuickFilters params={{ status: 'open', focus: 'stalled' }} counts={{ stalled: 4, 'overdue-close': 2 }} />);
    expect(screen.getByRole('group', { name: 'Atalhos' })).toBeInTheDocument();
    const stalled = screen.getByRole('link', { name: /Parados/ });
    expect(stalled).toHaveAttribute('aria-pressed', 'true');
    expect(stalled).toHaveAttribute('href', '/deals?status=open');
    expect(screen.getByRole('link', { name: /Previsão vencida/ })).toHaveAttribute('href', '/deals?status=open&focus=overdue-close');
    expect(screen.getByRole('link', { name: /Previsão vencida/ })).toHaveTextContent('2');
  });
});

describe('DealsEmptyState', () => {
  it('explains the applied filters and offers to clear them', () => {
    const params = { status: 'open', valueRange: '500-1500' };
    render(<DealsEmptyState params={params} chips={activeFilterChips(params)} />);
    expect(screen.getByRole('heading', { name: 'Nenhum negócio encontrado' })).toBeInTheDocument();
    expect(screen.getByText('Filtros aplicados: Abertos · Valor: R$ 500 – 1.500.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/deals?status=open');
  });

  it('without filters invites to create a deal', () => {
    render(<DealsEmptyState params={{ status: 'open' }} chips={[]} />);
    expect(screen.getByRole('heading', { name: 'Nenhum negócio aberto' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Novo negócio' })).toHaveAttribute('href', '/deals/new');
  });
});

describe('DealsSummaryStrip', () => {
  const deals = [
    deal('1', { value: 1000 }),
    deal('2', { value: 3000, stageId: 'prop' }),
    deal('3', { value: 500, status: 'won', stageId: 'won' }),
    deal('4', { value: 7000, status: 'lost', stageId: 'lost' }),
  ];

  it('Todos: separate open/won/lost figures, win rate and weighted value; bar in pipeline order', () => {
    render(<DealsSummaryStrip deals={deals} barDeals={deals} status="all" period="Dezembro 2026" stages={STAGES} params={{}} />);
    const strip = screen.getByRole('region', { name: 'Resumo dos negócios' });
    expect(within(strip).getByText('Dezembro 2026')).toBeInTheDocument();
    expect(within(strip).getByTitle(/não dependem do mês/)).toHaveTextContent('Abertos2R$ 4.000');
    expect(within(strip).getByTitle(/ganhos ·/)).toHaveTextContent('Ganhos1R$ 500');
    expect(within(strip).getByTitle(/perdidos ·/)).toHaveTextContent('Perdidos1R$ 7.000');
    expect(within(strip).getByText('50%')).toBeInTheDocument();
    expect(within(strip).getByTitle(/probabilidade/)).toHaveTextContent('PonderadoR$ 1.000'); // 1000×10% + 3000×30%
    const bar = within(strip).getByRole('navigation', { name: 'Negócios abertos por estágio' });
    const links = within(bar).getAllByRole('link');
    expect(links.map((l) => l.textContent?.replace(/\u00a0/g, ' '))).toEqual(['Qualificação1·R$ 1.000', 'Proposta1·R$ 3.000']);
    expect(links[1]).toHaveAttribute('href', '/deals?stageId=prop');
  });

  it('Abertos tab: only open figures; a selected stage links back to "all stages"', () => {
    render(<DealsSummaryStrip deals={deals.slice(0, 2)} barDeals={deals.slice(0, 2)} status="open" period="Agora" stages={STAGES} params={{ status: 'open', stageId: 'qual' }} />);
    expect(screen.queryByText('Ganhos')).not.toBeInTheDocument();
    expect(screen.getByText('Ponderado')).toBeInTheDocument();
    const selected = screen.getByRole('link', { name: /Qualificação/ });
    expect(selected).toHaveAttribute('aria-current', 'true');
    expect(selected).toHaveAttribute('href', '/deals?status=open');
  });

  it.each([{ focus: 'stalled' }, { stageId: 'qual' }])('Todos with %o hides won/lost instead of showing a false zero', (params) => {
    render(<DealsSummaryStrip deals={deals.slice(0, 1)} barDeals={deals.slice(0, 2)} status="all" period="Dezembro 2026" stages={STAGES} params={params} />);
    expect(screen.queryByText('Ganhos')).not.toBeInTheDocument();
    expect(screen.queryByText('Perdidos')).not.toBeInTheDocument();
  });

  it('renders the period control instead of the text when given', () => {
    render(<DealsSummaryStrip deals={deals} barDeals={deals} status="all" period="Dezembro 2026" stages={STAGES} params={{}} periodControl={<button>stepper</button>} />);
    expect(screen.getByRole('button', { name: 'stepper' })).toBeInTheDocument();
    expect(screen.queryByText('Dezembro 2026')).not.toBeInTheDocument();
  });
});

function renderList(props: Partial<DealsListProps> = {}) {
  const base: DealsListProps = {
    deals: [], status: 'all', groupBy: 'none', displayMode: 'table', month: '2026-12', today: TODAY, stages: STAGES,
    isAdmin: false, currentUserId: 'u1', sharedUsersMap: {}, ...props,
  };
  return render(<DealActionsProvider><DealsList {...base} /></DealActionsProvider>);
}

describe('DealsList', () => {
  const deals = [
    deal('1', { nextActivity: null }),
    deal('2'),
    deal('3', { status: 'won', stageId: 'won', closedAt: '2026-12-10T12:00:00Z' }),
    deal('4', { status: 'lost', stageId: 'lost', closedAt: '2026-12-11T12:00:00Z' }),
  ];

  it('Todos: open deals first, won/lost of the month collapsed with counts', () => {
    renderList({ deals });
    expect(screen.getByText('Abertos')).toBeInTheDocument();
    const won = screen.getByRole('button', { name: /Ganhos em dezembro/ });
    const lost = screen.getByRole('button', { name: /Perdidos em dezembro/ });
    expect(won).toHaveAttribute('aria-expanded', 'false');
    expect(lost).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(won);
    expect(won).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows "Agendar" only when the API says there is no next activity (B1), and the activity otherwise', () => {
    renderList({ deals: [deal('1', { nextActivity: null }), deal('2'), deal('3', { nextActivity: undefined })], status: 'open' });
    const table = screen.getAllByRole('table')[0];
    expect(within(table).getAllByRole('button', { name: /Agendar/ })).toHaveLength(1);
    expect(within(table).getByRole('link', { name: /Retorno 2/ })).toHaveAttribute('href', '/activities/a-2');
  });

  it('marks the default order on the "Próxima atividade" column', () => {
    renderList({ deals: [deal('1')], status: 'open' });
    expect(screen.getAllByRole('columnheader', { name: 'Próxima atividade' })[0]).toHaveAttribute('aria-sort', 'ascending');
  });

  it('opens the schedule modal from a grouped view too (B7)', async () => {
    renderList({ deals: [deal('1', { nextActivity: null })], groupBy: 'stage' });
    fireEvent.click(within(screen.getAllByRole('table')[0]).getByRole('button', { name: /Agendar/ }));
    expect(await screen.findByRole('dialog', { name: 'Agendar próxima atividade' })).toHaveTextContent('Negócio 1');
  });

  it('cards mode renders one card per deal', () => {
    renderList({ deals: deals.slice(0, 2), status: 'open', displayMode: 'cards' });
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
});

describe('DealRowMenu', () => {
  const renderMenu = (d: DealListItem, moveStages?: StageInfo[]) =>
    render(<DealActionsProvider><DealRowMenu deal={d} moveStages={moveStages} /></DealActionsProvider>);

  it('open deal: win/lose; lost asks for confirmation and sends the same payload as before', async () => {
    renderMenu(deal('9', { expectedCloseDate: '2027-01-15T00:00:00.000Z' }));
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    expect(screen.getByRole('menuitem', { name: 'Marcar como ganho' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Marcar como perdido' }));
    expect(screen.getByText('Marcar "Negócio 9" como perdido?')).toBeInTheDocument();
    expect(mutations.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como perdido' }));
    await waitFor(() => expect(mutations.update).toHaveBeenCalledWith(expect.objectContaining({
      id: '9', status: 'lost', title: 'Negócio 9', stageId: 'qual', contactId: 'c-9', organizationId: 'o-9', expectedCloseDate: '2027-01-15',
    })));
    expect(nav.refresh).toHaveBeenCalled();
  });

  it('closed deal: offers "Reabrir negócio" instead', () => {
    renderMenu(deal('8', { status: 'won', stageId: 'won' }));
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    expect(screen.queryByRole('menuitem', { name: 'Marcar como ganho' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Reabrir negócio' })).toBeInTheDocument();
  });

  it('kanban: "Mover para" lists the other stages and moves the deal', async () => {
    renderMenu(deal('7'), STAGES);
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    expect(screen.queryByRole('menuitem', { name: /Mover para Qualificação/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /Mover para Proposta/ }));
    await waitFor(() => expect(mutations.stage).toHaveBeenCalledWith({ id: '7', stageId: 'prop' }));
  });

  it('kanban: "Mover para Perdido" asks for confirmation', async () => {
    mutations.stage.mockClear();
    renderMenu(deal('3'), STAGES);
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Mover para Perdido/ }));
    expect(mutations.stage).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Marcar como perdido' }));
    await waitFor(() => expect(mutations.stage).toHaveBeenCalledWith({ id: '3', stageId: 'lost' }));
  });

  it('is rendered outside its container, so a scrolling board cannot clip it', () => {
    const { container } = renderMenu(deal('5'));
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    expect(container).not.toContainElement(screen.getByRole('menu'));
  });

  it('confirm dialog: starts on Cancelar, Tab stays inside, Esc cancels and returns the focus', async () => {
    renderMenu(deal('4'));
    const trigger = screen.getByRole('button', { name: /Ações do negócio/ });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Marcar como perdido' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Marcar como perdido' });
    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' });
    expect(cancel).toHaveFocus();
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(within(dialog).getByRole('button', { name: 'Marcar como perdido' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(mutations.update).not.toHaveBeenCalled();
  });

  it('Esc closes the menu', () => {
    renderMenu(deal('6'));
    fireEvent.click(screen.getByRole('button', { name: /Ações do negócio/ }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('DealsKanban', () => {
  it('shows a reopened deal that still sits in the Ganho stage', () => {
    render(<DealActionsProvider><DealsKanban deals={[deal('1'), deal('2', { stageId: 'won' })]} stages={STAGES} pipelineName="Vendas" today={TODAY} /></DealActionsProvider>);
    expect(within(screen.getByRole('region', { name: 'Ganho: 1 negócio' })).getByText('Negócio 2')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
});

describe('DealStageSelect', () => {
  it('Perdido asks first: cancelling changes nothing, confirming moves; other stages do not ask', async () => {
    mutations.stage.mockClear();
    render(<DealStageSelect dealId="1" currentStageId="qual" stages={STAGES} dealTitle="Negócio 1" />);
    const select = screen.getByRole('combobox', { name: 'Estágio de Negócio 1' });
    fireEvent.change(select, { target: { value: 'lost' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(mutations.stage).not.toHaveBeenCalled();
    expect(select).toHaveValue('qual');

    fireEvent.change(select, { target: { value: 'lost' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como perdido' }));
    await waitFor(() => expect(mutations.stage).toHaveBeenCalledWith({ id: '1', stageId: 'lost' }));

    fireEvent.change(select, { target: { value: 'prop' } });
    await waitFor(() => expect(mutations.stage).toHaveBeenCalledWith({ id: '1', stageId: 'prop' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('offers the stages of other pipelines in their own group', () => {
    const other: StageInfo = { id: 'x1', name: 'Entrada', order: 1, probability: 5, pipelineId: 'p2', pipelineName: 'Parcerias' };
    render(<DealStageSelect dealId="1" currentStageId="qual" stages={[...STAGES, other]} />);
    expect(within(screen.getByRole('group', { name: 'Pipeline Parcerias' })).getByRole('option', { name: 'Entrada' })).toBeInTheDocument();
  });
});

describe('DealsSearch', () => {
  it('typing and quickly clicking a tab applies both', () => {
    vi.useFakeTimers();
    try {
      nav.replace.mockClear();
      const ui = (key: string) => <div><DealsSearch key="s" /><a href="#ganhos">Ganhos {key}</a></div>;
      const { rerender } = render(ui('a'));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Site' } });
      fireEvent.click(screen.getByRole('link'));
      vi.advanceTimersByTime(400); // the navigation is still in flight
      expect(nav.replace).not.toHaveBeenCalled();
      nav.search = 'status=won';
      rerender(ui('b'));
      expect(nav.replace).toHaveBeenCalledTimes(1);
      expect(nav.replace).toHaveBeenCalledWith('/deals?status=won&search=Site', { scroll: false });
    } finally {
      vi.useRealTimers();
    }
  });
});
