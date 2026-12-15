import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  AI_MODEL_ID,
  answerAdminAnalyticsQuestion,
  enrichBookMetadata,
  generateBookRecommendations,
} from './server/ai.ts';
import {
  claimDesignatedAdminPasscode,
  createSession,
  getEnvAdminPasscode,
  getUserByToken,
  hasAnyAdmin,
  hasDesignatedAdminPasscode,
  hashPassword,
  revokeSession,
  verifyDesignatedAdminPasscode,
  verifyPassword,
} from './server/auth.ts';
import {
  db,
  getAiConsultationHistory,
  getAllBooks,
  getCustomerOrders,
  getDefaultImageForCategory,
  getMetadata,
  getSalesWithDetails,
  getStockMovements,
  initDatabase,
} from './server/db.ts';
import type { AuthUser, UserRole } from './src/types/bookstore.ts';
import {
  computeAdminAnalyticsSummary,
  computeInventoryMetrics,
  isSafeImageUrl,
  LOW_STOCK_THRESHOLD,
  slugifyCategoryName,
  validateAdminLoginInput,
  validateAdminRegisterInput,
  validateBookEditInput,
  validateLoginInput,
  validateNewBookInput,
  validateRegisterInput,
} from './src/utils/bookstoreLogic.ts';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser | null;
      authToken?: string | null;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
app.use(express.json({ limit: '4mb' }));

app.use((req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      req.authToken = token;
      req.authUser = getUserByToken(token);
      next();
      return;
    }
  }
  req.authToken = null;
  req.authUser = null;
  next();
});

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Iniciá sesión para realizar esta operación.' });
    return;
  }
  next();
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Iniciá sesión como administrador para acceder.' });
    return;
  }
  if (req.authUser.rol !== 'admin') {
    res.status(403).json({ error: 'Esta acción requiere permisos de Administrador.' });
    return;
  }
  next();
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, database: 'sqlite', model: AI_MODEL_ID });
});

app.get('/api/auth/status', (req, res) => {
  try {
    res.json({
      hasAdmin: hasAnyAdmin(),
      hasDesignatedPasscode: hasDesignatedAdminPasscode(),
      requiresEnvOverrideNotice: getEnvAdminPasscode().length === 0,
      user: req.authUser ?? null,
    });
  } catch (err) {
    console.error('Error checking auth status:', err);
    res.status(500).json({ error: 'No se pudo verificar el estado de autenticación.' });
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/register', (req, res) => {
  try {
    const body = req.body ?? {};
    const nombre = String(body.nombre_completo ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const telefono = String(body.telefono ?? '').trim();

    const errors = validateRegisterInput({ nombre_completo: nombre, email, password });
    if (errors.length > 0) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const existingUser = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
    if (existingUser) {
      res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo electrónico.' });
      return;
    }

    const passwordHash = hashPassword(password);
    db.exec('BEGIN');
    let newUserId = 0;
    let clienteId = 0;
    try {
      const existingClient = db.prepare('SELECT id FROM clientes WHERE email = ?').get(email) as
        | { id: number }
        | undefined;
      if (existingClient) {
        clienteId = existingClient.id;
        if (telefono) {
          db.prepare('UPDATE clientes SET nombre_completo = ?, telefono = ? WHERE id = ?').run(
            nombre,
            telefono,
            clienteId
          );
        }
      } else {
        const cInfo = db
          .prepare('INSERT INTO clientes (nombre_completo, email, telefono, preferencias_lectura) VALUES (?, ?, ?, ?)')
          .run(nombre, email, telefono, '');
        clienteId = Number(cInfo.lastInsertRowid);
      }

      const uInfo = db
        .prepare(
          "INSERT INTO usuarios (nombre_completo, username, email, password_hash, rol, cliente_id) VALUES (?, NULL, ?, ?, 'user', ?)"
        )
        .run(nombre, email, passwordHash, clienteId);
      newUserId = Number(uInfo.lastInsertRowid);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const token = createSession(newUserId);
    const user: AuthUser = {
      id: newUserId,
      nombre_completo: nombre,
      username: null,
      email,
      rol: 'user',
      cliente_id: clienteId,
      telefono,
    };
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Error registering user:', err);
    res.status(500).json({ error: 'No se pudo completar el registro de usuario.' });
  }
});

app.post('/api/auth/register-admin', (req, res) => {
  try {
    const body = req.body ?? {};
    const nombre = String(body.nombre_completo ?? '').trim();
    const username = String(body.username ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    const errors = validateAdminRegisterInput({
      nombre_completo: nombre,
      username,
      password,
    });
    if (errors.length > 0) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const existingUsername = db
      .prepare('SELECT id FROM usuarios WHERE LOWER(username) = ?')
      .get(username);
    if (existingUsername) {
      res.status(409).json({ error: `El usuario administrador "${username}" ya está registrado.` });
      return;
    }

    const internalEmail = `${username}@admin.foliosur.local`;
    const existingEmail = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(internalEmail);
    if (existingEmail) {
      res.status(409).json({ error: `El usuario administrador "${username}" ya está registrado.` });
      return;
    }

    const passcodeAlreadyDesignated = hasDesignatedAdminPasscode();
    if (passcodeAlreadyDesignated) {
      if (!verifyDesignatedAdminPasscode(password)) {
        res.status(403).json({ error: 'La contraseña designada de Administrador es incorrecta.' });
        return;
      }
    }

    const passwordHash = hashPassword(password);
    db.exec('BEGIN');
    let newUserId = 0;
    try {
      if (!passcodeAlreadyDesignated) {
        const claimed = claimDesignatedAdminPasscode(password);
        if (!claimed && !verifyDesignatedAdminPasscode(password)) {
          db.exec('ROLLBACK');
          res.status(403).json({ error: 'La contraseña designada de Administrador es incorrecta.' });
          return;
        }
      }

      const info = db
        .prepare(
          "INSERT INTO usuarios (nombre_completo, username, email, password_hash, rol, cliente_id) VALUES (?, ?, ?, ?, 'admin', NULL)"
        )
        .run(nombre, username, internalEmail, passwordHash);
      newUserId = Number(info.lastInsertRowid);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const token = createSession(newUserId);
    const user: AuthUser = {
      id: newUserId,
      nombre_completo: nombre,
      username,
      email: internalEmail,
      rol: 'admin',
      cliente_id: null,
    };
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Error registering admin:', err);
    res.status(500).json({ error: 'No se pudo registrar la cuenta de administrador.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const body = req.body ?? {};
    const expectedRole =
      body.expected_role === 'admin' || body.expected_role === 'user'
        ? (body.expected_role as UserRole)
        : 'user';
    const password = String(body.password ?? '');

    if (expectedRole === 'admin') {
      const username = String(body.username ?? '').trim().toLowerCase();
      const errors = validateAdminLoginInput({ username, password });
      if (errors.length > 0) {
        res.status(400).json({ error: errors[0], errors });
        return;
      }

      const row = db
        .prepare(`
          SELECT id, nombre_completo, username, email, password_hash, rol, cliente_id
          FROM usuarios
          WHERE LOWER(username) = ?
          LIMIT 1
        `)
        .get(username) as
        | {
            id: number;
            nombre_completo: string;
            username: string | null;
            email: string;
            password_hash: string;
            rol: UserRole;
            cliente_id: number | null;
          }
        | undefined;

      if (!row || row.rol !== 'admin') {
        res.status(401).json({ error: 'Usuario administrador o contraseña designada incorrectos.' });
        return;
      }

      const validPasscode = hasDesignatedAdminPasscode()
        ? verifyDesignatedAdminPasscode(password)
        : verifyPassword(password, row.password_hash);

      if (!validPasscode) {
        res.status(401).json({ error: 'Usuario administrador o contraseña designada incorrectos.' });
        return;
      }

      const token = createSession(row.id);
      const user: AuthUser = {
        id: row.id,
        nombre_completo: row.nombre_completo,
        username: row.username ?? username,
        email: row.email,
        rol: 'admin',
        cliente_id: null,
      };
      res.json({ token, user });
      return;
    }

    const email = String(body.email ?? '').trim().toLowerCase();
    const errors = validateLoginInput({ email, password });
    if (errors.length > 0) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const row = db
      .prepare(`
        SELECT
          u.id, u.nombre_completo, u.username, u.email, u.password_hash, u.rol, u.cliente_id,
          COALESCE(c.telefono, '') AS telefono
        FROM usuarios u
        LEFT JOIN clientes c ON u.cliente_id = c.id
        WHERE u.email = ?
        LIMIT 1
      `)
      .get(email) as
      | {
          id: number;
          nombre_completo: string;
          username: string | null;
          email: string;
          password_hash: string;
          rol: UserRole;
          cliente_id: number | null;
          telefono: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      return;
    }

    if (row.rol !== 'user') {
      res.status(403).json({
        error: 'Esta cuenta pertenece a un Administrador; iniciá sesión desde la pestaña Administrador con tu usuario _admin.',
      });
      return;
    }

    const token = createSession(row.id);
    const user: AuthUser = {
      id: row.id,
      nombre_completo: row.nombre_completo,
      username: row.username ?? null,
      email: row.email,
      rol: row.rol,
      cliente_id: row.cliente_id,
      telefono: row.telefono,
    };
    res.json({ token, user });
  } catch (err) {
    console.error('Error logging in:', err);
    res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  try {
    if (req.authToken) {
      revokeSession(req.authToken);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Error logging out:', err);
    res.status(500).json({ error: 'No se pudo cerrar la sesión.' });
  }
});

app.get('/api/books', (req, res) => {
  try {
    const includeInactive =
      req.authUser?.rol === 'admin' && req.query.includeInactive === '1';
    const books = getAllBooks(includeInactive);
    res.json({ books });
  } catch (err) {
    console.error('Error fetching books:', err);
    res.status(500).json({ error: 'No se pudo consultar el catálogo de artículos.' });
  }
});

app.get('/api/meta', (req, res) => {
  try {
    const meta = getMetadata(req.authUser?.rol === 'admin');
    res.json(meta);
  } catch (err) {
    console.error('Error fetching metadata:', err);
    res.status(500).json({ error: 'No se pudo cargar la metadata del sistema.' });
  }
});

app.get('/api/stock/movements', requireAdmin, (_req, res) => {
  try {
    const movements = getStockMovements();
    res.json({ movements });
  } catch (err) {
    console.error('Error fetching stock movements:', err);
    res.status(500).json({ error: 'No se pudieron consultar los movimientos de stock.' });
  }
});

app.post('/api/books', requireAdmin, (req, res) => {
  try {
    const body = req.body ?? {};
    const parsedMin =
      body.stock_minimo !== undefined && body.stock_minimo !== null && String(body.stock_minimo).trim() !== ''
        ? Number(body.stock_minimo)
        : LOW_STOCK_THRESHOLD;

    const input = {
      isbn: String(body.isbn ?? '').trim(),
      titulo: String(body.titulo ?? '').trim(),
      editorial: String(body.editorial ?? '').trim(),
      anio_publicacion: Number(body.anio_publicacion),
      precio: Number(body.precio),
      stock: Number(body.stock),
      stock_minimo: parsedMin,
      autor_id: Number(body.autor_id),
      categoria_id: Number(body.categoria_id),
      sinopsis: String(body.sinopsis ?? '').trim(),
    };

    const errors = validateNewBookInput(input);
    if (errors.length > 0) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const rawPortadaUrl = typeof body.portada_url === 'string' ? body.portada_url.trim() : '';
    if (rawPortadaUrl && !isSafeImageUrl(rawPortadaUrl)) {
      res.status(400).json({
        error: 'La imagen debe ser un archivo JPG/PNG/WebP válido, una URL HTTPS o una imagen del catálogo.',
      });
      return;
    }

    const etiquetasIa = String(body.etiquetas_ia ?? '').trim();
    const audienciaObjetivo = String(body.audiencia_objetivo ?? '').trim();
    const colorCubierta = String(body.color_cubierta ?? '#1B4332').trim() || '#1B4332';
    const portadaUrl = rawPortadaUrl || getDefaultImageForCategory(input.categoria_id);

    db.exec('BEGIN');
    let createdId = 0;
    try {
      const stmt = db.prepare(`
        INSERT INTO libros (
          isbn, titulo, sinopsis, editorial, anio_publicacion, precio, stock, stock_minimo, activo,
          portada_url, color_cubierta, etiquetas_ia, audiencia_objetivo, autor_id, categoria_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
      `);

      const info = stmt.run(
        input.isbn,
        input.titulo,
        input.sinopsis,
        input.editorial,
        input.anio_publicacion,
        input.precio,
        input.stock,
        input.stock_minimo,
        portadaUrl,
        colorCubierta,
        etiquetasIa,
        audienciaObjetivo,
        input.autor_id,
        input.categoria_id
      );

      createdId = Number(info.lastInsertRowid);
      if (input.stock > 0) {
        db.prepare(`
          INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
          VALUES (?, 'INGRESO', ?, 0, ?, ?)
        `).run(createdId, input.stock, input.stock, 'Alta inicial en catálogo');
      }
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const created = getAllBooks(true).find((b) => b.id === createdId);
    res.status(201).json({ book: created });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE constraint failed: libros.isbn')) {
      res.status(409).json({ error: 'Ya existe un artículo registrado con ese código o ISBN.' });
      return;
    }
    console.error('Error creating book:', err);
    res.status(500).json({ error: 'No se pudo guardar el nuevo artículo en la base de datos.' });
  }
});

app.patch('/api/books/:id', requireAdmin, (req, res) => {
  try {
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      res.status(400).json({ error: 'ID de artículo inválido.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, portada_url, stock_minimo FROM libros WHERE id = ?')
      .get(bookId) as { id: number; portada_url: string | null; stock_minimo: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Artículo no encontrado.' });
      return;
    }

    const body = req.body ?? {};
    const parsedMin =
      body.stock_minimo !== undefined && body.stock_minimo !== null && String(body.stock_minimo).trim() !== ''
        ? Number(body.stock_minimo)
        : existing.stock_minimo ?? LOW_STOCK_THRESHOLD;

    const input = {
      isbn: String(body.isbn ?? '').trim(),
      titulo: String(body.titulo ?? '').trim(),
      editorial: String(body.editorial ?? '').trim(),
      anio_publicacion: Number(body.anio_publicacion),
      precio: Number(body.precio),
      stock_minimo: parsedMin,
      autor_id: Number(body.autor_id),
      categoria_id: Number(body.categoria_id),
      sinopsis: String(body.sinopsis ?? '').trim(),
    };

    const errors = validateBookEditInput(input);
    if (errors.length > 0) {
      res.status(400).json({ error: errors[0], errors });
      return;
    }

    const hasPortadaField = Object.prototype.hasOwnProperty.call(body, 'portada_url');
    const rawPortadaUrl = typeof body.portada_url === 'string' ? body.portada_url.trim() : '';
    if (hasPortadaField && rawPortadaUrl && !isSafeImageUrl(rawPortadaUrl)) {
      res.status(400).json({
        error: 'La imagen debe ser un archivo JPG/PNG/WebP válido, una URL HTTPS o una imagen del catálogo.',
      });
      return;
    }

    const nextPortadaUrl = hasPortadaField
      ? rawPortadaUrl || getDefaultImageForCategory(input.categoria_id)
      : existing.portada_url || getDefaultImageForCategory(input.categoria_id);

    const etiquetasIa = String(body.etiquetas_ia ?? '').trim();
    const audienciaObjetivo = String(body.audiencia_objetivo ?? '').trim();

    db.prepare(`
      UPDATE libros
      SET isbn = ?,
          titulo = ?,
          editorial = ?,
          anio_publicacion = ?,
          precio = ?,
          stock_minimo = ?,
          autor_id = ?,
          categoria_id = ?,
          sinopsis = ?,
          etiquetas_ia = ?,
          audiencia_objetivo = ?,
          portada_url = ?
      WHERE id = ?
    `).run(
      input.isbn,
      input.titulo,
      input.editorial,
      input.anio_publicacion,
      input.precio,
      input.stock_minimo,
      input.autor_id,
      input.categoria_id,
      input.sinopsis,
      etiquetasIa,
      audienciaObjetivo,
      nextPortadaUrl,
      bookId
    );

    const updated = getAllBooks(true).find((b) => b.id === bookId);
    res.json({ book: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('UNIQUE constraint failed: libros.isbn')) {
      res.status(409).json({ error: 'Ya existe otro artículo registrado con ese código o ISBN.' });
      return;
    }
    console.error('Error updating book:', err);
    res.status(500).json({ error: 'No se pudo actualizar el artículo.' });
  }
});

app.patch('/api/books/:id/active', requireAdmin, (req, res) => {
  try {
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      res.status(400).json({ error: 'ID de artículo inválido.' });
      return;
    }
    const rawActivo = req.body?.activo;
    if (rawActivo !== 0 && rawActivo !== 1 && rawActivo !== true && rawActivo !== false) {
      res.status(400).json({ error: 'El estado activo debe ser 0 o 1.' });
      return;
    }
    const nextActivo = rawActivo === true || rawActivo === 1 ? 1 : 0;

    const existing = db.prepare('SELECT id FROM libros WHERE id = ?').get(bookId);
    if (!existing) {
      res.status(404).json({ error: 'Artículo no encontrado.' });
      return;
    }

    db.prepare('UPDATE libros SET activo = ? WHERE id = ?').run(nextActivo, bookId);
    const updated = getAllBooks(true).find((b) => b.id === bookId);
    res.json({ book: updated });
  } catch (err) {
    console.error('Error toggling active state:', err);
    res.status(500).json({ error: 'No se pudo actualizar la visibilidad del artículo.' });
  }
});

app.post('/api/authors', requireAdmin, (req, res) => {
  try {
    const nombre = String(req.body?.nombre ?? '').trim();
    const nacionalidad = String(req.body?.nacionalidad ?? 'Argentina').trim() || 'Argentina';
    const biografia = String(req.body?.biografia ?? '').trim();

    if (nombre.length < 2 || nombre.length > 80) {
      res.status(400).json({ error: 'El nombre de la marca o autor debe tener entre 2 y 80 caracteres.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, nombre, nacionalidad, biografia FROM autores WHERE LOWER(nombre) = LOWER(?) LIMIT 1')
      .get(nombre);
    if (existing) {
      res.status(409).json({ error: `La marca o autor "${nombre}" ya existe.` });
      return;
    }

    const info = db
      .prepare('INSERT INTO autores (nombre, nacionalidad, biografia) VALUES (?, ?, ?)')
      .run(nombre, nacionalidad, biografia);

    const created = db
      .prepare('SELECT id, nombre, nacionalidad, biografia FROM autores WHERE id = ?')
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ author: created });
  } catch (err) {
    console.error('Error creating author/brand:', err);
    res.status(500).json({ error: 'No se pudo crear la marca o autor.' });
  }
});

app.post('/api/categories', requireAdmin, (req, res) => {
  try {
    const nombre = String(req.body?.nombre ?? '').trim();
    const descripcion = String(req.body?.descripcion ?? '').trim();

    if (nombre.length < 2 || nombre.length > 60) {
      res.status(400).json({ error: 'El nombre de la categoría debe tener entre 2 y 60 caracteres.' });
      return;
    }

    const slug = slugifyCategoryName(nombre);
    if (!slug) {
      res.status(400).json({ error: 'Ingresá un nombre de categoría válido.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM categorias WHERE slug = ? OR LOWER(nombre) = LOWER(?) LIMIT 1')
      .get(slug, nombre);
    if (existing) {
      res.status(409).json({ error: `La categoría "${nombre}" ya existe.` });
      return;
    }

    const info = db
      .prepare('INSERT INTO categorias (nombre, slug, descripcion) VALUES (?, ?, ?)')
      .run(nombre, slug, descripcion);

    const created = db
      .prepare('SELECT id, nombre, slug, descripcion FROM categorias WHERE id = ?')
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ category: created });
  } catch (err) {
    console.error('Error creating category:', err);
    res.status(500).json({ error: 'No se pudo crear la categoría.' });
  }
});

app.patch('/api/books/:id/stock', requireAdmin, (req, res) => {
  try {
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      res.status(400).json({ error: 'ID de libro inválido.' });
      return;
    }

    const hasNewStock = req.body?.newStock !== undefined && req.body?.newStock !== null;
    const hasDelta = req.body?.delta !== undefined && req.body?.delta !== null;
    const motivo = String(req.body?.motivo ?? '').trim();

    if (!hasNewStock && !hasDelta) {
      res.status(400).json({ error: 'Indicá delta o newStock para actualizar el inventario.' });
      return;
    }

    const existing = db.prepare('SELECT id, stock FROM libros WHERE id = ?').get(bookId) as
      | { id: number; stock: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Artículo no encontrado.' });
      return;
    }

    let nextStock = existing.stock;
    let delta = 0;

    if (hasNewStock) {
      const target = Number(req.body.newStock);
      if (!Number.isInteger(target) || target < 0) {
        res.status(400).json({ error: 'El stock objetivo debe ser un entero mayor o igual a 0.' });
        return;
      }
      nextStock = target;
      delta = nextStock - existing.stock;
    } else {
      delta = Number(req.body.delta);
      if (!Number.isInteger(delta)) {
        res.status(400).json({ error: 'La variación de stock debe ser un número entero.' });
        return;
      }
      nextStock = existing.stock + delta;
    }

    if (nextStock < 0) {
      res.status(400).json({ error: 'El stock no puede ser negativo.' });
      return;
    }

    const tipo = delta >= 0 ? 'INGRESO' : 'AJUSTE';
    const finalMotivo =
      motivo || (delta >= 0 ? 'Reposición manual de inventario' : 'Ajuste manual de inventario');

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE libros SET stock = ? WHERE id = ?').run(nextStock, bookId);
      if (delta !== 0) {
        db.prepare(`
          INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(bookId, tipo, delta, existing.stock, nextStock, finalMotivo);
      }
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const updated = getAllBooks(true).find((b) => b.id === bookId);
    res.json({ book: updated });
  } catch (err) {
    console.error('Error updating stock:', err);
    res.status(500).json({ error: 'No se pudo actualizar el stock.' });
  }
});

app.get('/api/sales', requireAuth, (req, res) => {
  try {
    const email =
      req.authUser!.rol === 'admin'
        ? typeof req.query.email === 'string'
          ? req.query.email
          : undefined
        : req.authUser!.email;
    const sales = getSalesWithDetails(email);
    res.json({ sales });
  } catch (err) {
    console.error('Error fetching sales:', err);
    res.status(500).json({ error: 'No se pudo consultar el historial de ventas.' });
  }
});

app.patch('/api/sales/:id/status', requireAdmin, (req, res) => {
  try {
    const saleId = Number(req.params.id);
    const estado = String(req.body?.estado ?? '').trim();
    const validStates = new Set(['Confirmada', 'Preparando', 'Entregada', 'Cancelada']);

    if (!Number.isInteger(saleId) || saleId <= 0 || !validStates.has(estado)) {
      res.status(400).json({ error: 'Estado de venta inválido.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM ventas WHERE id = ?').get(saleId);
    if (!existing) {
      res.status(404).json({ error: 'Venta no encontrada.' });
      return;
    }

    db.prepare('UPDATE ventas SET estado = ? WHERE id = ?').run(estado, saleId);
    const updated = getSalesWithDetails().find((s) => s.id === saleId);
    res.json({ sale: updated });
  } catch (err) {
    console.error('Error updating sale status:', err);
    res.status(500).json({ error: 'No se pudo actualizar el estado de la venta.' });
  }
});

app.post('/api/sales', requireAuth, (req, res) => {
  const body = req.body ?? {};
  const isUserRole = req.authUser!.rol === 'user';
  const nombre = isUserRole
    ? req.authUser!.nombre_completo
    : String(body.nombre_completo ?? '').trim() || req.authUser!.nombre_completo;
  const email = isUserRole
    ? req.authUser!.email
    : String(body.email ?? '').trim().toLowerCase() || req.authUser!.email;
  const metodoPago = String(body.metodo_pago ?? 'Tarjeta').trim() || 'Tarjeta';
  const consultaIaId = body.consulta_ia_id ? Number(body.consulta_ia_id) : null;
  const items = Array.isArray(body.items) ? body.items : [];

  if (nombre.length < 2) {
    res.status(400).json({ error: 'Ingresá el nombre completo del comprador.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Ingresá un correo electrónico válido.' });
    return;
  }
  if (items.length === 0) {
    res.status(400).json({ error: 'El carrito está vacío.' });
    return;
  }

  db.exec('BEGIN');
  try {
    let clientRow = db.prepare('SELECT id FROM clientes WHERE email = ?').get(email) as
      | { id: number }
      | undefined;

    if (!clientRow) {
      const createdClient = db
        .prepare('INSERT INTO clientes (nombre_completo, email, telefono, preferencias_lectura) VALUES (?, ?, ?, ?)')
        .run(nombre, email, String(body.telefono ?? '').trim(), '');
      clientRow = { id: Number(createdClient.lastInsertRowid) };
    }

    let totalVenta = 0;
    const verifiedItems: Array<{ libro_id: number; cantidad: number; precio_unitario: number; stock_actual: number }> = [];

    for (const rawItem of items) {
      const libroId = Number(rawItem.libro_id);
      const cantidad = Number(rawItem.cantidad);
      if (!Number.isInteger(libroId) || !Number.isInteger(cantidad) || cantidad <= 0) {
        throw new Error('INVALID_ITEM');
      }

      const bookRow = db.prepare('SELECT id, titulo, precio, stock, activo FROM libros WHERE id = ?').get(libroId) as
        | { id: number; titulo: string; precio: number; stock: number; activo: number }
        | undefined;

      if (!bookRow || bookRow.activo === 0) {
        throw new Error(`BOOK_NOT_FOUND:${libroId}`);
      }
      if (bookRow.stock < cantidad) {
        throw new Error(`INSUFFICIENT_STOCK:${bookRow.titulo}`);
      }

      totalVenta += bookRow.precio * cantidad;
      verifiedItems.push({
        libro_id: bookRow.id,
        cantidad,
        precio_unitario: bookRow.precio,
        stock_actual: bookRow.stock,
      });
    }

    totalVenta = Math.round(totalVenta * 100) / 100;

    const ventaInsert = db
      .prepare(`
        INSERT INTO ventas (cliente_id, total, metodo_pago, estado, consulta_ia_id)
        VALUES (?, ?, ?, 'Confirmada', ?)
      `)
      .run(clientRow.id, totalVenta, metodoPago, consultaIaId);

    const ventaId = Number(ventaInsert.lastInsertRowid);
    const detailInsert = db.prepare(
      'INSERT INTO detalle_ventas (venta_id, libro_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)'
    );
    const decrementStock = db.prepare('UPDATE libros SET stock = stock - ? WHERE id = ?');
    const insertMov = db.prepare(`
      INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
      VALUES (?, 'VENTA', ?, ?, ?, ?)
    `);

    for (const item of verifiedItems) {
      detailInsert.run(ventaId, item.libro_id, item.cantidad, item.precio_unitario);
      decrementStock.run(item.cantidad, item.libro_id);
      insertMov.run(
        item.libro_id,
        -item.cantidad,
        item.stock_actual,
        item.stock_actual - item.cantidad,
        `Venta #${ventaId} (${nombre})`
      );
    }

    if (consultaIaId) {
      const markAccepted = db.prepare(
        'UPDATE recomendaciones_ia SET aceptada_en_carrito = 1 WHERE consulta_id = ? AND libro_id = ?'
      );
      for (const item of verifiedItems) {
        markAccepted.run(consultaIaId, item.libro_id);
      }
    }

    db.exec('COMMIT');

    const createdSale = getSalesWithDetails().find((s) => s.id === ventaId);
    res.status(201).json({ sale: createdSale });
  } catch (err) {
    db.exec('ROLLBACK');
    const msg = err instanceof Error ? err.message : '';
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      res.status(409).json({ error: `Stock insuficiente para "${msg.replace('INSUFFICIENT_STOCK:', '')}".` });
      return;
    }
    if (msg === 'INVALID_ITEM' || msg.startsWith('BOOK_NOT_FOUND:')) {
      res.status(400).json({ error: 'Uno de los libros del carrito no es válido.' });
      return;
    }
    console.error('Error registering sale:', err);
    res.status(500).json({ error: 'Error al registrar la venta en la base de datos.' });
  }
});

app.get('/api/orders', requireAuth, (req, res) => {
  try {
    const email =
      req.authUser!.rol === 'admin'
        ? typeof req.query.email === 'string'
          ? req.query.email
          : undefined
        : req.authUser!.email;
    const orders = getCustomerOrders(email);
    res.json({ orders });
  } catch (err) {
    console.error('Error fetching orders:', err);
    res.status(500).json({ error: 'No se pudieron consultar los pedidos de clientes.' });
  }
});

app.post('/api/orders', requireAuth, (req, res) => {
  const body = req.body ?? {};
  const isUserRole = req.authUser!.rol === 'user';
  const nombre = isUserRole
    ? req.authUser!.nombre_completo
    : String(body.nombre_completo ?? '').trim() || req.authUser!.nombre_completo;
  const email = isUserRole
    ? req.authUser!.email
    : String(body.email ?? '').trim().toLowerCase() || req.authUser!.email;
  const telefono = String(body.telefono ?? req.authUser!.telefono ?? '').trim();
  const libroId = body.libro_id ? Number(body.libro_id) : null;
  const tituloSolicitado = String(body.titulo_solicitado ?? '').trim();
  const autorSolicitado = String(body.autor_solicitado ?? '').trim();
  const cantidad = Number(body.cantidad ?? 1);
  const notas = String(body.notas ?? '').trim();

  if (nombre.length < 2) {
    res.status(400).json({ error: 'Ingresá tu nombre completo para registrar el pedido.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Ingresá un correo electrónico válido.' });
    return;
  }
  if (tituloSolicitado.length < 2) {
    res.status(400).json({ error: 'Indicá el artículo o título que querés pedir.' });
    return;
  }
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) {
    res.status(400).json({ error: 'La cantidad debe ser entre 1 y 50 ejemplares.' });
    return;
  }

  db.exec('BEGIN');
  try {
    let clientRow = db.prepare('SELECT id FROM clientes WHERE email = ?').get(email) as
      | { id: number }
      | undefined;

    if (!clientRow) {
      const createdClient = db
        .prepare('INSERT INTO clientes (nombre_completo, email, telefono, preferencias_lectura) VALUES (?, ?, ?, ?)')
        .run(nombre, email, telefono, '');
      clientRow = { id: Number(createdClient.lastInsertRowid) };
    }

    const orderInsert = db.prepare(`
      INSERT INTO pedidos_clientes (
        cliente_id, libro_id, titulo_solicitado, autor_solicitado, cantidad, notas, estado
      ) VALUES (?, ?, ?, ?, ?, ?, 'Pendiente')
    `).run(clientRow.id, libroId, tituloSolicitado, autorSolicitado, cantidad, notas);

    const orderId = Number(orderInsert.lastInsertRowid);
    db.exec('COMMIT');

    const createdOrder = getCustomerOrders().find((o) => o.id === orderId);
    res.status(201).json({ order: createdOrder });
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Error creating order:', err);
    res.status(500).json({ error: 'No se pudo registrar el pedido en la base de datos.' });
  }
});

app.patch('/api/orders/:id/status', requireAdmin, (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const estado = String(req.body?.estado ?? '').trim();
    const validStates = new Set(['Pendiente', 'En camino', 'Disponible', 'Cancelado']);

    if (!Number.isInteger(orderId) || orderId <= 0 || !validStates.has(estado)) {
      res.status(400).json({ error: 'Estado de pedido inválido.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM pedidos_clientes WHERE id = ?').get(orderId);
    if (!existing) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    db.prepare('UPDATE pedidos_clientes SET estado = ? WHERE id = ?').run(estado, orderId);
    const updated = getCustomerOrders().find((o) => o.id === orderId);
    res.json({ order: updated });
  } catch (err) {
    console.error('Error updating order status:', err);
    res.status(500).json({ error: 'No se pudo actualizar el estado del pedido.' });
  }
});

app.get('/api/ai/history', requireAuth, (req, res) => {
  try {
    const isAdmin = req.authUser!.rol === 'admin';
    let targetClienteId: number | undefined;

    if (isAdmin) {
      const rawClienteId = req.query.cliente_id;
      if (rawClienteId !== undefined && rawClienteId !== '') {
        const parsed = Number(rawClienteId);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          res.status(400).json({ error: 'Identificador de cliente inválido.' });
          return;
        }
        targetClienteId = parsed;
      }
    } else {
      if (!req.authUser!.cliente_id) {
        res.json({
          history: [],
          stats: {
            totalConsultas: 0,
            latenciaPromedioMs: 0,
            totalRecomendaciones: 0,
            aceptadas: 0,
          },
        });
        return;
      }
      targetClienteId = req.authUser!.cliente_id;
    }

    const history = getAiConsultationHistory(targetClienteId);
    const statsRow = (
      typeof targetClienteId === 'number'
        ? db.prepare(`
            SELECT
              COUNT(*) AS total_consultas,
              COALESCE(AVG(latencia_ms), 0) AS latencia_promedio_ms
            FROM consultas_ia
            WHERE cliente_id = ?
          `).get(targetClienteId)
        : db.prepare(`
            SELECT
              COUNT(*) AS total_consultas,
              COALESCE(AVG(latencia_ms), 0) AS latencia_promedio_ms
            FROM consultas_ia
          `).get()
    ) as { total_consultas: number; latencia_promedio_ms: number };

    const conversionRow = (
      typeof targetClienteId === 'number'
        ? db.prepare(`
            SELECT
              COUNT(*) AS total_recomendaciones,
              COALESCE(SUM(r.aceptada_en_carrito), 0) AS aceptadas
            FROM recomendaciones_ia r
            INNER JOIN consultas_ia q ON r.consulta_id = q.id
            WHERE q.cliente_id = ?
          `).get(targetClienteId)
        : db.prepare(`
            SELECT
              COUNT(*) AS total_recomendaciones,
              COALESCE(SUM(aceptada_en_carrito), 0) AS aceptadas
            FROM recomendaciones_ia
          `).get()
    ) as { total_recomendaciones: number; aceptadas: number };

    res.json({
      history,
      stats: {
        totalConsultas: statsRow.total_consultas,
        latenciaPromedioMs: Math.round(statsRow.latencia_promedio_ms),
        totalRecomendaciones: conversionRow.total_recomendaciones,
        aceptadas: conversionRow.aceptadas,
      },
    });
  } catch (err) {
    console.error('Error fetching AI history:', err);
    res.status(500).json({ error: 'No se pudo obtener el historial de consultas IA.' });
  }
});

app.post('/api/ai/recommend', requireAuth, async (req, res) => {
  try {
    const prompt = String(req.body?.prompt ?? '').trim();
    const clienteId =
      req.authUser!.rol === 'admin'
        ? req.body?.cliente_id
          ? Number(req.body.cliente_id)
          : null
        : req.authUser!.cliente_id;

    if (prompt.length < 3) {
      res.status(400).json({ error: 'Describí qué tipo de lectura estás buscando (mínimo 3 caracteres).' });
      return;
    }

    let preferenciasCliente: string | undefined;
    if (clienteId) {
      const cRow = db.prepare('SELECT preferencias_lectura FROM clientes WHERE id = ?').get(clienteId) as
        | { preferencias_lectura: string }
        | undefined;
      preferenciasCliente = cRow?.preferencias_lectura;
    }

    const catalogBooks = getAllBooks();
    const { result, latencyMs } = await generateBookRecommendations(prompt, catalogBooks, preferenciasCliente);

    db.exec('BEGIN');
    let consultaId = 0;
    try {
      const insertConsulta = db.prepare(`
        INSERT INTO consultas_ia (
          cliente_id, prompt_usuario, modelo_ia, intencion_detectada, respuesta_resumen, latencia_ms
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);
      const qInfo = insertConsulta.run(
        clienteId,
        prompt,
        AI_MODEL_ID,
        result.intencion_detectada,
        result.respuesta_resumen,
        latencyMs
      );
      consultaId = Number(qInfo.lastInsertRowid);

      const insertRec = db.prepare(`
        INSERT INTO recomendaciones_ia (consulta_id, libro_id, puntaje_relevancia, justificacion, aceptada_en_carrito)
        VALUES (?, ?, ?, ?, 0)
      `);
      for (const rec of result.recomendaciones) {
        insertRec.run(consultaId, rec.libro_id, rec.puntaje_relevancia, rec.justificacion);
      }

      db.exec('COMMIT');
    } catch (dbErr) {
      db.exec('ROLLBACK');
      throw dbErr;
    }

    const booksById = new Map(catalogBooks.map((b) => [b.id, b]));
    const hydratedRecommendations = result.recomendaciones.map((rec) => ({
      ...rec,
      libro: booksById.get(rec.libro_id),
    }));

    res.json({
      consulta_id: consultaId,
      modelo_ia: AI_MODEL_ID,
      latencia_ms: latencyMs,
      intencion_detectada: result.intencion_detectada,
      respuesta_resumen: result.respuesta_resumen,
      recomendaciones: hydratedRecommendations,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets del entorno del servidor.',
      });
      return;
    }
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(401).json({
        error: 'La clave GEMINI_API_KEY configurada no es válida o no tiene permisos. Verificala en Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Se alcanzó el límite de cuota de Gemini API. Reintentá en unos segundos o revisá Settings > Secrets.',
      });
      return;
    }
    if (message.includes('503') || message.includes('UNAVAILABLE') || message.includes('high demand')) {
      res.status(503).json({
        error: 'El modelo Gemini presenta alta demanda temporal. Reintentá la consulta en unos segundos.',
      });
      return;
    }
    console.error('Error in /api/ai/recommend:', err);
    res.status(502).json({
      error: 'El servicio de IA no pudo procesar la consulta en este momento. Reintentá en unos segundos.',
    });
  }
});

app.post('/api/ai/enrich-book', requireAdmin, async (req, res) => {
  try {
    const titulo = String(req.body?.titulo ?? '').trim();
    const autor = String(req.body?.autor ?? '').trim();
    const categoria = String(req.body?.categoria ?? '').trim();
    const sinopsis = String(req.body?.sinopsis ?? '').trim();

    if (titulo.length < 2) {
      res.status(400).json({ error: 'Ingresá al menos el título del libro antes de sugerir metadatos.' });
      return;
    }

    const enriched = await enrichBookMetadata({
      titulo,
      autor: autor || 'Autor por definir',
      categoria: categoria || 'General',
      sinopsis,
    });

    res.json(enriched);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Configurá GEMINI_API_KEY en Settings > Secrets para usar el catalogador IA.',
      });
      return;
    }
    if (message.includes('503') || message.includes('UNAVAILABLE') || message.includes('high demand')) {
      res.status(503).json({
        error: 'El modelo Gemini presenta alta demanda temporal. Reintentá en unos segundos.',
      });
      return;
    }
    console.error('Error in /api/ai/enrich-book:', err);
    res.status(502).json({ error: 'No se pudieron generar sugerencias en este momento.' });
  }
});

app.post('/api/ai/admin-analytics', requireAdmin, async (req, res) => {
  try {
    const question = String(req.body?.question ?? '').trim();
    if (question.length < 3) {
      res.status(400).json({ error: 'Escribí una pregunta sobre ventas, stock o pedidos (mínimo 3 caracteres).' });
      return;
    }

    const rawHistory: unknown[] = Array.isArray(req.body?.history) ? req.body.history : [];
    const history: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
      .filter(
        (m): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
          typeof (m as { text?: unknown }).text === 'string'
      )
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text: m.text.slice(0, 600),
      }));

    const books = getAllBooks();
    const sales = getSalesWithDetails();
    const orders = getCustomerOrders();
    const movements = getStockMovements().slice(0, 15);

    const summary = computeAdminAnalyticsSummary(books, sales, orders);
    const inventory = computeInventoryMetrics(books);

    const analyticsContext = {
      moneda: 'ARS (pesos)',
      resumen_inventario: inventory,
      resumen_comercial: {
        ventas_activas: summary.ventas_activas,
        ventas_canceladas: summary.ventas_canceladas,
        facturacion_total: summary.facturacion_total,
        ticket_promedio: summary.ticket_promedio,
        unidades_vendidas_totales: summary.unidades_vendidas_totales,
      },
      libros_mas_vendidos: summary.ranking_mas_vendidos,
      libros_sin_ventas: summary.sin_ventas_recientes,
      ventas_por_categoria: summary.por_categoria,
      metodos_de_pago: summary.metodos_pago,
      alertas_stock: {
        agotados: summary.stock_agotado,
        stock_bajo: summary.stock_bajo,
      },
      pedidos_por_encargo: {
        pendientes: summary.pedidos_pendientes,
        en_camino: summary.pedidos_en_camino,
        disponibles: summary.pedidos_disponibles,
        listado_reciente: orders.slice(0, 15).map((o) => ({
          id: o.id,
          cliente: o.cliente_nombre,
          titulo: o.titulo_solicitado,
          cantidad: o.cantidad,
          estado: o.estado,
        })),
      },
      movimientos_recientes_stock: movements.map((m) => ({
        libro: m.libro_titulo,
        tipo: m.tipo,
        variacion: m.cantidad,
        stock_nuevo: m.stock_nuevo,
        motivo: m.motivo,
      })),
    };

    const result = await answerAdminAnalyticsQuestion({
      question,
      history,
      analyticsContext,
    });

    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets para usar el asistente.',
      });
      return;
    }
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(401).json({
        error: 'La clave GEMINI_API_KEY configurada no es válida. Verificala en Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Se alcanzó el límite temporal de consultas. Reintentá en unos segundos.',
      });
      return;
    }
    if (message.includes('503') || message.includes('UNAVAILABLE') || message.includes('high demand')) {
      res.status(503).json({
        error: 'El asistente está con alta demanda temporal. Reintentá en unos segundos.',
      });
      return;
    }
    console.error('Error in /api/ai/admin-analytics:', err);
    res.status(502).json({
      error: 'No se pudo procesar la consulta en este momento. Reintentá en unos segundos.',
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Nota al Pie escuchando en http://0.0.0.0:${port}`);
  });
}

startServer();
