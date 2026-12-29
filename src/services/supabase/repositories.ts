import {
  ClosingMask,
  CreateMaskInput,
  CreateServiceOrderInput,
  CreateUserInput,
  DEFAULT_COORDINATOR_PERMISSIONS,
  DEFAULT_SUPERVISOR_PERMISSIONS,
  DomainError,
  EVIDENCE_REQUIREMENTS,
  EvidenceItem,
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
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_COMPRESSED_IMAGE_BYTES,
  isValidEmail,
  isValidGponAccess,
  isValidSaNumber,
  isValidUuid,
  onlyDigits,
  sanitizeEvidenceFileName,
  sanitizeGponAccess,
  validateStrongPassword,
} from '../../utils/formatters';
import {
  EVIDENCE_BUCKET,
  createEphemeralAuthClient,
  supabase,
} from '../../lib/supabase';
import type {
  AuthRepository,
  MasksRepository,
  ServiceOrdersRepository,
  UsersRepository,
} from '../repositories';

function requireClient() {
  if (!supabase) {
    throw new DomainError('Supabase não está configurado neste ambiente.');
  }
  return supabase;
}

function sanitizePermissions(
  role: UserRole,
  input?: UserPermissions,
): UserPermissions {
  if (role === 'admin_lord') {
    return {
      can_view_all_orders: true,
      can_validate_all_orders: true,
      can_manage_masks: true,
      can_manage_all_users: true,
      can_submit_atv: true,
    };
  }
  if (role === 'technician') {
    return {
      can_view_all_orders: false,
      can_validate_all_orders: false,
      can_manage_masks: false,
      can_manage_all_users: false,
      can_submit_atv: true,
    };
  }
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

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    throw new DomainError('Formato de imagem inválido. Envie apenas JPG, PNG ou WebP.');
  }
  const mime = match[1];
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new DomainError('Tipo de imagem não permitido. Envie apenas JPG, PNG ou WebP.');
  }
  const base64 = match[2];
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new DomainError('Não foi possível decodificar uma das imagens enviadas.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  if (blob.size === 0 || blob.size > MAX_COMPRESSED_IMAGE_BYTES) {
    throw new DomainError('A imagem processada excede o limite de segurança de 5 MB.');
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  return { blob, ext };
}

async function signEvidenceUrls(orders: ServiceOrder[]): Promise<ServiceOrder[]> {
  const client = requireClient();
  const paths: string[] = [];
  for (const order of orders) {
    for (const ev of order.evidences) {
      if (ev.storage_path && !ev.storage_path.startsWith('http') && !ev.storage_path.startsWith('data:')) {
        paths.push(ev.storage_path);
      }
    }
  }

  if (paths.length === 0) return orders;

  const uniquePaths = Array.from(new Set(paths));
  const { data } = await client.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrls(uniquePaths, 60 * 60);

  const signedMap = new Map<string, string>();
  if (data) {
    for (const entry of data) {
      if (entry.path && entry.signedUrl) {
        signedMap.set(entry.path, entry.signedUrl);
      }
    }
  }

  return orders.map((order) => ({
    ...order,
    evidences: order.evidences.map((ev) => ({
      ...ev,
      storage_path: signedMap.get(ev.storage_path) ?? ev.storage_path,
    })),
  }));
}

interface RawOrderRow extends Omit<ServiceOrder, 'evidences' | 'technician_role'> {
  service_order_evidences?: EvidenceItem[];
  author?: { role?: UserRole } | { role?: UserRole }[] | null;
}

function normalizeOrder(row: RawOrderRow): ServiceOrder {
  const evidences = [...(row.service_order_evidences ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const rawAuthor = Array.isArray(row.author) ? row.author[0] : row.author;
  return {
    id: row.id,
    sa_number: row.sa_number,
    reporter_email: row.reporter_email,
    gpon_access: row.gpon_access,
    contact_first_name: row.contact_first_name,
    contact_last_name: row.contact_last_name,
    contact_name: row.contact_name,
    contact_phone: row.contact_phone,
    reported_issue: row.reported_issue,
    solution_description: row.solution_description,
    closing_mask_id: row.closing_mask_id,
    mask_code_snapshot: row.mask_code_snapshot,
    mask_label_snapshot: row.mask_label_snapshot,
    customer_retained: row.customer_retained,
    technician_id: row.technician_id,
    technician_name_snapshot: row.technician_name_snapshot,
    technician_role: rawAuthor?.role,
    supervisor_id: row.supervisor_id,
    supervisor_name_snapshot: row.supervisor_name_snapshot,
    validation_status: row.validation_status,
    rejection_reason: row.rejection_reason,
    validated_by_name: row.validated_by_name,
    validated_at: row.validated_at,
    created_at: row.created_at,
    evidences,
  };
}

const ORDER_SELECT_FIELDS =
  '*, service_order_evidences(*), author:profiles!service_orders_technician_id_fkey(role)';

export const supabaseAuthService: AuthRepository = {
  async getCurrentUser(): Promise<UserProfile | null> {
    if (window.location.hash.includes('type=recovery')) {
      return null;
    }
    const client = requireClient();
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session?.user) return null;

    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error || !data || !data.is_active) {
      await client.auth.signOut();
      return null;
    }

    return data as UserProfile;
  },

  async listQuickLoginUsers(): Promise<UserProfile[]> {
    // Em produção (Supabase), não há lista pública de troca rápida de perfis
    return [];
  },

  async signInWithCredentials(email: string, password: string): Promise<UserProfile> {
    const client = requireClient();
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      throw new DomainError('Informe um e-mail válido.');
    }
    if (!password) {
      throw new DomainError('Informe sua senha de acesso.');
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: normalized,
      password,
    });

    if (error || !data.user) {
      throw new DomainError('E-mail ou senha inválidos.');
    }

    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      await client.auth.signOut();
      throw new DomainError(
        'Perfil não encontrado na tabela profiles. Solicite ao administrador.',
      );
    }

    if (!profile.is_active) {
      await client.auth.signOut();
      throw new DomainError('Este usuário está inativo. Contate seu supervisor ou ADM Senhor.');
    }

    return profile as UserProfile;
  },

  async requestPasswordReset(
    email: string,
  ): Promise<{ maskedEmail: string; demoCode: string }> {
    const client = requireClient();
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      throw new DomainError('Informe um e-mail válido para recuperar o acesso.');
    }

    const { error } = await client.auth.resetPasswordForEmail(normalized, {
      redirectTo: window.location.origin,
    });
    if (error) {
      const msg = error.message?.toLowerCase() ?? '';
      if (
        error.status === 429 ||
        error.code === 'over_email_send_rate_limit' ||
        msg.includes('rate limit')
      ) {
        throw new DomainError(
          'Limite temporário de envio de e-mails do Supabase atingido (plano gratuito envia poucos e-mails por hora). Aguarde alguns minutos e tente novamente.',
        );
      }
      throw new DomainError(
        'Não foi possível processar a solicitação de recuperação agora. Aguarde alguns instantes e tente novamente.',
      );
    }

    return { maskedEmail: maskEmail(normalized), demoCode: '' };
  },

  async confirmPasswordReset(
    email: string,
    code: string,
    newPassword: string,
  ): Promise<void> {
    const client = requireClient();
    const normalized = email.trim().toLowerCase();
    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      throw new DomainError(passwordError);
    }
    const cleanCode = onlyDigits(code);
    if (cleanCode.length < 6 || cleanCode.length > 8) {
      throw new DomainError('Informe o código de verificação recebido por e-mail.');
    }

    const { error: verifyError } = await client.auth.verifyOtp({
      email: normalized,
      token: cleanCode,
      type: 'recovery',
    });
    if (verifyError) {
      throw new DomainError('Código de recuperação inválido ou expirado.');
    }

    const { error: updateError } = await client.auth.updateUser({ password: newPassword });
    if (updateError) {
      throw new DomainError('Não foi possível atualizar a senha.');
    }

    await client.auth.signOut();
  },

  onPasswordRecovery(callback: () => void): () => void {
    const client = requireClient();
    if (window.location.hash.includes('type=recovery')) {
      callback();
    }
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        callback();
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  },

  async updatePasswordFromRecovery(newPassword: string): Promise<void> {
    const client = requireClient();
    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      throw new DomainError(passwordError);
    }

    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      throw new DomainError(
        'Não foi possível atualizar a senha. O link pode ter expirado — solicite um novo.',
      );
    }

    window.history.replaceState({}, document.title, window.location.pathname);
    await client.auth.signOut();
  },

  consumeRecoveryUrlError(): string | null {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    const errorCode = hashParams.get('error_code') ?? searchParams.get('error_code');
    const errorParam = hashParams.get('error') ?? searchParams.get('error');

    if (!errorCode && !errorParam) return null;

    window.history.replaceState({}, document.title, window.location.pathname);
    if (errorCode === 'otp_expired') {
      return 'O link de recuperação expirou ou já foi utilizado. Solicite um novo link abaixo.';
    }
    return 'Não foi possível validar o link de recuperação. Solicite um novo link abaixo.';
  },

  async switchProfile(): Promise<UserProfile> {
    throw new DomainError('Troca rápida disponível apenas no modo de demonstração local.');
  },

  async signOut(): Promise<void> {
    const client = requireClient();
    await client.auth.signOut();
  },
};

export const supabaseUsersService: UsersRepository = {
  async listUsers(): Promise<UserProfile[]> {
    const client = requireClient();
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .order('full_name', { ascending: true });

    if (error) {
      throw new DomainError('Não foi possível carregar a lista de usuários.');
    }

    return (data ?? []) as UserProfile[];
  },

  async listSupervisors(): Promise<UserProfile[]> {
    const client = requireClient();
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .in('role', ['supervisor', 'coordinator'])
      .order('full_name', { ascending: true });

    if (error) {
      throw new DomainError('Não foi possível carregar os supervisores e coordenadores.');
    }

    return (data ?? []) as UserProfile[];
  },

  async createUser(actor: UserProfile, input: CreateUserInput): Promise<UserProfile> {
    const client = requireClient();
    const perms = getEffectivePermissions(actor);
    const canManageGlobal = actor.role === 'admin_lord' || perms.can_manage_all_users;

    if (actor.role === 'technician') {
      throw new DomainError('Você não tem permissão para criar usuários.');
    }
    if (!canManageGlobal && input.role !== 'technician') {
      throw new DomainError('Seu perfil pode cadastrar apenas técnicos da própria equipe.');
    }

    const email = input.email.trim().toLowerCase();
    const fullName = input.full_name.trim();
    if (fullName.length < 3 || !isValidEmail(email)) {
      throw new DomainError('Informe nome completo e e-mail válido.');
    }

    // Evita enviar e-mail de cadastro quando o endereço já existe na tabela profiles
    const { data: existingProfile } = await client
      .from('profiles')
      .select('id, full_name, is_active')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile) {
      throw new DomainError(
        `O e-mail ${email} já está cadastrado para ${existingProfile.full_name}${existingProfile.is_active ? '' : ' (inativo)'}. Use outro e-mail.`,
      );
    }

    const ephemeral = createEphemeralAuthClient();
    const tempPassword = `${crypto.randomUUID().slice(0, 12)}Aa1!`;

    const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
      email,
      password: tempPassword,
      options: {
        data: { full_name: fullName },
      },
    });

    if (signUpError || !signUpData.user) {
      if (signUpError?.message?.toLowerCase().includes('already registered')) {
        throw new DomainError(
          `O e-mail ${email} já está cadastrado no sistema de autenticação. Use outro e-mail.`,
        );
      }
      throw new DomainError(
        signUpError?.message || 'Não foi possível criar as credenciais no Supabase Auth.',
      );
    }

    // Supabase retorna identities vazio quando o e-mail já existe (proteção contra enumeração)
    if (Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
      throw new DomainError(
        `O e-mail ${email} já está cadastrado no sistema de autenticação. Use outro e-mail.`,
      );
    }

    const resolvedSupervisorId =
      input.role === 'technician' ? (canManageGlobal ? input.supervisor_id : actor.id) : null;

    const permissions =
      actor.role === 'admin_lord'
        ? sanitizePermissions(input.role, input.permissions)
        : sanitizePermissions(input.role, undefined);

    const { data: profile, error: profileError } = await client
      .from('profiles')
      .insert({
        id: signUpData.user.id,
        full_name: fullName,
        email,
        role: input.role,
        team_name: input.team_name?.trim() || null,
        supervisor_id: resolvedSupervisorId,
        permissions,
        is_active: true,
      })
      .select('*')
      .single();

    if (profileError || !profile) {
      if (profileError?.code === '23505') {
        throw new DomainError(
          `O e-mail ${email} já está vinculado a outro perfil. Use um e-mail diferente.`,
        );
      }
      if (profileError?.code === '42501') {
        throw new DomainError(
          'Permissão negada pela política de segurança (RLS) ao salvar o perfil.',
        );
      }
      throw new DomainError(
        'Não foi possível salvar o perfil do usuário. Verifique os dados e suas permissões.',
      );
    }

    return profile as UserProfile;
  },

  async updateUser(
    actor: UserProfile,
    userId: string,
    input: UpdateUserInput,
  ): Promise<UserProfile> {
    const client = requireClient();
    const payload: Record<string, unknown> = {};

    const { data: currentRow, error: currentError } = await client
      .from('profiles')
      .select('role, email')
      .eq('id', userId)
      .maybeSingle();

    if (currentError || !currentRow) {
      throw new DomainError('Usuário não encontrado.');
    }

    let emailChanged = false;
    if (input.full_name !== undefined) payload.full_name = input.full_name.trim();
    if (input.email !== undefined) {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (normalizedEmail !== String(currentRow.email).toLowerCase()) {
        if (actor.role !== 'admin_lord') {
          throw new DomainError(
            'Apenas o ADM Senhor pode alterar o e-mail de login de usuários.',
          );
        }
        if (!isValidEmail(normalizedEmail)) {
          throw new DomainError('Informe um e-mail válido.');
        }

        const { error: rpcError } = await client.rpc('admin_update_user_email', {
          target_user_id: userId,
          new_email: normalizedEmail,
        });

        if (rpcError) {
          if (
            rpcError.code === 'PGRST202' ||
            rpcError.message.toLowerCase().includes('admin_update_user_email')
          ) {
            throw new DomainError(
              'A função SQL admin_update_user_email ainda não foi criada no Supabase. Execute o script atualizado no Editor SQL.',
            );
          }
          throw new DomainError(
            rpcError.message || 'Não foi possível atualizar o e-mail no Supabase Auth.',
          );
        }
        emailChanged = true;
      }
    }
    if (input.team_name !== undefined) payload.team_name = input.team_name.trim();
    if (input.is_active !== undefined) payload.is_active = input.is_active;

    if (actor.role === 'admin_lord' && input.role) {
      payload.role = input.role;
      if (input.role !== 'technician') {
        payload.supervisor_id = null;
      }
    }

    if (input.supervisor_id !== undefined) {
      payload.supervisor_id = input.supervisor_id;
    }

    if (actor.role === 'admin_lord' && input.permissions) {
      const targetRole = input.role ?? (currentRow.role as UserRole | undefined) ?? 'supervisor';
      payload.permissions = sanitizePermissions(targetRole, input.permissions);
    }

    let updated: unknown;
    if (Object.keys(payload).length > 0) {
      const { data, error } = await client
        .from('profiles')
        .update(payload)
        .eq('id', userId)
        .select('*')
        .single();

      if (error || !data) {
        throw new DomainError('Não foi possível atualizar o usuário.');
      }
      updated = data;
    } else {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error || !data) {
        throw new DomainError('Não foi possível recarregar o perfil atualizado.');
      }
      updated = data;
    }

    if (emailChanged && userId === actor.id) {
      await client.auth.refreshSession().catch(() => {});
    }

    return updated as UserProfile;
  },

  async countOrdersByUser(_actor: UserProfile, userId: string): Promise<number> {
    if (!isValidUuid(userId)) return 0;
    const client = requireClient();
    const { count, error } = await client
      .from('service_orders')
      .select('id', { count: 'exact', head: true })
      .or(`technician_id.eq.${userId},supervisor_id.eq.${userId}`);

    if (error) return 0;
    return count ?? 0;
  },
};

export const supabaseMasksService: MasksRepository = {
  async listMasks(options?: { onlyActive?: boolean }): Promise<ClosingMask[]> {
    const client = requireClient();
    let query = client.from('closing_masks').select('*').order('sort_order', { ascending: true });
    if (options?.onlyActive) {
      query = query.eq('is_active', true);
    }
    const { data, error } = await query;
    if (error) {
      throw new DomainError('Não foi possível carregar o catálogo de máscaras.');
    }
    return (data ?? []) as ClosingMask[];
  },

  async createMask(actor: UserProfile, input: CreateMaskInput): Promise<ClosingMask> {
    const client = requireClient();
    if (!getEffectivePermissions(actor).can_manage_masks) {
      throw new DomainError('Você não tem permissão para cadastrar máscaras.');
    }

    const code = input.code.trim().toUpperCase();
    const reason = input.reason.trim();
    const fullLabel = input.full_label.trim();
    if (code.length < 2 || code.length > 30) {
      throw new DomainError('O código da máscara deve ter entre 2 e 30 caracteres.');
    }
    if (reason.length < 3 || reason.length > 200) {
      throw new DomainError('O motivo resumido deve ter entre 3 e 200 caracteres.');
    }
    if (fullLabel.length < 3 || fullLabel.length > 300) {
      throw new DomainError('O rótulo completo deve ter entre 3 e 300 caracteres.');
    }

    const existing = await this.listMasks();
    const maxOrder = existing.reduce((acc, m) => Math.max(acc, m.sort_order), 0);

    const { data, error } = await client
      .from('closing_masks')
      .insert({
        code,
        legacy_ref: input.legacy_ref?.trim().slice(0, 40) || null,
        reason,
        full_label: fullLabel,
        is_active: input.is_active ?? true,
        sort_order: maxOrder + 1,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new DomainError('Não foi possível cadastrar a máscara (verifique se o código já existe).');
    }

    return data as ClosingMask;
  },

  async updateMask(
    actor: UserProfile,
    maskId: string,
    input: UpdateMaskInput,
  ): Promise<ClosingMask> {
    const client = requireClient();
    if (!getEffectivePermissions(actor).can_manage_masks) {
      throw new DomainError('Você não tem permissão para editar máscaras.');
    }

    const payload: Record<string, unknown> = {};
    if (input.code !== undefined) payload.code = input.code.trim().toUpperCase();
    if (input.legacy_ref !== undefined) payload.legacy_ref = input.legacy_ref.trim() || null;
    if (input.reason !== undefined) payload.reason = input.reason.trim();
    if (input.full_label !== undefined) payload.full_label = input.full_label.trim();
    if (input.is_active !== undefined) payload.is_active = input.is_active;
    if (input.sort_order !== undefined) payload.sort_order = input.sort_order;

    const { data, error } = await client
      .from('closing_masks')
      .update(payload)
      .eq('id', maskId)
      .select('*')
      .single();

    if (error || !data) {
      throw new DomainError('Não foi possível atualizar a máscara.');
    }

    return data as ClosingMask;
  },

  async reorderMask(
    actor: UserProfile,
    maskId: string,
    direction: 'up' | 'down',
  ): Promise<ClosingMask[]> {
    const client = requireClient();
    if (!getEffectivePermissions(actor).can_manage_masks) {
      throw new DomainError('Você não tem permissão para reordenar máscaras.');
    }

    const sorted = await this.listMasks();
    const index = sorted.findIndex((m) => m.id === maskId);
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (index === -1 || targetIndex < 0 || targetIndex >= sorted.length) {
      return sorted;
    }

    const a = sorted[index];
    const b = sorted[targetIndex];
    await Promise.all([
      client.from('closing_masks').update({ sort_order: b.sort_order }).eq('id', a.id),
      client.from('closing_masks').update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);

    return this.listMasks();
  },

  async countOrdersByMask(maskId: string): Promise<number> {
    const client = requireClient();
    const { count, error } = await client
      .from('service_orders')
      .select('id', { count: 'exact', head: true })
      .eq('closing_mask_id', maskId);

    if (error) return 0;
    return count ?? 0;
  },
};

export const supabaseServiceOrdersService: ServiceOrdersRepository = {
  async listOrders(
    _actor: UserProfile,
    options?: ServiceOrderQueryOptions,
  ): Promise<ServiceOrder[]> {
    const client = requireClient();
    let query = client
      .from('service_orders')
      .select(ORDER_SELECT_FIELDS)
      .order('created_at', { ascending: false });

    if (options?.sa_number) {
      const digits = onlyDigits(options.sa_number);
      if (digits.length > 0) {
        query = query.ilike('sa_number', `%${digits}%`);
      }
    }
    if (options?.status && options.status !== 'all') {
      query = query.eq('validation_status', options.status);
    }

    const { data, error } = await query;
    if (error) {
      throw new DomainError('Não foi possível consultar as ATVs no Supabase.');
    }

    const normalized = (data ?? []).map((row) => normalizeOrder(row as RawOrderRow));
    return signEvidenceUrls(normalized);
  },

  async findBySaNumber(
    _actor: UserProfile,
    saNumber: string,
  ): Promise<ServiceOrder[]> {
    const digits = onlyDigits(saNumber);
    if (!isValidSaNumber(digits)) {
      throw new DomainError('A SA deve conter exatamente 8 dígitos numéricos.');
    }

    const client = requireClient();
    const { data, error } = await client
      .from('service_orders')
      .select(ORDER_SELECT_FIELDS)
      .eq('sa_number', digits)
      .order('created_at', { ascending: false });

    if (error) {
      throw new DomainError('Não foi possível consultar a SA no Supabase.');
    }

    const normalized = (data ?? []).map((row) => normalizeOrder(row as RawOrderRow));
    return signEvidenceUrls(normalized);
  },

  async createOrder(
    actor: UserProfile,
    input: CreateServiceOrderInput,
  ): Promise<ServiceOrder> {
    const client = requireClient();
    if (!getEffectivePermissions(actor).can_submit_atv) {
      throw new DomainError('Seu perfil não está liberado para enviar ATVs.');
    }

    const saDigits = onlyDigits(input.sa_number);
    const phoneDigits = onlyDigits(input.contact_phone);
    const gponAccess = sanitizeGponAccess(input.gpon_access);
    const firstName = input.contact_first_name.trim();
    const lastName = input.contact_last_name.trim();
    const contactName = `${firstName} ${lastName}`.trim();
    const reportedIssue = input.reported_issue.trim();
    const solutionDescription = input.solution_description.trim();

    if (!isValidSaNumber(saDigits)) {
      throw new DomainError('A SA da Atividade deve ter exatamente 8 dígitos numéricos.');
    }
    if (!isValidGponAccess(gponAccess)) {
      throw new DomainError('Acesso GPON inválido. Use o formato A0003GO3P ou 4-VX9U5P9.');
    }
    if (firstName.length < 2 || firstName.length > 80 || lastName.length < 2 || lastName.length > 80) {
      throw new DomainError('Informe nome e sobrenome válidos de quem atendeu (2 a 80 caracteres).');
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      throw new DomainError('Informe um telefone válido com DDD (10 a 13 dígitos).');
    }
    if (reportedIssue.length < 5 || reportedIssue.length > 2000) {
      throw new DomainError('O problema reclamado deve ter entre 5 e 2000 caracteres.');
    }
    if (solutionDescription.length < 5 || solutionDescription.length > 2000) {
      throw new DomainError('A solução aplicada deve ter entre 5 e 2000 caracteres.');
    }
    if (input.customer_retained !== 'SIM' && input.customer_retained !== 'NÃO') {
      throw new DomainError('Informe se fidelizou o cliente (SIM ou NÃO).');
    }

    const { data: mask, error: maskError } = await client
      .from('closing_masks')
      .select('*')
      .eq('id', input.closing_mask_id)
      .eq('is_active', true)
      .maybeSingle();

    if (maskError || !mask) {
      throw new DomainError('Selecione uma máscara de encerramento ativa.');
    }

    let supervisorId = actor.id;
    let supervisorName = actor.full_name;
    if (actor.role === 'technician' && actor.supervisor_id) {
      const { data: sup } = await client
        .from('profiles')
        .select('id, full_name')
        .eq('id', actor.supervisor_id)
        .maybeSingle();
      if (sup) {
        supervisorId = sup.id;
        supervisorName = sup.full_name;
      }
    }

    // Prepara e valida todas as 5 imagens em memória ANTES de criar o registro da ATV
    const preparedEvidences = EVIDENCE_REQUIREMENTS.map((req) => {
      const uploaded = input.evidences.find((e) => e.slot === req.slot);
      if (!uploaded) {
        throw new DomainError(`A Evidência ${req.slot} é obrigatória.`);
      }
      const { blob, ext } = dataUrlToBlob(uploaded.storage_path);
      return {
        req,
        blob,
        ext,
        fileName: sanitizeEvidenceFileName(uploaded.file_name, `evidencia_${req.slot}.${ext}`),
      };
    });

    const { data: insertedOrder, error: orderError } = await client
      .from('service_orders')
      .insert({
        sa_number: saDigits,
        reporter_email: actor.email.trim().toLowerCase(),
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
        technician_id: actor.id,
        technician_name_snapshot: actor.full_name,
        supervisor_id: supervisorId,
        supervisor_name_snapshot: supervisorName,
        validation_status: 'pending',
      })
      .select('*')
      .single();

    if (orderError || !insertedOrder) {
      throw new DomainError('Não foi possível salvar a ATV no banco de dados.');
    }

    // Upload das 5 fotos para o bucket privado "atv-photos"
    const evidenceRows = [];
    for (const item of preparedEvidences) {
      const storagePath = `${actor.id}/${saDigits}/${insertedOrder.id}_slot${item.req.slot}.${item.ext}`;

      const { error: uploadError } = await client.storage
        .from(EVIDENCE_BUCKET)
        .upload(storagePath, item.blob, {
          contentType: item.blob.type,
          upsert: false,
        });

      if (uploadError) {
        throw new DomainError(`Falha ao enviar a Evidência ${item.req.slot} para o Storage.`);
      }

      evidenceRows.push({
        service_order_id: insertedOrder.id,
        slot: item.req.slot,
        title: item.req.title,
        description: item.req.description,
        storage_path: storagePath,
        file_name: item.fileName,
        sort_order: item.req.slot,
      });
    }

    const { data: insertedEvidences, error: evError } = await client
      .from('service_order_evidences')
      .insert(evidenceRows)
      .select('*');

    if (evError) {
      throw new DomainError('Falha ao vincular as evidências à ATV.');
    }

    const fullOrder = normalizeOrder({
      ...(insertedOrder as RawOrderRow),
      author: { role: actor.role },
      service_order_evidences: (insertedEvidences ?? []) as EvidenceItem[],
    });

    const [signed] = await signEvidenceUrls([fullOrder]);
    return signed;
  },

  async validateOrder(
    actor: UserProfile,
    input: ValidateServiceOrderInput,
  ): Promise<ServiceOrder> {
    const client = requireClient();
    const { data: target, error: fetchError } = await client
      .from('service_orders')
      .select('id, supervisor_id, technician_id, validation_status')
      .eq('id', input.order_id)
      .maybeSingle();

    if (fetchError || !target) {
      throw new DomainError('Registro de ATV não encontrado.');
    }

    if (target.validation_status !== 'pending') {
      throw new DomainError(
        'Esta ATV já foi validada anteriormente e está disponível apenas para consulta.',
      );
    }

    let authorRole: UserRole | undefined;
    if (actor.role !== 'admin_lord') {
      const { data: authorProfile } = await client
        .from('profiles')
        .select('role')
        .eq('id', target.technician_id)
        .maybeSingle();
      authorRole = authorProfile?.role as UserRole | undefined;
    }

    const blockReason = getValidationBlockReason(actor, {
      supervisor_id: target.supervisor_id,
      technician_role: authorRole,
      validation_status: target.validation_status,
    });
    if (blockReason) {
      throw new DomainError(blockReason);
    }

    const rejectionReason =
      input.status === 'rejected' ? input.rejection_reason?.trim() ?? '' : null;
    if (input.status === 'rejected' && (!rejectionReason || rejectionReason.length < 5)) {
      throw new DomainError('Informe o motivo da reprovação (mínimo 5 caracteres).');
    }

    const { data: updated, error } = await client
      .from('service_orders')
      .update({
        validation_status: input.status,
        rejection_reason: rejectionReason,
        validated_by_name: actor.full_name,
        validated_at: new Date().toISOString(),
      })
      .eq('id', input.order_id)
      .eq('validation_status', 'pending')
      .select(ORDER_SELECT_FIELDS)
      .maybeSingle();

    if (error) {
      if (
        error.message?.toLowerCase().includes('já foi validada') ||
        error.message?.toLowerCase().includes('hierarquia')
      ) {
        throw new DomainError(error.message);
      }
      if (error.code === '42501') {
        throw new DomainError(
          'Permissão negada pela política de segurança ou esta ATV já foi validada.',
        );
      }
      throw new DomainError('Não foi possível registrar a validação da ATV.');
    }

    if (!updated) {
      throw new DomainError(
        'Esta ATV já foi validada anteriormente e está disponível apenas para consulta.',
      );
    }

    const [signed] = await signEvidenceUrls([normalizeOrder(updated as RawOrderRow)]);
    return signed;
  },
};
