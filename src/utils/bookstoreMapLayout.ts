import type { Libro } from '../types/bookstore';

export type StoreZoneId =
  | 'libros'
  | 'utiles-escolares'
  | 'juguetes'
  | 'arte-dibujo'
  | 'mochilas'
  | 'musica-audio'
  | 'caja-retiro';

export type MapCameraPresetId = 'overview' | 'top' | StoreZoneId;

export interface StoreZoneDefinition {
  id: StoreZoneId;
  categorySlug: string | null;
  aisleCode: string;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  center: [number, number, number];
  footprint: [number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface MapCameraPreset {
  id: MapCameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ArticleMapLocation {
  zone: StoreZoneDefinition;
  pinPosition: [number, number, number];
  bayLabel: string;
}

export const STORE_ZONES: StoreZoneDefinition[] = [
  {
    id: 'libros',
    categorySlug: 'libros',
    aisleCode: 'Pasillo A',
    label: 'Libros y Lectura',
    shortLabel: 'Libros',
    description: 'Estanterías de ficción, ensayo, literatura infantil y mesa de lectura.',
    accentHex: '#1B4332',
    center: [-5.1, 0, -1.65],
    footprint: [4.0, 5.4],
    cameraPosition: [-0.8, 5.2, 3.8],
    cameraTarget: [-4.9, 1.0, -1.6],
  },
  {
    id: 'utiles-escolares',
    categorySlug: 'utiles-escolares',
    aisleCode: 'Pasillo B',
    label: 'Útiles Escolares',
    shortLabel: 'Útiles',
    description: 'Góndola central con cuadernos, carpetas, geometría y escritura.',
    accentHex: '#2563EB',
    center: [-1.4, 0, 0.4],
    footprint: [2.6, 4.4],
    cameraPosition: [-1.2, 4.8, 5.8],
    cameraTarget: [-1.4, 0.9, 0.4],
  },
  {
    id: 'juguetes',
    categorySlug: 'juguetes',
    aisleCode: 'Pasillo C',
    label: 'Juguetes Didácticos',
    shortLabel: 'Juguetes',
    description: 'Isla lúdica con bloques de madera, rompecabezas y juegos de ingenio.',
    accentHex: '#D97706',
    center: [2.0, 0, -0.3],
    footprint: [3.0, 3.8],
    cameraPosition: [3.8, 4.8, 5.0],
    cameraTarget: [2.0, 0.85, -0.3],
  },
  {
    id: 'arte-dibujo',
    categorySlug: 'arte-dibujo',
    aisleCode: 'Pasillo D',
    label: 'Arte y Dibujo',
    shortLabel: 'Arte',
    description: 'Sector creativo con blocks A3, lápices acuarelables, óleos y atriles.',
    accentHex: '#9D174D',
    center: [5.5, 0, -1.5],
    footprint: [2.8, 5.0],
    cameraPosition: [1.4, 5.0, 3.2],
    cameraTarget: [5.4, 1.1, -1.5],
  },
  {
    id: 'mochilas',
    categorySlug: 'mochilas',
    aisleCode: 'Pasillo E',
    label: 'Mochilas y Organización',
    shortLabel: 'Mochilas',
    description: 'Muro posterior con mochilas escolares, cartucheras y organizadores.',
    accentHex: '#0F766E',
    center: [0.4, 0, -4.1],
    footprint: [5.6, 2.2],
    cameraPosition: [0.5, 4.9, 1.6],
    cameraTarget: [0.4, 1.15, -4.0],
  },
  {
    id: 'musica-audio',
    categorySlug: 'musica-audio',
    aisleCode: 'Pasillo F',
    label: 'Música y Audio',
    shortLabel: 'Música',
    description: 'Sala acústica con vinilos, discos CD, parlantes de madera, bandejas y auriculares.',
    accentHex: '#B45309',
    center: [-5.0, 0, 3.2],
    footprint: [3.6, 2.8],
    cameraPosition: [-2.2, 4.3, 7.6],
    cameraTarget: [-5.0, 0.9, 3.1],
  },
  {
    id: 'caja-retiro',
    categorySlug: 'caja-retiro',
    aisleCode: 'Mostrador',
    label: 'Caja y Retiro QR',
    shortLabel: 'Caja / QR',
    description: 'Mostrador principal para pagos, asesoramiento y retiro de pedidos con QR.',
    accentHex: '#57534E',
    center: [4.6, 0, 3.2],
    footprint: [3.6, 2.6],
    cameraPosition: [2.2, 4.2, 7.6],
    cameraTarget: [4.5, 0.9, 3.1],
  },
];

export const MAP_CAMERA_PRESETS: MapCameraPreset[] = [
  {
    id: 'overview',
    label: 'Vista general',
    position: [0.2, 11.4, 12.2],
    target: [0, 0.6, -0.3],
  },
  {
    id: 'top',
    label: 'Planta superior',
    position: [0, 16.5, 2.4],
    target: [0, 0, -0.4],
  },
  ...STORE_ZONES.map((zone) => ({
    id: zone.id,
    label: zone.shortLabel,
    position: zone.cameraPosition,
    target: zone.cameraTarget,
  })),
];

export function resolveZoneForCategorySlug(slug: string | null | undefined): StoreZoneDefinition {
  const clean = (slug ?? '').trim().toLowerCase();
  const exact = STORE_ZONES.find((z) => z.categorySlug === clean);
  if (exact) return exact;

  if (clean.includes('libr') || clean.includes('novela') || clean.includes('ensayo')) {
    return STORE_ZONES[0];
  }
  if (clean.includes('util') || clean.includes('escola') || clean.includes('cuadern')) {
    return STORE_ZONES[1];
  }
  if (clean.includes('juguet') || clean.includes('didac') || clean.includes('juego')) {
    return STORE_ZONES[2];
  }
  if (clean.includes('art') || clean.includes('dibuj') || clean.includes('pint')) {
    return STORE_ZONES[3];
  }
  if (clean.includes('mochil') || clean.includes('organ')) {
    return STORE_ZONES[4];
  }
  if (
    clean.includes('music') ||
    clean.includes('músic') ||
    clean.includes('audio') ||
    clean.includes('vinil') ||
    clean.includes('parlant')
  ) {
    return STORE_ZONES[5];
  }
  return STORE_ZONES[1];
}

export function getZoneById(zoneId: StoreZoneId): StoreZoneDefinition {
  return STORE_ZONES.find((z) => z.id === zoneId) ?? STORE_ZONES[0];
}

export function getCameraPreset(presetId: MapCameraPresetId): MapCameraPreset {
  return MAP_CAMERA_PRESETS.find((p) => p.id === presetId) ?? MAP_CAMERA_PRESETS[0];
}

export function getArticleMapLocation(book: Libro, zoneBooks?: Libro[]): ArticleMapLocation {
  const zone = resolveZoneForCategorySlug(book.categoria_slug);
  const siblings =
    zoneBooks && zoneBooks.length > 0
      ? zoneBooks
      : [book];
  const index = Math.max(0, siblings.findIndex((b) => b.id === book.id));
  const total = Math.max(1, siblings.length);
  const ratio = total === 1 ? 0.5 : index / (total - 1);

  const [cx, , cz] = zone.center;
  const [fw, fd] = zone.footprint;

  let offsetX = 0;
  let offsetZ = 0;

  if (zone.id === 'libros') {
    offsetX = index % 2 === 0 ? -0.95 : 0.95;
    offsetZ = (ratio - 0.5) * (fd * 0.62);
  } else if (zone.id === 'mochilas') {
    offsetX = (ratio - 0.5) * (fw * 0.68);
    offsetZ = 0.15;
  } else if (zone.id === 'arte-dibujo') {
    offsetX = 0.1;
    offsetZ = (ratio - 0.5) * (fd * 0.6);
  } else {
    offsetX = ((index % 2 === 0 ? -1 : 1) * fw) * 0.16;
    offsetZ = (ratio - 0.5) * (fd * 0.34);
  }

  const bayNumber = (index % 4) + 1;
  return {
    zone,
    pinPosition: [
      Math.round((cx + offsetX) * 100) / 100,
      1.85,
      Math.round((cz + offsetZ) * 100) / 100,
    ],
    bayLabel: `${zone.aisleCode} · Módulo ${bayNumber}`,
  };
}

export function summarizeZonesWithCatalog(
  allActiveBooks: Libro[],
  filteredBooks: Libro[]
): Array<{
  zone: StoreZoneDefinition;
  totalCount: number;
  inStockCount: number;
  matchingCount: number;
}> {
  return STORE_ZONES.map((zone) => {
    if (zone.id === 'caja-retiro') {
      return {
        zone,
        totalCount: 0,
        inStockCount: 0,
        matchingCount: 0,
      };
    }

    const zoneBooks = allActiveBooks.filter(
      (b) => resolveZoneForCategorySlug(b.categoria_slug).id === zone.id
    );
    const matching = filteredBooks.filter(
      (b) => resolveZoneForCategorySlug(b.categoria_slug).id === zone.id
    );

    return {
      zone,
      totalCount: zoneBooks.length,
      inStockCount: zoneBooks.filter((b) => b.stock > 0).length,
      matchingCount: matching.length,
    };
  });
}
