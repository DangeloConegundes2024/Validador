import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Power,
  Search,
  X,
} from 'lucide-react';
import {
  ClosingMask,
  CreateMaskInput,
  UpdateMaskInput,
  UserProfile,
  getEffectivePermissions,
} from '../types/domain';

interface MasksCatalogViewProps {
  currentUser: UserProfile;
  masks: ClosingMask[];
  orderCountsByMask: Record<string, number>;
  onCreateMask: (input: CreateMaskInput) => Promise<void>;
  onUpdateMask: (maskId: string, input: UpdateMaskInput) => Promise<void>;
  onReorderMask: (maskId: string, direction: 'up' | 'down') => Promise<void>;
}

type ActiveFilter = 'all' | 'active' | 'inactive';

export function MasksCatalogView({
  currentUser,
  masks,
  orderCountsByMask,
  onCreateMask,
  onUpdateMask,
  onReorderMask,
}: MasksCatalogViewProps) {
  const canEdit = getEffectivePermissions(currentUser).can_manage_masks;
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>(canEdit ? 'all' : 'active');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMask, setEditingMask] = useState<ClosingMask | null>(null);
  const [code, setCode] = useState('');
  const [legacyRef, setLegacyRef] = useState('');
  const [reason, setReason] = useState('');
  const [fullLabel, setFullLabel] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen]);

  const visibleMasks = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return [...masks]
      .sort((a, b) => a.sort_order - b.sort_order)
      .filter((mask) => {
        if (!canEdit && !mask.is_active) return false;
        if (activeFilter === 'active' && !mask.is_active) return false;
        if (activeFilter === 'inactive' && mask.is_active) return false;
        if (term) {
          const hay = `${mask.code} ${mask.legacy_ref ?? ''} ${mask.reason} ${mask.full_label}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
  }, [masks, searchTerm, activeFilter, canEdit]);

  const openCreateModal = () => {
    setEditingMask(null);
    setCode('');
    setLegacyRef('');
    setReason('');
    setFullLabel('');
    setIsActive(true);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (mask: ClosingMask) => {
    setEditingMask(mask);
    setCode(mask.code);
    setLegacyRef(mask.legacy_ref ?? '');
    setReason(mask.reason);
    setFullLabel(mask.full_label);
    setIsActive(mask.is_active);
    setModalError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      if (editingMask) {
        await onUpdateMask(editingMask.id, {
          code,
          legacy_ref: legacyRef,
          reason,
          full_label: fullLabel,
          is_active: isActive,
        });
      } else {
        await onCreateMask({
          code,
          legacy_ref: legacyRef,
          reason,
          full_label: fullLabel,
          is_active: isActive,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao salvar máscara.');
    } finally {
      setSaving(false);
    }
  };

  const disableReorder = searchTerm.trim().length > 0 || activeFilter !== 'all';

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Toolbar */}
      <section className="flex flex-col gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:gap-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md lg:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por código (ex.: 42075) ou motivo..."
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] sm:h-10 sm:text-sm"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between lg:justify-end">
            {canEdit && (
              <div className="max-w-full overflow-x-auto no-scrollbar">
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { id: 'all', label: `Todas (${masks.length})` },
                      {
                        id: 'active',
                        label: `Ativas (${masks.filter((m) => m.is_active).length})`,
                      },
                      {
                        id: 'inactive',
                        label: `Inativas (${masks.filter((m) => !m.is_active).length})`,
                      },
                    ] as { id: ActiveFilter; label: string }[]
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id)}
                      className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        activeFilter === tab.id
                          ? 'bg-white text-[#0F172A] shadow-xs'
                          : 'text-slate-600 hover:text-[#0F172A]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap sm:h-10 sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                Nova máscara
              </button>
            )}
          </div>
        </div>
      </section>

      <p className="text-xs text-slate-500">
        {canEdit
          ? 'Blindagem de histórico: editar ou inativar uma máscara altera apenas os próximos envios dos técnicos. Cards já salvos mantêm o snapshot original.'
          : 'Consulta somente leitura das máscaras ativas disponíveis para encerramento de reparos.'}
      </p>

      {/* Mobile Stacked Card List (< md) */}
      <div className="space-y-3 md:hidden">
        {visibleMasks.map((mask, index) => {
          const count = orderCountsByMask[mask.id] ?? 0;
          const isFirst = index === 0;
          const isLast = index === visibleMasks.length - 1;

          return (
            <div
              key={mask.id}
              className={`space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 ${
                mask.is_active ? '' : 'opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono text-sm font-bold text-[#2563EB] tabular-nums">
                    {mask.code}
                  </span>
                  {mask.legacy_ref && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {mask.legacy_ref}
                    </span>
                  )}
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    #{mask.sort_order}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                    mask.is_active ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {mask.is_active ? 'Ativa' : 'Inativa'}
                </span>
              </div>

              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0F172A]">{mask.reason}</p>
                <p className="text-xs leading-snug text-slate-600">{mask.full_label}</p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {count} ATVs
                </span>

                {canEdit && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={disableReorder || isFirst}
                      onClick={() => onReorderMask(mask.id, 'up')}
                      aria-label={`Mover ${mask.code} para cima`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disableReorder || isLast}
                      onClick={() => onReorderMask(mask.id, 'down')}
                      aria-label={`Mover ${mask.code} para baixo`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(mask)}
                      className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMask(mask.id, { is_active: !mask.is_active })
                      }
                      aria-label={mask.is_active ? 'Inativar máscara' : 'Ativar máscara'}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-md border ${
                        mask.is_active
                          ? 'border-slate-200 bg-white text-[#C62828] hover:bg-red-50'
                          : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {visibleMasks.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
            Nenhuma máscara encontrada para o filtro selecionado.
          </div>
        )}
      </div>

      {/* Desktop Compact Catalog Table (md+) */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="w-16 px-5 py-3 text-right">Ordem</th>
                <th className="w-28 px-4 py-3">Código</th>
                <th className="px-4 py-3">Motivo e rótulo exibido no formulário</th>
                <th className="w-20 px-4 py-3 text-right">ATVs</th>
                <th className="w-24 px-4 py-3">Situação</th>
                {canEdit && <th className="w-52 px-5 py-3 text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleMasks.map((mask, index) => {
                const count = orderCountsByMask[mask.id] ?? 0;
                const isFirst = index === 0;
                const isLast = index === visibleMasks.length - 1;

                return (
                  <tr
                    key={mask.id}
                    className={`transition-colors hover:bg-slate-50/70 ${
                      mask.is_active ? '' : 'opacity-60'
                    }`}
                  >
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {mask.sort_order}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-sm font-semibold text-[#2563EB] tabular-nums">
                        {mask.code}
                      </p>
                      {mask.legacy_ref && (
                        <p className="font-mono text-[11px] text-slate-400">
                          {mask.legacy_ref}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F172A]">{mask.reason}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{mask.full_label}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {count}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={mask.is_active ? 'text-emerald-700' : 'text-slate-500'}
                      >
                        {mask.is_active ? 'Ativa' : 'Inativa'}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={disableReorder || isFirst}
                            onClick={() => onReorderMask(mask.id, 'up')}
                            aria-label={`Mover ${mask.code} para cima`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={disableReorder || isLast}
                            onClick={() => onReorderMask(mask.id, 'down')}
                            aria-label={`Mover ${mask.code} para baixo`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(mask)}
                            className="ml-1 inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateMask(mask.id, { is_active: !mask.is_active })
                            }
                            aria-label={mask.is_active ? 'Inativar máscara' : 'Ativar máscara'}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                              mask.is_active
                                ? 'border-slate-200 bg-white text-[#C62828] hover:bg-red-50'
                                : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}

              {visibleMasks.length === 0 && (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    Nenhuma máscara encontrada para o filtro selecionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Mask Modal */}
      {modalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/65 p-4 pt-4 sm:items-center sm:pt-4"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl animate-enter sm:my-auto sm:max-h-[calc(100dvh-3rem)]">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingMask
                  ? `Editar máscara ${editingMask.code}`
                  : 'Nova máscara de encerramento'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="m-code" className="block text-sm font-medium text-slate-800">
                    Código *
                  </label>
                  <input
                    id="m-code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="Ex.: 428A9"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-base uppercase focus:border-[#2563EB] sm:h-10 sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="m-legacy" className="block text-sm font-medium text-slate-800">
                    Referência legada
                  </label>
                  <input
                    id="m-legacy"
                    type="text"
                    value={legacyRef}
                    onChange={(e) => setLegacyRef(e.target.value)}
                    placeholder="Ex.: COD-13 (opcional)"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-base focus:border-[#2563EB] sm:h-10 sm:text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="m-reason" className="block text-sm font-medium text-slate-800">
                  Motivo resumido *
                </label>
                <input
                  id="m-reason"
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex.: Troca de divisor óptico interno"
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-[#2563EB] sm:h-10 sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="m-full" className="block text-sm font-medium text-slate-800">
                  Rótulo completo no dropdown *
                </label>
                <textarea
                  id="m-full"
                  rows={2}
                  required
                  value={fullLabel}
                  onChange={(e) => setFullLabel(e.target.value)}
                  placeholder="Ex.: 428A9 — Substituição de divisor óptico e validação final"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-[#2563EB] sm:text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>Máscara ativa (visível no formulário dos técnicos)</span>
              </label>

              {modalError && (
                <p role="alert" className="text-xs font-medium text-[#C62828]">
                  {modalError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:h-10 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 w-full rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 sm:h-10 sm:w-auto"
                >
                  {saving ? 'Salvando...' : 'Salvar máscara'}
                </button>
              </div>
            </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
