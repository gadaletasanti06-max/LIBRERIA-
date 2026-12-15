import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Autor,
  Categoria,
  Cliente,
  ConsultaIA,
  DetalleVenta,
  Libro,
  MovimientoStock,
  PedidoCliente,
  RecomendacionIAItem,
  TableRowCounts,
  Venta,
} from '../src/types/bookstore.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'libreria.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS autores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      nacionalidad TEXT NOT NULL,
      biografia TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categorias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      descripcion TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS libros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT NOT NULL UNIQUE,
      titulo TEXT NOT NULL,
      sinopsis TEXT NOT NULL,
      editorial TEXT NOT NULL,
      anio_publicacion INTEGER NOT NULL,
      precio REAL NOT NULL CHECK (precio > 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      portada_url TEXT,
      color_cubierta TEXT NOT NULL DEFAULT '#1B4332',
      etiquetas_ia TEXT NOT NULL DEFAULT '',
      audiencia_objetivo TEXT NOT NULL DEFAULT '',
      autor_id INTEGER NOT NULL,
      categoria_id INTEGER NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (autor_id) REFERENCES autores(id),
      FOREIGN KEY (categoria_id) REFERENCES categorias(id)
    );

    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre_completo TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      telefono TEXT NOT NULL DEFAULT '',
      preferencias_lectura TEXT NOT NULL DEFAULT '',
      registrado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consultas_ia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER,
      prompt_usuario TEXT NOT NULL,
      modelo_ia TEXT NOT NULL,
      intencion_detectada TEXT NOT NULL,
      respuesta_resumen TEXT NOT NULL,
      latencia_ms INTEGER NOT NULL DEFAULT 0,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cliente_id) REFERENCES clientes(id)
    );

    CREATE TABLE IF NOT EXISTS ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL,
      fecha_venta TEXT NOT NULL DEFAULT (datetime('now')),
      total REAL NOT NULL CHECK (total >= 0),
      metodo_pago TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'Confirmada',
      consulta_ia_id INTEGER,
      FOREIGN KEY (cliente_id) REFERENCES clientes(id),
      FOREIGN KEY (consulta_ia_id) REFERENCES consultas_ia(id)
    );

    CREATE TABLE IF NOT EXISTS detalle_ventas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL,
      libro_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL CHECK (cantidad > 0),
      precio_unitario REAL NOT NULL CHECK (precio_unitario >= 0),
      FOREIGN KEY (venta_id) REFERENCES ventas(id),
      FOREIGN KEY (libro_id) REFERENCES libros(id)
    );

    CREATE TABLE IF NOT EXISTS movimientos_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      libro_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      cantidad INTEGER NOT NULL,
      stock_anterior INTEGER NOT NULL,
      stock_nuevo INTEGER NOT NULL,
      motivo TEXT NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (libro_id) REFERENCES libros(id)
    );

    CREATE TABLE IF NOT EXISTS pedidos_clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL,
      libro_id INTEGER,
      titulo_solicitado TEXT NOT NULL,
      autor_solicitado TEXT NOT NULL DEFAULT '',
      cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
      notas TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'Pendiente',
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cliente_id) REFERENCES clientes(id),
      FOREIGN KEY (libro_id) REFERENCES libros(id)
    );

    CREATE TABLE IF NOT EXISTS recomendaciones_ia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      consulta_id INTEGER NOT NULL,
      libro_id INTEGER NOT NULL,
      puntaje_relevancia INTEGER NOT NULL CHECK (puntaje_relevancia BETWEEN 1 AND 100),
      justificacion TEXT NOT NULL,
      aceptada_en_carrito INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (consulta_id) REFERENCES consultas_ia(id),
      FOREIGN KEY (libro_id) REFERENCES libros(id)
    );

    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre_completo TEXT NOT NULL,
      username TEXT UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('admin', 'user')),
      cliente_id INTEGER,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (cliente_id) REFERENCES clientes(id)
    );

    CREATE TABLE IF NOT EXISTS sesiones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expira_en TEXT NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS configuracion_acceso (
      clave TEXT PRIMARY KEY,
      valor_hash TEXT NOT NULL,
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_libros_categoria ON libros(categoria_id);
    CREATE INDEX IF NOT EXISTS idx_libros_autor ON libros(autor_id);
    CREATE INDEX IF NOT EXISTS idx_ventas_cliente ON ventas(cliente_id);
    CREATE INDEX IF NOT EXISTS idx_detalle_venta ON detalle_ventas(venta_id);
    CREATE INDEX IF NOT EXISTS idx_mov_libro ON movimientos_stock(libro_id);
    CREATE INDEX IF NOT EXISTS idx_pedidos_cliente ON pedidos_clientes(cliente_id);
    CREATE INDEX IF NOT EXISTS idx_rec_consulta ON recomendaciones_ia(consulta_id);
    CREATE INDEX IF NOT EXISTS idx_usuarios_rol ON usuarios(rol);
    CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones(usuario_id);
  `);

  const userColumns = db.prepare('PRAGMA table_info(usuarios)').all() as Array<{ name: string }>;
  if (!userColumns.some((col) => col.name === 'username')) {
    db.exec('ALTER TABLE usuarios ADD COLUMN username TEXT;');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_username ON usuarios(username);');

  const bookColumns = db.prepare('PRAGMA table_info(libros)').all() as Array<{ name: string }>;
  if (!bookColumns.some((col) => col.name === 'stock_minimo')) {
    db.exec('ALTER TABLE libros ADD COLUMN stock_minimo INTEGER NOT NULL DEFAULT 5;');
  }
  if (!bookColumns.some((col) => col.name === 'activo')) {
    db.exec('ALTER TABLE libros ADD COLUMN activo INTEGER NOT NULL DEFAULT 1;');
  }

  const countRow = db.prepare('SELECT COUNT(*) as total FROM libros').get() as { total: number };
  if (countRow.total === 0) {
    seedInitialData();
  }

  ensureStockAndOrdersSeeded();
  migratePricesToPesosIfNeeded();
  migrateCatalogToGeneralBookstoreIfNeeded();
  migrateCompleteItemImagesIfNeeded();
  migrateMusicAudioSectorIfNeeded();
}

function migratePricesToPesosIfNeeded(): void {
  const migrated = db
    .prepare("SELECT 1 FROM configuracion_acceso WHERE clave = 'moneda_pesos_migrada'")
    .get();
  if (migrated) return;

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(precio), 0) AS max_p FROM libros')
    .get() as { max_p: number };

  db.exec('BEGIN');
  try {
    if (maxRow.max_p > 0 && maxRow.max_p < 500) {
      db.exec(`
        UPDATE libros SET precio = ROUND(precio * 1000, 2);
        UPDATE detalle_ventas SET precio_unitario = ROUND(precio_unitario * 1000, 2);
        UPDATE ventas SET total = ROUND(total * 1000, 2);
      `);
    }
    db.prepare(
      "INSERT OR IGNORE INTO configuracion_acceso (clave, valor_hash) VALUES ('moneda_pesos_migrada', '1')"
    ).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function migrateCompleteItemImagesIfNeeded(): void {
  const migrated = db
    .prepare("SELECT 1 FROM configuracion_acceso WHERE clave = 'catalogo_imagenes_completas_v1'")
    .get();
  if (migrated) return;

  const imageMap: Array<[string, string]> = [
    ['9789876129947', '/src/assets/images/cover_sistemas_relacionales_1796928989375.jpg'],
    ['9789588912448', '/src/assets/images/cover_economia_libro_1796928989543.jpg'],
    ['9789877123012', '/src/assets/images/cover_luz_biblioteca_1796928989428.jpg'],
    ['9788433978102', '/src/assets/images/cover_geometria_patios_1796928990396.jpg'],
    ['9789563145892', '/src/assets/images/cover_herbarios_tinta.svg'],
    ['7791234001090', '/src/assets/images/util_block_dibujo_1796928988809.jpg'],
    ['7791234001106', '/src/assets/images/util_cartuchera_doble_1796928989438.jpg'],
  ];

  db.exec('BEGIN');
  try {
    const updateStmt = db.prepare('UPDATE libros SET portada_url = ? WHERE isbn = ?');
    for (const [isbn, imageUrl] of imageMap) {
      updateStmt.run(imageUrl, isbn);
    }

    // Ensure any custom item created without an image gets a category-appropriate photo
    const missingRows = db
      .prepare('SELECT id, categoria_id FROM libros WHERE portada_url IS NULL OR TRIM(portada_url) = \'\'')
      .all() as Array<{ id: number; categoria_id: number }>;
    const setFallbackStmt = db.prepare('UPDATE libros SET portada_url = ? WHERE id = ?');
    for (const row of missingRows) {
      setFallbackStmt.run(getDefaultImageForCategory(row.categoria_id), row.id);
    }

    db.prepare(
      "INSERT OR IGNORE INTO configuracion_acceso (clave, valor_hash) VALUES ('catalogo_imagenes_completas_v1', '1')"
    ).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getDefaultImageForCategory(categoriaId: number): string {
  const cat = db.prepare('SELECT slug FROM categorias WHERE id = ?').get(categoriaId) as
    | { slug: string }
    | undefined;
  switch (cat?.slug) {
    case 'utiles-escolares':
      return '/src/assets/images/util_cuaderno_tapa_dura_1796331375974.jpg';
    case 'juguetes':
      return '/src/assets/images/toy_bloques_madera_1796928641682.jpg';
    case 'arte-dibujo':
      return '/src/assets/images/util_lapices_acuarelables_1796331375822.jpg';
    case 'mochilas':
      return '/src/assets/images/util_mochila_escolar_1796331376816.jpg';
    case 'musica-audio':
      return '/src/assets/images/music_parlante_walnut_1797363447922.jpg';
    default:
      return '/src/assets/images/cover_economia_libro_1796928989543.jpg';
  }
}

function migrateMusicAudioSectorIfNeeded(): void {
  const migrated = db
    .prepare("SELECT 1 FROM configuracion_acceso WHERE clave = 'catalogo_musica_audio_v1'")
    .get();
  if (migrated) return;

  db.exec('BEGIN');
  try {
    const existingCat = db
      .prepare('SELECT id FROM categorias WHERE slug = ?')
      .get('musica-audio') as { id: number } | undefined;

    const musicCatId = existingCat
      ? existingCat.id
      : Number(
          db
            .prepare('INSERT INTO categorias (nombre, slug, descripcion) VALUES (?, ?, ?)')
            .run(
              'Música y audio',
              'musica-audio',
              'Parlantes de audio, vinilos LP, discos CD, bandejas giradiscos y auriculares de estudio.'
            ).lastInsertRowid
        );

    const ensureBrand = (nombre: string, nacionalidad: string, biografia: string): number => {
      const existing = db
        .prepare('SELECT id FROM autores WHERE LOWER(nombre) = LOWER(?) LIMIT 1')
        .get(nombre) as { id: number } | undefined;
      if (existing) return existing.id;
      const info = db
        .prepare('INSERT INTO autores (nombre, nacionalidad, biografia) VALUES (?, ?, ?)')
        .run(nombre, nacionalidad, biografia);
      return Number(info.lastInsertRowid);
    };

    const edifierId = ensureBrand(
      'Edifier Studio',
      'Internacional',
      'Parlantes acústicos Hi-Fi en madera nogal y audio portátil inalámbrico.'
    );
    const selloSurId = ensureBrand(
      'Sello Sur',
      'Argentina',
      'Sello discográfico independiente dedicado a prensados en vinilo de 180 gramos.'
    );
    const audioTechnicaId = ensureBrand(
      'Audio-Technica',
      'Japón',
      'Bandejas giradiscos, cápsulas magnéticas y equipamiento analógico de alta fidelidad.'
    );
    const sennheiserId = ensureBrand(
      'Sennheiser',
      'Alemania',
      'Auriculares cerrados de monitoreo y sonido profesional para estudio.'
    );
    const blueNoteId = ensureBrand(
      'Blue Note',
      'Estados Unidos',
      'Ediciones remasterizadas en disco compacto y jazz de cámara.'
    );

    const insertItem = db.prepare(`
      INSERT INTO libros (
        isbn, titulo, sinopsis, editorial, anio_publicacion, precio, stock,
        portada_url, color_cubierta, etiquetas_ia, audiencia_objetivo, autor_id, categoria_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMov = db.prepare(`
      INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const musicItems: Array<
      [string, string, string, string, number, number, number, string, string, string, string, number, number]
    > = [
      [
        '7791234002011',
        'Parlante Studio Walnut Bluetooth 5.3',
        'Parlantes activos de madera nogal con woofer tejido de 4 pulgadas, tweeter de seda, perillas de bronce y entrada auxiliar RCA.',
        'Edifier Studio',
        2026,
        148000,
        8,
        '/src/assets/images/music_parlante_walnut_1797363447922.jpg',
        '#4B3621',
        'parlantes, audio, bluetooth, hi-fi, monitores estudio, música, madera',
        'Melómanos, diseñadores, home studio y regalo audiofilo',
        edifierId,
        musicCatId,
      ],
      [
        '7791234002028',
        'Vinilo LP 180g: Sesiones del Sur',
        'Edición especial prensada en vinilo virgen de 180 gramos a 33 RPM con arte geométrico desplegable y sonido estéreo analógico.',
        'Sello Sur',
        2025,
        46500,
        14,
        '/src/assets/images/music_vinilo_edicion_1797363448136.jpg',
        '#1B4332',
        'vinilo, disco lp, música, 180g, álbum, coleccionismo',
        'Coleccionistas de vinilos y amantes de la música instrumental',
        selloSurId,
        musicCatId,
      ],
      [
        '7791234002035',
        'Tocadiscos Madera & Preamp USB',
        'Bandeja giradiscos con plinto de nogal, plato de aluminio cepillado, brazo en S con contrapeso y preamplificador fono integrado.',
        'Audio-Technica',
        2026,
        235000,
        3,
        '/src/assets/images/music_tocadiscos_vintage_1797363450212.jpg',
        '#5C4033',
        'tocadiscos, bandeja, vinilos, giradiscos, audio analógico, música',
        'Iniciados en vinilo, audiófilos y salas de lectura',
        audioTechnicaId,
        musicCatId,
      ],
      [
        '7791234002042',
        'Auriculares Estudio Monitor Over-Ear',
        'Auriculares cerrados con transductores de neodimio, detalles en bronce cepillado, almohadillas acústicas y cable trenzado con ficha 6.3 mm.',
        'Sennheiser',
        2026,
        92000,
        11,
        '/src/assets/images/music_auriculares_estudio_1797363449756.jpg',
        '#1F2937',
        'auriculares, audio, estudio, monitor, cable, música, sonido',
        'Músicos, productores, estudiantes de audio y escucha atenta',
        sennheiserId,
        musicCatId,
      ],
      [
        '7791234002059',
        'Disco CD Doble: Clásicos de Cámara & Jazz',
        'Edición doble remasterizada en formato digipak de tapa dura con libreto ilustrado y grabaciones acústicas de archivo.',
        'Blue Note',
        2025,
        28900,
        19,
        '/src/assets/images/music_disco_cd_edicion_1797363450176.jpg',
        '#8C4A32',
        'disco cd, álbum, jazz, música clásica, compacto, audio',
        'Coleccionistas de discos compactos, jazz y música de cámara',
        blueNoteId,
        musicCatId,
      ],
      [
        '7791234002066',
        'Parlante Portátil Acústico Bosque',
        'Parlante inalámbrico 360° de aluminio anodizado verde bosque y malla acústica tejida, 18 horas de batería y correa de cuero.',
        'Edifier Studio',
        2026,
        84000,
        6,
        '/src/assets/images/music_parlante_portatil_1797363462956.jpg',
        '#1B4332',
        'parlante portátil, bluetooth, audio, música, inalámbrico, regalo',
        'Escucha portátil, escritorio, estudio y exteriores',
        edifierId,
        musicCatId,
      ],
    ];

    for (const row of musicItems) {
      const existingItem = db.prepare('SELECT id FROM libros WHERE isbn = ?').get(row[0]) as
        | { id: number }
        | undefined;
      if (!existingItem) {
        const info = insertItem.run(...row);
        const itemId = Number(info.lastInsertRowid);
        const initialStock = row[6];
        insertMov.run(
          itemId,
          'INGRESO',
          initialStock,
          0,
          initialStock,
          'Ingreso inicial del sector Música y Audio'
        );
      }
    }

    db.prepare(
      "INSERT OR IGNORE INTO configuracion_acceso (clave, valor_hash) VALUES ('catalogo_musica_audio_v1', '1')"
    ).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function migrateCatalogToGeneralBookstoreIfNeeded(): void {
  const migrated = db
    .prepare("SELECT 1 FROM configuracion_acceso WHERE clave = 'catalogo_libreria_integral_v1'")
    .get();
  if (migrated) return;

  db.exec('BEGIN');
  try {
    const ensureCategory = (nombre: string, slug: string, descripcion: string): number => {
      const existing = db.prepare('SELECT id FROM categorias WHERE slug = ?').get(slug) as
        | { id: number }
        | undefined;
      if (existing) return existing.id;
      const info = db
        .prepare('INSERT INTO categorias (nombre, slug, descripcion) VALUES (?, ?, ?)')
        .run(nombre, slug, descripcion);
      return Number(info.lastInsertRowid);
    };

    const librosCatId = ensureCategory(
      'Libros',
      'libros',
      'Narrativa, ensayo, arquitectura, arte, botánica y lectura técnica.'
    );
    const utilesCatId = ensureCategory(
      'Útiles escolares',
      'utiles-escolares',
      'Cuadernos, lápices, marcadores, sets de geometría y papelería escolar.'
    );
    const juguetesCatId = ensureCategory(
      'Juguetes didácticos',
      'juguetes',
      'Juegos de madera, rompecabezas ilustrados y kits creativos infantiles.'
    );
    const arteCatId = ensureCategory(
      'Arte y dibujo',
      'arte-dibujo',
      'Lápices acuarelables, blocks técnicos y materiales artísticos.'
    );
    const mochilasCatId = ensureCategory(
      'Mochilas y organización',
      'mochilas',
      'Mochilas escolares reforzadas, cartucheras y accesorios de escritorio.'
    );

    // Consolidate legacy book-subgenre categories into "Libros"
    db.prepare(`
      UPDATE libros
      SET categoria_id = ?
      WHERE categoria_id IN (
        SELECT id FROM categorias
        WHERE slug IN ('arquitectura', 'botanica-arte', 'ensayo', 'ficcion', 'tecnologia')
      )
    `).run(librosCatId);

    db.exec(`
      DELETE FROM categorias
      WHERE slug IN ('arquitectura', 'botanica-arte', 'ensayo', 'ficcion', 'tecnologia')
        AND id NOT IN (SELECT DISTINCT categoria_id FROM libros);
    `);

    const ensureBrandOrAuthor = (nombre: string, nacionalidad: string, biografia: string): number => {
      const existing = db
        .prepare('SELECT id FROM autores WHERE LOWER(nombre) = LOWER(?) LIMIT 1')
        .get(nombre) as { id: number } | undefined;
      if (existing) return existing.id;
      const info = db
        .prepare('INSERT INTO autores (nombre, nacionalidad, biografia) VALUES (?, ?, ?)')
        .run(nombre, nacionalidad, biografia);
      return Number(info.lastInsertRowid);
    };

    const rivadaviaId = ensureBrandOrAuthor('Rivadavia', 'Argentina', 'Marca clásica de cuadernos universitarios, repuestos escolares y papelería.');
    const mapedId = ensureBrandOrAuthor('Maped', 'Francia', 'Instrumental escolar de precisión, geometría y dibujo técnico.');
    const faberId = ensureBrandOrAuthor('Faber-Castell', 'Alemania', 'Lápices de colores, acuarelables y materiales profesionales de arte.');
    const filgoId = ensureBrandOrAuthor('Filgo', 'Argentina', 'Resaltadores pastel, marcadores y escritura escolar cotidiana.');
    const folioSurId = ensureBrandOrAuthor('Folio Sur', 'Argentina', 'Línea propia de mochilas escolares, cartucheras y organización.');
    const playwoodId = ensureBrandOrAuthor('Playwood', 'Argentina', 'Juguetes didácticos de madera natural y encastres geométricos.');
    const eurekaId = ensureBrandOrAuthor('Eureka Didácticos', 'Argentina', 'Rompecabezas ilustrados y juegos educativos para primeras edades.');
    const artesanoId = ensureBrandOrAuthor('El Artesano', 'Uruguay', 'Kits creativos de modelado, plastilina y manualidades infantiles.');
    const staedtlerId = ensureBrandOrAuthor('Staedtler', 'Alemania', 'Blocks de dibujo técnico, grafito y papelería profesional.');

    const insertItem = db.prepare(`
      INSERT INTO libros (
        isbn, titulo, sinopsis, editorial, anio_publicacion, precio, stock,
        portada_url, color_cubierta, etiquetas_ia, audiencia_objetivo, autor_id, categoria_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMov = db.prepare(`
      INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const generalItems: Array<[string, string, string, string, number, number, number, string | null, string, string, string, number, number]> = [
      [
        '7791234001014',
        'Cuaderno Universitario Tapa Dura A4',
        'Cuaderno rayado de 100 hojas de 80 gramos con espiral reforzado y tapa dura laminada para uso diario.',
        'Rivadavia',
        2026,
        11800,
        28,
        '/src/assets/images/util_cuaderno_tapa_dura_1796331375974.jpg',
        '#1B4332',
        'cuaderno, útiles escolares, tapa dura, a4, papelería, universidad',
        'Estudiantes de secundaria, universitarios y oficina',
        rivadaviaId,
        utilesCatId,
      ],
      [
        '7791234001021',
        'Set de Geometría Técnico 4 Piezas',
        'Incluye regla de 30 cm, escuadra, cartabón y transportador en acrílico transparente de alta precisión.',
        'Maped',
        2026,
        8900,
        4,
        '/src/assets/images/util_set_geometria_tecnico_1796331376820.jpg',
        '#334E68',
        'geometría, regla, escuadra, útiles escolares, matemática, dibujo técnico',
        'Escolares, estudiantes técnicos y arquitectura',
        mapedId,
        utilesCatId,
      ],
      [
        '7791234001045',
        'Resaltadores y Marcadores Pastel x8',
        'Estuche con ocho tonos pastel de tinta al agua, punta biselada y secado rápido sin traspasar el papel.',
        'Filgo',
        2026,
        9600,
        22,
        '/src/assets/images/util_marcadores_pastel_1796331376949.jpg',
        '#8A5A19',
        'resaltadores, marcadores pastel, útiles escolares, estudio, papelería',
        'Estudiantes, docentes y aficionados al lettering',
        filgoId,
        utilesCatId,
      ],
      [
        '7791234001069',
        'Bloques Geométricos de Madera (42 piezas)',
        'Set didáctico en caja de pino natural con piezas geométricas pintadas al agua con tintes no tóxicos.',
        'Playwood',
        2026,
        32000,
        9,
        '/src/assets/images/toy_bloques_madera_1796928641682.jpg',
        '#284B3E',
        'juguetes, bloques de madera, didáctico, motricidad, regalo infantil',
        'Niños de 2 a 7 años y jardines de infantes',
        playwoodId,
        juguetesCatId,
      ],
      [
        '7791234001076',
        'Rompecabezas Ilustrado Safari (100 piezas)',
        'Puzzle educativo de cartón grueso laminado con ilustraciones de fauna y guía visual de armado.',
        'Eureka Didácticos',
        2026,
        19500,
        3,
        '/src/assets/images/toy_rompecabezas_ilustrado_1796928640730.jpg',
        '#1E3A5F',
        'juguetes, rompecabezas, puzzle, safari, juegos educativos, regalo',
        'Niños de 4 a 8 años y juego en familia',
        eurekaId,
        juguetesCatId,
      ],
      [
        '7791234001083',
        'Kit Creativo de Plastilina y Modelado',
        'Caja artesanal con seis barras de masa blanda lavable y cinco estecas de madera para esculpir.',
        'El Artesano',
        2026,
        16400,
        0,
        '/src/assets/images/toy_kit_creativo_arte_1796928641157.jpg',
        '#5B1E2E',
        'juguetes, plastilina, manualidades, kit creativo, regalo infantil',
        'Niños creativos de 3 a 9 años y talleres de arte',
        artesanoId,
        juguetesCatId,
      ],
      [
        '7791234001038',
        'Lápices Acuarelables x24 Colores',
        'Lata metálica con 24 lápices de pigmento intenso solubles al agua para dibujo artístico y escolar.',
        'Faber-Castell',
        2026,
        24500,
        16,
        '/src/assets/images/util_lapices_acuarelables_1796331375822.jpg',
        '#2F4858',
        'lápices de colores, acuarelables, arte, dibujo, útiles escolares',
        'Estudiantes de arte, ilustradores y escolares',
        faberId,
        arteCatId,
      ],
      [
        '7791234001052',
        'Mochila Escolar Urbana Reforzada',
        'Mochila de lona impermeable con compartimento acolchado, bolsillo lateral para botella y costuras reforzadas.',
        'Folio Sur',
        2026,
        54000,
        7,
        '/src/assets/images/util_mochila_escolar_1796331376816.jpg',
        '#3D405B',
        'mochila escolar, útiles, bolso, regreso a clases, organización',
        'Escolares, secundarios y estudiantes universitarios',
        folioSurId,
        mochilasCatId,
      ],
      [
        '7791234001090',
        'Block de Dibujo Técnico A3 (20 hojas)',
        'Hojas blancas de 160 gramos libres de ácido ideales para láminas escolares, lápiz, tinta y acuarela.',
        'Staedtler',
        2026,
        13200,
        14,
        '/src/assets/images/util_block_dibujo_1796928988809.jpg',
        '#233D4D',
        'block dibujo, hojas a3, láminas, arte, dibujo técnico',
        'Escuelas técnicas, talleres de plástica y diseño',
        staedtlerId,
        arteCatId,
      ],
      [
        '7791234001106',
        'Cartuchera Doble Cierre Organizadora',
        'Cartuchera amplia de tela resistente con elásticos interiores para lápices, marcadores y regla.',
        'Folio Sur',
        2026,
        15900,
        12,
        '/src/assets/images/util_cartuchera_doble_1796928989438.jpg',
        '#4A4E69',
        'cartuchera, útiles escolares, organización, regreso a clases',
        'Estudiantes de primaria, secundaria y facultad',
        folioSurId,
        mochilasCatId,
      ],
    ];

    for (const row of generalItems) {
      const existingItem = db.prepare('SELECT id FROM libros WHERE isbn = ?').get(row[0]) as
        | { id: number }
        | undefined;
      if (!existingItem) {
        const info = insertItem.run(...row);
        const itemId = Number(info.lastInsertRowid);
        const initialStock = row[6];
        if (initialStock > 0) {
          insertMov.run(itemId, 'INGRESO', initialStock, 0, initialStock, 'Ingreso inicial de artículos de librería');
        } else {
          insertMov.run(itemId, 'AJUSTE', 0, 0, 0, 'Artículo sin stock pendiente de reposición');
        }
      }
    }

    db.prepare(
      "INSERT OR IGNORE INTO configuracion_acceso (clave, valor_hash) VALUES ('catalogo_libreria_integral_v1', '1')"
    ).run();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function ensureStockAndOrdersSeeded(): void {
  const movCount = db.prepare('SELECT COUNT(*) as total FROM movimientos_stock').get() as { total: number };
  if (movCount.total === 0) {
    db.exec('BEGIN');
    try {
      // Ensure we also showcase a low-stock and out-of-stock book for realistic stock control if still at default seed
      db.prepare('UPDATE libros SET stock = 3 WHERE id = 9 AND stock = 6').run();
      db.prepare('UPDATE libros SET stock = 0 WHERE id = 10 AND stock = 10').run();

      const insertMov = db.prepare(`
        INSERT INTO movimientos_stock (libro_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertMov.run(1, 'INGRESO', 15, 0, 15, 'Ingreso inicial de edición');
      insertMov.run(1, 'VENTA', -1, 15, 14, 'Venta #2 registrada en mostrador');
      insertMov.run(5, 'INGRESO', 17, 0, 17, 'Reposición Prensa Académica');
      insertMov.run(5, 'VENTA', -1, 17, 16, 'Venta #1 asistida por IA');
      insertMov.run(9, 'AJUSTE', -3, 6, 3, 'Control físico de estantería');
      insertMov.run(10, 'AJUSTE', -10, 10, 0, 'Edición agotada pendiente de reimpresión');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const orderCount = db.prepare('SELECT COUNT(*) as total FROM pedidos_clientes').get() as { total: number };
  if (orderCount.total === 0) {
    const client1 = db.prepare('SELECT id FROM clientes ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
    const client2 = db.prepare('SELECT id FROM clientes ORDER BY id DESC LIMIT 1').get() as { id: number } | undefined;
    if (client1 && client2) {
      const insertOrder = db.prepare(`
        INSERT INTO pedidos_clientes (cliente_id, libro_id, titulo_solicitado, autor_solicitado, cantidad, notas, estado)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertOrder.run(
        client2.id,
        10,
        'Herbarios de Tinta y Papel',
        'Mateo Valdivia',
        1,
        'Avisar por correo apenas ingrese nueva tanda de Prensa Austral.',
        'En camino'
      );
      insertOrder.run(
        client1.id,
        null,
        'Ciudades Invisibles (Edición Anotada)',
        'Italo Calvino',
        2,
        'Pedido especial para seminario de arquitectura.',
        'Pendiente'
      );
    }
  }
}

function seedInitialData(): void {
  db.exec('BEGIN');
  try {
    const insertAutor = db.prepare('INSERT INTO autores (nombre, nacionalidad, biografia) VALUES (?, ?, ?)');
    const autoresData = [
      ['Valeria Montalvo', 'Argentina', 'Arquitecta e historiadora urbana dedicada al estudio de la memoria material en ciudades latinoamericanas.'],
      ['Mateo Valdivia', 'Chile', 'Botánico y dibujante científico especializado en flora endémica de bosques templados australes.'],
      ['Clara Lindqvist', 'Suecia', 'Investigadora en urbanismo computacional, diseño cívico y sistemas complejos aplicados a la ciudad.'],
      ['Tomás Echeverría', 'Uruguay', 'Novelista y ensayista galardonado por sus relatos sobre cartografías íntimas y geografía del silencio.'],
      ['Elena Soria', 'España', 'Doctora en ética de la computación y gobernanza algorítmica en instituciones públicas.'],
      ['Julián Darío Paredes', 'Colombia', 'Economista cultural y editor independiente enfocado en redes editoriales iberoamericanas.'],
    ];
    for (const row of autoresData) insertAutor.run(...row);

    const insertCat = db.prepare('INSERT INTO categorias (nombre, slug, descripcion) VALUES (?, ?, ?)');
    const catsData = [
      ['Arquitectura', 'arquitectura', 'Teoría espacial, patrimonio urbano y diseño constructivo.'],
      ['Botánica y Arte', 'botanica-arte', 'Ilustración científica, historia natural y cuadernos de campo.'],
      ['Ensayo', 'ensayo', 'Crítica cultural, urbanismo contemporáneo y pensamiento crítico.'],
      ['Ficción', 'ficcion', 'Narrativa contemporánea, novelas literarias y relatos breves.'],
      ['Tecnología', 'tecnologia', 'Ciencia de datos, ética algorítmica e ingeniería de software.'],
    ];
    for (const row of catsData) insertCat.run(...row);

    const insertLibro = db.prepare(`
      INSERT INTO libros (
        isbn, titulo, sinopsis, editorial, anio_publicacion, precio, stock,
        portada_url, color_cubierta, etiquetas_ia, audiencia_objetivo, autor_id, categoria_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const librosData: Array<[string, string, string, string, number, number, number, string | null, string, string, string, number, number]> = [
      [
        '9788437604947',
        'Arquitectura de la Memoria',
        'Un recorrido por fachadas, bibliotecas y espacios cívicos que resguardan la identidad colectiva frente al paso del tiempo.',
        'Ediciones del Sur',
        2024,
        34500,
        14,
        '/src/assets/images/cover_arquitectura_memoria_1796330729022.jpg',
        '#1B4332',
        'arquitectura, patrimonio, memoria urbana, espacio público, historia',
        'Estudiantes de arquitectura, historiadores y lectores de ensayo urbano',
        1,
        1,
      ],
      [
        '9789562829106',
        'Botánica del Territorio Austral',
        'Cuaderno ilustrado con láminas de tinta sobre especies nativas, bosques húmedos y saberes etnobotánicos del extremo sur.',
        'Prensa Austral',
        2023,
        42000,
        9,
        '/src/assets/images/cover_botanica_austral_1796330729183.jpg',
        '#1E3A5F',
        'botánica, flora austral, ilustración científica, ecología, naturaleza',
        'Naturalistas, ilustradores y amantes de ediciones ilustradas',
        2,
        2,
      ],
      [
        '9788425231049',
        'Construcciones y Algoritmos',
        'Ensayos sobre cómo los modelos computacionales redibujan el transporte, la vivienda y la vida cotidiana en las metrópolis.',
        'Editorial Técnica Norte',
        2025,
        29900,
        18,
        '/src/assets/images/cover_algoritmos_ciudad_1796330729297.jpg',
        '#8A5A19',
        'urbanismo, algoritmos, diseño bauhaus, ciudad inteligente, ensayo',
        'Diseñadores urbanos, ingenieros y lectores de crítica tecnológica',
        3,
        3,
      ],
      [
        '9789974881124',
        'El Perímetro Silencioso',
        'Novela sobre un cartógrafo encargado de trazar la última isla sin nombre en un archipiélago invernal del Atlántico Sur.',
        'Folio Abierto',
        2024,
        24000,
        11,
        '/src/assets/images/cover_cartografia_silencio_1796330729524.jpg',
        '#334E68',
        'novela literaria, cartografía, soledad, viaje marítimo, ficción contemporánea',
        'Lectores de narrativa pausada y ficción literaria',
        4,
        4,
      ],
      [
        '9788491048321',
        'Estructura, Signos y Ética de Datos',
        'Monografía universitaria sobre transparencia en modelos de lenguaje, sesgos estadísticos y diseño responsable de bases de datos.',
        'Prensa Académica Iberoamericana',
        2025,
        38000,
        16,
        '/src/assets/images/cover_etica_datos_1796330729826.jpg',
        '#5B1E2E',
        'ética de datos, inteligencia artificial, semiótica, bases de datos, tesis',
        'Tesistas de informática, investigadores y profesionales de datos',
        5,
        5,
      ],
      [
        '9789876129947',
        'Sistemas Relacionales para Humanistas',
        'Guía práctica que conecta el modelado entidad-relación y SQL normalizado con proyectos reales de archivos culturales y librerías.',
        'Cuadernos de Cátedra',
        2024,
        27500,
        22,
        '/src/assets/images/cover_sistemas_relacionales_1796928989375.jpg',
        '#233D4D',
        'bases de datos, SQL, modelado entidad relación, normalización, librerías',
        'Estudiantes de sistemas, bibliotecarios digitales y desarrolladores',
        5,
        5,
      ],
      [
        '9789588912448',
        'Economía del Libro Independiente',
        'Análisis sobre rotación de inventario, curaduría editorial y supervivencia financiera de las librerías de barrio en la era digital.',
        'Taller Tipográfico',
        2023,
        26000,
        4,
        '/src/assets/images/cover_economia_libro_1796928989543.jpg',
        '#3D405B',
        'librerías, edición independiente, gestión de stock, economía cultural',
        'Libreros, editores y gestores culturales',
        6,
        3,
      ],
      [
        '9789877123012',
        'Luz en la Biblioteca Central',
        'Crónica novelada que entrelaza las historias de cuatro lectores nocturnos conectados por anotaciones al margen en libros prestados.',
        'Folio Abierto',
        2022,
        21500,
        15,
        '/src/assets/images/cover_luz_biblioteca_1796928989428.jpg',
        '#2F4858',
        'bibliotecas, libros dentro de libros, misterio literario, ficción',
        'Lectores apasionados por historias sobre libros y bibliotecas',
        4,
        4,
      ],
      [
        '9788433978102',
        'Geometría de los Patios',
        'Estudio fotográfico y planimétrico sobre el patio interior como regulador térmico y social en la vivienda iberoamericana.',
        'Ediciones del Sur',
        2024,
        36000,
        3,
        '/src/assets/images/cover_geometria_patios_1796928990396.jpg',
        '#284B3E',
        'patios, arquitectura bioclimática, vivienda, geometría espacial',
        'Arquitectos, urbanistas y entusiastas del diseño residencial',
        1,
        1,
      ],
      [
        '9789563145892',
        'Herbarios de Tinta y Papel',
        'Historia comparada entre la clasificación botánica del siglo XIX y las taxonomías digitales contemporáneas.',
        'Prensa Austral',
        2025,
        31000,
        0,
        '/src/assets/images/cover_herbarios_tinta.svg',
        '#4A4E69',
        'herbario, taxonomía, historia natural, archivo botánico',
        'Curadores, diseñadores editoriales y lectores de historia de la ciencia',
        2,
        2,
      ],
    ];

    for (const row of librosData) insertLibro.run(...row);

    const insertCliente = db.prepare('INSERT INTO clientes (nombre_completo, email, telefono, preferencias_lectura) VALUES (?, ?, ?, ?)');
    const clientesData = [
      ['Sofía Navarro', 'sofia.navarro@ejemplo.edu', '+54 11 4820-1190', 'Arquitectura urbana, ensayos sobre tecnología y diseño'],
      ['Martín Quiroga', 'martin.quiroga@ejemplo.edu', '+54 11 5510-2381', 'Ficción literaria contemporánea y crónicas de viajes'],
      ['Lucía Benítez', 'lucia.benitez@ejemplo.edu', '+54 11 6093-8842', 'Bases de datos, inteligencia artificial aplicada y ética digital'],
      ['Andrés Salgado', 'andres.salgado@ejemplo.edu', '+54 11 4931-7710', 'Botánica ilustrada, historia natural y edición artesanal'],
    ];
    for (const row of clientesData) insertCliente.run(...row);

    const resConsulta = db.prepare(`
      INSERT INTO consultas_ia (cliente_id, prompt_usuario, modelo_ia, intencion_detectada, respuesta_resumen, latencia_ms)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      3,
      'Necesito bibliografía clara para defender una tesis sobre bases de datos e inteligencia artificial ética.',
      'gemini-4-hydrogen',
      'Búsqueda académica: arquitectura de datos y ética en IA',
      'Se priorizaron títulos técnicos sobre modelado relacional aplicado y gobernanza algorítmica disponibles en stock.',
      640
    );

    const consultaId = Number(resConsulta.lastInsertRowid);
    db.prepare(`
      INSERT INTO recomendaciones_ia (consulta_id, libro_id, puntaje_relevancia, justificacion, aceptada_en_carrito)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      consultaId,
      5,
      97,
      'Aborda directamente la transparencia en modelos de lenguaje y el diseño responsable de bases de datos para proyectos de tesis.',
      1
    );
    db.prepare(`
      INSERT INTO recomendaciones_ia (consulta_id, libro_id, puntaje_relevancia, justificacion, aceptada_en_carrito)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      consultaId,
      6,
      93,
      'Conecta la normalización SQL y el diagrama entidad-relación directamente con casos de uso de librerías.',
      0
    );

    const v1 = db.prepare(`
      INSERT INTO ventas (cliente_id, total, metodo_pago, estado, consulta_ia_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(3, 38000, 'Tarjeta', 'Confirmada', consultaId);
    db.prepare('INSERT INTO detalle_ventas (venta_id, libro_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)').run(
      Number(v1.lastInsertRowid),
      5,
      1,
      38000
    );

    const v2 = db.prepare(`
      INSERT INTO ventas (cliente_id, total, metodo_pago, estado, consulta_ia_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(1, 64400, 'Transferencia', 'Entregada', null);
    db.prepare('INSERT INTO detalle_ventas (venta_id, libro_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)').run(
      Number(v2.lastInsertRowid),
      1,
      1,
      34500
    );
    db.prepare('INSERT INTO detalle_ventas (venta_id, libro_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)').run(
      Number(v2.lastInsertRowid),
      3,
      1,
      29900
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAllBooks(includeInactive = false): Libro[] {
  const whereClause = includeInactive ? '' : 'WHERE l.activo = 1';
  const rows = db.prepare(`
    SELECT
      l.id, l.isbn, l.titulo, l.sinopsis, l.editorial, l.anio_publicacion,
      l.precio, l.stock, l.stock_minimo, l.activo, l.portada_url, l.color_cubierta, l.etiquetas_ia,
      l.audiencia_objetivo, l.autor_id, l.categoria_id, l.creado_en,
      a.nombre AS autor_nombre, a.nacionalidad AS autor_nacionalidad,
      c.nombre AS categoria_nombre, c.slug AS categoria_slug
    FROM libros l
    INNER JOIN autores a ON l.autor_id = a.id
    INNER JOIN categorias c ON l.categoria_id = c.id
    ${whereClause}
    ORDER BY
      l.activo DESC,
      CASE WHEN l.portada_url IS NOT NULL THEN 0 ELSE 1 END ASC,
      CASE c.slug
        WHEN 'utiles-escolares' THEN 0
        WHEN 'juguetes' THEN 1
        WHEN 'libros' THEN 2
        WHEN 'arte-dibujo' THEN 3
        ELSE 4
      END ASC,
      l.id ASC
  `).all();
  return rows as unknown as Libro[];
}

export function getMetadata(includeClients = false): {
  autores: Autor[];
  categorias: Categoria[];
  clientes: Cliente[];
  counts: TableRowCounts;
} {
  const autores = db.prepare('SELECT id, nombre, nacionalidad, biografia FROM autores ORDER BY nombre ASC').all() as unknown as Autor[];
  const categorias = db.prepare('SELECT id, nombre, slug, descripcion FROM categorias ORDER BY nombre ASC').all() as unknown as Categoria[];
  const clientes = includeClients
    ? (db.prepare('SELECT id, nombre_completo, email, telefono, preferencias_lectura, registrado_en FROM clientes ORDER BY id ASC').all() as unknown as Cliente[])
    : [];

  const count = (table: string): number => {
    const r = db.prepare(`SELECT COUNT(*) as n FROM ${table}`).get() as { n: number };
    return r.n;
  };

  return {
    autores,
    categorias,
    clientes,
    counts: {
      autores: count('autores'),
      categorias: count('categorias'),
      libros: count('libros'),
      clientes: count('clientes'),
      usuarios: count('usuarios'),
      sesiones: count('sesiones'),
      configuracion_acceso: count('configuracion_acceso'),
      ventas: count('ventas'),
      detalle_ventas: count('detalle_ventas'),
      movimientos_stock: count('movimientos_stock'),
      pedidos_clientes: count('pedidos_clientes'),
      consultas_ia: count('consultas_ia'),
      recomendaciones_ia: count('recomendaciones_ia'),
    },
  };
}

export function getSalesWithDetails(emailFilter?: string): Venta[] {
  const cleanEmail = emailFilter?.trim().toLowerCase();
  const ventasRows = (cleanEmail
    ? db.prepare(`
        SELECT
          v.id, v.cliente_id, c.nombre_completo AS cliente_nombre, c.email AS cliente_email,
          v.fecha_venta, v.total, v.metodo_pago, v.estado, v.consulta_ia_id
        FROM ventas v
        INNER JOIN clientes c ON v.cliente_id = c.id
        WHERE LOWER(c.email) = ?
        ORDER BY v.id DESC
        LIMIT 50
      `).all(cleanEmail)
    : db.prepare(`
        SELECT
          v.id, v.cliente_id, c.nombre_completo AS cliente_nombre, c.email AS cliente_email,
          v.fecha_venta, v.total, v.metodo_pago, v.estado, v.consulta_ia_id
        FROM ventas v
        INNER JOIN clientes c ON v.cliente_id = c.id
        ORDER BY v.id DESC
        LIMIT 50
      `).all()) as unknown as Array<Omit<Venta, 'items'>>;

  const detailStmt = db.prepare(`
    SELECT
      dv.id, dv.venta_id, dv.libro_id, l.titulo AS libro_titulo,
      dv.cantidad, dv.precio_unitario
    FROM detalle_ventas dv
    INNER JOIN libros l ON dv.libro_id = l.id
    WHERE dv.venta_id = ?
  `);

  return ventasRows.map((v) => ({
    ...v,
    items: detailStmt.all(v.id) as unknown as DetalleVenta[],
  }));
}

export function getStockMovements(): MovimientoStock[] {
  return db.prepare(`
    SELECT
      m.id, m.libro_id, l.titulo AS libro_titulo, l.isbn AS libro_isbn,
      m.tipo, m.cantidad, m.stock_anterior, m.stock_nuevo, m.motivo, m.creado_en
    FROM movimientos_stock m
    INNER JOIN libros l ON m.libro_id = l.id
    ORDER BY m.id DESC
    LIMIT 40
  `).all() as unknown as MovimientoStock[];
}

export function getCustomerOrders(emailFilter?: string): PedidoCliente[] {
  const cleanEmail = emailFilter?.trim().toLowerCase();
  if (cleanEmail) {
    return db.prepare(`
      SELECT
        p.id, p.cliente_id, c.nombre_completo AS cliente_nombre, c.email AS cliente_email,
        p.libro_id, p.titulo_solicitado, p.autor_solicitado, p.cantidad, p.notas, p.estado, p.creado_en
      FROM pedidos_clientes p
      INNER JOIN clientes c ON p.cliente_id = c.id
      WHERE LOWER(c.email) = ?
      ORDER BY p.id DESC
      LIMIT 40
    `).all(cleanEmail) as unknown as PedidoCliente[];
  }

  return db.prepare(`
    SELECT
      p.id, p.cliente_id, c.nombre_completo AS cliente_nombre, c.email AS cliente_email,
      p.libro_id, p.titulo_solicitado, p.autor_solicitado, p.cantidad, p.notas, p.estado, p.creado_en
    FROM pedidos_clientes p
    INNER JOIN clientes c ON p.cliente_id = c.id
    ORDER BY p.id DESC
    LIMIT 40
  `).all() as unknown as PedidoCliente[];
}

export function getAiConsultationHistory(clienteId?: number): ConsultaIA[] {
  const baseSelect = `
    SELECT
      q.id, q.cliente_id, c.nombre_completo AS cliente_nombre, c.email AS cliente_email,
      q.prompt_usuario, q.modelo_ia, q.intencion_detectada,
      q.respuesta_resumen, q.latencia_ms, q.creado_en
    FROM consultas_ia q
    LEFT JOIN clientes c ON q.cliente_id = c.id
  `;
  const rows = (
    typeof clienteId === 'number'
      ? db.prepare(`${baseSelect} WHERE q.cliente_id = ? ORDER BY q.id DESC LIMIT 100`).all(clienteId)
      : db.prepare(`${baseSelect} ORDER BY q.id DESC LIMIT 100`).all()
  ) as unknown as Array<Omit<ConsultaIA, 'recomendaciones'>>;

  const recStmt = db.prepare(`
    SELECT
      r.id, r.libro_id, r.puntaje_relevancia, r.justificacion, r.aceptada_en_carrito,
      l.titulo, l.precio, l.stock, l.stock_minimo, l.activo, l.portada_url, l.color_cubierta,
      a.nombre AS autor_nombre, cat.nombre AS categoria_nombre, cat.slug AS categoria_slug,
      l.isbn, l.sinopsis, l.editorial, l.anio_publicacion, l.etiquetas_ia, l.audiencia_objetivo,
      l.autor_id, l.categoria_id, l.creado_en
    FROM recomendaciones_ia r
    INNER JOIN libros l ON r.libro_id = l.id
    INNER JOIN autores a ON l.autor_id = a.id
    INNER JOIN categorias cat ON l.categoria_id = cat.id
    WHERE r.consulta_id = ?
    ORDER BY r.puntaje_relevancia DESC
  `);

  return rows.map((q) => {
    const recs = recStmt.all(q.id) as unknown as Array<Record<string, unknown>>;
    const recomendaciones: RecomendacionIAItem[] = recs.map((r) => ({
      id: Number(r.id),
      libro_id: Number(r.libro_id),
      puntaje_relevancia: Number(r.puntaje_relevancia),
      justificacion: String(r.justificacion),
      aceptada_en_carrito: Number(r.aceptada_en_carrito),
      libro: {
        id: Number(r.libro_id),
        isbn: String(r.isbn),
        titulo: String(r.titulo),
        sinopsis: String(r.sinopsis),
        editorial: String(r.editorial),
        anio_publicacion: Number(r.anio_publicacion),
        precio: Number(r.precio),
        stock: Number(r.stock),
        stock_minimo: Number(r.stock_minimo ?? 5),
        activo: Number(r.activo ?? 1),
        portada_url: r.portada_url ? String(r.portada_url) : null,
        color_cubierta: String(r.color_cubierta),
        etiquetas_ia: String(r.etiquetas_ia),
        audiencia_objetivo: String(r.audiencia_objetivo),
        autor_id: Number(r.autor_id),
        autor_nombre: String(r.autor_nombre),
        categoria_id: Number(r.categoria_id),
        categoria_nombre: String(r.categoria_nombre),
        categoria_slug: String(r.categoria_slug),
        creado_en: String(r.creado_en),
      },
    }));

    return {
      ...q,
      recomendaciones,
    };
  });
}
