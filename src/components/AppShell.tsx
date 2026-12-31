import { ReactNode, useState } from 'react';
import {
  ClipboardCheck,
  FilePlus2,
  ListChecks,
  LogOut,
  Menu,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { UserProfile, getEffectivePermissions } from '../types/domain';
import { getInitials, getRoleLabel } from '../utils/formatters';
import { OriginStudioBadge, ValidadorMark } from './OriginStudioMark';
import { PrivacyNoticeModal } from './PrivacyNoticeModal';
import { PWAInstallButton } from './PWAInstallButton';

export type AppRoute = 'consultation' | 'submit' | 'users' | 'masks';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: typeof ClipboardCheck;
}

interface AppShellProps {
  currentUser: UserProfile;
  quickUsers: UserProfile[];
  isSupabaseMode?: boolean;
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onSwitchProfile: (userId: string) => void;
  onSignOut: () => void;
  onResetDemoData: () => void;
  pageTitle: string;
  pageDescription: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function getNavItemsForUser(user: UserProfile): NavItem[] {
  const perms = getEffectivePermissions(user);

  if (user.role === 'technician') {
    return [
      { id: 'submit', label: 'Registrar ATV', icon: FilePlus2 },
      { id: 'consultation', label: 'Meu Histórico', icon: ClipboardCheck },
      { id: 'masks', label: 'Máscaras Ativas', icon: ListChecks },
    ];
  }

  const items: NavItem[] = [
    { id: 'consultation', label: 'Consulta por SA', icon: ClipboardCheck },
  ];

  if (perms.can_submit_atv) {
    items.push({ id: 'submit', label: 'Nova ATV', icon: FilePlus2 });
  }

  items.push({
    id: 'users',
    label: user.role === 'admin_lord' || perms.can_manage_all_users ? 'Usuários' : 'Minha Equipe',
    icon: Users,
  });

  items.push({
    id: 'masks',
    label: perms.can_manage_masks ? 'Máscaras' : 'Máscaras Ativas',
    icon: ListChecks,
  });

  return items;
}

export function AppShell({
  currentUser,
  quickUsers,
  isSupabaseMode = false,
  activeRoute,
  onNavigate,
  onSwitchProfile,
  onSignOut,
  onResetDemoData,
  pageTitle,
  pageDescription,
  headerAction,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const navItems = getNavItemsForUser(currentUser);

  const handleSelectNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#172B45] text-slate-100">
      <div className="flex h-1 w-full shrink-0">
        <div className="flex-1 bg-[#C62828]" />
        <div className="w-16 bg-[#D4AF37]" />
      </div>
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-[#345578]/70 px-5 py-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <ValidadorMark variant="light" className="h-7 w-7 shrink-0" />
          <span className="truncate text-[16px] font-bold tracking-tight text-white">
            Validador
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Fechar menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-300 hover:bg-[#345578]/60 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Navegação principal"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-l-[3px] border-[#D4AF37] bg-[#C62828] pl-2.5 text-white shadow-xs'
                  : 'text-slate-200 hover:bg-[#345578]/55 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Profile Switcher & Account Footer */}
      <div className="space-y-4 border-t border-[#345578]/70 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <PWAInstallButton variant="sidebar" />
        {!isSupabaseMode && quickUsers.length > 0 && (
        <div className="space-y-1.5">
          <label
            htmlFor="quick-profile-switch"
            className="block text-xs font-medium text-slate-300"
          >
            Troca rápida de perfil
          </label>
          <select
            id="quick-profile-switch"
            value={currentUser.id}
            onChange={(e) => {
              onSwitchProfile(e.target.value);
              setMobileMenuOpen(false);
            }}
            className="h-10 w-full rounded-lg border border-[#345578] bg-[#12233A] px-2.5 text-xs font-medium text-white focus:border-[#D4AF37]"
          >
            {quickUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {getRoleLabel(user.role)} — {user.full_name}
              </option>
            ))}
          </select>
        </div>
        )}

        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D4AF37]/50 bg-[#345578] text-xs font-bold text-white">
            {getInitials(currentUser.full_name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {currentUser.full_name}
            </p>
            <p className="truncate text-xs text-slate-300">
              {getRoleLabel(currentUser.role)}
              {currentUser.team_name ? ` · ${currentUser.team_name}` : ''}
            </p>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 border-t border-[#345578]/70 pt-3 ${
            isSupabaseMode ? 'justify-end' : 'justify-between'
          }`}
        >
          {!isSupabaseMode && (
            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-slate-300 transition-colors hover:text-white whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-slate-100 transition-colors hover:text-[#D4AF37] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>

        <div className="border-t border-[#345578]/70 pt-3">
          <OriginStudioBadge theme="dark" />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh w-full overflow-x-hidden bg-[#F8FAFC] lg:pl-64">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Mobile Top Bar (compact h-14, <= 10% mobile viewport) */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b-2 border-[#C62828] bg-white px-3.5 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Abrir menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#0F172A] hover:bg-slate-100"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <ValidadorMark variant="dark" className="h-6 w-6 shrink-0" />
          <span className="truncate text-[15px] font-bold tracking-tight text-[#0F172A]">
            Validador
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="icon" />
          <span className="max-w-[92px] truncate text-right text-[11px] font-semibold text-[#345578]">
            {getRoleLabel(currentUser.role)}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-[1240px] flex-col px-3.5 py-5 sm:px-6 sm:py-6 lg:min-h-dvh lg:px-10 lg:py-8">
        <header className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-5">
          <div className="min-w-0 space-y-1">
            <h1 className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#0F172A] text-balance sm:text-2xl">
              <span className="inline-block h-5 w-1 shrink-0 rounded-full bg-[#C62828]" aria-hidden="true" />
              <span>{pageTitle}</span>
            </h1>
            <p className="text-xs leading-relaxed text-[#64748B] sm:text-sm">
              {pageDescription}
            </p>
          </div>
          {headerAction && <div className="w-full shrink-0 sm:w-auto">{headerAction}</div>}
        </header>

        <main className="min-w-0 flex-1">{children}</main>

        <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-200 pt-5 text-center sm:flex-row sm:text-left">
          <OriginStudioBadge theme="light" />
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
            <span>Validação de reparos concluídos com sucesso</span>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="font-medium text-[#345578] underline-offset-2 hover:text-[#0F172A] hover:underline"
            >
              Privacidade e LGPD
            </button>
          </div>
        </footer>
      </div>
      <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
