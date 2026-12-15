import type {
  CartItem,
  ConsultaIA,
  Libro,
  MovimientoStock,
  SchemaTableSpec,
  TableRowCounts,
  Venta,
} from '../types/bookstore';

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  ivaIncluded: number;
  total: number;
}

export function calculateCartTotals(items: CartItem[]): CartTotals {
  let itemCount = 0;
  let subtotal = 0;

  for (const item of items) {
    if (item.cantidad <= 0) continue;
    itemCount += item.cantidad;
    subtotal += item.libro.precio * item.cantidad;
  }

  const roundedTotal = Math.round(subtotal * 100) / 100;
  const ivaIncluded = Math.round((roundedTotal - roundedTotal / 1.105) * 100) / 100;

  return {
    itemCount,
    subtotal: roundedTotal,
    ivaIncluded,
    total: roundedTotal,
  };
}

export type StockStatus = 'agotado' | 'bajo' | 'disponible';

export const LOW_STOCK_THRESHOLD = 5;

export function classifyStockStatus(
  stock: number,
  stockMinimo: number = LOW_STOCK_THRESHOLD
): StockStatus {
  if (stock <= 0) return 'agotado';
  const threshold = Number.isFinite(stockMinimo) && stockMinimo >= 0 ? stockMinimo : LOW_STOCK_THRESHOLD;
  if (threshold > 0 && stock <= threshold) return 'bajo';
  return 'disponible';
}

export interface BookFilterOptions {
  query: string;
  categorySlug: string;
  inStockOnly: boolean;
  stockStatus?: 'todos' | StockStatus;
  includeInactive?: boolean;
}

export function filterBooks(books: Libro[], options: BookFilterOptions): Libro[] {
  const q = options.query.trim().toLowerCase();
  const cat = options.categorySlug.trim().toLowerCase();
  const statusFilter = options.stockStatus ?? 'todos';
  const includeInactive = options.includeInactive ?? true;

  return books.filter((book) => {
    if (!includeInactive && book.activo === 0) {
      return false;
    }
    if (options.inStockOnly && book.stock <= 0) {
      return false;
    }
    if (
      statusFilter !== 'todos' &&
      classifyStockStatus(book.stock, book.stock_minimo ?? LOW_STOCK_THRESHOLD) !== statusFilter
    ) {
      return false;
    }
    if (cat && cat !== 'todos' && book.categoria_slug.toLowerCase() !== cat) {
      return false;
    }
    if (!q) {
      return true;
    }
    const haystack = [
      book.titulo,
      book.autor_nombre,
      book.categoria_nombre,
      book.editorial,
      book.isbn,
      book.etiquetas_ia,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export interface InventoryMetrics {
  totalTitles: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
}

export function computeInventoryMetrics(books: Libro[]): InventoryMetrics {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let inventoryValue = 0;

  for (const book of books) {
    if (book.activo === 0) continue;
    totalUnits += book.stock;
    inventoryValue += book.stock * book.precio;
    const status = classifyStockStatus(book.stock, book.stock_minimo ?? LOW_STOCK_THRESHOLD);
    if (status === 'agotado') outOfStockCount += 1;
    else if (status === 'bajo') lowStockCount += 1;
  }

  return {
    totalTitles: books.filter((b) => b.activo !== 0).length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    inventoryValue: Math.round(inventoryValue * 100) / 100,
  };
}

export interface SalesMetrics {
  totalOrders: number;
  totalRevenue: number;
  averageTicket: number;
  unitsSold: number;
  aiAttributedCount: number;
}

export function computeSalesMetrics(sales: Venta[]): SalesMetrics {
  const activeSales = sales.filter((s) => s.estado !== 'Cancelada');
  let totalRevenue = 0;
  let unitsSold = 0;
  let aiAttributedCount = 0;

  for (const sale of activeSales) {
    totalRevenue += sale.total;
    if (sale.consulta_ia_id) aiAttributedCount += 1;
    for (const item of sale.items) {
      unitsSold += item.cantidad;
    }
  }

  const roundedRevenue = Math.round(totalRevenue * 100) / 100;
  const averageTicket =
    activeSales.length > 0 ? Math.round((roundedRevenue / activeSales.length) * 100) / 100 : 0;

  return {
    totalOrders: activeSales.length,
    totalRevenue: roundedRevenue,
    averageTicket,
    unitsSold,
    aiAttributedCount,
  };
}

export function filterSales(
  sales: Venta[],
  options: { query: string; status: string }
): Venta[] {
  const q = options.query.trim().toLowerCase();
  const status = options.status;

  return sales.filter((sale) => {
    if (status && status !== 'Todos' && sale.estado !== status) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      String(sale.id),
      sale.cliente_nombre,
      sale.cliente_email,
      sale.metodo_pago,
      ...sale.items.map((i) => i.libro_titulo),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export interface NewBookInput {
  isbn: string;
  titulo: string;
  editorial: string;
  anio_publicacion: number;
  precio: number;
  stock: number;
  stock_minimo?: number;
  autor_id: number;
  categoria_id: number;
  sinopsis: string;
}

export function validateBookEditInput(input: Omit<NewBookInput, 'stock'>): string[] {
  const errors: string[] = [];

  if (!input.titulo || input.titulo.trim().length < 2) {
    errors.push('El nombre del artículo debe tener al menos 2 caracteres.');
  }
  const cleanCode = input.isbn.trim();
  if (!/^[A-Za-z0-9-]{3,20}$/.test(cleanCode)) {
    errors.push('El código SKU o ISBN debe tener entre 3 y 20 caracteres (letras, números o guiones).');
  }
  if (!input.editorial || input.editorial.trim().length < 2) {
    errors.push('Indicá la marca o editorial.');
  }
  if (!Number.isFinite(input.anio_publicacion) || input.anio_publicacion < 1900 || input.anio_publicacion > 2035) {
    errors.push('El año debe estar entre 1900 y 2035.');
  }
  if (!Number.isFinite(input.precio) || input.precio <= 0) {
    errors.push('El precio debe ser mayor a 0.');
  }
  if (
    input.stock_minimo !== undefined &&
    (!Number.isInteger(input.stock_minimo) || input.stock_minimo < 0 || input.stock_minimo > 9999)
  ) {
    errors.push('El stock mínimo debe ser un número entero entre 0 y 9999.');
  }
  if (!Number.isInteger(input.autor_id) || input.autor_id <= 0) {
    errors.push('Seleccioná una marca o autor válido.');
  }
  if (!Number.isInteger(input.categoria_id) || input.categoria_id <= 0) {
    errors.push('Seleccioná una categoría válida.');
  }
  if (!input.sinopsis || input.sinopsis.trim().length < 5) {
    errors.push('La descripción debe tener al menos 5 caracteres.');
  }

  return errors;
}

export function validateNewBookInput(input: NewBookInput): string[] {
  const errors = validateBookEditInput(input);
  if (!Number.isInteger(input.stock) || input.stock < 0) {
    errors.push('El stock debe ser un número entero mayor o igual a 0.');
  }
  return errors;
}

export function generateSqlDdl(tables: SchemaTableSpec[]): string {
  return tables
    .map((table) => {
      const columnLines = table.columns.map((col) => {
        const parts: string[] = [`  ${col.name} ${col.sqlType}`];
        if (col.isPrimaryKey) {
          parts.push('PRIMARY KEY AUTOINCREMENT');
        } else {
          if (!col.nullable) parts.push('NOT NULL');
          if (col.unique) parts.push('UNIQUE');
        }
        return parts.join(' ');
      });

      const fkLines = table.columns
        .filter((col) => col.isForeignKey && col.references)
        .map((col) => {
          const [refTable, refCol] = col.references!.split('.');
          return `  FOREIGN KEY (${col.name}) REFERENCES ${refTable}(${refCol})`;
        });

      const allLines = [...columnLines, ...fkLines];
      return `CREATE TABLE IF NOT EXISTS ${table.name} (\n${allLines.join(',\n')}\n);`;
    })
    .join('\n\n');
}

export function buildSchemaStats(tables: SchemaTableSpec[], rowCounts: TableRowCounts | null) {
  const totalTables = tables.length;
  const totalForeignKeys = tables.reduce(
    (acc, t) => acc + t.columns.filter((c) => c.isForeignKey).length,
    0
  );
  const totalColumns = tables.reduce((acc, t) => acc + t.columns.length, 0);
  const totalRows = rowCounts
    ? Object.values(rowCounts).reduce((acc, n) => acc + n, 0)
    : 0;

  return {
    totalTables,
    totalForeignKeys,
    totalColumns,
    totalRows,
  };
}

export function formatCurrency(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const hasCents = !Number.isInteger(rounded);
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}

export interface RegisterInput {
  nombre_completo: string;
  email: string;
  password: string;
  confirmPassword?: string;
}

export function validateRegisterInput(input: RegisterInput): string[] {
  const errors: string[] = [];
  if (!input.nombre_completo || input.nombre_completo.trim().length < 2) {
    errors.push('Ingresá tu nombre completo (mínimo 2 caracteres).');
  }
  const email = (input.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Ingresá un correo electrónico válido.');
  }
  if (!input.password || input.password.length < 6) {
    errors.push('La contraseña debe tener al menos 6 caracteres.');
  }
  if (input.confirmPassword !== undefined && input.password !== input.confirmPassword) {
    errors.push('Las contraseñas ingresadas no coinciden.');
  }
  return errors;
}

export function validateLoginInput(input: { email: string; password: string }): string[] {
  const errors: string[] = [];
  const email = (input.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Ingresá un correo electrónico válido.');
  }
  if (!input.password || input.password.length < 1) {
    errors.push('Ingresá tu contraseña.');
  }
  return errors;
}

export function canAccessAdmin(role: string | null | undefined): boolean {
  return role === 'admin';
}

export function formatAdminUsernameFromName(employeeName: string): string {
  const normalized = employeeName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_admin$/i, '');

  if (!normalized) return '';
  return `${normalized}_admin`;
}

export function isValidAdminUsername(username: string): boolean {
  const clean = username.trim().toLowerCase();
  return /^[a-z0-9]+(?:_[a-z0-9]+)*_admin$/.test(clean) && clean.length >= 7;
}

export function validateAdminRegisterInput(input: {
  nombre_completo: string;
  username: string;
  password: string;
  confirmPassword?: string;
}): string[] {
  const errors: string[] = [];
  if (!input.nombre_completo || input.nombre_completo.trim().length < 2) {
    errors.push('Ingresá el nombre del empleado (mínimo 2 caracteres).');
  }
  if (!isValidAdminUsername(input.username)) {
    errors.push('El usuario administrador debe llevar el nombre del empleado terminado en _admin (ej. valeria_admin).');
  }
  if (!input.password || input.password.length < 6) {
    errors.push('La contraseña designada debe tener al menos 6 caracteres.');
  }
  if (input.confirmPassword !== undefined && input.password !== input.confirmPassword) {
    errors.push('Las contraseñas designadas no coinciden.');
  }
  return errors;
}

export function validateAdminLoginInput(input: { username: string; password: string }): string[] {
  const errors: string[] = [];
  if (!isValidAdminUsername(input.username)) {
    errors.push('Ingresá un usuario administrador válido terminado en _admin (ej. valeria_admin).');
  }
  if (!input.password || input.password.length < 1) {
    errors.push('Ingresá la contraseña designada de administrador.');
  }
  return errors;
}

export interface TopSellingBookStat {
  libro_id: number;
  titulo: string;
  autor: string;
  categoria: string;
  unidades_vendidas: number;
  ingresos_generados: number;
  stock_actual: number;
  precio_actual: number;
}

export interface CategorySalesStat {
  categoria: string;
  unidades_vendidas: number;
  ingresos_generados: number;
}

export interface AdminAnalyticsSummary {
  ventas_activas: number;
  ventas_canceladas: number;
  facturacion_total: number;
  ticket_promedio: number;
  unidades_vendidas_totales: number;
  ranking_mas_vendidos: TopSellingBookStat[];
  sin_ventas_recientes: TopSellingBookStat[];
  por_categoria: CategorySalesStat[];
  metodos_pago: Array<{ metodo: string; cantidad: number; monto: number }>;
  stock_agotado: Array<{ id: number; titulo: string; autor: string; precio: number }>;
  stock_bajo: Array<{ id: number; titulo: string; autor: string; stock: number; precio: number }>;
  pedidos_pendientes: number;
  pedidos_en_camino: number;
  pedidos_disponibles: number;
}

export function computeAdminAnalyticsSummary(
  books: Libro[],
  sales: Venta[],
  orders: Array<{ estado: string }>
): AdminAnalyticsSummary {
  const salesMetrics = computeSalesMetrics(sales);
  const activeSales = sales.filter((s) => s.estado !== 'Cancelada');
  const cancelledCount = sales.length - activeSales.length;

  const bookMap = new Map(books.map((b) => [b.id, b]));
  const bookStatsMap = new Map<number, TopSellingBookStat>();

  for (const book of books) {
    bookStatsMap.set(book.id, {
      libro_id: book.id,
      titulo: book.titulo,
      autor: book.autor_nombre,
      categoria: book.categoria_nombre,
      unidades_vendidas: 0,
      ingresos_generados: 0,
      stock_actual: book.stock,
      precio_actual: book.precio,
    });
  }

  const categoryMap = new Map<string, CategorySalesStat>();
  const paymentMap = new Map<string, { metodo: string; cantidad: number; monto: number }>();

  for (const sale of activeSales) {
    const payKey = sale.metodo_pago || 'Otro';
    const existingPay = paymentMap.get(payKey) ?? { metodo: payKey, cantidad: 0, monto: 0 };
    existingPay.cantidad += 1;
    existingPay.monto = Math.round((existingPay.monto + sale.total) * 100) / 100;
    paymentMap.set(payKey, existingPay);

    for (const item of sale.items) {
      const book = bookMap.get(item.libro_id);
      const stat = bookStatsMap.get(item.libro_id) ?? {
        libro_id: item.libro_id,
        titulo: item.libro_titulo,
        autor: book?.autor_nombre ?? 'Desconocido',
        categoria: book?.categoria_nombre ?? 'General',
        unidades_vendidas: 0,
        ingresos_generados: 0,
        stock_actual: book?.stock ?? 0,
        precio_actual: book?.precio ?? item.precio_unitario,
      };
      const itemRevenue = item.cantidad * item.precio_unitario;
      stat.unidades_vendidas += item.cantidad;
      stat.ingresos_generados = Math.round((stat.ingresos_generados + itemRevenue) * 100) / 100;
      bookStatsMap.set(item.libro_id, stat);

      const catKey = stat.categoria;
      const catStat = categoryMap.get(catKey) ?? {
        categoria: catKey,
        unidades_vendidas: 0,
        ingresos_generados: 0,
      };
      catStat.unidades_vendidas += item.cantidad;
      catStat.ingresos_generados = Math.round((catStat.ingresos_generados + itemRevenue) * 100) / 100;
      categoryMap.set(catKey, catStat);
    }
  }

  const allStats = Array.from(bookStatsMap.values());
  const rankingMasVendidos = allStats
    .filter((b) => b.unidades_vendidas > 0)
    .sort((a, b) => b.unidades_vendidas - a.unidades_vendidas || b.ingresos_generados - a.ingresos_generados);

  const sinVentasRecientes = allStats.filter((b) => b.unidades_vendidas === 0);

  return {
    ventas_activas: salesMetrics.totalOrders,
    ventas_canceladas: cancelledCount,
    facturacion_total: salesMetrics.totalRevenue,
    ticket_promedio: salesMetrics.averageTicket,
    unidades_vendidas_totales: salesMetrics.unitsSold,
    ranking_mas_vendidos: rankingMasVendidos,
    sin_ventas_recientes: sinVentasRecientes,
    por_categoria: Array.from(categoryMap.values()).sort(
      (a, b) => b.unidades_vendidas - a.unidades_vendidas || b.ingresos_generados - a.ingresos_generados
    ),
    metodos_pago: Array.from(paymentMap.values()).sort((a, b) => b.monto - a.monto),
    stock_agotado: books
      .filter((b) => classifyStockStatus(b.stock, b.stock_minimo ?? LOW_STOCK_THRESHOLD) === 'agotado')
      .map((b) => ({ id: b.id, titulo: b.titulo, autor: b.autor_nombre, precio: b.precio })),
    stock_bajo: books
      .filter((b) => classifyStockStatus(b.stock, b.stock_minimo ?? LOW_STOCK_THRESHOLD) === 'bajo')
      .map((b) => ({ id: b.id, titulo: b.titulo, autor: b.autor_nombre, stock: b.stock, precio: b.precio })),
    pedidos_pendientes: orders.filter((o) => o.estado === 'Pendiente').length,
    pedidos_en_camino: orders.filter((o) => o.estado === 'En camino').length,
    pedidos_disponibles: orders.filter((o) => o.estado === 'Disponible').length,
  };
}

export interface EmailNotificationDraft {
  kind: 'registration' | 'purchase';
  to: string;
  subject: string;
  body: string;
  title: string;
  description: string;
}

export function sanitizeEmailHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function encodeMimeEmailRaw(input: {
  to: string;
  subject: string;
  body: string;
}): string {
  const cleanTo = sanitizeEmailHeader(input.to);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('La dirección de correo destinataria no es válida.');
  }
  const cleanSubject = sanitizeEmailHeader(input.subject);
  const encodedSubject = `=?UTF-8?B?${toBase64Utf8(cleanSubject)}?=`;
  const encodedBody = toBase64Utf8(input.body).replace(/(.{76})/g, '$1\r\n');

  const mimeMessage = [
    `To: ${cleanTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodedBody,
  ].join('\r\n');

  return toBase64Utf8(mimeMessage)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function buildRegistrationNotificationEmail(user: {
  nombre_completo: string;
  email: string;
}): EmailNotificationDraft {
  const cleanEmail = sanitizeEmailHeader(user.email.toLowerCase());
  const cleanName = user.nombre_completo.trim() || 'Lector';
  const subject = `Bienvenido/a a Nota al Pie — Registro confirmado`;
  const body = [
    `Hola ${cleanName},`,
    '',
    'Tu cuenta de lector en Nota al Pie quedó registrada correctamente.',
    '',
    `Correo registrado: ${cleanEmail}`,
    '',
    'Ya podés explorar el catálogo, realizar compras y seguir el estado de tus pedidos desde la plataforma.',
    '',
    'Gracias por elegirnos,',
    'Nota al Pie',
  ].join('\n');

  return {
    kind: 'registration',
    to: cleanEmail,
    subject,
    body,
    title: 'Notificación de bienvenida por Gmail',
    description: `Enviá la confirmación de registro al correo ${cleanEmail}.`,
  };
}

export function buildPurchaseNotificationEmail(sale: Venta): EmailNotificationDraft {
  const cleanEmail = sanitizeEmailHeader(sale.cliente_email.toLowerCase());
  const cleanName = sale.cliente_nombre.trim() || 'Cliente';
  const subject = `Confirmación de compra #${sale.id} — Nota al Pie`;
  const itemLines = sale.items.map(
    (item) =>
      `- ${item.cantidad}x ${item.libro_titulo} (${formatCurrency(item.precio_unitario * item.cantidad)})`
  );

  const body = [
    `Hola ${cleanName},`,
    '',
    `Confirmamos tu compra #${sale.id} en Nota al Pie.`,
    '',
    'Detalle de artículos:',
    ...itemLines,
    '',
    `Método de pago: ${sale.metodo_pago}`,
    `Total abonado: ${formatCurrency(sale.total)}`,
    `Estado actual: ${sale.estado}`,
    '',
    'Podés consultar tus compras y pedidos en cualquier momento desde "Mis pedidos".',
    '',
    'Muchas gracias por tu compra,',
    'Nota al Pie',
  ].join('\n');

  return {
    kind: 'purchase',
    to: cleanEmail,
    subject,
    body,
    title: `Comprobante de compra #${sale.id} por Gmail`,
    description: `Enviá el detalle de la compra al correo ${cleanEmail}.`,
  };
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function stockStatusLabel(stock: number, stockMinimo: number = LOW_STOCK_THRESHOLD): string {
  const status = classifyStockStatus(stock, stockMinimo);
  if (status === 'agotado') return 'Agotado';
  if (status === 'bajo') return 'Stock bajo';
  return 'Normal';
}

export function buildInventoryCsv(books: Libro[]): string {
  const headers = [
    'Código / ISBN',
    'Artículo',
    'Marca / Autor',
    'Fabricante / Editorial',
    'Categoría',
    'Año',
    'Stock',
    'Estado',
    'Precio (ARS)',
    'Valorización (ARS)',
  ];
  const rows = books.map((b) =>
    [
      b.isbn,
      b.titulo,
      b.autor_nombre,
      b.editorial,
      b.categoria_nombre,
      b.anio_publicacion,
      b.stock,
      stockStatusLabel(b.stock, b.stock_minimo ?? LOW_STOCK_THRESHOLD),
      b.precio,
      Math.round(b.stock * b.precio * 100) / 100,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function buildStockMovementsCsv(movements: MovimientoStock[]): string {
  const headers = [
    'ID',
    'Fecha',
    'Tipo',
    'Código / ISBN',
    'Artículo',
    'Variación',
    'Stock anterior',
    'Stock nuevo',
    'Motivo',
  ];
  const rows = movements.map((m) =>
    [
      m.id,
      m.creado_en,
      m.tipo,
      m.libro_isbn,
      m.libro_titulo,
      m.cantidad,
      m.stock_anterior,
      m.stock_nuevo,
      m.motivo,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function buildSalesCsv(sales: Venta[]): string {
  const headers = [
    'Orden',
    'Fecha',
    'Cliente',
    'Correo',
    'Método de pago',
    'Estado',
    'Artículos',
    'Total (ARS)',
  ];
  const rows = sales.map((s) =>
    [
      `#${s.id}`,
      s.fecha_venta,
      s.cliente_nombre,
      s.cliente_email,
      s.metodo_pago,
      s.estado,
      s.items.map((i) => `${i.cantidad}x ${i.libro_titulo}`).join(' | '),
      s.total,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function buildInventoryJson(
  books: Libro[],
  movements: MovimientoStock[] = [],
  generatedAt = new Date().toISOString()
): string {
  return JSON.stringify(
    {
      libreria: 'Nota al Pie',
      moneda: 'ARS',
      generado_en: generatedAt,
      resumen: computeInventoryMetrics(books),
      articulos: books.map((b) => ({
        id: b.id,
        codigo: b.isbn,
        titulo: b.titulo,
        marca_autor: b.autor_nombre,
        editorial_fabricante: b.editorial,
        categoria: b.categoria_nombre,
        anio: b.anio_publicacion,
        stock: b.stock,
        stock_minimo: b.stock_minimo ?? LOW_STOCK_THRESHOLD,
        estado_stock: stockStatusLabel(b.stock, b.stock_minimo ?? LOW_STOCK_THRESHOLD),
        precio_ars: b.precio,
        valorizacion_ars: Math.round(b.stock * b.precio * 100) / 100,
      })),
      movimientos_recientes: movements,
    },
    null,
    2
  );
}

export function buildSalesJson(sales: Venta[], generatedAt = new Date().toISOString()): string {
  return JSON.stringify(
    {
      libreria: 'Nota al Pie',
      moneda: 'ARS',
      generado_en: generatedAt,
      resumen: computeSalesMetrics(sales),
      ventas: sales,
    },
    null,
    2
  );
}

export function buildArticleQrUrl(origin: string, skuOrIsbn: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?articulo=${encodeURIComponent(skuOrIsbn.trim())}`;
}

export function buildOrderPickupQrUrl(origin: string, saleId: number): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?orden=${encodeURIComponent(String(saleId))}`;
}

export interface AppDeepLinkParams {
  articulo: string | null;
  ordenId: number | null;
}

export function parseAppDeepLink(search: string): AppDeepLinkParams {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const rawArticulo = params.get('articulo')?.trim() || params.get('sku')?.trim() || null;
  const rawOrden = params.get('orden')?.trim();
  const parsedOrden = rawOrden ? Number(rawOrden) : NaN;
  const ordenId =
    Number.isInteger(parsedOrden) && parsedOrden > 0 ? parsedOrden : null;

  return {
    articulo: rawArticulo && rawArticulo.length > 0 ? rawArticulo : null,
    ordenId,
  };
}

export interface AiUserHistorySummary {
  key: string;
  cliente_id: number | null;
  nombre: string;
  email: string;
  totalConsultas: number;
  recomendacionesAceptadas: number;
  ultimaConsulta: string;
  consultas: ConsultaIA[];
}

export function summarizeAiHistoryByUser(history: ConsultaIA[]): AiUserHistorySummary[] {
  const map = new Map<string, AiUserHistorySummary>();

  for (const item of history) {
    const key = item.cliente_id !== null ? String(item.cliente_id) : 'anon';
    const acceptedInItem = item.recomendaciones.filter((r) => Boolean(r.aceptada_en_carrito)).length;
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        key,
        cliente_id: item.cliente_id,
        nombre: item.cliente_nombre?.trim() || 'Consultas sin perfil',
        email: item.cliente_email?.trim() || '',
        totalConsultas: 1,
        recomendacionesAceptadas: acceptedInItem,
        ultimaConsulta: item.creado_en,
        consultas: [item],
      });
    } else {
      existing.totalConsultas += 1;
      existing.recomendacionesAceptadas += acceptedInItem;
      if (item.creado_en > existing.ultimaConsulta) {
        existing.ultimaConsulta = item.creado_en;
      }
      existing.consultas.push(item);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.ultimaConsulta !== b.ultimaConsulta) {
      return b.ultimaConsulta.localeCompare(a.ultimaConsulta);
    }
    return b.totalConsultas - a.totalConsultas;
  });
}

export function filterAiHistory(
  history: ConsultaIA[],
  filters: { clienteKey?: string; query?: string }
): ConsultaIA[] {
  const clienteKey = filters.clienteKey ?? 'all';
  const cleanQuery = (filters.query ?? '').trim().toLowerCase();

  return history.filter((item) => {
    if (clienteKey !== 'all') {
      const itemKey = item.cliente_id !== null ? String(item.cliente_id) : 'anon';
      if (itemKey !== clienteKey) return false;
    }

    if (!cleanQuery) return true;

    const recTitles = item.recomendaciones
      .map((r) => r.libro?.titulo ?? '')
      .join(' ')
      .toLowerCase();

    return (
      item.prompt_usuario.toLowerCase().includes(cleanQuery) ||
      item.intencion_detectada.toLowerCase().includes(cleanQuery) ||
      item.respuesta_resumen.toLowerCase().includes(cleanQuery) ||
      (item.cliente_nombre ?? '').toLowerCase().includes(cleanQuery) ||
      (item.cliente_email ?? '').toLowerCase().includes(cleanQuery) ||
      recTitles.includes(cleanQuery)
    );
  });
}

export function buildAiHistoryCsv(history: ConsultaIA[]): string {
  const headers = [
    'ID',
    'Fecha',
    'Usuario',
    'Correo',
    'Consulta',
    'Intención detectada',
    'Artículos recomendados',
    'Latencia (ms)',
  ];
  const rows = history.map((item) =>
    [
      `#${item.id}`,
      item.creado_en,
      item.cliente_nombre?.trim() || 'Sin perfil asignado',
      item.cliente_email?.trim() || '',
      item.prompt_usuario,
      item.intencion_detectada,
      item.recomendaciones
        .map(
          (r) =>
            `${r.libro?.titulo ?? `Artículo #${r.libro_id}`} (${r.puntaje_relevancia}%${r.aceptada_en_carrito ? ' · Comprado' : ''})`
        )
        .join(' | '),
      item.latencia_ms,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function buildAiHistoryJson(
  history: ConsultaIA[],
  generatedAt = new Date().toISOString()
): string {
  return JSON.stringify(
    {
      libreria: 'Nota al Pie',
      generado_en: generatedAt,
      total_consultas: history.length,
      resumen_por_usuario: summarizeAiHistoryByUser(history).map(
        ({ consultas: _omit, ...summary }) => summary
      ),
      consultas: history,
    },
    null,
    2
  );
}

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'folio-sur-theme';

export function resolveInitialTheme(
  storedValue: string | null | undefined,
  prefersDark = false
): ThemeMode {
  if (storedValue === 'dark' || storedValue === 'light') {
    return storedValue;
  }
  return prefersDark ? 'dark' : 'light';
}

export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export type PageSizeOption = 10 | 20 | 'all';

export const PAGE_SIZE_OPTIONS: PageSizeOption[] = [10, 20, 'all'];

export interface PaginationResult<T> {
  items: T[];
  totalItems: number;
  pageSize: PageSizeOption;
  currentPage: number;
  totalPages: number;
  startItem: number;
  endItem: number;
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize: PageSizeOption
): PaginationResult<T> {
  const totalItems = items.length;
  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      pageSize,
      currentPage: 1,
      totalPages: 1,
      startItem: 0,
      endItem: 0,
    };
  }

  if (pageSize === 'all') {
    return {
      items,
      totalItems,
      pageSize,
      currentPage: 1,
      totalPages: 1,
      startItem: 1,
      endItem: totalItems,
    };
  }

  const effectiveSize = pageSize === 20 ? 20 : 10;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectiveSize));
  const safePage = Number.isFinite(page) ? Math.floor(page) : 1;
  const currentPage = Math.max(1, Math.min(safePage, totalPages));
  const startIndex = (currentPage - 1) * effectiveSize;
  const endIndex = Math.min(startIndex + effectiveSize, totalItems);

  return {
    items: items.slice(startIndex, endIndex),
    totalItems,
    pageSize: effectiveSize,
    currentPage,
    totalPages,
    startItem: startIndex + 1,
    endItem: endIndex,
  };
}

export function getPaginationPages(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) {
    pages.push('ellipsis');
  }
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);

  return pages;
}

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return true;
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 2_500_000) {
    return true;
  }
  return false;
}

export function slugifyCategoryName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type CatalogSortOption = 'featured' | 'price_asc' | 'price_desc' | 'title_asc';

export function sortCatalogBooks(books: Libro[], sort: CatalogSortOption): Libro[] {
  if (sort === 'featured') return books;
  const copy = [...books];
  if (sort === 'price_asc') {
    return copy.sort((a, b) => a.precio - b.precio || a.titulo.localeCompare(b.titulo, 'es'));
  }
  if (sort === 'price_desc') {
    return copy.sort((a, b) => b.precio - a.precio || a.titulo.localeCompare(b.titulo, 'es'));
  }
  return copy.sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'));
}

export type InventorySortField = 'default' | 'titulo' | 'categoria' | 'estado' | 'precio' | 'stock';
export type SortDirection = 'asc' | 'desc';

export function sortInventoryBooks(
  books: Libro[],
  field: InventorySortField,
  direction: SortDirection
): Libro[] {
  if (field === 'default') return books;
  const factor = direction === 'asc' ? 1 : -1;
  const statusRank = (book: Libro): number => {
    const s = classifyStockStatus(book.stock, book.stock_minimo ?? LOW_STOCK_THRESHOLD);
    if (s === 'agotado') return 0;
    if (s === 'bajo') return 1;
    return 2;
  };

  return [...books].sort((a, b) => {
    switch (field) {
      case 'titulo':
        return a.titulo.localeCompare(b.titulo, 'es') * factor;
      case 'categoria':
        return a.categoria_nombre.localeCompare(b.categoria_nombre, 'es') * factor;
      case 'estado':
        return (statusRank(a) - statusRank(b) || a.stock - b.stock) * factor;
      case 'precio':
        return (a.precio - b.precio) * factor;
      case 'stock':
        return (a.stock - b.stock) * factor;
      default:
        return 0;
    }
  });
}

export type SalesSortField = 'default' | 'id' | 'cliente' | 'estado' | 'total';

export function sortSalesList(
  sales: Venta[],
  field: SalesSortField,
  direction: SortDirection
): Venta[] {
  if (field === 'default') return sales;
  const factor = direction === 'asc' ? 1 : -1;
  return [...sales].sort((a, b) => {
    switch (field) {
      case 'id':
        return (a.id - b.id) * factor;
      case 'cliente':
        return a.cliente_nombre.localeCompare(b.cliente_nombre, 'es') * factor;
      case 'estado':
        return a.estado.localeCompare(b.estado, 'es') * factor;
      case 'total':
        return (a.total - b.total) * factor;
      default:
        return 0;
    }
  });
}

export type QrScanTarget =
  | { kind: 'article'; code: string }
  | { kind: 'order'; orderId: number };

export function resolveQrScanTarget(rawText: string): QrScanTarget | null {
  const clean = rawText.trim();
  if (!clean) return null;

  const trySearch = (searchStr: string): QrScanTarget | null => {
    const parsed = parseAppDeepLink(searchStr);
    if (parsed.ordenId !== null) {
      return { kind: 'order', orderId: parsed.ordenId };
    }
    if (parsed.articulo) {
      return { kind: 'article', code: parsed.articulo };
    }
    return null;
  };

  if (/^https?:\/\//i.test(clean)) {
    try {
      const url = new URL(clean);
      const deep = trySearch(url.search);
      if (deep) return deep;
    } catch {
      // Fall through to query/raw handling
    }
  }

  if (clean.includes('articulo=') || clean.includes('sku=') || clean.includes('orden=')) {
    const queryPart = clean.includes('?') ? clean.slice(clean.indexOf('?')) : `?${clean}`;
    const deep = trySearch(queryPart);
    if (deep) return deep;
  }

  const orderMatch = /^(?:#|orden[:#\s-]*)(\d+)$/i.exec(clean);
  if (orderMatch) {
    const orderId = Number(orderMatch[1]);
    if (Number.isInteger(orderId) && orderId > 0) {
      return { kind: 'order', orderId };
    }
  }

  if (/^[A-Za-z0-9-]{3,32}$/.test(clean)) {
    return { kind: 'article', code: clean };
  }

  return null;
}

export const AUTH_TOKEN_STORAGE_KEY = 'folio-sur-auth-token';
export const CART_STORAGE_KEY = 'folio-sur-cart';

export interface StoredCartEntry {
  libroId: number;
  cantidad: number;
  consultaIaId?: number;
}

export function serializeCartEntries(items: CartItem[]): StoredCartEntry[] {
  return items
    .filter((i) => i.cantidad > 0 && Number.isInteger(i.libro?.id))
    .map((i) => ({
      libroId: i.libro.id,
      cantidad: i.cantidad,
      ...(i.consultaIaId ? { consultaIaId: i.consultaIaId } : {}),
    }));
}

export function rehydrateCartEntries(rawEntries: unknown, books: Libro[]): CartItem[] {
  if (!Array.isArray(rawEntries) || books.length === 0) return [];
  const bookMap = new Map(books.map((b) => [b.id, b]));
  const result: CartItem[] = [];

  for (const raw of rawEntries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Partial<StoredCartEntry>;
    const libroId = Number(entry.libroId);
    const cantidad = Number(entry.cantidad);
    if (!Number.isInteger(libroId) || !Number.isInteger(cantidad) || cantidad <= 0) continue;

    const book = bookMap.get(libroId);
    if (!book || book.activo === 0 || book.stock <= 0) continue;

    result.push({
      libro: book,
      cantidad: Math.min(cantidad, book.stock),
      consultaIaId:
        typeof entry.consultaIaId === 'number' && Number.isInteger(entry.consultaIaId)
          ? entry.consultaIaId
          : undefined,
    });
  }

  return result;
}
