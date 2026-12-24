/**
 * MainNav / nav-config tests: role filtering, active state, primary items,
 * external link attributes and keyboard behaviour of the dropdowns.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

const pathnameMock = vi.hoisted(() => ({ value: '/' }));
vi.mock('next/navigation', () => ({
  usePathname: () => pathnameMock.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('next-auth/react', () => ({ signOut: vi.fn(), useSession: () => ({ data: null }) }));
vi.mock('@/components/shared/GlobalSearch', () => ({ GlobalSearch: () => <input aria-label="Buscar" /> }));

import { MainNav } from '@/components/shared/MainNav';
import { MobileNav } from '@/components/shared/nav/MobileNav';
import { UserMenu } from '@/components/shared/nav/UserMenu';
import { isActive, isItemVisible, visibleGroups } from '@/components/shared/nav/nav-config';

const openGroup = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  pathnameMock.value = '/';
});

describe('nav-config', () => {
  it('hides /pipelines from sdr and closer but not admin', () => {
    expect(isItemVisible('/pipelines', 'sdr')).toBe(false);
    expect(isItemVisible('/pipelines', 'CLOSER')).toBe(false);
    expect(isItemVisible('/pipelines', 'admin')).toBe(true);
  });

  it('shows Manager only to admins', () => {
    expect(isItemVisible('/admin/manager', 'admin')).toBe(true);
    expect(isItemVisible('/admin/manager', 'sdr')).toBe(false);
    expect(isItemVisible('/admin/manager', undefined)).toBe(false);
  });

  it('keeps all 20 routes (19 items + Prospectos) reachable for admin', () => {
    const grouped = visibleGroups('admin').flatMap((g) => g.items.map((i) => i.href));
    expect([...grouped, '/activities', '/deals', '/leads'].sort()).toEqual(
      [
        '/activities', '/deals', '/leads', '/leads/prospects', '/contacts', '/organizations', '/partners',
        '/dashboard', '/pipeline', '/pipelines', '/calls', '/call-analyses', '/productivity',
        '/campaigns', '/email-campaigns', '/email-warming', '/bot-flows',
        '/admin/manager', '/admin', 'https://projects.wbdigitalsolutions.com/projects',
      ].sort(),
    );
  });

  it('applies the active special cases', () => {
    expect(isActive('/dashboard/x', { href: '/dashboard' })).toBe(false);
    expect(isActive('/dashboard', { href: '/dashboard' })).toBe(true);
    expect(isActive('/admin/manager', { href: '/admin' })).toBe(false);
    expect(isActive('/admin/products', { href: '/admin' })).toBe(true);
    expect(isActive('/admin/manager', { href: '/admin/manager' })).toBe(true);
    expect(isActive('/leads/prospects', { href: '/leads' })).toBe(false);
    expect(isActive('/leads/123', { href: '/leads' })).toBe(true);
    expect(isActive('/leads/prospects', { href: '/leads/prospects' })).toBe(true);
    expect(isActive('/anything', { href: 'https://x.com', external: true })).toBe(false);
  });
});

describe('MainNav', () => {
  it('always renders Atividades and Negócios as top-level links', () => {
    render(<MainNav userRole="sdr" />);
    expect(screen.getByRole('link', { name: 'Atividades' })).toHaveAttribute('href', '/activities');
    expect(screen.getByRole('link', { name: 'Negócios' })).toHaveAttribute('href', '/deals');
  });

  it('marks the active link with aria-current=page', () => {
    pathnameMock.value = '/deals/abc';
    render(<MainNav userRole="admin" />);
    expect(screen.getByRole('link', { name: 'Negócios' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Atividades' })).not.toHaveAttribute('aria-current');
  });

  it('hides Pipelines for sdr and Manager for non-admin', () => {
    render(<MainNav userRole="sdr" />);
    openGroup('Vendas');
    expect(screen.queryByRole('menuitem', { name: /^Pipelines/ })).toBeNull();
    expect(screen.getByRole('menuitem', { name: /^Pipeline\b/ })).toBeInTheDocument();
    openGroup('Gestão');
    expect(screen.queryByRole('menuitem', { name: /^Manager/ })).toBeNull();
    expect(screen.getByRole('menuitem', { name: /^Admin/ })).toBeInTheDocument();
  });

  it('shows Pipelines and Manager for admin', () => {
    render(<MainNav userRole="admin" />);
    openGroup('Vendas');
    expect(screen.getByRole('menuitem', { name: /^Pipelines/ })).toBeInTheDocument();
    openGroup('Gestão');
    expect(screen.getByRole('menuitem', { name: /^Manager/ })).toBeInTheDocument();
  });

  it('renders Projetos as an external link opening in a new tab', () => {
    render(<MainNav userRole="admin" />);
    openGroup('Gestão');
    const link = screen.getByRole('menuitem', { name: /^Projetos/ });
    expect(link).toHaveAttribute('href', 'https://projects.wbdigitalsolutions.com/projects');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('marks the active dropdown item and group', () => {
    pathnameMock.value = '/leads/prospects';
    render(<MainNav userRole="admin" />);
    expect(screen.getByRole('link', { name: 'Leads' })).not.toHaveAttribute('aria-current');
    openGroup('Pessoas');
    expect(screen.getByRole('menuitem', { name: /^Prospectos/ })).toHaveAttribute('aria-current', 'page');
  });

  it('opens with aria-expanded, navigates with arrows and closes on Esc returning focus', () => {
    render(<MainNav userRole="admin" />);
    const trigger = screen.getByRole('button', { name: 'Campanhas' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1], { key: 'ArrowUp' });
    fireEvent.keyDown(items[0], { key: 'ArrowUp' });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('opens a menu with ArrowDown on the trigger and closes on outside click', () => {
    render(<MainNav userRole="admin" />);
    const trigger = screen.getByRole('button', { name: 'Vendas' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('menu', { name: 'Vendas' })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('keeps a single dropdown open at a time', () => {
    render(<MainNav userRole="admin" />);
    openGroup('Vendas');
    openGroup('Pessoas');
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });
});

describe('UserMenu', () => {
  it('shows initials, name, role and a Sair item', () => {
    render(<UserMenu name="Bruno Vieira" email="b@x.com" role="admin" />);
    expect(screen.getByText('BV')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Menu do usuário/ }));
    expect(screen.getByText('Administrador')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Sair' })).toBeInTheDocument();
  });
});

describe('MobileNav', () => {
  it('opens a modal drawer with search, locks body scroll and closes on Esc', () => {
    render(<MobileNav userRole="sdr" userName="Ana" userEmail="a@x.com" />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Buscar')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.queryByRole('link', { name: 'Pipelines' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Atividades' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('renders the drawer in document.body (portal) so the blurred header cannot clip it', () => {
    const { container } = render(<MobileNav userRole="admin" userName="Ana" userEmail="a@x.com" />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    const dialog = screen.getByRole('dialog');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('traps Tab inside the drawer', () => {
    render(<MobileNav userRole="admin" userName="Ana" userEmail="a@x.com" />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    const dialog = screen.getByRole('dialog');
    const focusables = dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])');
    const last = focusables[focusables.length - 1];
    last.focus();
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(focusables[0]);
  });
});

describe('motion and hover feedback', () => {
  it('moves the shared highlight to the hovered item and hides it on leave', () => {
    render(<MainNav userRole="admin" />);
    const hl = screen.getByTestId('nav-highlight');
    expect(hl).toHaveStyle({ opacity: '0' });
    fireEvent.mouseOver(screen.getByRole('link', { name: 'Leads' }));
    expect(hl).toHaveStyle({ opacity: '1' });
    fireEvent.mouseLeave(screen.getByRole('navigation', { name: 'Principal' }));
    expect(hl).toHaveStyle({ opacity: '0' });
  });

  it('keeps reduced-motion fallbacks on nav items, highlight, panel and drawer', () => {
    render(<MainNav userRole="admin" />);
    expect(screen.getByRole('link', { name: 'Atividades' }).className).toContain('motion-reduce:transition-none');
    expect(screen.getByTestId('nav-highlight').className).toContain('motion-reduce:transition-none');
    openGroup('Vendas');
    expect(screen.getByRole('menu', { name: 'Vendas' }).className).toContain('animate-menu-in');
  });

  it('animates the drawer in without blocking interaction', () => {
    render(<MobileNav userRole="admin" userName="Ana" userEmail="a@x.com" />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(screen.getByRole('dialog').className).toContain('animate-drawer-in');
    expect(screen.getByRole('link', { name: 'Atividades' })).toBeInTheDocument();
  });
});
