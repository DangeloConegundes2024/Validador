import {
  ClosingMask,
  CreateMaskInput,
  CreateServiceOrderInput,
  CreateUserInput,
  ServiceOrder,
  ServiceOrderQueryOptions,
  UpdateMaskInput,
  UpdateUserInput,
  UserProfile,
  ValidateServiceOrderInput,
} from '../types/domain';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  mockAuthService,
  mockMasksService,
  mockServiceOrdersService,
  mockUsersService,
} from './mock/repositories';
import {
  supabaseAuthService,
  supabaseMasksService,
  supabaseServiceOrdersService,
  supabaseUsersService,
} from './supabase/repositories';
import { SAMPLE_EVIDENCE_IMAGES } from './mock/seed';
import { resetDatabase } from './mock/storage';

export interface AuthRepository {
  getCurrentUser(): Promise<UserProfile | null>;
  listQuickLoginUsers(): Promise<UserProfile[]>;
  signInWithCredentials(email: string, password: string): Promise<UserProfile>;
  requestPasswordReset(email: string): Promise<{ maskedEmail: string; demoCode: string }>;
  confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void>;
  onPasswordRecovery(callback: () => void): () => void;
  updatePasswordFromRecovery(newPassword: string): Promise<void>;
  consumeRecoveryUrlError(): string | null;
  switchProfile(userId: string): Promise<UserProfile>;
  signOut(): Promise<void>;
}

export interface UsersRepository {
  listUsers(actor: UserProfile): Promise<UserProfile[]>;
  listSupervisors(actor: UserProfile): Promise<UserProfile[]>;
  createUser(actor: UserProfile, input: CreateUserInput): Promise<UserProfile>;
  updateUser(
    actor: UserProfile,
    userId: string,
    input: UpdateUserInput,
  ): Promise<UserProfile>;
  countOrdersByUser(actor: UserProfile, userId: string): Promise<number>;
}

export interface MasksRepository {
  listMasks(options?: { onlyActive?: boolean }): Promise<ClosingMask[]>;
  createMask(actor: UserProfile, input: CreateMaskInput): Promise<ClosingMask>;
  updateMask(
    actor: UserProfile,
    maskId: string,
    input: UpdateMaskInput,
  ): Promise<ClosingMask>;
  reorderMask(
    actor: UserProfile,
    maskId: string,
    direction: 'up' | 'down',
  ): Promise<ClosingMask[]>;
  countOrdersByMask(maskId: string): Promise<number>;
}

export interface ServiceOrdersRepository {
  listOrders(actor: UserProfile, options?: ServiceOrderQueryOptions): Promise<ServiceOrder[]>;
  findBySaNumber(actor: UserProfile, saNumber: string): Promise<ServiceOrder[]>;
  createOrder(actor: UserProfile, input: CreateServiceOrderInput): Promise<ServiceOrder>;
  validateOrder(
    actor: UserProfile,
    input: ValidateServiceOrderInput,
  ): Promise<ServiceOrder>;
}

/**
 * Alternância automática entre Fase 1 (Mock localStorage) e Fase 2 (Supabase):
 * - Quando VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estiverem configurados, usa Supabase.
 * - Enquanto estiverem vazios ou com placeholders, mantém o modo Mock funcionando.
 */
export const isUsingSupabase = isSupabaseConfigured;

export const authService: AuthRepository = isSupabaseConfigured
  ? supabaseAuthService
  : mockAuthService;

export const usersService: UsersRepository = isSupabaseConfigured
  ? supabaseUsersService
  : mockUsersService;

export const masksService: MasksRepository = isSupabaseConfigured
  ? supabaseMasksService
  : mockMasksService;

export const serviceOrdersService: ServiceOrdersRepository = isSupabaseConfigured
  ? supabaseServiceOrdersService
  : mockServiceOrdersService;

export const demoSampleAssets = SAMPLE_EVIDENCE_IMAGES;

export function resetMockData(): void {
  if (!isSupabaseConfigured) {
    resetDatabase();
  }
}
