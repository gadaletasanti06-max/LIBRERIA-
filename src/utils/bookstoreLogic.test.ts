import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiHistoryCsv,
  buildAiHistoryJson,
  buildArticleQrUrl,
  buildInventoryCsv,
  buildInventoryJson,
  buildOrderPickupQrUrl,
  buildPurchaseNotificationEmail,
  buildRegistrationNotificationEmail,
  buildSalesCsv,
  buildSalesJson,
  buildSchemaStats,
  buildStockMovementsCsv,
  calculateCartTotals,
  canAccessAdmin,
  classifyStockStatus,
  computeAdminAnalyticsSummary,
  computeInventoryMetrics,
  computeSalesMetrics,
  encodeMimeEmailRaw,
  escapeCsvCell,
  filterAiHistory,
  filterBooks,
  filterSales,
  formatAdminUsernameFromName,
  formatCurrency,
  generateSqlDdl,
  getNextTheme,
  isValidAdminUsername,
  parseAppDeepLink,
  resolveInitialTheme,
  summarizeAiHistoryByUser,
  validateAdminLoginInput,
  validateAdminRegisterInput,
  validateLoginInput,
  validateNewBookInput,
  validateRegisterInput,
} from './bookstoreLogic';
import type { ConsultaIA } from '../types/bookstore';
import { SCHEMA_TABLES } from '../data/schemaSpec';
import type { Libro, Venta } from '../types/bookstore';

const sampleBooks: Libro[] = [
  {
    id: 1,
    isbn: '9788437604947',
    titulo: 'Arquitectura de la Memoria',
    sinopsis: 'Un recorrido por bibliotecas y espacios cívicos.',
    editorial: 'Ediciones del Sur',
    anio_publicacion: 2024,
    precio: 34.5,
    stock: 10,
    portada_url: null,
    color_cubierta: '#1B4332',
    etiquetas_ia: 'arquitectura, patrimonio',
    audiencia_objetivo: 'Estudiantes',
    autor_id: 1,
    autor_nombre: 'Valeria Montalvo',
    categoria_id: 1,
    categoria_nombre: 'Arquitectura',
    categoria_slug: 'arquitectura',
    creado_en: '2026-01-01',
  },
  {
    id: 2,
    isbn: '9788491048321',
    titulo: 'Ética de Datos',
    sinopsis: 'Monografía sobre transparencia algorítmica.',
    editorial: 'Prensa Académica',
    anio_publicacion: 2025,
    precio: 38.0,
    stock: 0,
    portada_url: null,
    color_cubierta: '#5B1E2E',
    etiquetas_ia: 'inteligencia artificial, datos, tesis',
    audiencia_objetivo: 'Tesistas',
    autor_id: 2,
    autor_nombre: 'Elena Soria',
    categoria_id: 5,
    categoria_nombre: 'Tecnología',
    categoria_slug: 'tecnologia',
    creado_en: '2026-01-01',
  },
  {
    id: 3,
    isbn: '9788433978102',
    titulo: 'Geometría de los Patios',
    sinopsis: 'Estudio sobre patios interiores.',
    editorial: 'Ediciones del Sur',
    anio_publicacion: 2024,
    precio: 20.0,
    stock: 4,
    portada_url: null,
    color_cubierta: '#284B3E',
    etiquetas_ia: 'patios, arquitectura',
    audiencia_objetivo: 'Arquitectos',
    autor_id: 1,
    autor_nombre: 'Valeria Montalvo',
    categoria_id: 1,
    categoria_nombre: 'Arquitectura',
    categoria_slug: 'arquitectura',
    creado_en: '2026-01-01',
  },
];

const sampleSales: Venta[] = [
  {
    id: 1,
    cliente_id: 1,
    cliente_nombre: 'Sofía Navarro',
    cliente_email: 'sofia@ejemplo.edu',
    fecha_venta: '2026-12-01',
    total: 69.0,
    metodo_pago: 'Tarjeta',
    estado: 'Entregada',
    consulta_ia_id: 1,
    items: [
      { id: 1, venta_id: 1, libro_id: 1, libro_titulo: 'Arquitectura de la Memoria', cantidad: 2, precio_unitario: 34.5 },
    ],
  },
  {
    id: 2,
    cliente_id: 2,
    cliente_nombre: 'Martín Quiroga',
    cliente_email: 'martin@ejemplo.edu',
    fecha_venta: '2026-12-02',
    total: 20.0,
    metodo_pago: 'Efectivo',
    estado: 'Cancelada',
    consulta_ia_id: null,
    items: [
      { id: 2, venta_id: 2, libro_id: 3, libro_titulo: 'Geometría de los Patios', cantidad: 1, precio_unitario: 20.0 },
    ],
  },
];

test('calculateCartTotals computes accurate subtotal, item count, and rounding', () => {
  const totals = calculateCartTotals([
    { libro: sampleBooks[0], cantidad: 2 },
    { libro: sampleBooks[1], cantidad: 1 },
  ]);
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 107);
  assert.equal(totals.total, 107);
  assert.ok(totals.ivaIncluded > 0);
});

test('classifyStockStatus and computeInventoryMetrics summarize stock health accurately', () => {
  assert.equal(classifyStockStatus(0), 'agotado');
  assert.equal(classifyStockStatus(4), 'bajo');
  assert.equal(classifyStockStatus(10), 'disponible');

  const metrics = computeInventoryMetrics(sampleBooks);
  assert.equal(metrics.totalTitles, 3);
  assert.equal(metrics.totalUnits, 14);
  assert.equal(metrics.outOfStockCount, 1);
  assert.equal(metrics.lowStockCount, 1);
  assert.equal(metrics.inventoryValue, 425);
});

test('computeSalesMetrics excludes cancelled orders and counts AI-attributed sales', () => {
  const metrics = computeSalesMetrics(sampleSales);
  assert.equal(metrics.totalOrders, 1);
  assert.equal(metrics.totalRevenue, 69);
  assert.equal(metrics.averageTicket, 69);
  assert.equal(metrics.unitsSold, 2);
  assert.equal(metrics.aiAttributedCount, 1);

  assert.equal(filterSales(sampleSales, { query: 'sofía', status: 'Todos' }).length, 1);
  assert.equal(filterSales(sampleSales, { query: '', status: 'Cancelada' }).length, 1);
});

test('filterBooks filters by query, category slug, stock availability, and stockStatus', () => {
  const byTag = filterBooks(sampleBooks, {
    query: 'tesis',
    categorySlug: 'todos',
    inStockOnly: false,
  });
  assert.equal(byTag.length, 1);
  assert.equal(byTag[0].id, 2);

  const lowStock = filterBooks(sampleBooks, {
    query: '',
    categorySlug: 'todos',
    inStockOnly: false,
    stockStatus: 'bajo',
  });
  assert.equal(lowStock.length, 1);
  assert.equal(lowStock[0].id, 3);
});

test('validateNewBookInput catches invalid code/SKU, negative stock, and missing fields', () => {
  const errors = validateNewBookInput({
    isbn: '12',
    titulo: 'A',
    editorial: '',
    anio_publicacion: 1200,
    precio: -5,
    stock: -1,
    autor_id: 0,
    categoria_id: 1,
    sinopsis: 'C',
  });
  assert.ok(errors.length >= 6);

  const validSku = validateNewBookInput({
    isbn: 'ESC-045',
    titulo: 'Cuaderno Universitario Tapa Dura',
    editorial: 'Rivadavia',
    anio_publicacion: 2026,
    precio: 11800,
    stock: 20,
    autor_id: 1,
    categoria_id: 2,
    sinopsis: 'Cuaderno rayado A4 de 100 hojas.',
  });
  assert.equal(validSku.length, 0);
});

test('generateSqlDdl outputs all 13 normalized tables including stock audit, customer orders, and auth tables', () => {
  const ddl = generateSqlDdl(SCHEMA_TABLES);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS libros/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS detalle_ventas/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS movimientos_stock/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS pedidos_clientes/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS consultas_ia/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS recomendaciones_ia/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS usuarios/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS sesiones/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS configuracion_acceso/);

  const stats = buildSchemaStats(SCHEMA_TABLES, null);
  assert.equal(stats.totalTables, 13);
  assert.equal(stats.totalForeignKeys, 14);
});

test('validateRegisterInput, validateLoginInput, and admin _admin username rules enforce auth policies', () => {
  const badReg = validateRegisterInput({
    nombre_completo: 'A',
    email: 'no-es-email',
    password: '123',
    confirmPassword: '456',
  });
  assert.equal(badReg.length, 4);

  const okReg = validateRegisterInput({
    nombre_completo: 'Ana Lectora',
    email: 'ana@foliosur.edu',
    password: 'Secret123',
    confirmPassword: 'Secret123',
  });
  assert.equal(okReg.length, 0);

  assert.equal(validateLoginInput({ email: 'ana@foliosur.edu', password: 'Secret123' }).length, 0);
  assert.equal(validateLoginInput({ email: 'bad', password: '' }).length, 2);

  assert.equal(formatAdminUsernameFromName('Valeria Montalvo'), 'valeria_montalvo_admin');
  assert.equal(formatAdminUsernameFromName('Santiago'), 'santiago_admin');
  assert.equal(isValidAdminUsername('valeria_admin'), true);
  assert.equal(isValidAdminUsername('carlos_perez_admin'), true);
  assert.equal(isValidAdminUsername('valeria'), false);
  assert.equal(isValidAdminUsername('admin'), false);

  assert.equal(
    validateAdminRegisterInput({
      nombre_completo: 'Valeria',
      username: 'valeria_admin',
      password: 'Designada123',
      confirmPassword: 'Designada123',
    }).length,
    0
  );
  assert.ok(
    validateAdminRegisterInput({
      nombre_completo: 'Valeria',
      username: 'valeria',
      password: '123',
      confirmPassword: '456',
    }).length >= 3
  );
  assert.equal(validateAdminLoginInput({ username: 'valeria_admin', password: 'Designada123' }).length, 0);
  assert.equal(validateAdminLoginInput({ username: 'valeria', password: '' }).length, 2);

  assert.equal(canAccessAdmin('admin'), true);
  assert.equal(canAccessAdmin('user'), false);
  assert.equal(canAccessAdmin(null), false);
});

test('computeAdminAnalyticsSummary ranks bestsellers, excludes cancelled sales, and summarizes stock alerts', () => {
  const sales: Venta[] = [
    {
      id: 1,
      cliente_id: 1,
      cliente_nombre: 'Ana',
      cliente_email: 'ana@test.com',
      fecha_venta: '2026-01-01',
      total: 76,
      metodo_pago: 'Tarjeta',
      estado: 'Entregada',
      consulta_ia_id: null,
      items: [{ id: 1, venta_id: 1, libro_id: 2, libro_titulo: 'Ética de Datos', cantidad: 2, precio_unitario: 38 }],
    },
    {
      id: 2,
      cliente_id: 2,
      cliente_nombre: 'Luis',
      cliente_email: 'luis@test.com',
      fecha_venta: '2026-01-02',
      total: 34.5,
      metodo_pago: 'Efectivo',
      estado: 'Confirmada',
      consulta_ia_id: null,
      items: [{ id: 2, venta_id: 2, libro_id: 1, libro_titulo: 'Arquitectura de la Memoria', cantidad: 1, precio_unitario: 34.5 }],
    },
    {
      id: 3,
      cliente_id: 3,
      cliente_nombre: 'Marta',
      cliente_email: 'marta@test.com',
      fecha_venta: '2026-01-03',
      total: 138,
      metodo_pago: 'Tarjeta',
      estado: 'Cancelada',
      consulta_ia_id: null,
      items: [{ id: 3, venta_id: 3, libro_id: 1, libro_titulo: 'Arquitectura de la Memoria', cantidad: 4, precio_unitario: 34.5 }],
    },
  ];

  const orders = [{ estado: 'Pendiente' }, { estado: 'Pendiente' }, { estado: 'Disponible' }];
  const summary = computeAdminAnalyticsSummary(sampleBooks, sales, orders);

  assert.equal(summary.ventas_activas, 2);
  assert.equal(summary.ventas_canceladas, 1);
  assert.equal(summary.facturacion_total, 110.5);
  assert.equal(summary.ranking_mas_vendidos[0]?.titulo, 'Ética de Datos');
  assert.equal(summary.ranking_mas_vendidos[0]?.unidades_vendidas, 2);
  assert.equal(summary.sin_ventas_recientes.length, 1);
  assert.equal(summary.sin_ventas_recientes[0]?.titulo, 'Geometría de los Patios');
  assert.equal(summary.stock_agotado.length, 1);
  assert.equal(summary.stock_bajo.length, 1);
  assert.equal(summary.pedidos_pendientes, 2);
  assert.equal(summary.pedidos_disponibles, 1);
});

test('formatCurrency formats amounts in Argentine pesos ($) without US$ prefix', () => {
  const whole = formatCurrency(34500);
  assert.doesNotMatch(whole, /US\$/i);
  assert.match(whole, /\$/);
  assert.match(whole, /34\.500/);

  const fractional = formatCurrency(3276.05);
  assert.match(fractional, /3\.276,05/);
});

test('Gmail notification builders and MIME encoder produce valid Base64URL messages with peso totals', () => {
  const regDraft = buildRegistrationNotificationEmail({
    nombre_completo: 'Lucas Herrera',
    email: 'lucas@gmail.com\r\nBcc:evil@test.com',
  });
  assert.equal(regDraft.kind, 'registration');
  assert.equal(regDraft.to, 'lucas@gmail.com bcc:evil@test.com');
  assert.throws(() => encodeMimeEmailRaw({ to: regDraft.to, subject: regDraft.subject, body: regDraft.body }));

  const cleanRegDraft = buildRegistrationNotificationEmail({
    nombre_completo: 'Lucas Herrera',
    email: 'lucas@gmail.com',
  });
  const rawReg = encodeMimeEmailRaw({
    to: cleanRegDraft.to,
    subject: cleanRegDraft.subject,
    body: cleanRegDraft.body,
  });
  assert.doesNotMatch(rawReg, /[+/=]/);
  const decodedMime = Buffer.from(rawReg.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decodedMime, /^To: lucas@gmail\.com/m);
  assert.match(decodedMime, /Subject: =\?UTF-8\?B\?/m);

  const saleDraft = buildPurchaseNotificationEmail({
    id: 14,
    cliente_id: 2,
    cliente_nombre: 'Sofía Navarro',
    cliente_email: 'sofia@gmail.com',
    fecha_venta: '2026-12-03',
    total: 34500,
    metodo_pago: 'Tarjeta',
    estado: 'Confirmada',
    consulta_ia_id: null,
    items: [
      {
        id: 1,
        venta_id: 14,
        libro_id: 1,
        libro_titulo: 'Arquitectura de la Memoria',
        cantidad: 1,
        precio_unitario: 34500,
      },
    ],
  });
  assert.equal(saleDraft.to, 'sofia@gmail.com');
  assert.match(saleDraft.subject, /#14/);
  assert.match(saleDraft.body, /Arquitectura de la Memoria/);
  assert.match(saleDraft.body, /34\.500/);
  assert.doesNotMatch(saleDraft.body, /US\$/);
});

test('CSV and JSON exporters serialize inventory, stock movements, and sales safely', () => {
  assert.equal(escapeCsvCell('Hola, "mundo"'), '"Hola, ""mundo"""');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");

  const invCsv = buildInventoryCsv(sampleBooks);
  assert.ok(invCsv.startsWith('\uFEFF'));
  assert.match(invCsv, /Código \/ ISBN,Artículo,Marca \/ Autor/);
  assert.match(invCsv, /9788437604947,Arquitectura de la Memoria,Valeria Montalvo/);
  assert.match(invCsv, /Agotado/);
  assert.match(invCsv, /Stock bajo/);

  const movCsv = buildStockMovementsCsv([
    {
      id: 1,
      libro_id: 1,
      libro_titulo: 'Cuaderno A4',
      libro_isbn: 'ESC-001',
      tipo: 'INGRESO',
      cantidad: 10,
      stock_anterior: 5,
      stock_nuevo: 15,
      motivo: 'Reposición proveedor',
      creado_en: '2026-12-10',
    },
  ]);
  assert.match(movCsv, /ESC-001,Cuaderno A4,10,5,15,Reposición proveedor/);

  const salesCsv = buildSalesCsv(sampleSales);
  assert.match(salesCsv, /#1,2026-12-01,Sofía Navarro,sofia@ejemplo\.edu,Tarjeta,Entregada,2x Arquitectura de la Memoria,69/);

  const invJson = JSON.parse(buildInventoryJson(sampleBooks, [], '2026-12-10T10:00:00Z'));
  assert.equal(invJson.moneda, 'ARS');
  assert.equal(invJson.resumen.totalTitles, 3);
  assert.equal(invJson.articulos.length, 3);

  const salesJson = JSON.parse(buildSalesJson(sampleSales, '2026-12-10T10:00:00Z'));
  assert.equal(salesJson.resumen.totalOrders, 1);
  assert.equal(salesJson.ventas.length, 2);
});

test('QR deep-link builders and parser round-trip article SKUs and pickup orders', () => {
  const itemUrl = buildArticleQrUrl('https://foliosur.app/', 'ESC-045');
  assert.equal(itemUrl, 'https://foliosur.app/?articulo=ESC-045');

  const orderUrl = buildOrderPickupQrUrl('https://foliosur.app', 42);
  assert.equal(orderUrl, 'https://foliosur.app/?orden=42');

  const parsedItem = parseAppDeepLink('?articulo=7791234001014');
  assert.equal(parsedItem.articulo, '7791234001014');
  assert.equal(parsedItem.ordenId, null);

  const parsedOrder = parseAppDeepLink('?orden=14');
  assert.equal(parsedOrder.articulo, null);
  assert.equal(parsedOrder.ordenId, 14);

  const parsedInvalid = parseAppDeepLink('?orden=abc');
  assert.equal(parsedInvalid.ordenId, null);
});

test('summarizeAiHistoryByUser, filterAiHistory, and AI history exporters group and export per user', () => {
  const sampleHistory: ConsultaIA[] = [
    {
      id: 10,
      cliente_id: 3,
      cliente_nombre: 'Lucía Benítez',
      cliente_email: 'lucia@ejemplo.edu',
      prompt_usuario: 'Busco cuadernos rayados A4 y resaltadores pastel',
      modelo_ia: 'gemini-2.5-flash',
      intencion_detectada: 'Útiles universitarios',
      respuesta_resumen: 'Te recomiendo el Cuaderno A4 y Marcadores Pastel.',
      latencia_ms: 420,
      creado_en: '2026-12-10 10:15:00',
      recomendaciones: [
        {
          libro_id: 1,
          puntaje_relevancia: 95,
          justificacion: 'Ideal para cursada',
          aceptada_en_carrito: 1,
          libro: sampleBooks[0],
        },
      ],
    },
    {
      id: 11,
      cliente_id: 3,
      cliente_nombre: 'Lucía Benítez',
      cliente_email: 'lucia@ejemplo.edu',
      prompt_usuario: 'Qué libros de diseño tenés disponibles',
      modelo_ia: 'gemini-2.5-flash',
      intencion_detectada: 'Libros de diseño',
      respuesta_resumen: 'Podés ver Arquitectura de la Memoria.',
      latencia_ms: 380,
      creado_en: '2026-12-10 11:00:00',
      recomendaciones: [],
    },
    {
      id: 12,
      cliente_id: null,
      cliente_nombre: null,
      cliente_email: null,
      prompt_usuario: 'Juguete de madera para regalo',
      modelo_ia: 'gemini-2.5-flash',
      intencion_detectada: 'Juguete didáctico',
      respuesta_resumen: 'Bloques de madera.',
      latencia_ms: 350,
      creado_en: '2026-12-09 18:00:00',
      recomendaciones: [],
    },
  ];

  const grouped = summarizeAiHistoryByUser(sampleHistory);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].key, '3');
  assert.equal(grouped[0].nombre, 'Lucía Benítez');
  assert.equal(grouped[0].email, 'lucia@ejemplo.edu');
  assert.equal(grouped[0].totalConsultas, 2);
  assert.equal(grouped[0].recomendacionesAceptadas, 1);
  assert.equal(grouped[1].key, 'anon');
  assert.equal(grouped[1].nombre, 'Consultas sin perfil');

  assert.equal(filterAiHistory(sampleHistory, { clienteKey: '3' }).length, 2);
  assert.equal(filterAiHistory(sampleHistory, { clienteKey: 'anon' }).length, 1);
  assert.equal(filterAiHistory(sampleHistory, { query: 'resaltadores' }).length, 1);
  assert.equal(filterAiHistory(sampleHistory, { query: 'lucia@ejemplo.edu' }).length, 2);

  const csv = buildAiHistoryCsv(sampleHistory);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /Lucía Benítez,lucia@ejemplo\.edu/);
  assert.match(csv, /Arquitectura de la Memoria \(95% · Comprado\)/);

  const parsedJson = JSON.parse(buildAiHistoryJson(sampleHistory, '2026-12-10T12:00:00Z'));
  assert.equal(parsedJson.total_consultas, 3);
  assert.equal(parsedJson.resumen_por_usuario.length, 2);
});

test('resolveInitialTheme and getNextTheme handle stored preferences and system fallback', () => {
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('invalid', false), 'light');
  assert.equal(getNextTheme('light'), 'dark');
  assert.equal(getNextTheme('dark'), 'light');
});

test('paginateItems and getPaginationPages slice 10, 20, or all items and clamp out-of-range pages', async () => {
  const { paginateItems, getPaginationPages } = await import('./bookstoreLogic');
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);

  const page1 = paginateItems(rows, 1, 10);
  assert.equal(page1.items.length, 10);
  assert.equal(page1.items[0], 1);
  assert.equal(page1.items[9], 10);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.startItem, 1);
  assert.equal(page1.endItem, 10);

  const page3 = paginateItems(rows, 3, 10);
  assert.deepEqual(page3.items, [21, 22, 23, 24, 25]);
  assert.equal(page3.startItem, 21);
  assert.equal(page3.endItem, 25);

  const clamped = paginateItems(rows, 99, 20);
  assert.equal(clamped.currentPage, 2);
  assert.equal(clamped.totalPages, 2);
  assert.deepEqual(clamped.items, [21, 22, 23, 24, 25]);

  const all = paginateItems(rows, 2, 'all');
  assert.equal(all.currentPage, 1);
  assert.equal(all.totalPages, 1);
  assert.equal(all.items.length, 25);
  assert.equal(all.startItem, 1);
  assert.equal(all.endItem, 25);

  const empty = paginateItems([], 1, 10);
  assert.equal(empty.totalItems, 0);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.startItem, 0);
  assert.equal(empty.endItem, 0);

  assert.deepEqual(getPaginationPages(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(getPaginationPages(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
});
