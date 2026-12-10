import crypto from 'node:crypto';
import { db } from './db.ts';
import type { AuthUser, UserRole } from '../src/types/bookstore.ts';

const SESSION_TTL_DAYS = 7;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hasAnyAdmin(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as total FROM usuarios WHERE rol = 'admin'")
    .get() as { total: number };
  return row.total > 0;
}

export function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

export function getStoredAdminPasscodeHash(): string | null {
  const row = db
    .prepare("SELECT valor_hash FROM configuracion_acceso WHERE clave = 'admin_passcode_hash' LIMIT 1")
    .get() as { valor_hash: string } | undefined;
  return row?.valor_hash ?? null;
}

export function hasDesignatedAdminPasscode(): boolean {
  return Boolean(getEnvAdminPasscode() || getStoredAdminPasscodeHash());
}

export function claimDesignatedAdminPasscode(passcode: string): boolean {
  const hash = hashPassword(passcode);
  const info = db
    .prepare(`
      INSERT OR IGNORE INTO configuracion_acceso (clave, valor_hash)
      VALUES ('admin_passcode_hash', ?)
    `)
    .run(hash);
  return Number(info.changes) > 0;
}

export function verifyDesignatedAdminPasscode(passcode: string): boolean {
  const envPasscode = getEnvAdminPasscode();
  if (envPasscode) {
    return timingSafeTextEqual(passcode, envPasscode);
  }
  const storedHash = getStoredAdminPasscodeHash();
  if (!storedHash) return false;
  return verifyPassword(passcode, storedHash);
}

export function createSession(usuarioId: number): string {
  db.prepare("DELETE FROM sesiones WHERE datetime(expira_en) <= datetime('now')").run();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiraEn = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sesiones (usuario_id, token_hash, expira_en)
    VALUES (?, ?, ?)
  `).run(usuarioId, tokenHash, expiraEn);

  return rawToken;
}

export function getUserByToken(rawToken: string): AuthUser | null {
  const clean = rawToken.trim();
  if (!clean) return null;
  const tokenHash = hashSessionToken(clean);

  const row = db
    .prepare(`
      SELECT
        u.id, u.nombre_completo, u.username, u.email, u.rol, u.cliente_id,
        COALESCE(c.telefono, '') AS telefono
      FROM sesiones s
      INNER JOIN usuarios u ON s.usuario_id = u.id
      LEFT JOIN clientes c ON u.cliente_id = c.id
      WHERE s.token_hash = ? AND datetime(s.expira_en) > datetime('now')
      LIMIT 1
    `)
    .get(tokenHash) as
    | {
        id: number;
        nombre_completo: string;
        username: string | null;
        email: string;
        rol: UserRole;
        cliente_id: number | null;
        telefono: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    nombre_completo: row.nombre_completo,
    username: row.username ?? null,
    email: row.email,
    rol: row.rol,
    cliente_id: row.cliente_id,
    telefono: row.telefono,
  };
}

export function revokeSession(rawToken: string): void {
  const clean = rawToken.trim();
  if (!clean) return;
  const tokenHash = hashSessionToken(clean);
  db.prepare('DELETE FROM sesiones WHERE token_hash = ?').run(tokenHash);
}
