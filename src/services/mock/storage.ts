import { ClosingMask, ServiceOrder, UserProfile } from '../../types/domain';
import { createSeedDatabase } from './seed';

export const STORAGE_KEY = 'validareparo_mock_db_v1';
export const SESSION_KEY = 'validareparo_mock_session_v1';

export interface MockDatabase {
  users: UserProfile[];
  closing_masks: ClosingMask[];
  service_orders: ServiceOrder[];
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isValidDatabase(value: unknown): value is MockDatabase {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<MockDatabase>;
  return (
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.closing_masks) &&
    Array.isArray(candidate.service_orders)
  );
}

function migrateDatabase(db: MockDatabase): MockDatabase {
  const seed = createSeedDatabase();
  const seedCoord = seed.users.find((u) => u.role === 'coordinator');
  if (
    seedCoord &&
    !db.users.some((u) => u.id === seedCoord.id || u.email.toLowerCase() === seedCoord.email.toLowerCase())
  ) {
    db.users.splice(1, 0, seedCoord);
    writeDatabase(db);
  }
  return db;
}

export function readDatabase(): MockDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      writeDatabase(seed);
      return seed;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isValidDatabase(parsed)) {
      const seed = createSeedDatabase();
      writeDatabase(seed);
      return seed;
    }
    return migrateDatabase(parsed);
  } catch {
    return createSeedDatabase();
  }
}

export function writeDatabase(db: MockDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    throw new Error(
      'Armazenamento local cheio. Reduza o tamanho das imagens ou restaure os dados de exemplo.',
    );
  }
}

export function resetDatabase(): MockDatabase {
  const seed = createSeedDatabase();
  writeDatabase(seed);
  return seed;
}

export function readSessionUserId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function writeSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      window.localStorage.setItem(SESSION_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
}
