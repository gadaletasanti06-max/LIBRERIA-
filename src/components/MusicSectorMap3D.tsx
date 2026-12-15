import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Disc3, Eye, MapPin, RotateCcw, X } from 'lucide-react';
import type { Libro } from '../types/bookstore';
import { buildMusicSector3dScene, type MusicSectorSceneBundle } from '../utils/musicSector3dScene';
import {
  classifyMusicProductStation,
  getMusicArticleLocation,
  getMusicCameraPreset,
  getMusicStationById,
  isMusicAudioBook,
  MUSIC_CAMERA_PRESETS,
  summarizeMusicStations,
  type MusicCameraPresetId,
  type MusicStationId,
} from '../utils/musicSectorMapLayout';

interface MusicSectorMap3DProps {
  allActiveBooks: Libro[];
  filteredBooks: Libro[];
  selectedCategorySlug: string;
  locatedBook: Libro | null;
  searchQuery: string;
  onFilterMusicCatalog: () => void;
  onResetCategoryFilter: () => void;
  onInspectBook: (book: Libro) => void;
  onLocateBook: (book: Libro) => void;
  onClearLocatedBook: () => void;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) {
      return { supported: false, isSoftwareGl: true };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export function MusicSectorMap3D({
  allActiveBooks,
  filteredBooks,
  selectedCategorySlug,
  locatedBook,
  searchQuery,
  onFilterMusicCatalog,
  onResetCategoryFilter,
  onInspectBook,
  onLocateBook,
  onClearLocatedBook,
}: MusicSectorMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<MusicCameraPresetId>('overview');
  const [selectedStationId, setSelectedStationId] = useState<MusicStationId | null>(null);
  const [hoveredStationId, setHoveredStationId] = useState<MusicStationId | null>(null);

  const sceneBundleRef = useRef<MusicSectorSceneBundle | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const flyToCameraRef = useRef<(pos: [number, number, number], target: [number, number, number]) => void>(() => {});

  const musicBooks = useMemo(
    () => allActiveBooks.filter((b) => isMusicAudioBook(b)),
    [allActiveBooks]
  );

  const stationSummaries = useMemo(
    () => summarizeMusicStations(musicBooks, filteredBooks),
    [musicBooks, filteredBooks]
  );

  const matchingStationIds = useMemo(() => {
    const set = new Set<MusicStationId>();
    if (searchQuery.trim().length > 0 || selectedCategorySlug === 'musica-audio') {
      for (const b of filteredBooks) {
        if (isMusicAudioBook(b)) {
          set.add(classifyMusicProductStation(b));
        }
      }
    }
    return set;
  }, [filteredBooks, searchQuery, selectedCategorySlug]);

  const locatedLocation = useMemo(() => {
    if (!locatedBook || !isMusicAudioBook(locatedBook)) return null;
    return getMusicArticleLocation(locatedBook, musicBooks);
  }, [locatedBook, musicBooks]);

  const activeStationId: MusicStationId | null = useMemo(() => {
    if (locatedLocation) return locatedLocation.station.id;
    if (selectedStationId) return selectedStationId;
    return null;
  }, [locatedLocation, selectedStationId]);

  const activeStationSummary = useMemo(() => {
    if (!activeStationId) return null;
    return stationSummaries.find((s) => s.station.id === activeStationId) ?? null;
  }, [stationSummaries, activeStationId]);

  const clearLocatedRef = useRef(onClearLocatedBook);
  clearLocatedRef.current = onClearLocatedBook;

  const callbacksRef = useRef({
    onStationPicked: (stationId: MusicStationId) => {
      clearLocatedRef.current();
      setSelectedStationId(stationId);
      setActivePreset(stationId);
      const station = getMusicStationById(stationId);
      flyToCameraRef.current(station.cameraPosition, station.cameraTarget);
    },
    onHoverChanged: (stationId: MusicStationId | null) => {
      setHoveredStationId(stationId);
    },
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) {
      setWebglError('Tu navegador no tiene soporte WebGL2 activo para mostrar el mapa 3D del sector musical.');
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('No pudimos inicializar el visor 3D del sector musical en este dispositivo.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const bundle = buildMusicSector3dScene({ isSoftwareGl, maxAnisotropy });
    bundle.scene.environment = envTexture;
    bundle.applyTheme(document.documentElement.classList.contains('dark'));
    sceneBundleRef.current = bundle;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    const overview = getMusicCameraPreset('overview');
    camera.position.set(...overview.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...overview.target);
    controls.enableDamping = !isSoftwareGl && !prefersReducedMotion;
    controls.dampingFactor = 0.075;
    controls.minDistance = 4.0;
    controls.maxDistance = 19;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    if (!isSoftwareGl) {
      renderer.compile(bundle.scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;
    let lastTimestamp = performance.now();
    let disposed = false;

    const cancelPendingFrame = () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const delta = Math.min((now - lastTimestamp) / 1000, 0.1);
        lastTimestamp = now;

        let needsFollowUp = false;

        if (transitionActive) {
          if (prefersReducedMotion || isSoftwareGl) {
            camera.position.copy(_desiredCamPos);
            controls.target.copy(_desiredTarget);
            transitionActive = false;
          } else {
            const lambda = 7.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, lambda, delta);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, lambda, delta);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, lambda, delta);

            controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, lambda, delta);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, lambda, delta);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, lambda, delta);

            const posDist = camera.position.distanceTo(_desiredCamPos);
            const tgtDist = controls.target.distanceTo(_desiredTarget);
            if (posDist < 0.04 && tgtDist < 0.04) {
              camera.position.copy(_desiredCamPos);
              controls.target.copy(_desiredTarget);
              transitionActive = false;
            } else {
              needsFollowUp = true;
            }
          }
        }

        const dampingMoved = controls.update();
        if (dampingMoved && controls.enableDamping) {
          needsFollowUp = true;
        }

        renderer.render(bundle.scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsFollowUp) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    requestRenderRef.current = requestRender;
    flyToCameraRef.current = (pos, target) => {
      _desiredCamPos.set(pos[0], pos[1], pos[2]);
      _desiredTarget.set(target[0], target[1], target[2]);
      transitionActive = true;
      requestRender();
    };

    const onControlsStart = () => {
      transitionActive = false;
    };
    const onControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(Math.round(entry.contentRect.width), 280);
      const h = Math.max(Math.round(entry.contentRect.height), 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    let lastHoverCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };
    let currentHover: MusicStationId | null = null;

    const updateRayPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;

      updateRayPointer(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(bundle.hitMeshes, false);
      const nextStation = (hits[0]?.object?.userData?.stationId as MusicStationId | undefined) ?? null;
      if (nextStation !== currentHover) {
        currentHover = nextStation;
        renderer.domElement.style.cursor = nextStation ? 'pointer' : 'grab';
        callbacksRef.current.onHoverChanged(nextStation);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;

      updateRayPointer(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(bundle.hitMeshes, false);
      const stationId = hits[0]?.object?.userData?.stationId as MusicStationId | undefined;
      if (stationId) {
        callbacksRef.current.onStationPicked(stationId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      cancelPendingFrame();
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const themeObserver = new MutationObserver(() => {
      const dark = document.documentElement.classList.contains('dark');
      bundle.applyTheme(dark);
      requestRender();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    requestRender();

    return () => {
      disposed = true;
      cancelPendingFrame();
      themeObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      bundle.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneBundleRef.current = null;
    };
  }, []);

  useEffect(() => {
    const bundle = sceneBundleRef.current;
    if (!bundle) return;
    bundle.updateVisualStates({
      activeStationId,
      hoveredStationId,
      matchingStationIds,
      locatorPin: locatedLocation ? locatedLocation.pinPosition : null,
    });
    requestRenderRef.current();
  }, [activeStationId, hoveredStationId, matchingStationIds, locatedLocation]);

  useEffect(() => {
    if (!locatedLocation) return;
    setSelectedStationId(locatedLocation.station.id);
    setActivePreset(locatedLocation.station.id);
    flyToCameraRef.current(
      locatedLocation.station.cameraPosition,
      locatedLocation.station.cameraTarget
    );
  }, [locatedLocation]);

  function handlePresetClick(presetId: MusicCameraPresetId) {
    onClearLocatedBook();
    setActivePreset(presetId);
    if (presetId === 'overview' || presetId === 'top') {
      setSelectedStationId(null);
      const preset = getMusicCameraPreset(presetId);
      flyToCameraRef.current(preset.position, preset.target);
    } else {
      setSelectedStationId(presetId);
      const station = getMusicStationById(presetId);
      flyToCameraRef.current(station.cameraPosition, station.cameraTarget);
    }
  }

  function handleResetView() {
    onClearLocatedBook();
    setSelectedStationId(null);
    setActivePreset('overview');
    const preset = getMusicCameraPreset('overview');
    flyToCameraRef.current(preset.position, preset.target);
  }

  return (
    <div className="relative h-[400px] w-full overflow-hidden rounded-xl border border-[#E7E5E0] bg-[#EFECE5] sm:h-[460px]">
      <div
        ref={mountRef}
        className="absolute inset-0"
        aria-label="Plano 3D interactivo de la Sala de Música y Audio"
      />

      {(webglError || contextLost) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
          <Disc3 className="h-8 w-8 text-[#B45309]" aria-hidden="true" />
          <p className="font-display text-lg font-medium text-[#141413]">
            {webglError || 'El visor 3D del sector musical se está recuperando'}
          </p>
          <p className="max-w-md text-xs text-[#57534E]">
            Podés explorar parlantes, vinilos, discos y auriculares desde los filtros del catálogo.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Semantic Info Badge */}
      <div className="pointer-events-none absolute left-3 top-3 right-3 z-10 flex items-start justify-between gap-3">
        <div className="pointer-events-auto max-w-sm rounded-lg border border-[#E7E5E0] bg-white px-3.5 py-2.5 shadow-sm">
          {locatedBook && locatedLocation ? (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#B45309]">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{locatedLocation.bayLabel}</span>
                  </p>
                  <p className="truncate font-display text-sm font-semibold text-[#141413]">
                    {locatedBook.titulo}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClearLocatedBook}
                  aria-label="Quitar marcador de música"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#57534E] hover:bg-[#EFECE5]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-[#57534E]">
                {locatedBook.stock > 0
                  ? `${locatedBook.stock} disponibles en ${locatedLocation.station.label}`
                  : `Disponible por pedido en ${locatedLocation.station.label}`}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onInspectBook(locatedBook)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#1B4332] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Ver ficha
                </button>
                <button
                  type="button"
                  onClick={onFilterMusicCatalog}
                  className="rounded-md border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                >
                  Ver todo Música y audio
                </button>
              </div>
            </div>
          ) : activeStationSummary ? (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-[#57534E]">
                    {activeStationSummary.station.zoneCode} ·{' '}
                    <span className="font-mono tabular-nums">
                      {activeStationSummary.books.length}
                    </span>{' '}
                    productos ({activeStationSummary.inStockCount} en stock)
                  </p>
                  <p className="font-display text-sm font-semibold text-[#141413]">
                    {activeStationSummary.station.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Volver a vista general de música"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#57534E] hover:bg-[#EFECE5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-[#57534E]">{activeStationSummary.station.description}</p>
              {activeStationSummary.books.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeStationSummary.books.slice(0, 2).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onLocateBook(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#D6D3CD] bg-[#FAF9F6] px-2 py-1 text-[11px] font-medium text-[#141413] hover:bg-[#EFECE5]"
                    >
                      <MapPin className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                      <span className="max-w-[140px] truncate">{item.titulo}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onFilterMusicCatalog}
                  className="rounded-md bg-[#1B4332] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
                >
                  Filtrar Música y audio
                </button>
                {selectedCategorySlug !== 'todos' && (
                  <button
                    type="button"
                    onClick={onResetCategoryFilter}
                    className="rounded-md border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                  >
                    Ver todos
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div>
              <p className="font-display text-sm font-semibold text-[#141413]">
                Sala 3D de Música y Audio
              </p>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Click en vinilos, parlantes, bandejas o auriculares para ver productos y ubicarlos
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex w-full max-w-[min(860px,96%)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Mostrar controles del mapa musical 3D' : 'Ocultar controles del mapa musical 3D'}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-[#D6D3CD] bg-white px-3 py-1 text-[11px] font-medium text-[#57534E] shadow-xs hover:text-[#141413]"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Controles (M)</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ocultar (M)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            role="toolbar"
            aria-label="Vistas y estaciones del sector música 3D"
            className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#D6D3CD] bg-white p-1.5 shadow-md"
          >
            {MUSIC_CAMERA_PRESETS.map((preset) => {
              const isActive = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.id)}
                  aria-pressed={isActive}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#1B4332] text-white'
                      : 'text-[#57534E] hover:bg-[#EFECE5] hover:text-[#141413]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
