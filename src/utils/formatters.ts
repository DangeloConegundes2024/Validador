import { UserRole, ValidationStatus } from '../types/domain';

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidSaNumber(value: string): boolean {
  return /^\d{8}$/.test(value);
}

/**
 * Formatos aceitos para Acesso GPON da Atividade:
 * - 9 caracteres alfanuméricos iniciando por letra (ex.: A0003GO3P)
 * - 1 dígito, hífen e 7 caracteres alfanuméricos (ex.: 4-VX9U5P9)
 */
export function sanitizeGponAccess(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
}

export function isValidGponAccess(value: string): boolean {
  const normalized = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]{8}$/.test(normalized) || /^[0-9]-[A-Z0-9]{7}$/.test(normalized);
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function formatPhone(rawDigits: string): string {
  const digits = onlyDigits(rawDigits);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return rawDigits;
}

export function maskPhone(rawDigits: string): string {
  const digits = onlyDigits(rawDigits);
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) •••••-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ••••-${digits.slice(6)}`;
  }
  if (digits.length >= 4) {
    return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
  }
  return '••••••••';
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

export function validateStrongPassword(password: string): string | null {
  if (password.length < 8) {
    return 'A nova senha deve ter pelo menos 8 caracteres.';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return 'A nova senha deve conter letras maiúsculas, minúsculas e números.';
  }
  return null;
}

export function sanitizeEvidenceFileName(rawName: string, fallback = 'evidencia.jpg'): string {
  const base = rawName.split(/[\\/]/).pop() ?? fallback;
  const cleaned = base.replace(/[^\w.\-]/g, '_').replace(/_+/g, '_').slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_COMPRESSED_IMAGE_BYTES = 5 * 1024 * 1024;

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin_lord':
      return 'ADM Senhor';
    case 'coordinator':
      return 'Coordenador';
    case 'supervisor':
      return 'Supervisor';
    case 'technician':
      return 'Técnico';
  }
}

export function getRoleShortLabel(role: UserRole): string {
  switch (role) {
    case 'admin_lord':
      return 'Acesso Total';
    case 'coordinator':
      return 'Coordenação Operacional';
    case 'supervisor':
      return 'Gestão de Equipe';
    case 'technician':
      return 'Operação de Campo';
  }
}

export function getStatusLabel(status: ValidationStatus): string {
  switch (status) {
    case 'pending':
      return 'Pendente';
    case 'approved':
      return 'Aprovado';
    case 'rejected':
      return 'Reprovado';
  }
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Compresses an uploaded image file to a bounded Data URL so multiple
 * high-resolution phone photos persist cleanly inside localStorage during Phase 1.
 */
export async function fileToCompressedDataUrl(
  file: File,
  maxWidth = 1280,
  quality = 0.78,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Arquivo de imagem inválido.'));
        return;
      }

      const img = new Image();
      img.onerror = () =>
        reject(new Error('O arquivo selecionado não é uma imagem válida ou está corrompido.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível processar a imagem no navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('Não foi possível validar a imagem selecionada.'));
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
