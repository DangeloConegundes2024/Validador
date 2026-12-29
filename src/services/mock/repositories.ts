import {
  ClosingMask,
  CreateMaskInput,
  CreateServiceOrderInput,
  CreateUserInput,
  DEFAULT_COORDINATOR_PERMISSIONS,
  DEFAULT_SUPERVISOR_PERMISSIONS,
  DomainError,
  EVIDENCE_REQUIREMENTS,
  ServiceOrder,
  ServiceOrderQueryOptions,
  UpdateMaskInput,
  UpdateUserInput,
  UserPermissions,
  UserProfile,
  UserRole,
  ValidateServiceOrderInput,
  getEffectivePermissions,
  getValidationBlockReason,
} from '../../types/domain';
import {
  isValidEmail,
  isValidGponAccess,
  isValidSaNumber,
  onlyDigits,
  sanitizeGponAccess,
  validateStrongPassword,
} from '../../utils/formatters';
import type {
  AuthRepository,
  MasksRepository,
  ServiceOrdersRepository,
  UsersRepository,
} from '../repositories';
import {
  generateId,
  readDatabase,
  readSessionUserId,
  writeDatabase,
  writeSessionUserId,
} from './storage';

function requireActiveActor(actor: UserProfile): UserProfile {
  const db = readDatabase();
  const current = db.users.find((u) => u.id === actor.id);
  if (!current || !current.is_active) {
    throw new DomainError('Usuário inativo ou não encontrado.');
  }
  return current;
}

const ROLE_ORDER: Record<UserRole, number> = {
  admin_lord: 0,
  coordinator: 1,
  supervisor: 2,
  technician: 3,
};

function sanitizePermissions(
  role: UserRole,
  input?: UserPermissions,
): UserPermissions | undefined {
  if (role === 'admin_lord' || role === 'technician') return undefined;
  const defaults =
    role === 'coordinator'
      ? DEFAULT_COORDINATOR_PERMISSIONS
      : DEFAULT_SUPERVISOR_PERMISSIONS;
  const canValidateAll = input?.can_validate_all_orders ?? defaults.can_validate_all_orders;
  return {
    can_view_all_orders:
      canValidateAll || (input?.can_view_all_orders ?? defaults.can_view_all_orders),
    can_validate_all_orders: canValidateAll,
    can_manage_masks: input?.can_manage_masks ?? defaults.can_manage_masks,
    can_manage_all_users: input?.can_manage_all_users ?? defaults.can_manage_all_users,
    can_submit_atv: input?.can_submit_atv ?? defaults.can_submit_atv,
  };
}

const resetCodes = new Map<string, string>();
const DEFAULT_DEMO_PASSWORD = '123456';

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

export const mockAuthService: AuthRepository = {
  async getCurrentUser(): Promise<UserProfile | null> {
    const userId = readSessionUserId();
    if (!userId) return null;
    const db = readDatabase();
    const user = db.users.find((u) => u.id === userId && u.is_active);
    if (!user) {
      writeSessionUserId(null);
      return null;
    }
    return user;
  },

  async listQuickLoginUsers(): Promise<UserProfile[]> {
    const db = readDatabase();
    return db.users
      .filter((u) => u.is_active)
      .sort((a, b) => {
        const diff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
        if (diff !== 0) return diff;
        return a.full_name.localeCompare(b.full_name, 'pt-BR');
      });
  },

  async signInWithCredentials(email: string, password: string): Promise<UserProfile> {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !isValidEmail(normalized)) {
      throw new DomainError('Informe um e-mail válido.');
    }
    if (!password || password.length < 4) {
      throw new DomainError('Informe sua senha de acesso.');
    }
    const db = readDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user) {
      throw new DomainError('E-mail ou senha inválidos.');
    }
    if (!user.is_active) {
      throw new DomainError('Este usuário está inativo. Contate seu supervisor ou ADM Senhor.');
    }
    const expectedPassword = user.demo_password || DEFAULT_DEMO_PASSWORD;
    if (password !== expectedPassword) {
      throw new DomainError('E-mail ou senha inválidos.');
    }
    writeSessionUserId(user.id);
    return user;
  },

  async requestPasswordReset(email: string): Promise<{ maskedEmail: string; demoCode: string }> {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !isValidEmail(normalized)) {
      throw new DomainError('Informe um e-mail válido para recuperar o acesso.');
    }
    const db = readDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user) {
      throw new DomainError('Não encontramos nenhuma conta cadastrada com este e-mail.');
    }
    if (!user.is_active) {
      throw new DomainError('Esta conta está inativa. Solicite a reativação ao administrador.');
    }
    const demoCode = '482910';
    resetCodes.set(normalized, demoCode);
    return { maskedEmail: maskEmail(normalized), demoCode };
  },

  async confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const expectedCode = resetCodes.get(normalized);
    if (!expectedCode || code.trim() !== expectedCode) {
      throw new DomainError('Código de verificação inválido.');
    }
    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      throw new DomainError(passwordError);
    }
    const db = readDatabase();
    const index = db.users.findIndex((u) => u.email.toLowerCase() === normalized);
    if (index === -1) {
      throw new DomainError('Usuário não encontrado.');
    }
    db.users[index].demo_password = newPassword;
    db.users[index].updated_at = new Date().toISOString();
    writeDatabase(db);
    resetCodes.delete(normalized);
  },

  onPasswordRecovery(): () => void {
    return () => {};
  },

  async updatePasswordFromRecovery(): Promise<void> {
    throw new DomainError('Fluxo de link disponível apenas com Supabase.');
  },

  consumeRecoveryUrlError(): string | null {
    return null;
  },

  async switchProfile(userId: string): Promise<UserProfile> {
    const db = readDatabase();
    const user = db.users.find((u) => u.id === userId);
    if (!user || !user.is_active) {
      throw new DomainError('Perfil indisponível para acesso rápido.');
    }
    writeSessionUserId(user.id);
    return user;
  },

  async signOut(): Promise<void> {
    writeSessionUserId(null);
  },
};

export const mockUsersService: UsersRepository = {
  async listUsers(actor: UserProfile): Promise<UserProfile[]> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();

    if (current.role === 'admin_lord' || perms.can_manage_all_users) {
      return [...db.users].sort((a, b) => {
        const diff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
        if (diff !== 0) return diff;
        return a.full_name.localeCompare(b.full_name, 'pt-BR');
      });
    }

    if (current.role === 'supervisor' || current.role === 'coordinator') {
      return db.users
        .filter((u) => u.role === 'technician' && u.supervisor_id === current.id)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
    }

    throw new DomainError('Você não tem permissão para listar usuários.');
  },

  async listSupervisors(actor: UserProfile): Promise<UserProfile[]> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();
    if (current.role === 'admin_lord' || perms.can_manage_all_users || perms.can_view_all_orders) {
      return db.users
        .filter((u) => u.role === 'supervisor' || u.role === 'coordinator')
        .sort((a, b) => {
          const diff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
          if (diff !== 0) return diff;
          return a.full_name.localeCompare(b.full_name, 'pt-BR');
        });
    }
    if (current.role === 'supervisor' || current.role === 'coordinator') {
      return [current];
    }
    return db.users.filter((u) => u.id === current.supervisor_id);
  },

  async createUser(actor: UserProfile, input: CreateUserInput): Promise<UserProfile> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();

    const fullName = input.full_name.trim();
    const email = input.email.trim().toLowerCase();

    if (fullName.length < 3) {
      throw new DomainError('Informe o nome completo (mínimo 3 caracteres).');
    }
    if (!isValidEmail(email)) {
      throw new DomainError('Informe um e-mail válido.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new DomainError('Já existe um usuário cadastrado com este e-mail.');
    }

    const canManageGlobal = current.role === 'admin_lord' || perms.can_manage_all_users;

    if (current.role === 'technician') {
      throw new DomainError('Você não tem permissão para criar usuários.');
    }

    if (!canManageGlobal && input.role !== 'technician') {
      throw new DomainError('Seu perfil pode cadastrar apenas técnicos vinculados à sua equipe.');
    }

    let resolvedSupervisorId: string | null = null;
    let resolvedTeamName = input.team_name?.trim() || '';

    if (input.role === 'technician') {
      resolvedSupervisorId = canManageGlobal ? input.supervisor_id : current.id;
      if (!resolvedSupervisorId) {
        throw new DomainError('Selecione um supervisor ou coordenador responsável para este técnico.');
      }
      const supervisor = db.users.find(
        (u) =>
          u.id === resolvedSupervisorId &&
          (u.role === 'supervisor' || u.role === 'coordinator'),
      );
      if (!supervisor) {
        throw new DomainError('Responsável selecionado é inválido.');
      }
      if (!resolvedTeamName) {
        resolvedTeamName = supervisor.team_name || `Equipe ${supervisor.full_name}`;
      }
    } else if (!resolvedTeamName) {
      resolvedTeamName = `Equipe ${fullName.split(' ')[0]}`;
    }

    // Somente o ADM Senhor pode conceder/alterar permissões de Supervisores e Coordenadores
    const permissions =
      current.role === 'admin_lord'
        ? sanitizePermissions(input.role, input.permissions)
        : sanitizePermissions(input.role, undefined);

    const timestamp = new Date().toISOString();
    const prefix =
      input.role === 'coordinator'
        ? 'usr_coord'
        : input.role === 'supervisor'
          ? 'usr_sup'
          : 'usr_tec';

    const newUser: UserProfile = {
      id: generateId(prefix),
      full_name: fullName,
      email,
      role: input.role,
      team_name: resolvedTeamName,
      supervisor_id: resolvedSupervisorId,
      permissions,
      is_active: true,
      demo_password: DEFAULT_DEMO_PASSWORD,
      created_at: timestamp,
      updated_at: timestamp,
    };

    db.users.push(newUser);
    writeDatabase(db);
    return newUser;
  },

  async updateUser(
    actor: UserProfile,
    userId: string,
    input: UpdateUserInput,
  ): Promise<UserProfile> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();
    const index = db.users.findIndex((u) => u.id === userId);
    if (index === -1) {
      throw new DomainError('Usuário não encontrado.');
    }

    const target = db.users[index];
    const canManageGlobal = current.role === 'admin_lord' || perms.can_manage_all_users;

    if (current.role === 'technician') {
      throw new DomainError('Você não tem permissão para editar usuários.');
    }

    if (target.role === 'admin_lord' && current.role !== 'admin_lord') {
      throw new DomainError('Apenas o próprio ADM Senhor pode alterar esta conta.');
    }

    if (!canManageGlobal) {
      if (target.role !== 'technician' || target.supervisor_id !== current.id) {
        throw new DomainError('Você só pode editar técnicos vinculados à sua equipe.');
      }
    }

    if (target.role === 'admin_lord' && input.is_active === false) {
      throw new DomainError('O perfil ADM Senhor não pode ser inativado.');
    }

    if (input.email !== undefined) {
      const normalized = input.email.trim().toLowerCase();
      if (!isValidEmail(normalized)) {
        throw new DomainError('Informe um e-mail válido.');
      }
      const duplicate = db.users.some(
        (u) => u.id !== target.id && u.email.toLowerCase() === normalized,
      );
      if (duplicate) {
        throw new DomainError('Já existe outro usuário utilizando este e-mail.');
      }
      target.email = normalized;
    }

    if (input.full_name !== undefined) {
      const trimmed = input.full_name.trim();
      if (trimmed.length < 3) {
        throw new DomainError('Informe o nome completo (mínimo 3 caracteres).');
      }
      target.full_name = trimmed;
    }

    if (input.team_name !== undefined) {
      target.team_name = input.team_name.trim();
    }

    if (current.role === 'admin_lord' && target.role !== 'admin_lord' && input.role) {
      target.role = input.role;
      if (input.role !== 'technician') {
        target.supervisor_id = null;
      }
    }

    if (
      canManageGlobal &&
      target.role === 'technician' &&
      input.supervisor_id !== undefined
    ) {
      const supervisor = db.users.find(
        (u) =>
          u.id === input.supervisor_id &&
          (u.role === 'supervisor' || u.role === 'coordinator'),
      );
      if (!supervisor) {
        throw new DomainError('Responsável selecionado é inválido.');
      }
      target.supervisor_id = supervisor.id;
      if (!input.team_name) {
        target.team_name = supervisor.team_name || `Equipe ${supervisor.full_name}`;
      }
    }

    if (current.role === 'admin_lord' && target.role !== 'admin_lord') {
      if (target.role === 'coordinator' || target.role === 'supervisor') {
        if (input.permissions !== undefined) {
          target.permissions = sanitizePermissions(target.role, input.permissions);
        } else if (!target.permissions) {
          target.permissions = sanitizePermissions(target.role, undefined);
        }
      } else {
        target.permissions = undefined;
      }
    }

    if (input.is_active !== undefined) {
      target.is_active = input.is_active;
    }

    target.updated_at = new Date().toISOString();
    db.users[index] = target;
    writeDatabase(db);
    return target;
  },

  async countOrdersByUser(actor: UserProfile, userId: string): Promise<number> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();
    if (!perms.can_view_all_orders && !perms.can_manage_all_users && current.role !== 'admin_lord') {
      const target = db.users.find((u) => u.id === userId);
      if (!target || (target.supervisor_id !== current.id && target.id !== current.id)) {
        return 0;
      }
    }
    return db.service_orders.filter(
      (o) => o.technician_id === userId || o.supervisor_id === userId,
    ).length;
  },
};

export const mockMasksService: MasksRepository = {
  async listMasks(options?: { onlyActive?: boolean }): Promise<ClosingMask[]> {
    const db = readDatabase();
    const list = options?.onlyActive
      ? db.closing_masks.filter((m) => m.is_active)
      : [...db.closing_masks];
    return list.sort((a, b) => a.sort_order - b.sort_order);
  },

  async createMask(actor: UserProfile, input: CreateMaskInput): Promise<ClosingMask> {
    const current = requireActiveActor(actor);
    if (!getEffectivePermissions(current).can_manage_masks) {
      throw new DomainError('Você não tem permissão para cadastrar novas máscaras.');
    }

    const code = input.code.trim().toUpperCase();
    const reason = input.reason.trim();
    const fullLabel = input.full_label.trim();

    if (code.length < 2) {
      throw new DomainError('Informe o código da máscara.');
    }
    if (reason.length < 3) {
      throw new DomainError('Informe o motivo / descrição resumida da máscara.');
    }
    if (fullLabel.length < 5) {
      throw new DomainError('Informe o rótulo completo exibido no encerramento.');
    }

    const db = readDatabase();
    if (db.closing_masks.some((m) => m.code.toUpperCase() === code)) {
      throw new DomainError(`Já existe uma máscara cadastrada com o código ${code}.`);
    }

    const maxOrder = db.closing_masks.reduce((acc, item) => Math.max(acc, item.sort_order), 0);
    const timestamp = new Date().toISOString();
    const mask: ClosingMask = {
      id: generateId('mask'),
      code,
      legacy_ref: input.legacy_ref?.trim() || undefined,
      reason,
      full_label: fullLabel,
      is_active: input.is_active ?? true,
      sort_order: maxOrder + 1,
      created_at: timestamp,
      updated_at: timestamp,
    };

    db.closing_masks.push(mask);
    writeDatabase(db);
    return mask;
  },

  async updateMask(
    actor: UserProfile,
    maskId: string,
    input: UpdateMaskInput,
  ): Promise<ClosingMask> {
    const current = requireActiveActor(actor);
    if (!getEffectivePermissions(current).can_manage_masks) {
      throw new DomainError('Você não tem permissão para editar o catálogo de máscaras.');
    }

    const db = readDatabase();
    const index = db.closing_masks.findIndex((m) => m.id === maskId);
    if (index === -1) {
      throw new DomainError('Máscara não encontrada.');
    }

    const target = db.closing_masks[index];

    if (input.code !== undefined) {
      const code = input.code.trim().toUpperCase();
      if (code.length < 2) {
        throw new DomainError('Informe o código da máscara.');
      }
      if (db.closing_masks.some((m) => m.id !== maskId && m.code.toUpperCase() === code)) {
        throw new DomainError(`Já existe outra máscara com o código ${code}.`);
      }
      target.code = code;
    }

    if (input.legacy_ref !== undefined) {
      target.legacy_ref = input.legacy_ref.trim() || undefined;
    }

    if (input.reason !== undefined) {
      const trimmed = input.reason.trim();
      if (trimmed.length < 3) {
        throw new DomainError('Informe o motivo resumido da máscara.');
      }
      target.reason = trimmed;
    }

    if (input.full_label !== undefined) {
      const trimmed = input.full_label.trim();
      if (trimmed.length < 5) {
        throw new DomainError('Informe o rótulo completo da máscara.');
      }
      target.full_label = trimmed;
    }

    if (input.is_active !== undefined) {
      target.is_active = input.is_active;
    }

    if (input.sort_order !== undefined) {
      target.sort_order = input.sort_order;
    }

    target.updated_at = new Date().toISOString();
    db.closing_masks[index] = target;
    writeDatabase(db);
    return target;
  },

  async reorderMask(
    actor: UserProfile,
    maskId: string,
    direction: 'up' | 'down',
  ): Promise<ClosingMask[]> {
    const current = requireActiveActor(actor);
    if (!getEffectivePermissions(current).can_manage_masks) {
      throw new DomainError('Você não tem permissão para reordenar o catálogo de máscaras.');
    }

    const db = readDatabase();
    const sorted = [...db.closing_masks].sort((a, b) => a.sort_order - b.sort_order);
    const currentIndex = sorted.findIndex((m) => m.id === maskId);
    if (currentIndex === -1) return sorted;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= sorted.length) return sorted;

    const swapped = [...sorted];
    const [item] = swapped.splice(currentIndex, 1);
    swapped.splice(targetIndex, 0, item);

    const timestamp = new Date().toISOString();
    db.closing_masks = swapped.map((mask, idx) => ({
      ...mask,
      sort_order: idx + 1,
      updated_at: timestamp,
    }));

    writeDatabase(db);
    return [...db.closing_masks].sort((a, b) => a.sort_order - b.sort_order);
  },

  async countOrdersByMask(maskId: string): Promise<number> {
    const db = readDatabase();
    return db.service_orders.filter((o) => o.closing_mask_id === maskId).length;
  },
};

export const mockServiceOrdersService: ServiceOrdersRepository = {
  async listOrders(
    actor: UserProfile,
    options?: ServiceOrderQueryOptions,
  ): Promise<ServiceOrder[]> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const db = readDatabase();

    let scoped = db.service_orders;

    if (current.role === 'technician') {
      scoped = scoped.filter((order) => order.technician_id === current.id);
    } else if (!perms.can_view_all_orders) {
      scoped = scoped.filter((order) => order.supervisor_id === current.id);
    }

    if (options?.sa_number) {
      const digits = onlyDigits(options.sa_number);
      if (digits.length > 0) {
        scoped = scoped.filter((order) => order.sa_number.includes(digits));
      }
    }

    if (options?.status && options.status !== 'all') {
      scoped = scoped.filter((order) => order.validation_status === options.status);
    }

    const roleMap = new Map(db.users.map((u) => [u.id, u.role]));
    return [...scoped]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((order) => ({ ...order, technician_role: roleMap.get(order.technician_id) }));
  },

  async findBySaNumber(actor: UserProfile, saNumber: string): Promise<ServiceOrder[]> {
    const current = requireActiveActor(actor);
    const perms = getEffectivePermissions(current);
    const digits = onlyDigits(saNumber);
    if (!isValidSaNumber(digits)) {
      throw new DomainError('A SA deve conter exatamente 8 dígitos numéricos.');
    }

    const db = readDatabase();
    let scoped = db.service_orders.filter((order) => order.sa_number === digits);

    if (current.role === 'technician') {
      scoped = scoped.filter((order) => order.technician_id === current.id);
    } else if (!perms.can_view_all_orders) {
      scoped = scoped.filter((order) => order.supervisor_id === current.id);
    }

    const roleMap = new Map(db.users.map((u) => [u.id, u.role]));
    return scoped
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((order) => ({ ...order, technician_role: roleMap.get(order.technician_id) }));
  },

  async createOrder(actor: UserProfile, input: CreateServiceOrderInput): Promise<ServiceOrder> {
    const current = requireActiveActor(actor);
    if (!getEffectivePermissions(current).can_submit_atv) {
      throw new DomainError('Seu perfil não está liberado para realizar envio de ATV.');
    }

    const saDigits = onlyDigits(input.sa_number);
    const phoneDigits = onlyDigits(input.contact_phone);
    const reporterEmail = current.email.trim().toLowerCase();
    const gponAccess = sanitizeGponAccess(input.gpon_access);
    const firstName = input.contact_first_name.trim();
    const lastName = input.contact_last_name.trim();
    const contactName = `${firstName} ${lastName}`.trim();
    const reportedIssue = input.reported_issue.trim();
    const solutionDescription = input.solution_description.trim();

    if (!isValidEmail(reporterEmail)) {
      throw new DomainError('Informe um e-mail válido.');
    }
    if (!isValidSaNumber(saDigits)) {
      throw new DomainError('A SA da Atividade deve ter exatamente 8 dígitos numéricos.');
    }
    if (!isValidGponAccess(gponAccess)) {
      throw new DomainError(
        'Acesso GPON inválido. Use o formato A0003GO3P ou 4-VX9U5P9.',
      );
    }
    if (firstName.length < 2) {
      throw new DomainError('Informe o nome de quem atendeu o técnico (mínimo 2 caracteres).');
    }
    if (lastName.length < 2) {
      throw new DomainError('Informe o sobrenome de quem atendeu o técnico (mínimo 2 caracteres).');
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      throw new DomainError('Informe um telefone válido com DDD (apenas dígitos).');
    }
    if (reportedIssue.length < 5) {
      throw new DomainError('Descreva o problema reclamado.');
    }
    if (solutionDescription.length < 5) {
      throw new DomainError('Descreva a solução dada ao problema.');
    }

    const db = readDatabase();
    const mask = db.closing_masks.find((m) => m.id === input.closing_mask_id);
    if (!mask || !mask.is_active) {
      throw new DomainError('Selecione uma máscara de encerramento ativa.');
    }

    const slots = new Set(input.evidences.map((e) => e.slot));
    const missingRequired = EVIDENCE_REQUIREMENTS.some((req) => !slots.has(req.slot));
    if (slots.size !== EVIDENCE_REQUIREMENTS.length || missingRequired) {
      throw new DomainError(
        `Anexe as ${EVIDENCE_REQUIREMENTS.length} evidências fotográficas obrigatórias.`,
      );
    }
    for (const ev of input.evidences) {
      if (!ev.storage_path) {
        throw new DomainError(`A Evidência ${ev.slot} precisa conter uma imagem válida.`);
      }
    }

    let supervisor: UserProfile | undefined;
    if (current.role === 'technician') {
      supervisor = db.users.find((u) => u.id === current.supervisor_id);
    } else if (current.role === 'supervisor' || current.role === 'coordinator') {
      supervisor = current;
    } else {
      supervisor = db.users.find((u) => u.role === 'supervisor' && u.is_active);
    }

    const timestamp = new Date().toISOString();
    const orderId = generateId(`ord_${saDigits}`);

    const order: ServiceOrder = {
      id: orderId,
      sa_number: saDigits,
      reporter_email: reporterEmail,
      gpon_access: gponAccess,
      contact_first_name: firstName,
      contact_last_name: lastName,
      contact_name: contactName,
      contact_phone: phoneDigits,
      reported_issue: reportedIssue,
      solution_description: solutionDescription,
      closing_mask_id: mask.id,
      mask_code_snapshot: mask.code,
      mask_label_snapshot: mask.full_label,
      customer_retained: input.customer_retained,
      technician_id: current.id,
      technician_name_snapshot: current.full_name,
      technician_role: current.role,
      supervisor_id: supervisor?.id ?? current.id,
      supervisor_name_snapshot: supervisor?.full_name ?? current.full_name,
      validation_status: 'pending',
      rejection_reason: null,
      validated_by_name: null,
      validated_at: null,
      created_at: timestamp,
      evidences: EVIDENCE_REQUIREMENTS.map((req) => {
        const uploaded = input.evidences.find((e) => e.slot === req.slot)!;
        return {
          id: `${orderId}_ev_${req.slot}`,
          service_order_id: orderId,
          slot: req.slot,
          title: req.title,
          description: req.description,
          storage_path: uploaded.storage_path,
          file_name: uploaded.file_name,
          sort_order: req.slot,
          created_at: timestamp,
        };
      }),
    };

    db.service_orders.unshift(order);
    writeDatabase(db);
    return order;
  },

  async validateOrder(
    actor: UserProfile,
    input: ValidateServiceOrderInput,
  ): Promise<ServiceOrder> {
    const current = requireActiveActor(actor);
    if (current.role === 'technician') {
      throw new DomainError('Técnicos não possuem permissão para aprovar ou reprovar ATVs.');
    }

    const db = readDatabase();
    const index = db.service_orders.findIndex((o) => o.id === input.order_id);
    if (index === -1) {
      throw new DomainError('Registro de ATV não encontrado.');
    }

    const order = db.service_orders[index];
    if (order.validation_status !== 'pending') {
      throw new DomainError(
        'Esta ATV já foi validada anteriormente e está disponível apenas para consulta.',
      );
    }

    const author = db.users.find((u) => u.id === order.technician_id);
    const blockReason = getValidationBlockReason(current, {
      supervisor_id: order.supervisor_id,
      technician_role: author?.role,
      validation_status: order.validation_status,
    });
    if (blockReason) {
      throw new DomainError(blockReason);
    }

    if (input.status === 'rejected') {
      const reason = input.rejection_reason?.trim() ?? '';
      if (reason.length < 5) {
        throw new DomainError('Informe o motivo da reprovação (mínimo 5 caracteres).');
      }
      order.rejection_reason = reason;
    } else {
      order.rejection_reason = null;
    }

    order.validation_status = input.status;
    order.validated_by_name = current.full_name;
    order.validated_at = new Date().toISOString();

    db.service_orders[index] = order;
    writeDatabase(db);
    return { ...order, technician_role: author?.role };
  },
};
