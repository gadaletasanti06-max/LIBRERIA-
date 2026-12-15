import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Eye, MapPin, RotateCcw, X } from 'lucide-react';
import type { Libro } from '../types/bookstore';
import { buildBookstore3dScene, type BookstoreSceneBundle } from '../utils/bookstore3dScene';
import {
  getArticleMapLocation,
  getCameraPreset,
  getZoneById,
  MAP_CAMERA_PRESETS,
  resolveZoneForCategorySlug,
  summarizeZonesWithCatalog,
  type MapCameraPresetId,
  type StoreZoneId,
} from '../utils/bookstoreMapLayout';

interface BookstoreMap3DProps {
  allActiveBooks: Libro[];
  filteredBooks: Libro[];
  selectedCategorySlug: string;
  locatedBook: Libro | null;
  searchQuery: string;
  onFilterByCategorySlug: (slug: string) => void;
  onInspectBook: (book: Libro) => void;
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

export function BookstoreMap3D({
  allActiveBooks,
  filteredBooks,
  selectedCategorySlug,
  locatedBook,
  searchQuery,
  onFilterByCategorySlug,
  onInspectBook,
  onClearLocatedBook,
}: BookstoreMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<MapCameraPresetId>('overview');
  const [selectedZoneId, setSelectedZoneId] = useState<StoreZoneId | null>(null);
  const [hoveredZoneId, setHoveredZoneId] = useState<StoreZoneId | null>(null);

  const sceneBundleRef = useRef<BookstoreSceneBundle | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const flyToCameraRef = useRef<(pos: [number, number, number], target: [number, number, number]) => void>(() => {});

  const zoneSummaries = useMemo(
    () => summarizeZonesWithCatalog(allActiveBooks, filteredBooks),
    [allActiveBooks, filteredBooks]
  );

  const matchingZoneIds = useMemo(() => {
    const set = new Set<StoreZoneId>();
    if (searchQuery.trim().length > 0 || selectedCategorySlug !== 'todos') {
      for (const b of filteredBooks) {
        set.add(resolveZoneForCategorySlug(b.categoria_slug).id);
      }
    }
    if (selectedCategorySlug !== 'todos') {
      set.add(resolveZoneForCategorySlug(selectedCategorySlug).id);
    }
    return set;
  }, [filteredBooks, searchQuery, selectedCategorySlug]);

  const locatedLocation = useMemo(() => {
    if (!locatedBook) return null;
    const zone = resolveZoneForCategorySlug(locatedBook.categoria_slug);
    const siblings = allActiveBooks.filter(
      (b) => resolveZoneForCategorySlug(b.categoria_slug).id === zone.id
    );
    return getArticleMapLocation(locatedBook, siblings);
  }, [locatedBook, allActiveBooks]);

  const activeZoneId: StoreZoneId | null = useMemo(() => {
    if (locatedLocation) return locatedLocation.zone.id;
    if (selectedZoneId) return selectedZoneId;
    if (selectedCategorySlug !== 'todos') {
      return resolveZoneForCategorySlug(selectedCategorySlug).id;
    }
    return null;
  }, [locatedLocation, selectedZoneId, selectedCategorySlug]);

  const activeZoneSummary = useMemo(() => {
    if (!activeZoneId) return null;
    return zoneSummaries.find((s) => s.zone.id === activeZoneId) ?? null;
  }, [zoneSummaries, activeZoneId]);

  const clearLocatedRef = useRef(onClearLocatedBook);
  clearLocatedRef.current = onClearLocatedBook;

  const callbacksRef = useRef({
    onZonePicked: (zoneId: StoreZoneId) => {
      clearLocatedRef.current();
      setSelectedZoneId(zoneId);
      setActivePreset(zoneId);
      const zone = getZoneById(zoneId);
      flyToCameraRef.current(zone.cameraPosition, zone.cameraTarget);
    },
    onHoverChanged: (zoneId: StoreZoneId | null) => {
      setHoveredZoneId(zoneId);
    },
  });

  // Keyboard shortcut 'H' for Collapse/Expand dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) {
      setWebglError('Tu navegador no tiene soporte WebGL2 activo para mostrar el plano 3D interactivo.');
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
      setWebglError('No pudimos inicializar el visor 3D WebGL en este dispositivo.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 280);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const bundle = buildBookstore3dScene({ isSoftwareGl, maxAnisotropy });
    bundle.scene.environment = envTexture;
    bundle.applyTheme(document.documentElement.classList.contains('dark'));
    sceneBundleRef.current = bundle;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const overview = getCameraPreset('overview');
    camera.position.set(...overview.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...overview.target);
    controls.enableDamping = !isSoftwareGl && !prefersReducedMotion;
    controls.dampingFactor = 0.075;
    controls.minDistance = 4.5;
    controls.maxDistance = 24;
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

    // ResizeObserver for container responsiveness
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(Math.round(entry.contentRect.width), 280);
      const h = Math.max(Math.round(entry.contentRect.height), 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Raycasting on pointer move (throttled) and click (drag-safe)
    let lastHoverCheck = 0;
    let pointerDownPos = { x: 0, y: 0 };
    let currentHover: StoreZoneId | null = null;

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
      const nextZone = (hits[0]?.object?.userData?.zoneId as StoreZoneId | undefined) ?? null;
      if (nextZone !== currentHover) {
        currentHover = nextZone;
        renderer.domElement.style.cursor = nextZone ? 'pointer' : 'grab';
        callbacksRef.current.onHoverChanged(nextZone);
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
      const zoneId = hits[0]?.object?.userData?.zoneId as StoreZoneId | undefined;
      if (zoneId) {
        callbacksRef.current.onZonePicked(zoneId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL context loss / restore handling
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

    // Watch document dark mode class changes
    const themeObserver = new MutationObserver(() => {
      const dark = document.documentElement.classList.contains('dark');
      bundle.applyTheme(dark);
      requestRender();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    // Initial render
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

  // Sync visual highlights & locator pin whenever selection/hover/search/locatedBook changes
  useEffect(() => {
    const bundle = sceneBundleRef.current;
    if (!bundle) return;
    bundle.updateVisualStates({
      activeZoneId,
      hoveredZoneId,
      matchingZoneIds,
      locatorPin: locatedLocation ? locatedLocation.pinPosition : null,
    });
    requestRenderRef.current();
  }, [activeZoneId, hoveredZoneId, matchingZoneIds, locatedLocation]);

  // Smoothly fly camera when a book is located from the catalog
  useEffect(() => {
    if (!locatedLocation) return;
    setSelectedZoneId(locatedLocation.zone.id);
    setActivePreset(locatedLocation.zone.id);
    flyToCameraRef.current(
      locatedLocation.zone.cameraPosition,
      locatedLocation.zone.cameraTarget
    );
  }, [locatedLocation]);

  function handlePresetClick(presetId: MapCameraPresetId) {
    onClearLocatedBook();
    setActivePreset(presetId);
    if (presetId === 'overview' || presetId === 'top') {
      setSelectedZoneId(null);
      const preset = getCameraPreset(presetId);
      flyToCameraRef.current(preset.position, preset.target);
    } else {
      setSelectedZoneId(presetId);
      const zone = getZoneById(presetId);
      flyToCameraRef.current(zone.cameraPosition, zone.cameraTarget);
    }
  }

  function handleResetView() {
    onClearLocatedBook();
    setSelectedZoneId(null);
    setActivePreset('overview');
    const preset = getCameraPreset('overview');
    flyToCameraRef.current(preset.position, preset.target);
  }

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-[#E7E5E0] bg-[#EFECE5] sm:h-[500px]">
      {/* Isolated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="absolute inset-0"
        aria-label="Plano interactivo en 3D de Nota al Pie"
      />

      {/* Fallback when WebGL is unavailable or lost */}
      {(webglError || contextLost) && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
          <Compass className="h-8 w-8 text-[#1B4332]" aria-hidden="true" />
          <p className="font-display text-lg font-medium text-[#141413]">
            {webglError || 'El visor 3D se está recuperando'}
          </p>
          <p className="max-w-md text-xs text-[#57534E]">
            Podés explorar los pasillos por categoría usando los accesos del catálogo.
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
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#1B4332]">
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
                  aria-label="Quitar marcador de ubicación"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#57534E] hover:bg-[#EFECE5]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-[#57534E]">
                {locatedBook.stock > 0
                  ? `${locatedBook.stock} disponibles en ${locatedLocation.zone.label}`
                  : `Disponible por pedido en ${locatedLocation.zone.label}`}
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
                {locatedLocation.zone.categorySlug && (
                  <button
                    type="button"
                    onClick={() => onFilterByCategorySlug(locatedLocation.zone.categorySlug!)}
                    className="rounded-md border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                  >
                    Ver todo el pasillo
                  </button>
                )}
              </div>
            </div>
          ) : activeZoneSummary ? (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-[#57534E]">
                    {activeZoneSummary.zone.aisleCode}
                    {activeZoneSummary.totalCount > 0 && (
                      <>
                        {' · '}
                        <span className="font-mono tabular-nums">
                          {activeZoneSummary.totalCount}
                        </span>{' '}
                        artículos ({activeZoneSummary.inStockCount} en stock)
                      </>
                    )}
                  </p>
                  <p className="font-display text-sm font-semibold text-[#141413]">
                    {activeZoneSummary.zone.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Volver a vista general"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#57534E] hover:bg-[#EFECE5]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-[#57534E]">{activeZoneSummary.zone.description}</p>
              {activeZoneSummary.zone.categorySlug && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onFilterByCategorySlug(activeZoneSummary.zone.categorySlug!)}
                    className="rounded-md bg-[#1B4332] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#143326] whitespace-nowrap shrink-0"
                  >
                    Filtrar catálogo aquí
                  </button>
                  {selectedCategorySlug !== 'todos' && (
                    <button
                      type="button"
                      onClick={() => onFilterByCategorySlug('todos')}
                      className="rounded-md border border-[#D6D3CD] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#141413] hover:bg-[#EFECE5] whitespace-nowrap shrink-0"
                    >
                      Ver todos
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div>
              <p className="font-display text-sm font-semibold text-[#141413]">
                Plano 3D de la librería
              </p>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Arrastrá para rotar · Click en un sector para filtrar o ubicar artículos
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex w-full max-w-[min(900px,96%)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Mostrar controles del mapa 3D' : 'Ocultar controles del mapa 3D'}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-t-lg border border-b-0 border-[#D6D3CD] bg-white px-3 py-1 text-[11px] font-medium text-[#57534E] shadow-xs hover:text-[#141413]"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Controles (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ocultar (H)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            role="toolbar"
            aria-label="Vistas y sectores del mapa 3D"
            className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#D6D3CD] bg-white p-1.5 shadow-md"
          >
            {MAP_CAMERA_PRESETS.map((preset) => {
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
