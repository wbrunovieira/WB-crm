/**
 * Activities toolbar: status tabs, active-filter chips (removal/clear-all build the right
 * query string), presets, filters panel, empty state and row menu.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ search: '', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/activities',
  useRouter: () => ({ push: nav.push, replace: nav.replace, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'admin', accessToken: 't' } } }) }));
vi.mock('@/hooks/activities/use-activities', () => ({
  useDeleteActivity: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarkActivityFailed: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarkActivitySkipped: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { ActivitiesStatusTabs } from '@/components/activities/ActivitiesStatusTabs';
import { ActivitiesTypeChips } from '@/components/activities/ActivitiesTypeChips';
import { ActivitiesPresets } from '@/components/activities/ActivitiesPresets';
import { ActiveFilterChips } from '@/components/activities/ActiveFilterChips';
import { ActivitiesEmptyState } from '@/components/activities/ActivitiesEmptyState';
import { ActivitiesFiltersPanel } from '@/components/activities/ActivitiesFiltersPanel';
import { ActivitiesTimeFilter } from '@/components/activities/ActivitiesTimeFilter';
import { ActivityRowMenu } from '@/components/activities/ActivityRowMenu';
import { activeFilterChips } from '@/lib/activities-url';

const TODAY = '2026-12-24';

beforeEach(() => {
  nav.search = '';
  nav.push.mockClear();
  nav.replace.mockClear();
});

describe('ActivitiesStatusTabs', () => {
  it('marks Pendentes current by default and links keep the other filters', () => {
    render(<ActivitiesStatusTabs params={{ city: 'Osasco' }} />);
    expect(screen.getByRole('link', { name: /Pendentes/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Concluídas/ })).toHaveAttribute('href', '/activities?city=Osasco&completed=true');
    expect(screen.getByRole('link', { name: /Falhadas/ })).toHaveAttribute('href', '/activities?city=Osasco&outcome=failed');
    expect(screen.getByRole('link', { name: /Todas/ })).toHaveAttribute('href', '/activities?city=Osasco&completed=all');
  });

  it('reflects outcome=failed as the current tab', () => {
    render(<ActivitiesStatusTabs params={{ outcome: 'failed' }} />);
    expect(screen.getByRole('link', { name: /Falhadas/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Pendentes/ })).not.toHaveAttribute('aria-current');
  });
});

describe('ActivitiesTypeChips', () => {
  it('selects a type and toggles it off when clicked again', () => {
    const { rerender } = render(<ActivitiesTypeChips params={{ completed: 'all' }} />);
    expect(screen.getByRole('link', { name: /Ligações/ })).toHaveAttribute('href', '/activities?completed=all&type=call');
    rerender(<ActivitiesTypeChips params={{ completed: 'all', type: 'call' }} />);
    const active = screen.getByRole('link', { name: /Ligações/ });
    expect(active).toHaveAttribute('aria-pressed', 'true');
    expect(active).toHaveAttribute('href', '/activities?completed=all');
  });
});

describe('ActivitiesPresets', () => {
  it('builds preset links and toggles the active one off', () => {
    const { rerender } = render(<ActivitiesPresets params={{}} today={TODAY} />);
    expect(screen.getByRole('link', { name: /Hoje/ })).toHaveAttribute('href', '/activities?dateFrom=2026-12-24&dateTo=2026-12-24');
    expect(screen.getByRole('link', { name: /Atrasadas/ })).toHaveAttribute('href', '/activities?dateTo=2026-12-23&completed=false');
    expect(screen.getByRole('link', { name: /Esta semana/ })).toHaveAttribute('href', '/activities?dateFrom=2026-12-21&dateTo=2026-12-27');
    rerender(<ActivitiesPresets params={{ dateFrom: TODAY, dateTo: TODAY, city: 'X' }} today={TODAY} />);
    expect(screen.getByRole('link', { name: /Hoje/ })).toHaveAttribute('href', '/activities?city=X');
  });
});

describe('ActiveFilterChips', () => {
  const params = { completed: 'true', segment: 'Padaria', city: 'Osasco', dateFrom: TODAY, dateTo: TODAY };
  const chips = activeFilterChips(params, { today: TODAY });

  it('renders nothing without filters', () => {
    const { container } = render(<ActiveFilterChips params={{}} chips={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('each chip removes only its own filter', () => {
    render(<ActiveFilterChips params={params} chips={chips} />);
    const removeCity = screen.getByRole('link', { name: 'Remover filtro: Cidade: Osasco' });
    expect(removeCity).toHaveAttribute('href', '/activities?completed=true&dateFrom=2026-12-24&dateTo=2026-12-24&segment=Padaria');
    const removeDate = screen.getByRole('link', { name: 'Remover filtro: Hoje' });
    expect(removeDate).toHaveAttribute('href', '/activities?completed=true&segment=Padaria&city=Osasco');
  });

  it('"Limpar filtros" keeps only the status tab', () => {
    render(<ActiveFilterChips params={params} chips={chips} />);
    expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/activities?completed=true');
  });
});

describe('ActivitiesEmptyState', () => {
  it('names the applied filters and offers to clear them', () => {
    const params = { outcome: 'failed', type: 'task', city: 'Curitiba' };
    render(<ActivitiesEmptyState params={params} chips={activeFilterChips(params, { today: TODAY })} />);
    expect(screen.getByText(/Filtros aplicados: falhadas · tarefas · Cidade: Curitiba/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Limpar filtros' })).toHaveAttribute('href', '/activities?outcome=failed');
    expect(screen.getByRole('link', { name: 'Nova atividade' })).toHaveAttribute('href', '/activities/new');
  });

  it('does not offer "Limpar filtros" when nothing is filtered', () => {
    render(<ActivitiesEmptyState params={{}} chips={[]} />);
    expect(screen.queryByRole('link', { name: 'Limpar filtros' })).toBeNull();
  });
});

describe('ActivitiesFiltersPanel', () => {
  it('opens a labelled dialog, shows the badge and closes on Escape', () => {
    render(<ActivitiesFiltersPanel segments={['Padaria', 'Clínica']} activeCount={2} />);
    const trigger = screen.getByRole('button', { name: /Filtros/ });
    expect(within(trigger).getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Filtros de atividades' });
    expect(within(dialog).getByLabelText('Segmento')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Cidade')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('De')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Ordenar por')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('selecting a segment and a sort pushes URLs that preserve existing params', () => {
    nav.search = 'completed=true&city=Osasco';
    render(<ActivitiesFiltersPanel segments={['Padaria']} activeCount={0} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    fireEvent.change(screen.getByLabelText('Segmento'), { target: { value: 'Padaria' } });
    expect(nav.push).toHaveBeenLastCalledWith('/activities?completed=true&city=Osasco&segment=Padaria');
    fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'subject' } });
    expect(nav.push).toHaveBeenLastCalledWith('/activities?completed=true&city=Osasco&sortBy=subject');
  });

  it('archived switch toggles showArchived', () => {
    render(<ActivitiesFiltersPanel segments={[]} activeCount={0} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    const sw = screen.getByRole('switch');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(nav.replace).toHaveBeenLastCalledWith('/activities?showArchived=true');
  });
});

describe('ActivitiesTimeFilter', () => {
  it('applies and clears a period of the day', () => {
    render(<ActivitiesTimeFilter />);
    fireEvent.click(screen.getByRole('button', { name: 'Tarde' }));
    expect(nav.push).toHaveBeenLastCalledWith('/activities?timeFrom=12%3A00&timeTo=18%3A00');
  });

  it('marks the active period pressed and clears it on second click', () => {
    nav.search = 'timeFrom=06:00&timeTo=12:00&city=X';
    render(<ActivitiesTimeFilter />);
    const manha = screen.getByRole('button', { name: 'Manhã' });
    expect(manha).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(manha);
    expect(nav.push).toHaveBeenLastCalledWith('/activities?city=X');
  });
});

describe('ActivityRowMenu', () => {
  it('keeps secondary actions in an accessible kebab menu; outcome actions only for pending', () => {
    const { rerender } = render(<ActivityRowMenu activityId="a1" pending isAdmin subject="Ligar" />);
    expect(screen.getByRole('link', { name: 'Editar atividade: Ligar' })).toHaveAttribute('href', '/activities/a1/edit');
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações: Ligar' }));
    const menu = screen.getByRole('menu', { name: 'Ações da atividade' });
    expect(within(menu).getByRole('menuitem', { name: 'Marcar como falha' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Pular atividade' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Excluir atividade' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /Excluir permanentemente/ })).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: 'Escape' });
    rerender(<ActivityRowMenu activityId="a1" pending={false} isAdmin={false} subject="Ligar" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações: Ligar' }));
    const m2 = screen.getByRole('menu');
    expect(within(m2).queryByRole('menuitem', { name: 'Pular atividade' })).toBeNull();
    expect(within(m2).queryByRole('menuitem', { name: /permanentemente/ })).toBeNull();
  });

  it('opens the reason dialog from the menu', () => {
    render(<ActivityRowMenu activityId="a1" pending isAdmin={false} subject="Ligar" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações: Ligar' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Marcar como falha' }));
    expect(screen.getByText(/Informe o motivo da falha/)).toBeInTheDocument();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
