import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function isRealValue(value: string, placeholderMarker: string): boolean {
  return value.length > 0 && !value.includes(placeholderMarker);
}

export const isSupabaseConfigured: boolean =
  isRealValue(rawUrl, 'SEU-PROJETO') &&
  isRealValue(rawAnonKey, 'SUA_ANON_PUBLIC_KEY') &&
  rawUrl.startsWith('http');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Cliente isolado sem persistência de sessão para criar novos usuários via signUp
 * sem derrubar a sessão ativa do ADM Senhor / Coordenador / Supervisor.
 */
export function createEphemeralAuthClient(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase não configurado.');
  }
  return createClient(rawUrl, rawAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export const EVIDENCE_BUCKET = 'atv-photos';
