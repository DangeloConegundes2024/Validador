import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, Plus, Power, Search, ShieldCheck, X } from 'lucide-react';
import {
  CreateUserInput,
  DEFAULT_COORDINATOR_PERMISSIONS,
  DEFAULT_SUPERVISOR_PERMISSIONS,
  UpdateUserInput,
  UserPermissions,
  UserProfile,
  getEffectivePermissions,
} from '../types/domain';
import { getInitials, getRoleLabel } from '../utils/formatters';

interface UsersManagementViewProps {
  currentUser: UserProfile;
  users: UserProfile[];
  supervisors: UserProfile[];
  orderCountsByUser: Record<string, number>;
  isSupabaseMode?: boolean;
  onCreateUser: (input: CreateUserInput) => Promise<void>;
  onUpdateUser: (userId: string, input: UpdateUserInput) => Promise<void>;
}

type RoleFilter = 'all' | 'coordinator' | 'supervisor' | 'technician';

const PERMISSION_ITEMS: {
  key: keyof UserPermissions;
  title: string;
  description: string;
}[] = [
  {
    key: 'can_view_all_orders',
    title: 'Visualizar SAs de outros supervisores',
    description: 'Permite consultar cards e fotos de técnicos de qualquer equipe.',
  },
  {
    key: 'can_validate_all_orders',
    title: 'Aprovar e reprovar ATVs de outras equipes',
    description: 'Libera validação em outras equipes (respeitando a hierarquia: ADM Senhor > Coordenador > Supervisor > Técnico).',
  },
  {
    key: 'can_manage_masks',
    title: 'Cadastrar e editar máscaras de encerramento',
    description: 'Permite criar, editar, ordenar e ativar/inativar códigos no catálogo.',
  },
  {
    key: 'can_manage_all_users',
    title: 'Gerenciar usuários de outras equipes',
    description: 'Permite cadastrar e editar coordenadores, supervisores e técnicos.',
  },
  {
    key: 'can_submit_atv',
    title: 'Enviar novas ATVs pelo formulário',
    description: 'Habilita o formulário de encerramento de reparo para este perfil.',
  },
];

function summarizePermissions(user: UserProfile): string {
  if (user.role === 'admin_lord') return 'Acesso total irrestrito';
  if (user.role === 'technician') return 'Envio de ATV e histórico próprio';

  const perms = getEffectivePermissions(user);
  const granted: string[] = [];
  if (perms.can_validate_all_orders) {
    granted.push('Ver e aprovar todas equipes');
  } else if (perms.can_view_all_orders) {
    granted.push('Ver todas equipes');
  }
  if (perms.can_manage_masks) granted.push('Gerenciar máscaras');
  if (perms.can_manage_all_users) granted.push('Gerenciar usuários');
  if (perms.can_submit_atv) granted.push('Enviar ATV');

  return granted.length > 0 ? granted.join(' · ') : 'Apenas própria equipe';
}

export function UsersManagementView({
  currentUser,
  users,
  supervisors,
  orderCountsByUser,
  isSupabaseMode = false,
  onCreateUser,
  onUpdateUser,
}: UsersManagementViewProps) {
  const isAdmin = currentUser.role === 'admin_lord';
  const actorPerms = getEffectivePermissions(currentUser);
  const canManageGlobal = isAdmin || actorPerms.can_manage_all_users;

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [supervisorFilter, setSupervisorFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [modalOpen]);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'coordinator' | 'supervisor' | 'technician'>(
    canManageGlobal ? 'supervisor' : 'technician',
  );
  const [teamName, setTeamName] = useState('');
  const [supervisorId, setSupervisorId] = useState<string>(
    canManageGlobal ? supervisors[0]?.id ?? '' : currentUser.id,
  );
  const [permissions, setPermissions] = useState<UserPermissions>({
    ...DEFAULT_SUPERVISOR_PERMISSIONS,
  });
  const [modalError, setModalError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const supervisorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sup of supervisors) {
      map.set(sup.id, sup.full_name);
    }
    return map;
  }, [supervisors]);

  const filteredUsers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (
        canManageGlobal &&
        supervisorFilter !== 'all' &&
        u.role === 'technician' &&
        u.supervisor_id !== supervisorFilter
      ) {
        return false;
      }
      if (
        canManageGlobal &&
        supervisorFilter !== 'all' &&
        u.role !== 'technician' &&
        u.id !== supervisorFilter
      ) {
        return false;
      }
      if (term) {
        const hay = `${u.full_name} ${u.email} ${u.team_name ?? ''} ${getRoleLabel(u.role)}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [users, roleFilter, supervisorFilter, searchTerm, canManageGlobal]);

  const handleRoleChange = (nextRole: 'coordinator' | 'supervisor' | 'technician') => {
    setRole(nextRole);
    if (!editingUser) {
      if (nextRole === 'coordinator') {
        setPermissions({ ...DEFAULT_COORDINATOR_PERMISSIONS });
      } else if (nextRole === 'supervisor') {
        setPermissions({ ...DEFAULT_SUPERVISOR_PERMISSIONS });
      }
    } else if (editingUser.role !== nextRole) {
      if (nextRole === 'coordinator') {
        setPermissions({ ...DEFAULT_COORDINATOR_PERMISSIONS });
      } else if (nextRole === 'supervisor') {
        setPermissions({ ...DEFAULT_SUPERVISOR_PERMISSIONS });
      }
    }
  };

  const handleTogglePermission = (key: keyof UserPermissions) => {
    setPermissions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'can_validate_all_orders' && next.can_validate_all_orders) {
        next.can_view_all_orders = true;
      }
      if (key === 'can_view_all_orders' && !next.can_view_all_orders) {
        next.can_validate_all_orders = false;
      }
      return next;
    });
  };

  const openCreateModal = () => {
    const initialRole: 'coordinator' | 'supervisor' | 'technician' = canManageGlobal
      ? 'supervisor'
      : 'technician';
    setEditingUser(null);
    setFullName('');
    setEmail('');
    setRole(initialRole);
    setTeamName(initialRole === 'technician' && !canManageGlobal ? currentUser.team_name ?? '' : '');
    setSupervisorId(canManageGlobal ? supervisors[0]?.id ?? '' : currentUser.id);
    setPermissions(
      initialRole === 'supervisor'
        ? { ...DEFAULT_SUPERVISOR_PERMISSIONS }
        : { ...DEFAULT_COORDINATOR_PERMISSIONS },
    );
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (user: UserProfile) => {
    const editableRole: 'coordinator' | 'supervisor' | 'technician' =
      user.role === 'coordinator' || user.role === 'supervisor' || user.role === 'technician'
        ? user.role
        : 'supervisor';
    setEditingUser(user);
    setFullName(user.full_name);
    setEmail(user.email);
    setRole(editableRole);
    setTeamName(user.team_name ?? '');
    setSupervisorId(user.supervisor_id ?? supervisors[0]?.id ?? currentUser.id);
    setPermissions(getEffectivePermissions(user));
    setModalError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const showPermissions =
        isAdmin && (role === 'coordinator' || role === 'supervisor') && editingUser?.role !== 'admin_lord';

      if (editingUser) {
        const canEditEmail = !isSupabaseMode || isAdmin;
        await onUpdateUser(editingUser.id, {
          full_name: fullName,
          email: canEditEmail ? email : undefined,
          role: isAdmin && editingUser.role !== 'admin_lord' ? role : undefined,
          team_name: teamName,
          supervisor_id:
            role === 'technician'
              ? canManageGlobal
                ? supervisorId
                : currentUser.id
              : null,
          permissions: showPermissions ? permissions : undefined,
        });
      } else {
        await onCreateUser({
          full_name: fullName,
          email,
          role: canManageGlobal ? role : 'technician',
          team_name: teamName,
          supervisor_id:
            role === 'technician'
              ? canManageGlobal
                ? supervisorId
                : currentUser.id
              : null,
          permissions: showPermissions ? permissions : undefined,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: UserProfile) => {
    await onUpdateUser(user.id, { is_active: !user.is_active });
  };

  const showPermissionsBlock =
    isAdmin && editingUser?.role !== 'admin_lord' && (role === 'coordinator' || role === 'supervisor');

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Toolbar — Único botão "Novo usuário" */}
      <section className="flex flex-col gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:gap-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md sm:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, e-mail, perfil ou equipe..."
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-base text-[#0F172A] placeholder:text-slate-400 focus:border-[#2563EB] sm:h-10 sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 sm:h-10 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            Novo usuário
          </button>
        </div>

        {canManageGlobal && (
          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <div className="max-w-full overflow-x-auto no-scrollbar">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'coordinator', label: 'Coordenadores' },
                    { id: 'supervisor', label: 'Supervisores' },
                    { id: 'technician', label: 'Técnicos' },
                  ] as { id: RoleFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRoleFilter(tab.id)}
                    className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      roleFilter === tab.id
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <select
              aria-label="Filtrar por equipe de supervisor ou coordenador"
              value={supervisorFilter}
              onChange={(e) => setSupervisorFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 focus:border-[#2563EB] sm:h-9 sm:w-auto sm:text-xs"
            >
              <option value="all">Todas as equipes</option>
              {supervisors.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.team_name || sup.full_name} ({sup.full_name})
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500">
        {isAdmin
          ? 'Como ADM Senhor (acesso total), você define e edita a qualquer momento quais funções ficam liberadas para cada Coordenador ou Supervisor.'
          : canManageGlobal
            ? 'Você possui permissão para visualizar e gerenciar usuários de todas as equipes. A alteração de privilégios permanece exclusiva do ADM Senhor.'
            : 'Escopo isolado: você gerencia exclusivamente os técnicos vinculados à sua equipe.'}
      </p>

      {/* Mobile Stacked Card List (< md) */}
      <div className="space-y-3 md:hidden">
        {filteredUsers.map((user) => {
          const count = orderCountsByUser[user.id] ?? 0;
          const supName = user.supervisor_id
            ? supervisorNameMap.get(user.supervisor_id)
            : null;
          const isSelfAdmin = user.role === 'admin_lord';
          const canEditTarget = isAdmin || !isSelfAdmin;

          return (
            <div
              key={user.id}
              className={`space-y-3 rounded-xl border border-slate-200 bg-white p-4 ${
                user.is_active ? '' : 'opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                    {getInitials(user.full_name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {user.full_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">{user.email}</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                    user.is_active ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {user.is_active ? 'Ativo' : 'Inativo'}
                </span>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-slate-800">
                    {getRoleLabel(user.role)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{user.team_name || 'Sem equipe'}</span>
                  {supName && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Resp.: {supName}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                    {count} ATVs
                  </span>
                </div>
                <p className="text-[11px] leading-snug text-slate-500">
                  {summarizePermissions(user)}
                </p>
              </div>

              {canEditTarget && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(user)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  {!isSelfAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(user)}
                      className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                        user.is_active
                          ? 'border-slate-200 bg-white text-[#C62828] hover:bg-red-50'
                          : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {user.is_active ? 'Inativar' : 'Reativar'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {filteredUsers.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
            Nenhum usuário encontrado com os filtros atuais.
          </div>
        )}
      </div>

      {/* Desktop Compact Data Table (md+) */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3">Usuário</th>
                <th className="px-4 py-3">Perfil</th>
                <th className="px-4 py-3">Equipe / Permissões liberadas</th>
                <th className="px-4 py-3 text-right">ATVs</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((user) => {
                const count = orderCountsByUser[user.id] ?? 0;
                const supName = user.supervisor_id
                  ? supervisorNameMap.get(user.supervisor_id)
                  : null;
                const isSelfAdmin = user.role === 'admin_lord';
                const canEditTarget = isAdmin || !isSelfAdmin;

                return (
                  <tr
                    key={user.id}
                    className={`transition-colors hover:bg-slate-50/70 ${
                      user.is_active ? '' : 'opacity-60'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                          {getInitials(user.full_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F172A]">
                            {user.full_name}
                          </p>
                          <p className="truncate text-xs text-slate-500">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {getRoleLabel(user.role)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">
                        {user.team_name || '—'}
                        {supName ? ` · Resp.: ${supName}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {summarizePermissions(user)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {count}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={user.is_active ? 'text-emerald-700' : 'text-slate-500'}
                      >
                        {user.is_active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canEditTarget && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          {!isSelfAdmin && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(user)}
                              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium ${
                                user.is_active
                                  ? 'border-slate-200 bg-white text-[#C62828] hover:bg-red-50'
                                  : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {user.is_active ? 'Inativar' : 'Reativar'}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    Nenhum usuário encontrado com os filtros atuais.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/65 p-4 pt-4 sm:items-center sm:pt-4"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl animate-enter sm:my-auto sm:max-h-[calc(100dvh-3rem)]">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingUser ? `Editar usuário` : 'Novo usuário'}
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
              {/* Seleção de Perfil */}
              {canManageGlobal && editingUser?.role !== 'admin_lord' && (
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-slate-800">
                    Perfil de acesso *
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                    {(
                      [
                        { id: 'coordinator', label: 'Coordenador' },
                        { id: 'supervisor', label: 'Supervisor' },
                        { id: 'technician', label: 'Técnico' },
                      ] as { id: 'coordinator' | 'supervisor' | 'technician'; label: string }[]
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleRoleChange(option.id)}
                        className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          role === option.id
                            ? 'bg-white text-[#0F172A] shadow-xs'
                            : 'text-slate-600 hover:text-[#0F172A]'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="u-name" className="block text-sm font-medium text-slate-800">
                    Nome completo *
                  </label>
                  <input
                    id="u-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex.: Mariana Soares"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-[#2563EB] sm:h-10 sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="u-email" className="block text-sm font-medium text-slate-800">
                    E-mail corporativo *
                  </label>
                  <input
                    id="u-email"
                    type="email"
                    required
                    disabled={isSupabaseMode && Boolean(editingUser) && !isAdmin}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="mariana.soares@fieldops.com.br"
                    className={`h-11 w-full rounded-lg border px-3 text-base focus:border-[#2563EB] sm:h-10 sm:text-sm ${
                      isSupabaseMode && editingUser && !isAdmin
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                  {isSupabaseMode && editingUser && (
                    <p className="text-[11px] text-slate-500">
                      {isAdmin
                        ? 'Como ADM Senhor, alterar este e-mail atualiza o login imediatamente no Supabase.'
                        : 'Apenas o ADM Senhor pode alterar o e-mail de login após o cadastro.'}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="u-team" className="block text-sm font-medium text-slate-800">
                    Nome da equipe
                  </label>
                  <input
                    id="u-team"
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Ex.: Equipe Belém Norte"
                    className="h-11 w-full rounded-lg border border-slate-300 px-3 text-base focus:border-[#2563EB] sm:h-10 sm:text-sm"
                  />
                </div>

                {canManageGlobal && role === 'technician' && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="u-supervisor"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Supervisor / Coordenador responsável *
                    </label>
                    <select
                      id="u-supervisor"
                      required
                      value={supervisorId}
                      onChange={(e) => setSupervisorId(e.target.value)}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:border-[#2563EB] sm:h-10 sm:text-sm"
                    >
                      {supervisors.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {getRoleLabel(sup.role)} — {sup.full_name} ({sup.team_name || 'Equipe'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Permissões granulares (exclusivo ADM Senhor para Coordenador/Supervisor) */}
              {showPermissionsBlock && (
                <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Funções liberadas pelo ADM Senhor
                      </h3>
                      <p className="text-xs text-slate-500">
                        Defina quais recursos este {getRoleLabel(role).toLowerCase()} poderá acessar. Pode ser alterado a qualquer momento em Editar.
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {PERMISSION_ITEMS.map((item) => {
                      const checked = permissions[item.key];
                      const lockedByValidate =
                        item.key === 'can_view_all_orders' && permissions.can_validate_all_orders;
                      return (
                        <label
                          key={item.key}
                          className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors hover:bg-slate-50 ${
                            lockedByValidate ? 'opacity-80' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={lockedByValidate}
                            onChange={() => handleTogglePermission(item.key)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#0F172A]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                              {item.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </section>
              )}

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
                  {saving ? 'Salvando...' : editingUser ? 'Salvar alterações' : 'Cadastrar usuário'}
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
