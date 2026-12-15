import * as THREE from 'three';
import {
  STORE_ZONES,
  type StoreZoneDefinition,
  type StoreZoneId,
} from './bookstoreMapLayout';

export interface ZoneVisualHandle {
  zone: StoreZoneDefinition;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMaterial: THREE.MeshStandardMaterial;
  baseEmissive: number;
}

export interface BookstoreSceneBundle {
  scene: THREE.Scene;
  zoneHandles: Map<StoreZoneId, ZoneVisualHandle>;
  hitMeshes: THREE.Mesh[];
  locatorGroup: THREE.Group;
  locatorRing: THREE.Mesh;
  locatorBeacon: THREE.Group;
  applyTheme: (isDark: boolean) => void;
  updateVisualStates: (params: {
    activeZoneId: StoreZoneId | null;
    hoveredZoneId: StoreZoneId | null;
    matchingZoneIds: Set<StoreZoneId>;
    locatorPin: [number, number, number] | null;
  }) => void;
  dispose: () => void;
}

function createFloorTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#EAE3D5';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle terrazzo speckles and warm plank/tile grid
    const tile = 128;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const shade = ((x / tile + y / tile) % 2 === 0) ? '#EDE7DA' : '#E5DEC9';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    ctx.strokeStyle = 'rgba(120, 113, 108, 0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += tile) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Fine stone flecks
    for (let i = 0; i < 420; i += 1) {
      const fx = (i * 73) % 512;
      const fy = (i * 139) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(168, 162, 158, 0.25)' : 'rgba(214, 211, 205, 0.35)';
      ctx.fillRect(fx, fy, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWoodTexture(baseHex: string, grainHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = grainHex;
    ctx.lineWidth = 1.5;
    for (let y = 4; y < 256; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + (y % 16 === 0 ? 2 : -2), 170, y - (y % 16 === 0 ? 2 : -2), 256, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSignTexture(
  kicker: string,
  title: string,
  bgHex: string,
  textHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 160);

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 492, 140);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kicker.toUpperCase(), 256, 56);

    ctx.fillStyle = textHex;
    ctx.font = '700 40px "Fraunces", Georgia, serif';
    ctx.fillText(title, 256, 114);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createQrCounterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#1B4332';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 240);

    // Stylized QR matrix in center
    ctx.fillStyle = '#141413';
    const startX = 48;
    const startY = 34;
    const cell = 12;
    const pattern = [
      '1111101011111',
      '1000100110001',
      '1010101010101',
      '1000101110001',
      '1111100111111',
      '0000001000000',
      '1011011101101',
      '0100100010110',
      '1111101101011',
      '1000100010001',
      '1010101101110',
      '1000101010011',
      '1111100101101',
    ];
    pattern.forEach((row, r) => {
      for (let c = 0; c < row.length; c += 1) {
        if (row[c] === '1') {
          ctx.fillRect(startX + c * cell, startY + r * cell, cell - 1, cell - 1);
        }
      }
    });

    ctx.fillStyle = '#1B4332';
    ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RETIRO QR', 128, 224);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createEaselArtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FAF6EE';
    ctx.fillRect(0, 0, 256, 320);

    ctx.fillStyle = '#1B4332';
    ctx.beginPath();
    ctx.arc(110, 140, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(165, 195, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#9D174D';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(42, 260);
    ctx.quadraticCurveTo(128, 60, 218, 250);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildZoneFloorRing(
  width: number,
  depth: number,
  accentHex: string
): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const outerW = width;
  const outerD = depth;
  const t = 0.08;
  const shape = new THREE.Shape();
  shape.moveTo(-outerW / 2, -outerD / 2);
  shape.lineTo(outerW / 2, -outerD / 2);
  shape.lineTo(outerW / 2, outerD / 2);
  shape.lineTo(-outerW / 2, outerD / 2);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-outerW / 2 + t, -outerD / 2 + t);
  hole.lineTo(outerW / 2 - t, -outerD / 2 + t);
  hole.lineTo(outerW / 2 - t, outerD / 2 - t);
  hole.lineTo(-outerW / 2 + t, outerD / 2 - t);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.15,
    roughness: 0.4,
    metalness: 0.1,
    transparent: true,
    opacity: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.014;
  return { mesh, material: mat };
}

function addPottedPlant(parent: THREE.Group, x: number, z: number, scale = 1): void {
  const plant = new THREE.Group();
  plant.position.set(x, 0, z);
  plant.scale.setScalar(scale);

  const potMat = new THREE.MeshStandardMaterial({ color: 0xc26d49, roughness: 0.78, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.95, metalness: 0.0 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.85, metalness: 0.0 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.55, metalness: 0.05 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.44, 14), potMat);
  pot.position.y = 0.22;
  pot.castShadow = true;
  plant.add(pot);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 14), soilMat);
  soil.position.y = 0.43;
  plant.add(soil);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 8), trunkMat);
  trunk.position.y = 0.76;
  trunk.castShadow = true;
  plant.add(trunk);

  const crowns: Array<[number, number, number, number]> = [
    [0, 1.18, 0, 0.26],
    [-0.14, 1.04, 0.1, 0.2],
    [0.15, 1.06, -0.08, 0.19],
    [0.04, 1.32, 0.06, 0.17],
  ];
  for (const [cx, cy, cz, r] of crowns) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
    leaf.position.set(cx, cy, cz);
    leaf.castShadow = true;
    plant.add(leaf);
  }

  parent.add(plant);
}

function addPendantLamp(parent: THREE.Group, x: number, y: number, z: number): void {
  const lamp = new THREE.Group();
  lamp.position.set(x, y, z);

  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb68d40, roughness: 0.28, metalness: 0.85 });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x1b4332,
    roughness: 0.42,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffd27d,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 8), brassMat);
  cord.position.y = 0.45;
  lamp.add(cord);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 16, 1, true), shadeMat);
  shade.position.y = 0;
  lamp.add(shade);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 12), bulbMat);
  bulb.position.y = -0.04;
  lamp.add(bulb);

  parent.add(lamp);
}

export function buildBookstore3dScene(options: {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}): BookstoreSceneBundle {
  const { isSoftwareGl, maxAnisotropy } = options;
  const scene = new THREE.Scene();

  const floorTex = createFloorTileTexture(maxAnisotropy);
  const oakTex = createWoodTexture('#BA8C5A', 'rgba(104, 68, 36, 0.28)', maxAnisotropy);
  const darkOakTex = createWoodTexture('#7C5535', 'rgba(48, 30, 16, 0.35)', maxAnisotropy);
  const birchTex = createWoodTexture('#DEC299', 'rgba(155, 118, 72, 0.22)', maxAnisotropy);

  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.62, metalness: 0.04 });
  const darkOakMat = new THREE.MeshStandardMaterial({ map: darkOakTex, roughness: 0.58, metalness: 0.06 });
  const birchMat = new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.65, metalness: 0.02 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29b48, roughness: 0.25, metalness: 0.88 });
  const forestMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.48, metalness: 0.12 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.88, metalness: 0.02 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.72, metalness: 0.05 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x2f2b26, roughness: 0.36, metalness: 0.78 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ef,
    roughness: 0.08,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.68,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.92,
    ior: 1.5,
    thickness: 0.12,
  });

  // 1. Lighting Rig (1 shadow-casting directional key + hemisphere fill + rim)
  const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0xa89278, 0.85);
  hemiLight.position.set(0, 14, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
  keyLight.position.set(9, 15, 10);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 36;
  const d = 12;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd9e8ff, 0.55);
  rimLight.position.set(-10, 8, -11);
  scene.add(rimLight);

  const counterSpot = new THREE.PointLight(0xffdfb0, 1.4, 9, 1.6);
  counterSpot.position.set(4.6, 3.2, 3.2);
  scene.add(counterSpot);

  // 2. Architectural Plinth, Floor, Cutaway Walls & Glass Storefront
  const archGroup = new THREE.Group();
  scene.add(archGroup);

  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.82, metalness: 0.05 });
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(17.2, 0.34, 13.4),
    plinthMat
  );
  plinth.position.set(0, -0.17, 0.3);
  plinth.receiveShadow = true;
  archGroup.add(plinth);

  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.04 });
  const mainFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, 11.4),
    floorMat
  );
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(0, 0.001, -0.1);
  mainFloor.receiveShadow = true;
  archGroup.add(mainFloor);

  // Entrance stone apron + subtle inlaid brass walkway
  const entryApron = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.8),
    stoneMat
  );
  entryApron.rotation.x = -Math.PI / 2;
  entryApron.position.set(0, 0.004, 6.2);
  entryApron.receiveShadow = true;
  archGroup.add(entryApron);

  const aisleInlayMat = new THREE.MeshStandardMaterial({
    color: 0xb68d40,
    roughness: 0.35,
    metalness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const centralStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 7.6), aisleInlayMat);
  centralStrip.rotation.x = -Math.PI / 2;
  centralStrip.position.set(0.25, 0.008, 1.6);
  archGroup.add(centralStrip);

  const crossStrip = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.16), aisleInlayMat);
  crossStrip.rotation.x = -Math.PI / 2;
  crossStrip.position.set(0.1, 0.008, 2.2);
  archGroup.add(crossStrip);

  // Back Wall + Side Cutaway Walls (tall enough for realism, cutaway on front for clear camera orbit)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16.2, 3.3, 0.24), plasterMat);
  backWall.position.set(0, 1.65, -5.82);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  archGroup.add(backWall);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(16.24, 0.14, 0.28), darkOakMat);
  backTrim.position.set(0, 0.07, -5.82);
  archGroup.add(backTrim);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 11.4), plasterMat);
  leftWall.position.set(-8.0, 1.5, -0.1);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  archGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 11.4), plasterMat);
  rightWall.position.set(8.0, 1.5, -0.1);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  archGroup.add(rightWall);

  // Front Storefront Cutaway Glass & Portal (Z = 5.6) — low side vitrines keep Counter & Books unobstructed
  const frontLeftGlass = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 0.06), glassMat);
  frontLeftGlass.position.set(-4.8, 0.65, 5.6);
  archGroup.add(frontLeftGlass);

  const frontRightGlass = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 0.06), glassMat);
  frontRightGlass.position.set(4.8, 0.65, 5.6);
  archGroup.add(frontRightGlass);

  // Storefront mullions & central portal header
  for (const mx of [-7.7, -4.8, -1.9, 1.9, 4.8, 7.7]) {
    const isPortalPost = Math.abs(mx) < 2.2;
    const h = isPortalPost ? 2.45 : 1.25;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.14), bronzeMat);
    mullion.position.set(mx, h / 2, 5.6);
    mullion.castShadow = true;
    archGroup.add(mullion);
  }

  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.48, 0.32), forestMat);
  frontHeader.position.set(0, 2.48, 5.6);
  frontHeader.castShadow = true;
  archGroup.add(frontHeader);

  const fasciaTex = createSignTexture('Librería · Útiles · Música', 'NOTA AL PIE', '#1B4332', '#FAF9F6', maxAnisotropy);
  const fasciaSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.1, 0.52),
    new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.4, metalness: 0.1 })
  );
  fasciaSign.position.set(0, 2.48, 5.77);
  archGroup.add(fasciaSign);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 0.78), forestMat);
  awning.position.set(0, 2.18, 6.02);
  awning.rotation.x = 0.18;
  awning.castShadow = true;
  archGroup.add(awning);

  // Open Glass Double Entrance Doors (inviting angled doors)
  for (const side of [-1, 1]) {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 1.82, 0, 5.6);
    doorPivot.rotation.y = side * -0.58;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.25, 0.06), glassMat);
    doorFrame.position.set(side * -0.48, 1.14, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8), brassMat);
    handle.position.set(side * -0.84, 1.05, 0.05);
    doorPivot.add(doorFrame, handle);
    archGroup.add(doorPivot);
  }

  addPottedPlant(archGroup, -2.55, 5.15, 0.95);
  addPottedPlant(archGroup, 2.55, 5.15, 0.95);
  addPottedPlant(archGroup, -7.25, -4.95, 1.05);
  addPendantLamp(archGroup, 4.6, 2.65, 3.1);
  addPendantLamp(archGroup, -4.9, 2.75, -1.2);

  // 3. Build Each Zone Group + Interactive Raycast Proxy + Floor Ring
  const zoneHandles = new Map<StoreZoneId, ZoneVisualHandle>();
  const hitMeshes: THREE.Mesh[] = [];

  function registerZone(zone: StoreZoneDefinition, group: THREE.Group): void {
    group.position.set(zone.center[0], 0, zone.center[2]);
    scene.add(group);

    const { mesh: ringMesh, material: ringMaterial } = buildZoneFloorRing(
      zone.footprint[0],
      zone.footprint[1],
      zone.accentHex
    );
    ringMesh.position.set(zone.center[0], 0.015, zone.center[2]);
    scene.add(ringMesh);

    const hitGeo = new THREE.BoxGeometry(zone.footprint[0], 2.4, zone.footprint[1]);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(zone.center[0], 1.2, zone.center[2]);
    hitMesh.layers.set(1);
    hitMesh.userData.zoneId = zone.id;
    scene.add(hitMesh);

    hitMeshes.push(hitMesh);
    zoneHandles.set(zone.id, {
      zone,
      group,
      hitMesh,
      ringMesh,
      ringMaterial,
      baseEmissive: 0.15,
    });
  }

  // --- ZONE A: LIBROS (West Wing) ---
  {
    const zone = STORE_ZONES[0];
    const group = new THREE.Group();

    const createBookcase = (localX: number, localZ: number) => {
      const shelfGroup = new THREE.Group();
      shelfGroup.position.set(localX, 0, localZ);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.15, 2.5), darkOakMat);
      back.position.set(-0.22, 1.08, 0);
      back.castShadow = true;
      shelfGroup.add(back);

      for (const sz of [-1.2, 1.2]) {
        const stile = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.2, 0.08), oakMat);
        stile.position.set(0, 1.1, sz);
        stile.castShadow = true;
        shelfGroup.add(stile);
      }

      for (const sy of [0.12, 0.64, 1.16, 1.68, 2.18]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 2.46), oakMat);
        plank.position.set(0, sy, 0);
        plank.castShadow = true;
        plank.receiveShadow = true;
        shelfGroup.add(plank);
      }

      shelfGroup.rotation.y = localX > 0 ? Math.PI : 0;
      return shelfGroup;
    };

    group.add(createBookcase(-1.35, -1.22));
    group.add(createBookcase(-1.35, 1.22));

    // Instanced books across both bookcases (4 shelves x 2 bays x 10 books = 80 instances)
    const bookGeo = new THREE.BoxGeometry(0.24, 0.34, 0.09);
    const bookMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.05 });
    const bookCount = 80;
    const bookInstances = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
    bookInstances.castShadow = !isSoftwareGl;
    const dummy = new THREE.Object3D();
    const palette = [0x1b4332, 0x991b1b, 0x1e3a8a, 0xb45309, 0x57534e, 0x0f766e, 0x7c2d12, 0x3730a3];
    const tmpColor = new THREE.Color();
    let idx = 0;
    for (const bayZ of [-1.22, 1.22]) {
      for (const shelfY of [0.33, 0.85, 1.37, 1.89]) {
        for (let b = 0; b < 10; b += 1) {
          const z = bayZ - 0.96 + b * 0.21;
          const heightVar = 0.86 + ((idx * 17) % 28) / 100;
          dummy.position.set(-1.3, shelfY + (heightVar - 1) * 0.14, z);
          dummy.scale.set(1, heightVar, 0.9 + ((idx * 11) % 22) / 100);
          dummy.rotation.set(0, 0, b === 9 ? 0.12 : 0);
          dummy.updateMatrix();
          bookInstances.setMatrixAt(idx, dummy.matrix);
          tmpColor.setHex(palette[(idx * 3 + b) % palette.length]);
          bookInstances.setColorAt(idx, tmpColor);
          idx += 1;
        }
      }
    }
    bookInstances.computeBoundingSphere();
    group.add(bookInstances);

    // Reading table in front of bookcases
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0.65, 0, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 2.2), oakMat);
    top.position.y = 0.78;
    top.castShadow = true;
    top.receiveShadow = true;
    tableGroup.add(top);

    for (const [lx, lz] of [[-0.46, -0.95], [0.46, -0.95], [-0.46, 0.95], [0.46, 0.95]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.76, 8), darkOakMat);
      leg.position.set(lx, 0.38, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    }

    // Featured flat-lay books + brass lamp on reading table
    for (const [bx, bz, rot, hex] of [
      [-0.18, -0.5, 0.12, 0x1b4332],
      [0.2, 0.35, -0.18, 0x991b1b],
      [-0.12, 0.52, 0.06, 0x1e3a8a],
    ] as Array<[number, number, number, number]>) {
      const displayBook = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.05, 0.42),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.48 })
      );
      displayBook.position.set(bx, 0.845, bz);
      displayBook.rotation.y = rot;
      tableGroup.add(displayBook);
    }

    const deskLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 12), brassMat);
    deskLampBase.position.set(0.24, 0.84, -0.58);
    const deskLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), brassMat);
    deskLampStem.position.set(0.24, 1.02, -0.58);
    const deskLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 14), forestMat);
    deskLampShade.position.set(0.24, 1.2, -0.58);
    tableGroup.add(deskLampBase, deskLampStem, deskLampShade);

    // Header Sign Plaque
    const signTex = createSignTexture(zone.aisleCode, 'LIBROS', '#1B4332', '#FAF9F6', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.45, 1.65),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    sign.position.set(-1.32, 2.52, 0);
    sign.rotation.y = Math.PI / 2;
    group.add(tableGroup, sign);

    registerZone(zone, group);
  }

  // --- ZONE B: ÚTILES ESCOLARES (Center-Left Gondola) ---
  {
    const zone = STORE_ZONES[1];
    const group = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 3.2), darkOakMat);
    plinth.position.y = 0.08;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.62, 3.05), birchMat);
    spine.position.y = 0.89;
    spine.castShadow = true;
    group.add(spine);

    for (const sy of [0.35, 0.85, 1.32]) {
      for (const side of [-1, 1]) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 3.0), oakMat);
        tray.position.set(side * 0.32, sy, 0);
        tray.rotation.z = side * -0.1;
        tray.castShadow = true;
        group.add(tray);
      }
    }

    // Instanced notebooks & stationery packs
    const itemGeo = new THREE.BoxGeometry(0.24, 0.18, 0.28);
    const itemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.05 });
    const items = new THREE.InstancedMesh(itemGeo, itemMat, 36);
    items.castShadow = !isSoftwareGl;
    const dummy = new THREE.Object3D();
    const colors = [0x2563eb, 0xef4444, 0x10b981, 0xf59e0b, 0x6366f1, 0xec4899];
    const c = new THREE.Color();
    let idx = 0;
    for (const side of [-1, 1]) {
      for (const sy of [0.46, 0.96, 1.43]) {
        for (let k = 0; k < 6; k += 1) {
          dummy.position.set(side * 0.34, sy, -1.18 + k * 0.47);
          dummy.scale.set(0.95, 0.85 + ((k + idx) % 3) * 0.15, 0.95);
          dummy.rotation.set(0, 0, side * -0.08);
          dummy.updateMatrix();
          items.setMatrixAt(idx, dummy.matrix);
          c.setHex(colors[(idx + k) % colors.length]);
          items.setColorAt(idx, c);
          idx += 1;
        }
      }
    }
    items.computeBoundingSphere();
    group.add(items);

    const signTex = createSignTexture(zone.aisleCode, 'ÚTILES ESCOLARES', '#1D4ED8', '#FFFFFF', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.38, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 1.92, 0);
    group.add(sign);

    registerZone(zone, group);
  }

  // --- ZONE C: JUGUETES DIDÁCTICOS (Center-Right Play Island) ---
  {
    const zone = STORE_ZONES[2];
    const group = new THREE.Group();

    // Birch play & display table
    const tabletop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 2.4), birchMat);
    tabletop.position.y = 0.68;
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    group.add(tabletop);

    const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 2.1), oakMat);
    lowerDeck.position.y = 0.24;
    group.add(lowerDeck);

    for (const [lx, lz] of [[-0.88, -1.0], [0.88, -1.0], [-0.88, 1.0], [0.88, 1.0]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.68, 10), oakMat);
      leg.position.set(lx, 0.34, lz);
      leg.castShadow = true;
      group.add(leg);
    }

    // Wooden blocks tower (multi-part colorful wooden toys)
    const toyColors = [0xd97706, 0x1b4332, 0xdc2626, 0x2563eb, 0xeab308];
    const blockPlacements: Array<[number, number, number, number, number]> = [
      [-0.45, 0.85, -0.45, 0.24, 0],
      [-0.2, 0.85, -0.45, 0.24, 1],
      [-0.32, 1.09, -0.45, 0.24, 2],
      [0.42, 0.83, -0.25, 0.2, 3],
      [-0.42, 0.82, 0.45, 0.2, 4],
    ];
    for (const [bx, by, bz, size, ci] of blockPlacements) {
      const blk = new THREE.Mesh(
        new THREE.BoxGeometry(size, size, size),
        new THREE.MeshStandardMaterial({ color: toyColors[ci], roughness: 0.45, metalness: 0.05 })
      );
      blk.position.set(bx, by, bz);
      blk.castShadow = true;
      group.add(blk);
    }

    // Roof cone + wooden arch on table
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.24, 4),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 })
    );
    roof.position.set(-0.32, 1.33, -0.45);
    roof.rotation.y = Math.PI / 4;
    group.add(roof);

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.05, 10, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
    );
    arch.position.set(0.32, 0.72, 0.48);
    group.add(arch);

    const signTex = createSignTexture(zone.aisleCode, 'JUGUETES', '#B45309', '#FFFFFF', maxAnisotropy);
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), oakMat);
    signPost.position.set(0, 1.25, -0.95);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.38, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 1.88, -0.95);
    group.add(signPost, sign);

    registerZone(zone, group);
  }

  // --- ZONE D: ARTE Y DIBUJO (East Studio Wall) ---
  {
    const zone = STORE_ZONES[3];
    const group = new THREE.Group();

    // Wall studio rack
    const studioRack = new THREE.Group();
    studioRack.position.set(1.25, 0, -0.4);
    const rackBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 3.6), darkOakMat);
    rackBack.position.set(0.28, 1.05, 0);
    studioRack.add(rackBack);

    for (const sy of [0.22, 0.78, 1.34, 1.9]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 3.56), oakMat);
      shelf.position.set(0, sy, 0);
      shelf.castShadow = true;
      studioRack.add(shelf);
    }

    // Colorful art tubes & paint boxes on shelves
    const tubeColors = [0x9d174d, 0xdb2777, 0xf59e0b, 0x059669, 0x2563eb, 0x7c3aed];
    for (let i = 0; i < 6; i += 1) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.24, 0.42),
        new THREE.MeshStandardMaterial({ color: tubeColors[i], roughness: 0.42 })
      );
      box.position.set(-0.02, 0.93, -1.25 + i * 0.5);
      studioRack.add(box);
    }
    group.add(studioRack);

    // Wooden A-Frame Easel with painted canvas
    const easel = new THREE.Group();
    easel.position.set(-0.35, 0, 1.1);
    easel.rotation.y = -0.55;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.06), oakMat);
    legL.position.set(-0.26, 0.85, 0.1);
    legL.rotation.set(-0.18, 0, -0.14);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.06), oakMat);
    legR.position.set(0.26, 0.85, 0.1);
    legR.rotation.set(-0.18, 0, 0.14);
    const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.65, 0.06), oakMat);
    legBack.position.set(0, 0.8, -0.35);
    legBack.rotation.x = 0.32;

    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.14), darkOakMat);
    ledge.position.set(0, 0.88, 0.14);

    const artTex = createEaselArtTexture(maxAnisotropy);
    const canvasPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.84, 0.04),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.72 })
    );
    canvasPanel.position.set(0, 1.32, 0.04);
    canvasPanel.rotation.x = -0.18;
    canvasPanel.castShadow = true;

    easel.add(legL, legR, legBack, ledge, canvasPanel);
    group.add(easel);

    const signTex = createSignTexture(zone.aisleCode, 'ARTE Y DIBUJO', '#9D174D', '#FFFFFF', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.42, 1.85),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(1.18, 2.38, -0.4);
    group.add(sign);

    registerZone(zone, group);
  }

  // --- ZONE E: MOCHILAS Y ORGANIZACIÓN (North Back Wall) ---
  {
    const zone = STORE_ZONES[4];
    const group = new THREE.Group();

    const slatwall = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.25, 0.12), birchMat);
    slatwall.position.set(0, 1.12, -0.78);
    slatwall.castShadow = true;
    group.add(slatwall);

    const lowBench = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.42, 0.82), oakMat);
    lowBench.position.set(0, 0.21, -0.36);
    lowBench.castShadow = true;
    lowBench.receiveShadow = true;
    group.add(lowBench);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.07, 0.48), darkOakMat);
    shelf.position.set(0, 1.32, -0.52);
    shelf.castShadow = true;
    group.add(shelf);

    // 4 multi-part 3D backpacks on bench & shelf
    const packColors = [0x1b4332, 0x0f766e, 0xb45309, 0x1e3a8a];
    for (let i = 0; i < 4; i += 1) {
      const px = -1.65 + i * 1.1;
      const py = i % 2 === 0 ? 0.42 : 1.36;
      const pz = i % 2 === 0 ? -0.35 : -0.5;

      const pack = new THREE.Group();
      pack.position.set(px, py, pz);

      const packMat = new THREE.MeshStandardMaterial({ color: packColors[i], roughness: 0.65, metalness: 0.05 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.55, metalness: 0.1 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), packMat);
      body.position.y = 0.26;
      body.castShadow = true;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), trimMat);
      pocket.position.set(0, 0.16, 0.14);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), trimMat);
      handle.position.set(0, 0.52, 0);

      pack.add(body, pocket, handle);
      group.add(pack);
    }

    const signTex = createSignTexture(zone.aisleCode, 'MOCHILAS', '#0F766E', '#FFFFFF', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.42, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 2.46, -0.74);
    group.add(sign);

    registerZone(zone, group);
  }

  // --- ZONE F: MÚSICA Y AUDIO (Front-Left Acoustic Corner) ---
  {
    const zone = STORE_ZONES[5];
    const group = new THREE.Group();

    const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.84, 0.86), darkOakMat);
    consoleBase.position.set(0, 0.42, 0);
    consoleBase.castShadow = true;
    consoleBase.receiveShadow = true;
    group.add(consoleBase);

    // Pair of walnut speakers flanking a turntable
    for (const sx of [-0.95, 0.95]) {
      const spk = new THREE.Group();
      spk.position.set(sx, 0.84, -0.05);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.28), darkOakMat);
      box.position.y = 0.24;
      box.castShadow = true;
      const woofer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.55 })
      );
      woofer.rotation.x = Math.PI / 2;
      woofer.position.set(0, 0.2, 0.14);
      const tweeter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12),
        bronzeMat
      );
      tweeter.rotation.x = Math.PI / 2;
      tweeter.position.set(0, 0.37, 0.14);
      spk.add(box, woofer, tweeter);
      group.add(spk);
    }

    // Center turntable + vinyl record
    const ttPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.48), oakMat);
    ttPlinth.position.set(0, 0.89, 0);
    const ttDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.02, 20),
      new THREE.MeshStandardMaterial({ color: 0x141413, roughness: 0.28 })
    );
    ttDisc.position.set(-0.04, 0.95, 0);
    const ttLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 16), forestMat);
    ttLabel.position.set(-0.04, 0.952, 0);
    group.add(ttPlinth, ttDisc, ttLabel);

    // Vinyl flip-bin beside console
    const binBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.65), oakMat);
    binBox.position.set(0, 0.28, -0.82);
    binBox.castShadow = true;
    group.add(binBox);

    const sleeveColors = [0x1b4332, 0xb45309, 0x1e3a8a, 0x9d174d, 0x292524];
    for (let i = 0; i < 5; i += 1) {
      const sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.44, 0.03),
        new THREE.MeshStandardMaterial({ color: sleeveColors[i], roughness: 0.5 })
      );
      sleeve.position.set(0, 0.62, -1.0 + i * 0.09);
      sleeve.rotation.x = -0.18;
      group.add(sleeve);
    }

    const signTex = createSignTexture(zone.aisleCode, 'MÚSICA Y AUDIO', '#B45309', '#FFFFFF', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.4, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 1.88, -0.15);
    group.add(sign);

    registerZone(zone, group);
  }

  // --- ZONE G: CAJA Y RETIRO QR (Front-Right Counter) ---
  {
    const zone = STORE_ZONES[6];
    const group = new THREE.Group();

    const counterBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.96, 0.9), oakMat);
    counterBody.position.set(0, 0.48, 0);
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    group.add(counterBody);

    const counterReturn = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.96, 1.35), oakMat);
    counterReturn.position.set(0.98, 0.48, -0.58);
    counterReturn.castShadow = true;
    group.add(counterReturn);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.07, 1.0), stoneMat);
    counterTop.position.set(0, 0.99, 0);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    group.add(counterTop);

    // POS terminal
    const posStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.24, 8), bronzeMat);
    posStand.position.set(-0.55, 1.14, 0);
    const posScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.22, metalness: 0.6 })
    );
    posScreen.position.set(-0.55, 1.3, 0);
    posScreen.rotation.x = -0.22;
    group.add(posStand, posScreen);

    // QR Pickup Standee
    const qrTex = createQrCounterTexture(maxAnisotropy);
    const qrStandBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.16), brassMat);
    qrStandBase.position.set(0.62, 1.04, 0.18);
    const qrCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.36, 0.03),
      new THREE.MeshStandardMaterial({ map: qrTex, roughness: 0.35 })
    );
    qrCard.position.set(0.62, 1.24, 0.18);
    qrCard.rotation.x = -0.15;
    group.add(qrStandBase, qrCard);

    const signTex = createSignTexture(zone.aisleCode, 'CAJA Y RETIRO QR', '#292524', '#FAF9F6', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.38, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 1.88, -0.35);
    group.add(sign);

    registerZone(zone, group);
  }

  // 4. Composite 3D Locator Pin (appears above located article bay)
  const locatorGroup = new THREE.Group();
  locatorGroup.visible = false;

  const locatorMat = new THREE.MeshStandardMaterial({
    color: 0x1b4332,
    emissive: 0x10b981,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.35,
  });
  const locatorRingMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.4,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
  });

  const locatorRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.44, 28), locatorRingMat);
  locatorRing.rotation.x = -Math.PI / 2;
  locatorRing.position.y = 0.03;
  locatorGroup.add(locatorRing);

  const locatorBeacon = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 10), brassMat);
  stem.position.y = 0.18;
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), locatorMat);
  diamond.position.y = 0.54;
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 10, 24), brassMat);
  capRing.position.y = 0.54;
  capRing.rotation.x = Math.PI / 2;
  locatorBeacon.add(stem, diamond, capRing);
  locatorBeacon.position.y = 1.65;
  locatorGroup.add(locatorBeacon);
  scene.add(locatorGroup);

  // Theme application
  const applyTheme = (isDark: boolean) => {
    const bgHex = isDark ? 0x121110 : 0xf4f0e8;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 22, 48);
    scene.environmentIntensity = isDark ? 0.26 : 0.85;
    floorMat.color.setHex(isDark ? 0x2d2a25 : 0xffffff);
    plasterMat.color.setHex(isDark ? 0x201e1b : 0xf4f0e8);
    plinthMat.color.setHex(isDark ? 0x171513 : 0xc9c2b6);
    stoneMat.color.setHex(isDark ? 0x312e29 : 0xd8d3c8);
    hemiLight.intensity = isDark ? 0.34 : 0.88;
    keyLight.intensity = isDark ? 0.78 : 1.55;
    rimLight.intensity = isDark ? 0.32 : 0.55;
    counterSpot.intensity = isDark ? 2.1 : 1.25;
  };

  const updateVisualStates = (params: {
    activeZoneId: StoreZoneId | null;
    hoveredZoneId: StoreZoneId | null;
    matchingZoneIds: Set<StoreZoneId>;
    locatorPin: [number, number, number] | null;
  }) => {
    for (const [id, handle] of zoneHandles.entries()) {
      const isSelected = params.activeZoneId === id;
      const isHovered = params.hoveredZoneId === id;
      const isMatched = params.matchingZoneIds.has(id);

      if (isSelected) {
        handle.ringMaterial.opacity = 0.95;
        handle.ringMaterial.emissiveIntensity = 0.72;
      } else if (isHovered) {
        handle.ringMaterial.opacity = 0.78;
        handle.ringMaterial.emissiveIntensity = 0.5;
      } else if (isMatched) {
        handle.ringMaterial.opacity = 0.62;
        handle.ringMaterial.emissiveIntensity = 0.36;
      } else {
        handle.ringMaterial.opacity = 0.24;
        handle.ringMaterial.emissiveIntensity = 0.1;
      }
    }

    if (params.locatorPin) {
      locatorGroup.visible = true;
      locatorGroup.position.set(params.locatorPin[0], 0, params.locatorPin[2]);
      locatorBeacon.position.y = params.locatorPin[1] - 0.35;
    } else {
      locatorGroup.visible = false;
    }
  };

  const dispose = () => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        geometries.add(mesh.geometry);
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          materials.add(mat);
          const std = mat as THREE.MeshStandardMaterial;
          if (std.map) textures.add(std.map);
        }
      }
    });

    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    scene,
    zoneHandles,
    hitMeshes,
    locatorGroup,
    locatorRing,
    locatorBeacon,
    applyTheme,
    updateVisualStates,
    dispose,
  };
}
