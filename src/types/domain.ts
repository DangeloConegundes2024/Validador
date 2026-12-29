export type UserRole = 'admin_lord' | 'coordinator' | 'supervisor' | 'technician';

export type ValidationStatus = 'pending' | 'approved' | 'rejected';

export type EvidenceSlot = 1 | 2 | 3 | 4 | 5;

export type CustomerRetained = 'SIM' | 'NÃO';

export interface UserPermissions {
  /** Visualizar SAs e ATVs de outros supervisores e equipes */
  can_view_all_orders: boolean;
  /** Aprovar ou reprovar ATVs de outros supervisores e equipes */
  can_validate_all_orders: boolean;
  /** Criar, editar, ordenar e ativar/inativar máscaras de encerramento */
  can_manage_masks: boolean;
  /** Visualizar e gerenciar usuários de todas as equipes */
  can_manage_all_users: boolean;
  /** Registrar novas ATVs pelo formulário de campo */
  can_submit_atv: boolean;
}

export const DEFAULT_SUPERVISOR_PERMISSIONS: UserPermissions = {
  can_view_all_orders: false,
  can_validate_all_orders: false,
  can_manage_masks: false,
  can_manage_all_users: false,
  can_submit_atv: false,
};

export const DEFAULT_COORDINATOR_PERMISSIONS: UserPermissions = {
  can_view_all_orders: true,
  can_validate_all_orders: true,
  can_manage_masks: true,
  can_manage_all_users: false,
  can_submit_atv: false,
};

export const ALL_PERMISSIONS_GRANTED: UserPermissions = {
  can_view_all_orders: true,
  can_validate_all_orders: true,
  can_manage_masks: true,
  can_manage_all_users: true,
  can_submit_atv: true,
};

export const TECHNICIAN_PERMISSIONS: UserPermissions = {
  can_view_all_orders: false,
  can_validate_all_orders: false,
  can_manage_masks: false,
  can_manage_all_users: false,
  can_submit_atv: true,
};

export function getEffectivePermissions(user: UserProfile): UserPermissions {
  if (user.role === 'admin_lord') {
    return { ...ALL_PERMISSIONS_GRANTED };
  }
  if (user.role === 'technician') {
    return { ...TECHNICIAN_PERMISSIONS };
  }
  const defaults =
    user.role === 'coordinator'
      ? DEFAULT_COORDINATOR_PERMISSIONS
      : DEFAULT_SUPERVISOR_PERMISSIONS;
  const saved = user.permissions;
  const canValidateAll = saved?.can_validate_all_orders ?? defaults.can_validate_all_orders;
  return {
    // Quem pode aprovar outras equipes automaticamente precisa visualizá-las
    can_view_all_orders:
      canValidateAll || (saved?.can_view_all_orders ?? defaults.can_view_all_orders),
    can_validate_all_orders: canValidateAll,
    can_manage_masks: saved?.can_manage_masks ?? defaults.can_manage_masks,
    can_manage_all_users: saved?.can_manage_all_users ?? defaults.can_manage_all_users,
    can_submit_atv: saved?.can_submit_atv ?? defaults.can_submit_atv,
  };
}

export function canRoleValidateTargetRole(
  actorRole: UserRole,
  targetRole: UserRole | undefined | null,
): boolean {
  if (actorRole === 'admin_lord') return true;
  if (!targetRole) return false;
  if (actorRole === 'coordinator') {
    return targetRole === 'supervisor' || targetRole === 'technician';
  }
  if (actorRole === 'supervisor') {
    return targetRole === 'technician';
  }
  return false;
}

export function canUserValidateOrder(
  user: UserProfile,
  order: Pick<ServiceOrder, 'supervisor_id' | 'technician_role' | 'validation_status'>,
): boolean {
  if (order.validation_status && order.validation_status !== 'pending') {
    return false;
  }
  if (user.role === 'technician') return false;
  if (user.role === 'admin_lord') return true;
  if (!canRoleValidateTargetRole(user.role, order.technician_role)) {
    return false;
  }
  const perms = getEffectivePermissions(user);
  if (perms.can_validate_all_orders) return true;
  return order.supervisor_id === user.id;
}

export function getValidationBlockReason(
  user: UserProfile,
  order: Pick<ServiceOrder, 'supervisor_id' | 'technician_role' | 'validation_status'>,
): string | null {
  if (order.validation_status !== 'pending') {
    return order.validation_status === 'approved'
      ? 'ATV já aprovada. Registro salvo apenas para consulta.'
      : 'ATV já reprovada. Registro salvo apenas para consulta.';
  }
  if (user.role === 'technician') {
    return 'Técnicos não possuem permissão para validar ATVs.';
  }
  if (user.role === 'admin_lord') {
    return null;
  }
  if (!order.technician_role) {
    return 'Não foi possível confirmar o perfil de origem desta ATV para validação por hierarquia.';
  }
  if (!canRoleValidateTargetRole(user.role, order.technician_role)) {
    if (order.technician_role === 'admin_lord') {
      return 'Hierarquia: apenas ADM Senhor pode validar ATVs enviadas por ADM Senhor.';
    }
    if (order.technician_role === 'coordinator') {
      return 'Hierarquia: apenas ADM Senhor pode validar ATVs enviadas por Coordenador.';
    }
    if (order.technician_role === 'supervisor') {
      return 'Hierarquia: apenas Coordenador ou ADM Senhor pode validar ATVs enviadas por Supervisor.';
    }
    return 'Seu perfil não está acima na hierarquia para validar esta ATV.';
  }
  const perms = getEffectivePermissions(user);
  if (!perms.can_validate_all_orders && order.supervisor_id !== user.id) {
    return 'A validação desta SA está reservada ao responsável pela equipe ou perfis liberados pelo ADM Senhor.';
  }
  return null;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  team_name?: string;
  supervisor_id: string | null;
  permissions?: UserPermissions;
  is_active: boolean;
  demo_password?: string;
  created_at: string;
  updated_at: string;
}

export interface ClosingMask {
  id: string;
  code: string;
  legacy_ref?: string;
  reason: string;
  full_label: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EvidenceItem {
  id: string;
  service_order_id: string;
  slot: EvidenceSlot;
  title: string;
  description: string;
  storage_path: string;
  file_name: string;
  sort_order: number;
  created_at: string;
}

export interface ServiceOrder {
  id: string;
  sa_number: string;
  reporter_email: string;
  gpon_access: string;
  contact_first_name?: string;
  contact_last_name?: string;
  contact_name: string;
  contact_phone: string;
  reported_issue: string;
  solution_description: string;
  closing_mask_id: string;
  mask_code_snapshot: string;
  mask_label_snapshot: string;
  customer_retained: CustomerRetained;
  technician_id: string;
  technician_name_snapshot: string;
  technician_role?: UserRole;
  supervisor_id: string;
  supervisor_name_snapshot: string;
  validation_status: ValidationStatus;
  rejection_reason: string | null;
  validated_by_name: string | null;
  validated_at: string | null;
  created_at: string;
  evidences: EvidenceItem[];
}

export interface CreateUserInput {
  full_name: string;
  email: string;
  role: Exclude<UserRole, 'admin_lord'>;
  team_name?: string;
  supervisor_id: string | null;
  permissions?: UserPermissions;
}

export interface UpdateUserInput {
  full_name?: string;
  email?: string;
  role?: Exclude<UserRole, 'admin_lord'>;
  team_name?: string;
  supervisor_id?: string | null;
  permissions?: UserPermissions;
  is_active?: boolean;
}

export interface CreateMaskInput {
  code: string;
  legacy_ref?: string;
  reason: string;
  full_label: string;
  is_active?: boolean;
}

export interface UpdateMaskInput {
  code?: string;
  legacy_ref?: string;
  reason?: string;
  full_label?: string;
  is_active?: boolean;
  sort_order?: number;
}

export interface EvidenceUploadInput {
  slot: EvidenceSlot;
  storage_path: string;
  file_name: string;
}

export interface CreateServiceOrderInput {
  sa_number: string;
  reporter_email: string;
  gpon_access: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_phone: string;
  reported_issue: string;
  solution_description: string;
  closing_mask_id: string;
  customer_retained: CustomerRetained;
  evidences: EvidenceUploadInput[];
}

export interface ValidateServiceOrderInput {
  order_id: string;
  status: 'approved' | 'rejected';
  rejection_reason?: string;
}

export interface EvidenceRequirement {
  slot: EvidenceSlot;
  title: string;
  description: string;
  shortLabel: string;
}

export const EVIDENCE_REQUIREMENTS: EvidenceRequirement[] = [
  {
    slot: 1,
    title: 'Evidência 1 — Etiqueta do modem',
    shortLabel: 'Etiqueta do modem',
    description: 'Foto da etiqueta do modem com serial legível, geolocalização e data/hora.',
  },
  {
    slot: 2,
    title: 'Evidência 2 — Teste de velocidade',
    shortLabel: 'Teste de velocidade',
    description: 'Foto do teste de velocidade com geolocalização e data/hora.',
  },
  {
    slot: 3,
    title: 'Evidência 3 — Modem instalado e acabamento',
    shortLabel: 'Modem instalado',
    description: 'Foto do modem instalado e acabamento interno com geolocalização e data/hora.',
  },
  {
    slot: 4,
    title: 'Evidência 4 — Potência da caixa',
    shortLabel: 'Potência da caixa',
    description: 'Imagem da potência da caixa, geolocalização e data/hora.',
  },
  {
    slot: 5,
    title: 'Evidência 5 — Potência do cliente',
    shortLabel: 'Potência do cliente',
    description: 'Imagem da potência do cliente, geolocalização e data/hora.',
  },
];

export interface ServiceOrderQueryOptions {
  sa_number?: string;
  status?: ValidationStatus | 'all';
}

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}
