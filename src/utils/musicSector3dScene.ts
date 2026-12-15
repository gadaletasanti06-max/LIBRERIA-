import * as THREE from 'three';
import {
  MUSIC_STATIONS,
  type MusicStationDefinition,
  type MusicStationId,
} from './musicSectorMapLayout';

export interface MusicStationVisualHandle {
  station: MusicStationDefinition;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMaterial: THREE.MeshStandardMaterial;
}

export interface MusicSectorSceneBundle {
  scene: THREE.Scene;
  stationHandles: Map<MusicStationId, MusicStationVisualHandle>;
  hitMeshes: THREE.Mesh[];
  locatorGroup: THREE.Group;
  applyTheme: (isDark: boolean) => void;
  updateVisualStates: (params: {
    activeStationId: MusicStationId | null;
    hoveredStationId: MusicStationId | null;
    matchingStationIds: Set<MusicStationId>;
    locatorPin: [number, number, number] | null;
  }) => void;
  dispose: () => void;
}

function createParquetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#C6A37A';
    ctx.fillRect(0, 0, 512, 512);

    const plankH = 64;
    const plankW = 128;
    const shades = ['#C9A67D', '#BE986F', '#D0AF88', '#B89167'];
    for (let row = 0; row < 8; row += 1) {
      const offset = (row % 2) * 64;
      for (let col = -1; col < 5; col += 1) {
        const shade = shades[(row * 3 + col + 4) % shades.length];
        ctx.fillStyle = shade;
        ctx.fillRect(col * plankW + offset + 2, row * plankH + 2, plankW - 4, plankH - 4);
      }
    }

    ctx.strokeStyle = 'rgba(72, 46, 24, 0.25)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 512; y += plankH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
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
    ctx.lineWidth = 1.6;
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

function createMusicSignTexture(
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

    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kicker.toUpperCase(), 256, 56);

    ctx.fillStyle = textHex;
    ctx.font = '700 32px "Fraunces", Georgia, serif';
    ctx.fillText(title, 256, 114);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildStationRing(
  width: number,
  depth: number,
  accentHex: string
): { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial } {
  const t = 0.08;
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -depth / 2);
  shape.lineTo(width / 2, -depth / 2);
  shape.lineTo(width / 2, depth / 2);
  shape.lineTo(-width / 2, depth / 2);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-width / 2 + t, -depth / 2 + t);
  hole.lineTo(width / 2 - t, -depth / 2 + t);
  hole.lineTo(width / 2 - t, depth / 2 - t);
  hole.lineTo(-width / 2 + t, depth / 2 - t);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.18,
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

export function buildMusicSector3dScene(options: {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}): MusicSectorSceneBundle {
  const { isSoftwareGl, maxAnisotropy } = options;
  const scene = new THREE.Scene();

  const parquetTex = createParquetTexture(maxAnisotropy);
  const walnutTex = createWoodTexture('#5D3D24', 'rgba(34, 20, 10, 0.38)', maxAnisotropy);
  const oakTex = createWoodTexture('#B68858', 'rgba(92, 60, 30, 0.26)', maxAnisotropy);

  const floorMat = new THREE.MeshStandardMaterial({ map: parquetTex, roughness: 0.62, metalness: 0.04 });
  const walnutMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.52, metalness: 0.06 });
  const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.6, metalness: 0.04 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xc2bab0, roughness: 0.82, metalness: 0.05 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.88, metalness: 0.02 });
  const feltMat = new THREE.MeshStandardMaterial({ color: 0x262420, roughness: 0.94, metalness: 0.0 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc89e46, roughness: 0.24, metalness: 0.88 });
  const matteBlackMat = new THREE.MeshStandardMaterial({ color: 0x1a1917, roughness: 0.38, metalness: 0.35 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.82 });
  const forestMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.48, metalness: 0.12 });

  // 1. Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0x9b8268, 0.82);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff0d8, 1.48);
  keyLight.position.set(7, 13, 8);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 30;
  const sd = 9;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd6e6ff, 0.52);
  rimLight.position.set(-8, 7, -9);
  scene.add(rimLight);

  const listeningGlow = new THREE.PointLight(0xffd28a, 1.5, 8, 1.6);
  listeningGlow.position.set(0.3, 2.7, 1.4);
  scene.add(listeningGlow);

  // 2. Acoustic Architectural Room Shell
  const archGroup = new THREE.Group();
  scene.add(archGroup);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.3, 9.6), plinthMat);
  plinth.position.set(0, -0.15, -0.2);
  plinth.receiveShadow = true;
  archGroup.add(plinth);

  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 8.2), floorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(0, 0.002, -0.35);
  mainFloor.receiveShadow = true;
  archGroup.add(mainFloor);

  // Listening lounge rug under central station
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0x1b4332,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.0), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.2, 0.006, 1.35);
  archGroup.add(rug);

  // Back Acoustic Slat Wall + Side Cutaway Walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.8, 3.1, 0.22), wallMat);
  backWall.position.set(0, 1.55, -4.55);
  backWall.receiveShadow = true;
  archGroup.add(backWall);

  const feltPanel = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.6, 0.05), feltMat);
  feltPanel.position.set(0, 1.45, -4.41);
  archGroup.add(feltPanel);

  // Instanced acoustic wood diffuser slats on back wall (34 vertical oak slats)
  const slatGeo = new THREE.BoxGeometry(0.08, 2.52, 0.06);
  const slats = new THREE.InstancedMesh(slatGeo, oakMat, 34);
  const slatDummy = new THREE.Object3D();
  for (let i = 0; i < 34; i += 1) {
    slatDummy.position.set(-3.2 + i * 0.194, 1.45, -4.36);
    slatDummy.updateMatrix();
    slats.setMatrixAt(i, slatDummy.matrix);
  }
  slats.computeBoundingSphere();
  archGroup.add(slats);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.75, 8.2), wallMat);
  leftWall.position.set(-5.8, 1.38, -0.35);
  leftWall.receiveShadow = true;
  archGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.75, 8.2), wallMat);
  rightWall.position.set(5.8, 1.38, -0.35);
  rightWall.receiveShadow = true;
  archGroup.add(rightWall);

  // Entrance portal & Sala de Música sign (cutaway low front rail)
  for (const sx of [-4.2, -1.8, 1.8, 4.2]) {
    const postH = Math.abs(sx) < 2.1 ? 2.3 : 0.95;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, postH, 0.12), matteBlackMat);
    post.position.set(sx, postH / 2, 3.75);
    archGroup.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.06, 0.08), brassMat);
  rail.position.set(0, 0.95, 3.75);
  archGroup.add(rail);

  const portalTex = createMusicSignTexture(
    'Sector Acústico · Nota al Pie',
    'SALA DE MÚSICA Y AUDIO',
    '#1F1D1A',
    '#FAF9F6',
    maxAnisotropy
  );
  const portalHeader = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 0.48, 0.24),
    matteBlackMat
  );
  portalHeader.position.set(0, 2.34, 3.75);
  const portalSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.44),
    new THREE.MeshStandardMaterial({ map: portalTex, roughness: 0.35 })
  );
  portalSign.position.set(0, 2.34, 3.88);
  archGroup.add(portalHeader, portalSign);

  // 3. Stations + Layer-1 Hit Proxies
  const stationHandles = new Map<MusicStationId, MusicStationVisualHandle>();
  const hitMeshes: THREE.Mesh[] = [];

  function registerStation(station: MusicStationDefinition, group: THREE.Group): void {
    group.position.set(station.center[0], 0, station.center[2]);
    scene.add(group);

    const { mesh: ringMesh, material: ringMaterial } = buildStationRing(
      station.footprint[0],
      station.footprint[1],
      station.accentHex
    );
    ringMesh.position.set(station.center[0], 0.014, station.center[2]);
    scene.add(ringMesh);

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(station.footprint[0], 2.3, station.footprint[1]),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(station.center[0], 1.15, station.center[2]);
    hitMesh.layers.set(1);
    hitMesh.userData.stationId = station.id;
    scene.add(hitMesh);

    hitMeshes.push(hitMesh);
    stationHandles.set(station.id, {
      station,
      group,
      hitMesh,
      ringMesh,
      ringMaterial,
    });
  }

  // --- STATION M1: VINILOS Y DISCOS ---
  {
    const station = MUSIC_STATIONS[0];
    const group = new THREE.Group();

    const createFlipBin = (bz: number) => {
      const bin = new THREE.Group();
      bin.position.set(0.35, 0, bz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 1.35), oakMat);
      base.position.y = 0.36;
      base.castShadow = true;
      base.receiveShadow = true;
      const tray = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.32, 1.25), walnutMat);
      tray.position.y = 0.86;
      tray.castShadow = true;
      bin.add(base, tray);
      return bin;
    };
    group.add(createFlipBin(-0.95));
    group.add(createFlipBin(0.95));

    // Instanced angled vinyl LP sleeves inside both flip bins (24 sleeves)
    const lpGeo = new THREE.BoxGeometry(0.46, 0.44, 0.035);
    const lpMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48 });
    const lpInst = new THREE.InstancedMesh(lpGeo, lpMat, 24);
    const dummy = new THREE.Object3D();
    const lpColors = [0x1b4332, 0xb45309, 0x1e3a8a, 0x9d174d, 0x0f766e, 0x3f3f46];
    const c = new THREE.Color();
    let idx = 0;
    for (const bz of [-0.95, 0.95]) {
      for (const sideX of [-0.25, 0.25]) {
        for (let r = 0; r < 6; r += 1) {
          dummy.position.set(0.35 + sideX, 1.05, bz - 0.42 + r * 0.16);
          dummy.rotation.set(-0.22, 0, 0);
          dummy.updateMatrix();
          lpInst.setMatrixAt(idx, dummy.matrix);
          c.setHex(lpColors[(idx + r) % lpColors.length]);
          lpInst.setColorAt(idx, c);
          idx += 1;
        }
      }
    }
    lpInst.computeBoundingSphere();
    group.add(lpInst);

    // Wall Vinyl & CD Display Shelf on left wall
    const wallRack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.8, 3.4), walnutMat);
    wallRack.position.set(-1.15, 1.15, 0);
    wallRack.castShadow = true;
    group.add(wallRack);

    for (let d = 0; d < 4; d += 1) {
      const dz = -1.15 + d * 0.76;
      const sleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.44, 0.44),
        new THREE.MeshStandardMaterial({ color: lpColors[d % lpColors.length], roughness: 0.45 })
      );
      sleeve.position.set(-0.98, 1.55, dz);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 18), matteBlackMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.set(-0.97, 1.55, dz + 0.14);
      const cdBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.22, 0.24),
        new THREE.MeshStandardMaterial({ color: lpColors[(d + 2) % lpColors.length], roughness: 0.4 })
      );
      cdBox.position.set(-0.98, 0.96, dz);
      group.add(sleeve, disc, cdBox);
    }

    const signTex = createMusicSignTexture(
      station.zoneCode,
      'VINILOS Y DISCOS',
      '#1B4332',
      '#FAF9F6',
      maxAnisotropy
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.4, 1.8),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(-1.12, 2.3, 0);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);

    registerStation(station, group);
  }

  // --- STATION M2: PARLANTES Y AUDIO HI-FI ---
  {
    const station = MUSIC_STATIONS[1];
    const group = new THREE.Group();

    const podiumLow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 1.2), oakMat);
    podiumLow.position.set(0, 0.28, 0);
    podiumLow.castShadow = true;
    podiumLow.receiveShadow = true;
    const podiumHigh = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.36, 0.72), walnutMat);
    podiumHigh.position.set(0, 0.74, -0.15);
    podiumHigh.castShadow = true;
    group.add(podiumLow, podiumHigh);

    // Pair of composite walnut Hi-Fi bookshelf speakers
    for (const sx of [-0.72, 0.72]) {
      const spk = new THREE.Group();
      spk.position.set(sx, 0.92, -0.12);

      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.74, 0.4), walnutMat);
      cabinet.position.y = 0.37;
      cabinet.castShadow = true;
      const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.66, 0.03), matteBlackMat);
      baffle.position.set(0, 0.37, 0.195);
      const wooferRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.018, 10, 20), brassMat);
      wooferRing.position.set(0, 0.27, 0.215);
      const wooferCone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.04, 0.04, 18),
        new THREE.MeshStandardMaterial({ color: 0xd6b88d, roughness: 0.55 })
      );
      wooferCone.rotation.x = Math.PI / 2;
      wooferCone.position.set(0, 0.27, 0.2);
      const tweeter = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 14), matteBlackMat);
      tweeter.rotation.x = Math.PI / 2;
      tweeter.position.set(0, 0.52, 0.205);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), brassMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 0.1, 0.215);

      spk.add(cabinet, baffle, wooferRing, wooferCone, tweeter, dial);
      group.add(spk);
    }

    // Center cylindrical forest-green portable Bluetooth speaker
    const portSpk = new THREE.Group();
    portSpk.position.set(0, 0.56, 0.36);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 18), forestMat);
    body.position.y = 0.16;
    body.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.05, 18), silverMat);
    cap.position.y = 0.025;
    portSpk.add(body, cap);
    group.add(portSpk);

    const signTex = createMusicSignTexture(
      station.zoneCode,
      'PARLANTES Y AUDIO',
      '#B45309',
      '#FFFFFF',
      maxAnisotropy
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.42, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 2.22, -0.45);
    group.add(sign);

    registerStation(station, group);
  }

  // --- STATION M3: BANDEJAS Y ESTACIÓN DE ESCUCHA ---
  {
    const station = MUSIC_STATIONS[2];
    const group = new THREE.Group();

    const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.05), walnutMat);
    barTop.position.set(0, 0.96, 0);
    barTop.castShadow = true;
    barTop.receiveShadow = true;
    group.add(barTop);

    const barBody = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.92, 0.78), oakMat);
    barBody.position.set(0, 0.46, 0);
    barBody.castShadow = true;
    group.add(barBody);

    // Detailed multi-part Turntable on the listening bar
    const ttGroup = new THREE.Group();
    ttGroup.position.set(-0.35, 1.0, 0);
    const plinthTt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.6), walnutMat);
    plinthTt.position.y = 0.055;
    plinthTt.castShadow = true;
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.03, 24), silverMat);
    platter.position.set(-0.06, 0.125, 0);
    const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.015, 24), matteBlackMat);
    vinyl.position.set(-0.06, 0.145, 0);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.018, 18), forestMat);
    label.position.set(-0.06, 0.148, 0);
    const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.05, 12), brassMat);
    armBase.position.set(0.24, 0.13, -0.16);
    const tonearm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), matteBlackMat);
    tonearm.rotation.x = Math.PI / 2;
    tonearm.rotation.z = 0.25;
    tonearm.position.set(0.18, 0.175, 0.0);
    ttGroup.add(plinthTt, platter, vinyl, label, armBase, tonearm);
    group.add(ttGroup);

    // Preamp / stereo receiver next to turntable
    const ampBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.46), matteBlackMat);
    ampBody.position.set(0.62, 1.09, 0);
    ampBody.castShadow = true;
    const vuMeter = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.07, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xffd27d, emissive: 0xd97706, emissiveIntensity: 0.75 })
    );
    vuMeter.position.set(0.55, 1.1, 0.235);
    group.add(ampBody, vuMeter);

    // Two barstools in front of listening counter
    for (const bx of [-0.65, 0.65]) {
      const stool = new THREE.Group();
      stool.position.set(bx, 0, 0.88);
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), walnutMat);
      seat.position.y = 0.66;
      seat.castShadow = true;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.64, 10), matteBlackMat);
      stem.position.y = 0.32;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 14), brassMat);
      foot.position.y = 0.02;
      stool.add(seat, stem, foot);
      group.add(stool);
    }

    const signTex = createMusicSignTexture(
      station.zoneCode,
      'BANDEJAS Y ESCUCHA',
      '#0F766E',
      '#FFFFFF',
      maxAnisotropy
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.38, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0, 1.85, -0.35);
    group.add(sign);

    registerStation(station, group);
  }

  // --- STATION M4: AURICULARES Y ACCESORIOS ---
  {
    const station = MUSIC_STATIONS[3];
    const group = new THREE.Group();

    const credenza = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.88, 3.2), oakMat);
    credenza.position.set(0.25, 0.44, 0);
    credenza.castShadow = true;
    credenza.receiveShadow = true;
    group.add(credenza);

    // 3 multi-part studio headphones on oak stands
    for (let h = 0; h < 3; h += 1) {
      const hz = -1.0 + h * 1.0;
      const hpGroup = new THREE.Group();
      hpGroup.position.set(0.22, 0.88, hz);

      const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), walnutMat);
      standBase.position.y = 0.02;
      const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), oakMat);
      standPost.position.y = 0.25;
      const headband = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.024, 8, 18, Math.PI),
        matteBlackMat
      );
      headband.position.y = 0.46;
      headband.rotation.y = Math.PI / 2;

      for (const sideZ of [-0.14, 0.14]) {
        const earcup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14), matteBlackMat);
        earcup.rotation.x = Math.PI / 2;
        earcup.position.set(0, 0.34, sideZ);
        const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.065, 12), brassMat);
        trim.rotation.x = Math.PI / 2;
        trim.position.set(0, 0.34, sideZ);
        hpGroup.add(earcup, trim);
      }

      hpGroup.add(standBase, standPost, headband);
      group.add(hpGroup);
    }

    const signTex = createMusicSignTexture(
      station.zoneCode,
      'AURICULARES',
      '#1D4ED8',
      '#FFFFFF',
      maxAnisotropy
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.4, 1.8),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.38 })
    );
    sign.position.set(0.75, 2.25, 0);
    sign.rotation.y = -Math.PI / 2;
    group.add(sign);

    registerStation(station, group);
  }

  // 4. Composite 3D Locator Pin
  const locatorGroup = new THREE.Group();
  locatorGroup.visible = false;

  const locatorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 28),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.3,
      transparent: true,
      opacity: 0.88,
    })
  );
  locatorRing.rotation.x = -Math.PI / 2;
  locatorRing.position.y = 0.03;
  locatorGroup.add(locatorRing);

  const locatorBeacon = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 10), brassMat);
  stem.position.y = 0.17;
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.48,
      roughness: 0.25,
      metalness: 0.35,
    })
  );
  diamond.position.y = 0.52;
  const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 10, 24), brassMat);
  capRing.position.y = 0.52;
  capRing.rotation.x = Math.PI / 2;
  locatorBeacon.add(stem, diamond, capRing);
  locatorBeacon.position.y = 1.5;
  locatorGroup.add(locatorBeacon);
  scene.add(locatorGroup);

  const applyTheme = (isDark: boolean) => {
    const bgHex = isDark ? 0x121110 : 0xf4f0e8;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 18, 40);
    scene.environmentIntensity = isDark ? 0.28 : 0.85;
    floorMat.color.setHex(isDark ? 0x62574a : 0xffffff);
    wallMat.color.setHex(isDark ? 0x201e1b : 0xf1ece3);
    plinthMat.color.setHex(isDark ? 0x171513 : 0xc2bab0);
    hemiLight.intensity = isDark ? 0.36 : 0.82;
    keyLight.intensity = isDark ? 0.82 : 1.48;
    rimLight.intensity = isDark ? 0.34 : 0.52;
    listeningGlow.intensity = isDark ? 2.2 : 1.4;
  };

  const updateVisualStates = (params: {
    activeStationId: MusicStationId | null;
    hoveredStationId: MusicStationId | null;
    matchingStationIds: Set<MusicStationId>;
    locatorPin: [number, number, number] | null;
  }) => {
    for (const [id, handle] of stationHandles.entries()) {
      const isSelected = params.activeStationId === id;
      const isHovered = params.hoveredStationId === id;
      const isMatched = params.matchingStationIds.has(id);

      if (isSelected) {
        handle.ringMaterial.opacity = 0.95;
        handle.ringMaterial.emissiveIntensity = 0.72;
      } else if (isHovered) {
        handle.ringMaterial.opacity = 0.78;
        handle.ringMaterial.emissiveIntensity = 0.52;
      } else if (isMatched) {
        handle.ringMaterial.opacity = 0.62;
        handle.ringMaterial.emissiveIntensity = 0.38;
      } else {
        handle.ringMaterial.opacity = 0.25;
        handle.ringMaterial.emissiveIntensity = 0.12;
      }
    }

    if (params.locatorPin) {
      locatorGroup.visible = true;
      locatorGroup.position.set(params.locatorPin[0], 0, params.locatorPin[2]);
      locatorBeacon.position.y = params.locatorPin[1] - 0.3;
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
      if (mesh.geometry) geometries.add(mesh.geometry);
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
    stationHandles,
    hitMeshes,
    locatorGroup,
    applyTheme,
    updateVisualStates,
    dispose,
  };
}
