import { FormEvent, useMemo, useState } from 'react';
import { History, Search, X } from 'lucide-react';
import {
  ServiceOrder,
  UserProfile,
  UserRole,
  ValidationStatus,
  canUserValidateOrder,
  getEffectivePermissions,
  getValidationBlockReason,
} from '../types/domain';
import { isValidSaNumber, onlyDigits } from '../utils/formatters';
import { ServiceOrderCard } from './ServiceOrderCard';

interface SaConsultationViewProps {
  currentUser: UserProfile;
  orders: ServiceOrder[];
  users?: UserProfile[];
  initialSearchSa?: string;
  onValidate: (
    orderId: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string,
  ) => Promise<void>;
  onNavigateToSubmit?: () => void;
}

type StatusFilter = 'all' | ValidationStatus;

export function SaConsultationView({
  currentUser,
  orders,
  users = [],
  initialSearchSa = '',
  onValidate,
  onNavigateToSubmit,
}: SaConsultationViewProps) {
  const [saInput, setSaInput] = useState(onlyDigits(initialSearchSa).slice(0, 8));
  const [activeSaQuery, setActiveSaQuery] = useState(onlyDigits(initialSearchSa).slice(0, 8));
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchError, setSearchError] = useState<string | null>(null);

  const roleByUserId = useMemo(() => {
    const map = new Map<string, UserRole>();
    map.set(currentUser.id, currentUser.role);
    for (const user of users) {
      map.set(user.id, user.role);
    }
    return map;
  }, [currentUser.id, currentUser.role, users]);

  const counts = useMemo(() => {
    return orders.reduce(
      (acc, order) => {
        acc.all += 1;
        acc[order.validation_status] += 1;
        return acc;
      },
      { all: 0, pending: 0, approved: 0, rejected: 0 },
    );
  }, [orders]);

  const uniqueSas = useMemo(() => {
    const map = new Map<string, { sa: string; count: number; latestStatus: ValidationStatus }>();
    for (const order of orders) {
      const existing = map.get(order.sa_number);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(order.sa_number, {
          sa: order.sa_number,
          count: 1,
          latestStatus: order.validation_status,
        });
      }
    }
    return Array.from(map.values());
  }, [orders]);

  const visibleOrders = useMemo(() => {
    let filtered = orders;
    if (activeSaQuery) {
      filtered = filtered.filter((order) => order.sa_number === activeSaQuery);
    } else if (statusFilter !== 'all') {
      filtered = filtered.filter((order) => order.validation_status === statusFilter);
    }
    return [...filtered].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [orders, activeSaQuery, statusFilter]);

  const groupedBySaCounts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const order of orders) {
      totals.set(order.sa_number, (totals.get(order.sa_number) ?? 0) + 1);
    }
    return totals;
  }, [orders]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const digits = onlyDigits(saInput);
    if (!digits) {
      setSearchError(null);
      setActiveSaQuery('');
      return;
    }
    if (!isValidSaNumber(digits)) {
      setSearchError('Digite exatamente 8 dígitos numéricos para buscar a SA.');
      return;
    }
    setSearchError(null);
    setActiveSaQuery(digits);
  };

  const handleClearSearch = () => {
    setSaInput('');
    setActiveSaQuery('');
    setSearchError(null);
  };

  const handleSelectQuickSa = (sa: string) => {
    setSaInput(sa);
    setActiveSaQuery(sa);
    setSearchError(null);
  };

  const attemptLabels = useMemo(() => {
    const map = new Map<string, { label: string; isHistorical: boolean }>();
    const bySa = new Map<string, ServiceOrder[]>();
    for (const order of orders) {
      const list = bySa.get(order.sa_number) ?? [];
      list.push(order);
      bySa.set(order.sa_number, list);
    }
    for (const [, list] of bySa.entries()) {
      if (list.length <= 1) continue;
      const sorted = [...list].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      sorted.forEach((order, index) => {
        const number = sorted.length - index;
        if (index === 0) {
          map.set(order.id, {
            label: `Envio #${number} · Mais recente`,
            isHistorical: false,
          });
        } else {
          map.set(order.id, {
            label: `Envio #${number} · Anterior`,
            isHistorical: true,
          });
        }
      });
    }
    return map;
  }, [orders]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact KPI Strip — gap-px ensures clean hairline borders at all breakpoints */}
      <section
        aria-label="Resumo de ATVs no seu escopo"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4"
      >
        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Registros visíveis</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {counts.all}
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Pendentes</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Aprovadas</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {counts.approved}
          </p>
        </div>
        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Reprovadas</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#C62828] tabular-nums">
            {counts.rejected}
          </p>
        </div>
      </section>

      {/* SA Search Bar + Status Filter */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <label htmlFor="sa-search" className="block text-sm font-semibold text-[#0F172A]">
              Buscar por SA (8 dígitos numéricos)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="sa-search"
                type="text"
                inputMode="numeric"
                maxLength={8}
                value={saInput}
                onChange={(e) => {
                  const next = onlyDigits(e.target.value).slice(0, 8);
                  setSaInput(next);
                  if (searchError && next.length === 8) setSearchError(null);
                  if (next.length === 0) setActiveSaQuery('');
                }}
                placeholder="Ex.: 84521094"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-11 pl-10 font-mono text-base font-medium tracking-wider text-[#0F172A] tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#2563EB]"
              />
              {saInput.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 sm:w-auto"
          >
            Consultar SA
          </button>
        </form>

        {searchError && (
          <p role="alert" className="text-xs font-medium text-[#C62828]">
            {searchError}
          </p>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          {/* Interactive status tabs — scroll smoothly on ultra-narrow screens */}
          <div className="max-w-full overflow-x-auto no-scrollbar">
            <div
              role="tablist"
              aria-label="Filtrar por status"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(
                [
                  { id: 'all', label: `Todas (${counts.all})` },
                  { id: 'pending', label: `Pendentes (${counts.pending})` },
                  { id: 'approved', label: `Aprovadas (${counts.approved})` },
                  { id: 'rejected', label: `Reprovadas (${counts.rejected})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => {
                const active = !activeSaQuery && statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveSaQuery('');
                      setSaInput('');
                      setSearchError(null);
                      setStatusFilter(tab.id);
                    }}
                    className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick SA shortcuts */}
          {uniqueSas.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>SAs no escopo:</span>
              {uniqueSas.map((item) => (
                <button
                  key={item.sa}
                  type="button"
                  onClick={() => handleSelectQuickSa(item.sa)}
                  className={`font-mono font-semibold tabular-nums underline-offset-4 transition-colors hover:text-[#2563EB] hover:underline ${
                    activeSaQuery === item.sa ? 'text-[#2563EB] underline' : 'text-slate-700'
                  }`}
                >
                  {item.sa}
                  {item.count > 1 ? ` (${item.count})` : ''}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Resubmission History Notice */}
      {activeSaQuery && (groupedBySaCounts.get(activeSaQuery) ?? 0) > 1 && (
        <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-blue-950 sm:text-sm">
          <History className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
          <p>
            A SA <span className="font-mono font-semibold tabular-nums">{activeSaQuery}</span> possui{' '}
            <strong>{groupedBySaCounts.get(activeSaQuery)} envios registrados</strong>. Os cards são exibidos em ordem cronológica, com o envio mais recente em destaque no topo sem sobrescrever o histórico anterior.
          </p>
        </div>
      )}

      {/* Results List */}
      {visibleOrders.length > 0 ? (
        <div className="space-y-5 sm:space-y-6">
          {visibleOrders.map((order) => {
            const meta = attemptLabels.get(order.id);
            const authorRole = order.technician_role ?? roleByUserId.get(order.technician_id);
            const orderWithRole = {
              ...order,
              technician_role: authorRole,
            };
            const canValidate = canUserValidateOrder(currentUser, orderWithRole);
            const blockReason = canValidate
              ? null
              : getValidationBlockReason(currentUser, orderWithRole);
            return (
              <ServiceOrderCard
                key={order.id}
                order={orderWithRole}
                viewerRole={currentUser.role}
                canValidate={canValidate}
                blockReason={blockReason}
                submissionLabel={meta?.label}
                isHistoricalAttempt={meta?.isHistorical}
                onValidate={onValidate}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center sm:py-14">
          <Search className="h-7 w-7 text-slate-400" strokeWidth={1.75} />
          <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
            {activeSaQuery
              ? `Nenhum registro encontrado para a SA ${activeSaQuery}`
              : 'Nenhuma ATV encontrada neste filtro'}
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-600">
            {activeSaQuery && !getEffectivePermissions(currentUser).can_view_all_orders
              ? 'Verifique se os 8 dígitos estão corretos ou se esta SA pertence a outra equipe de supervisão.'
              : 'Tente alterar o filtro selecionado ou registrar uma nova ATV.'}
          </p>
          <div className="mt-5 flex w-full flex-col justify-center gap-2.5 sm:w-auto sm:flex-row sm:gap-3">
            {activeSaQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:h-10 sm:w-auto"
              >
                Ver todas as SAs
              </button>
            )}
            {onNavigateToSubmit && getEffectivePermissions(currentUser).can_submit_atv && (
              <button
                type="button"
                onClick={onNavigateToSubmit}
                className="h-11 w-full rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] sm:h-10 sm:w-auto"
              >
                Registrar nova ATV
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
