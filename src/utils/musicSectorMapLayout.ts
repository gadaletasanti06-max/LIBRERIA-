import type { Libro } from '../types/bookstore';

export type MusicStationId =
  | 'vinilos-discos'
  | 'parlantes-audio'
  | 'bandejas-escucha'
  | 'auriculares-accesorios';

export type MusicCameraPresetId = 'overview' | 'top' | MusicStationId;

export interface MusicStationDefinition {
  id: MusicStationId;
  zoneCode: string;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
  center: [number, number, number];
  footprint: [number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface MusicCameraPreset {
  id: MusicCameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface MusicArticleLocation {
  station: MusicStationDefinition;
  pinPosition: [number, number, number];
  bayLabel: string;
}

export const MUSIC_STATIONS: MusicStationDefinition[] = [
  {
    id: 'vinilos-discos',
    zoneCode: 'Zona M1',
    label: 'Vinilos y Discos',
    shortLabel: 'Vinilos y CD',
    description: 'Bateas de vinilos LP 180g, ediciones coleccionistas y racks de discos CD.',
    accentHex: '#1B4332',
    center: [-3.9, 0, -0.6],
    footprint: [3.2, 4.6],
    cameraPosition: [-0.2, 4.4, 3.6],
    cameraTarget: [-3.8, 0.9, -0.6],
  },
  {
    id: 'parlantes-audio',
    zoneCode: 'Zona M2',
    label: 'Parlantes y Audio Hi-Fi',
    shortLabel: 'Parlantes',
    description: 'Podio acústico con parlantes de madera nogal, monitores Bluetooth y portátiles.',
    accentHex: '#B45309',
    center: [-0.1, 0, -2.5],
    footprint: [4.0, 2.4],
    cameraPosition: [0.2, 4.1, 2.4],
    cameraTarget: [-0.1, 1.0, -2.5],
  },
  {
    id: 'bandejas-escucha',
    zoneCode: 'Zona M3',
    label: 'Bandejas y Estación de Escucha',
    shortLabel: 'Bandejas',
    description: 'Barra de prueba con tocadiscos con brazo en S, preamplificadores y banquetas.',
    accentHex: '#0F766E',
    center: [0.3, 0, 1.4],
    footprint: [3.4, 2.6],
    cameraPosition: [-2.4, 3.3, 3.1],
    cameraTarget: [0.3, 0.9, 1.35],
  },
  {
    id: 'auriculares-accesorios',
    zoneCode: 'Zona M4',
    label: 'Auriculares y Accesorios',
    shortLabel: 'Auriculares',
    description: 'Exhibidor de auriculares over-ear de estudio, cables trenzados y púas de repuesto.',
    accentHex: '#1D4ED8',
    center: [3.9, 0, -0.5],
    footprint: [2.8, 4.4],
    cameraPosition: [0.4, 4.2, 3.4],
    cameraTarget: [3.8, 1.0, -0.5],
  },
];

export const MUSIC_CAMERA_PRESETS: MusicCameraPreset[] = [
  {
    id: 'overview',
    label: 'Vista general',
    position: [0.2, 8.8, 9.8],
    target: [0, 0.7, -0.4],
  },
  {
    id: 'top',
    label: 'Planta superior',
    position: [0, 12.6, 1.8],
    target: [0, 0, -0.4],
  },
  ...MUSIC_STATIONS.map((s) => ({
    id: s.id,
    label: s.shortLabel,
    position: s.cameraPosition,
    target: s.cameraTarget,
  })),
];

export function getMusicStationById(stationId: MusicStationId): MusicStationDefinition {
  return MUSIC_STATIONS.find((s) => s.id === stationId) ?? MUSIC_STATIONS[0];
}

export function getMusicCameraPreset(presetId: MusicCameraPresetId): MusicCameraPreset {
  return MUSIC_CAMERA_PRESETS.find((p) => p.id === presetId) ?? MUSIC_CAMERA_PRESETS[0];
}

export function isMusicAudioBook(book: Pick<Libro, 'categoria_slug' | 'titulo' | 'etiquetas_ia'>): boolean {
  const slug = (book.categoria_slug ?? '').trim().toLowerCase();
  if (
    slug === 'musica-audio' ||
    slug.includes('music') ||
    slug.includes('músic') ||
    slug.includes('audio')
  ) {
    return true;
  }
  return false;
}

export function classifyMusicProductStation(
  book: Pick<Libro, 'titulo' | 'sinopsis' | 'etiquetas_ia'>
): MusicStationId {
  const text = `${book.titulo} ${book.sinopsis} ${book.etiquetas_ia}`.toLowerCase();
  if (text.includes('parlante') || text.includes('speaker') || text.includes('woofer') || text.includes('bluetooth')) {
    return 'parlantes-audio';
  }
  if (text.includes('tocadiscos') || text.includes('bandeja') || text.includes('giradiscos') || text.includes('preamp')) {
    return 'bandejas-escucha';
  }
  if (text.includes('auricular') || text.includes('headphone') || text.includes('monitor') || text.includes('cable')) {
    return 'auriculares-accesorios';
  }
  return 'vinilos-discos';
}

export function getMusicArticleLocation(
  book: Libro,
  allMusicBooks: Libro[]
): MusicArticleLocation {
  const stationId = classifyMusicProductStation(book);
  const station = getMusicStationById(stationId);
  const siblings = allMusicBooks.filter((b) => classifyMusicProductStation(b) === stationId);
  const list = siblings.length > 0 ? siblings : [book];
  const index = Math.max(0, list.findIndex((b) => b.id === book.id));
  const total = Math.max(1, list.length);
  const ratio = total === 1 ? 0.5 : index / (total - 1);

  const [cx, , cz] = station.center;
  const [fw, fd] = station.footprint;

  let offsetX = 0;
  let offsetZ = 0;
  if (stationId === 'parlantes-audio') {
    offsetX = (ratio - 0.5) * (fw * 0.55);
    offsetZ = 0.05;
  } else if (stationId === 'bandejas-escucha') {
    offsetX = (ratio - 0.5) * (fw * 0.42);
    offsetZ = -0.1;
  } else {
    offsetX = ((index % 2 === 0 ? -1 : 1) * fw) * 0.14;
    offsetZ = (ratio - 0.5) * (fd * 0.42);
  }

  const bayNumber = (index % 3) + 1;
  return {
    station,
    pinPosition: [
      Math.round((cx + offsetX) * 100) / 100,
      1.75,
      Math.round((cz + offsetZ) * 100) / 100,
    ],
    bayLabel: `${station.zoneCode} · Módulo ${bayNumber}`,
  };
}

export function summarizeMusicStations(
  allMusicBooks: Libro[],
  filteredBooks: Libro[]
): Array<{
  station: MusicStationDefinition;
  books: Libro[];
  inStockCount: number;
  matchingCount: number;
}> {
  return MUSIC_STATIONS.map((station) => {
    const stationBooks = allMusicBooks.filter(
      (b) => classifyMusicProductStation(b) === station.id
    );
    const matching = filteredBooks.filter(
      (b) => isMusicAudioBook(b) && classifyMusicProductStation(b) === station.id
    );
    return {
      station,
      books: stationBooks,
      inStockCount: stationBooks.filter((b) => b.stock > 0).length,
      matchingCount: matching.length,
    };
  });
}
