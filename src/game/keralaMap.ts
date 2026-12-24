import * as THREE from 'three';
import {
  COCONUT_TREES,
  ELECTRIC_POLES,
  HOUSES,
  MAP_HALF_D,
  MAP_HALF_W,
  WALL_COLLIDERS,
} from './mapLayout';
import {
  createAsphaltTexture,
  createEarthTexture,
  createLateriteWallTexture,
  createMangaloreRoofTexture,
  createPlasterTexture,
  createSignTexture,
} from './textures';

export interface BuiltMap {
  root: THREE.Group;
  bulletColliders: THREE.Object3D[];
  swayingCanopies: THREE.Object3D[];
  barrierMeshes: THREE.Object3D[];
}

function addShadow(mesh: THREE.Mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function createAutoRickshaw(): THREE.Group {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.45 });
  const green = new THREE.MeshStandardMaterial({ color: 0x1e6b3a, roughness: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.78 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x99d8ea,
    transparent: true,
    opacity: 0.58,
    roughness: 0.15,
  });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9ba4ad, metalness: 0.6, roughness: 0.3 });

  // Lower green body
  const base = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.9), green));
  base.position.set(0, 0.56, 0);
  g.add(base);

  // Upper yellow cabin
  const mid = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.65, 2.15), yellow));
  mid.position.set(0, 1.15, 0.25);
  g.add(mid);

  // Black curved roof canopy
  const roof = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.26, 2.55), black));
  roof.position.set(0, 1.72, 0.12);
  g.add(roof);

  // Corner cabin posts
  const postGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
  [
    [-0.78, 1.45, -0.78],
    [0.78, 1.45, -0.78],
    [-0.78, 1.45, 1.25],
    [0.78, 1.45, 1.25],
  ].forEach(([px, py, pz]) => {
    const p = new THREE.Mesh(postGeo, black);
    p.position.set(px, py, pz);
    g.add(p);
  });

  // Front windshield
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 0.08), glass);
  ws.position.set(0, 1.38, -1.04);
  ws.rotation.x = 0.2;
  g.add(ws);

  // Front nose & headlight
  const nose = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.52, 0.45), yellow));
  nose.position.set(0, 0.62, -1.42);
  g.add(nose);
  const lamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd166, emissiveIntensity: 0.7 }),
  );
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 0.72, -1.66);
  g.add(lamp);

  // 3 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12);
  [
    [0, 0.28, -1.25],
    [-0.86, 0.28, 0.92],
    [0.86, 0.28, 0.92],
  ].forEach(([wx, wy, wz]) => {
    const w = addShadow(new THREE.Mesh(wheelGeo, black));
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 8), metal);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(wx, wy, wz);
    g.add(hub);
  });

  return g;
}

function createKeralaMiniBus(): THREE.Group {
  const g = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.45 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb8352a, roughness: 0.42 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0xe3a82b, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x263847, roughness: 0.18, metalness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.85 });

  // Lower body
  const lower = addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 5.6), red));
  lower.position.set(0, 0.92, 0);
  g.add(lower);
  // Mid stripe
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.22, 5.62), stripe);
  band.position.set(0, 1.48, 0);
  g.add(band);
  // Upper cabin
  const upper = addShadow(new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.96, 5.55), cream));
  upper.position.set(0, 2.04, 0);
  g.add(upper);
  // Windows band
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.62, 4.9), glass);
  win.position.set(0, 2.02, -0.05);
  g.add(win);
  // Front windshield
  const fwin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 0.08), glass);
  fwin.position.set(0, 2.0, -2.79);
  g.add(fwin);
  // Route board
  const signTex = createSignTexture('#1d2d3a', '#f4c430', 'KERALA EXPRESS', 'KOCHI — ALUVA', '#ffe9a8');
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.38),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  board.position.set(0, 2.38, -2.81);
  board.rotation.y = Math.PI;
  g.add(board);

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
  [
    [-1.12, 0.42, -1.75],
    [1.12, 0.42, -1.75],
    [-1.12, 0.42, 1.75],
    [1.12, 0.42, 1.75],
  ].forEach(([wx, wy, wz]) => {
    const w = addShadow(new THREE.Mesh(wGeo, tireMat));
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  });

  return g;
}

function createCoconutTree(
  h: number,
  leanX: number,
  leanZ: number,
): { group: THREE.Group; canopy: THREE.Group } {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f523b, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d32,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 0.7 });

  const segs = 9;
  let lastX = 0;
  let lastY = 0;
  let lastZ = 0;

  for (let i = 0; i < segs; i += 1) {
    const t = (i + 0.5) / segs;
    const tNext = (i + 1) / segs;
    const rBot = 0.34 - t * 0.14;
    const rTop = 0.31 - t * 0.14;
    const segH = h / segs;
    const cx = leanX * Math.pow(tNext, 1.5);
    const cy = (i + 1) * segH;
    const cz = leanZ * Math.pow(tNext, 1.5);

    const mesh = addShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.14, 7), trunkMat),
      true,
      false,
    );
    mesh.position.set((lastX + cx) / 2, (lastY + cy) / 2, (lastZ + cz) / 2);
    mesh.rotation.z = -(cx - lastX) / segH;
    mesh.rotation.x = (cz - lastZ) / segH;
    group.add(mesh);

    lastX = cx;
    lastY = cy;
    lastZ = cz;
  }

  const canopy = new THREE.Group();
  canopy.position.set(lastX, lastY - 0.1, lastZ);

  // Coconut cluster
  for (let c = 0; c < 4; c += 1) {
    const angle = (c / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), nutMat);
    nut.position.set(Math.cos(angle) * 0.25, -0.22, Math.sin(angle) * 0.25);
    canopy.add(nut);
  }

  // Drooping palm fronds
  const frondCount = 9;
  for (let f = 0; f < frondCount; f += 1) {
    const angle = (f / frondCount) * Math.PI * 2;
    const frondHolder = new THREE.Group();
    frondHolder.rotation.y = angle;
    const tilt = f % 2 === 0 ? 0.38 : 0.72;

    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.62, 4.1, 4), leafMat);
    blade.scale.set(1.0, 1.0, 0.22);
    blade.position.set(0, 0.28, 1.85);
    blade.rotation.x = Math.PI / 2 + tilt * 0.52;
    blade.castShadow = true;
    frondHolder.add(blade);
    canopy.add(frondHolder);
  }

  group.add(canopy);
  return { group, canopy };
}

export function buildKeralaMap(scene: THREE.Scene): BuiltMap {
  const root = new THREE.Group();
  const bulletColliders: THREE.Object3D[] = [];
  const swayingCanopies: THREE.Object3D[] = [];

  // Sky & Atmosphere — warm golden-hour Kerala afternoon
  scene.background = new THREE.Color(0x88b9d9);
  scene.fog = new THREE.FogExp2(0xd8c9ae, 0.0095);

  const hemi = new THREE.HemisphereLight(0xfff1d6, 0x5d4b37, 0.92);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe1a8, 1.55);
  sun.position.set(34, 48, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  // Subtle sky dome gradient
  const skyGeo = new THREE.SphereGeometry(120, 20, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3a7ca5) },
      horizonColor: { value: new THREE.Color(0xf2d09c) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = pow(max(h, 0.0), 0.58);
        gl_FragColor = vec4(mix(horizonColor, topColor, t), 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Ground: Warm Kerala red-earth base + main paved asphalt road
  const earthMat = new THREE.MeshStandardMaterial({
    map: createEarthTexture(14, 16),
    roughness: 0.96,
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_HALF_W * 2.6, MAP_HALF_D * 2.6),
    earthMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  bulletColliders.push(ground);

  const asphaltMat = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture(1, 9),
    roughness: 0.88,
  });
  const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.5, MAP_HALF_D * 2), asphaltMat);
  mainRoad.rotation.x = -Math.PI / 2;
  mainRoad.position.set(1.5, 0.02, 0);
  mainRoad.receiveShadow = true;
  root.add(mainRoad);

  const crossRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 6.2),
    new THREE.MeshStandardMaterial({ map: createAsphaltTexture(1, 5), roughness: 0.88 }),
  );
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.rotation.z = Math.PI / 2;
  crossRoad.position.set(0, 0.025, 0);
  crossRoad.receiveShadow = true;
  root.add(crossRoad);

  // Subtle green tropical grass patches along edges
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b7438, roughness: 0.95 });
  [
    [-19, -29, 10, 8],
    [-19, 29, 10, 8],
    [19, -30, 10, 8],
    [19, 30, 10, 8],
  ].forEach(([gx, gz, gw, gd]) => {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), grassMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(gx, 0.015, gz);
    patch.receiveShadow = true;
    root.add(patch);
  });

  // Kerala Houses with Mangalore-tile roofs, doors, windows & verandas
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x3b261a, roughness: 0.8 });
  const winGlass = new THREE.MeshStandardMaterial({ color: 0x1d2e38, roughness: 0.25 });

  HOUSES.forEach((h) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(h.x, 0, h.z);

    const wallMat = new THREE.MeshStandardMaterial({
      map: createPlasterTexture(h.wallColor),
      roughness: 0.86,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: h.trimColor, roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({
      map: createMangaloreRoofTexture(h.roofColor, 3, 2),
      roughness: 0.78,
    });

    const body = addShadow(new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), wallMat));
    body.position.y = h.h / 2;
    hGroup.add(body);
    bulletColliders.push(body);

    // Painted plinth base
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.35, 0.55, h.d + 0.35), trimMat);
    plinth.position.y = 0.275;
    hGroup.add(plinth);

    // Sloped pyramid Mangalore-tile roof
    const roof = addShadow(
      new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.76, 2.5, 4),
        roofMat,
      ),
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(h.w / Math.max(h.w, h.d), 1, h.d / Math.max(h.w, h.d));
    roof.position.y = h.h + 1.15;
    hGroup.add(roof);

    // Doors & shuttered windows facing the center road
    const dir = h.x < 0 ? 1 : -1;
    if (Math.abs(h.x) > 4) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 1.15), darkWood);
      door.position.set(dir * (h.w / 2 + 0.02), 1.3, 0);
      hGroup.add(door);

      [-2.6, 2.6].forEach((wz) => {
        if (Math.abs(wz) < h.d / 2 - 1.2) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.35, 1.2), trimMat);
          frame.position.set(dir * (h.w / 2 + 0.02), 2.5, wz);
          hGroup.add(frame);
          const pane = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 0.88), winGlass);
          pane.position.set(dir * (h.w / 2 + 0.03), 2.5, wz);
          hGroup.add(pane);
        }
      });

      // Classic veranda awning
      if (h.verandaSide) {
        const awn = addShadow(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, h.d - 1.2), roofMat));
        awn.position.set(dir * (h.w / 2 + 0.75), 3.15, 0);
        awn.rotation.z = dir * -0.28;
        hGroup.add(awn);
      }
    }

    root.add(hGroup);
  });

  // Render Cover Walls, Crates, Tea Shop, Bus Stop
  const lateriteMat = new THREE.MeshStandardMaterial({
    map: createLateriteWallTexture(2, 1),
    roughness: 0.92,
  });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x9b7245, roughness: 0.86 });
  const perimeterMat = new THREE.MeshStandardMaterial({ color: 0xcabaa1, roughness: 0.9 });
  const tealWood = new THREE.MeshStandardMaterial({ color: 0x1d6878, roughness: 0.65 });
  const teaRoofMat = new THREE.MeshStandardMaterial({
    map: createMangaloreRoofTexture('#A33E24', 3, 2),
    roughness: 0.74,
  });

  WALL_COLLIDERS.forEach((b) => {
    if (b.id.startsWith('auto') || b.id.startsWith('van')) return; // custom vehicle meshes below
    let mat = lateriteMat;
    if (b.id.startsWith('bound')) mat = perimeterMat;
    else if (b.id.includes('crate')) mat = crateMat;
    else if (b.id === 'tea-counter') mat = tealWood;

    const mesh = addShadow(new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat));
    mesh.position.set(b.x, b.y + b.h / 2, b.z);
    root.add(mesh);
    bulletColliders.push(mesh);
  });

  // ICONIC LANDMARK: Kerala Tea Shop (Chayakkada) Roof, Pillars, Light & Signboard
  const teaGroup = new THREE.Group();
  teaGroup.position.set(21.2, 0, -2);
  const teaRoof = addShadow(new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.28, 10.6), teaRoofMat));
  teaRoof.position.set(-0.6, 3.85, 0);
  teaRoof.rotation.z = 0.22;
  teaGroup.add(teaRoof);
  // Teal wooden columns
  [-4.4, -1.5, 1.5, 4.4].forEach((pz) => {
    const col = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 0.24), tealWood));
    col.position.set(-3.4, 1.8, pz);
    teaGroup.add(col);
  });
  // Glowing warm bulb inside shop
  const teaBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe49e }),
  );
  teaBulb.position.set(-1.2, 3.25, 0);
  teaGroup.add(teaBulb);
  const teaLight = new THREE.PointLight(0xffcb77, 1.4, 13);
  teaLight.position.set(-1.2, 3.1, 0);
  teaGroup.add(teaLight);

  // Authentic Tea Glasses (ചായ ഗ്ലാസ്സ്) & Brass Samovar on the counter
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe6f7ff,
    transparent: true,
    opacity: 0.72,
    roughness: 0.12,
  });
  const teaLiquidMat = new THREE.MeshStandardMaterial({ color: 0xb96828, roughness: 0.35 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a437, metalness: 0.78, roughness: 0.28 });

  // Brass samovar
  const samovar = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.56, 10), brassMat));
  samovar.position.set(-1.6, 1.46, -1.5);
  teaGroup.add(samovar);
  // Row of small Kerala tea glasses
  [-0.5, -0.15, 0.2, 0.55].forEach((gz) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 8), glassMat);
    cup.position.set(-1.55, 1.25, gz);
    teaGroup.add(cup);
    const chai = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.08, 8), teaLiquidMat);
    chai.position.set(-1.55, 1.22, gz);
    teaGroup.add(chai);
  });
  // Long wooden tea bench out front
  const benchTop = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 3.6), darkWood));
  benchTop.position.set(-3.1, 0.48, 0);
  teaGroup.add(benchTop);
  [-1.5, 1.5].forEach((lz) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.12), darkWood);
    leg.position.set(-3.1, 0.23, lz);
    teaGroup.add(leg);
  });

  // Tea Shop Malayalam Signboard facing main road
  const teaSignTex = createSignTexture(
    '#0E5566',
    '#F4C430',
    'ചായക്കട',
    'CHAYA & SNACKS · സുരേഷേട്ടൻ',
    '#FFF1C2',
  );
  const teaSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 1.45, 5.6),
    new THREE.MeshStandardMaterial({ map: teaSignTex, roughness: 0.4 }),
  );
  teaSign.position.set(-4.35, 3.76, 0);
  teaGroup.add(teaSign);
  root.add(teaGroup);

  // ICONIC LANDMARK: Small Kerala Bus Stop Shelter (Malayalam Board)
  const busGroup = new THREE.Group();
  busGroup.position.set(20.6, 0, 12.2);
  const shelterMat = new THREE.MeshStandardMaterial({ color: 0xd94e42, roughness: 0.55 });
  const canopyMesh = addShadow(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 8.2), shelterMat));
  canopyMesh.position.set(-0.2, 2.95, 0);
  canopyMesh.rotation.z = 0.08;
  busGroup.add(canopyMesh);
  [-3.4, 3.4].forEach((pz) => {
    const p = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 8), darkWood));
    p.position.set(-1.6, 1.45, pz);
    busGroup.add(p);
  });
  const busSignTex = createSignTexture(
    '#1D3B56',
    '#F5EDE0',
    'ബസ് സ്റ്റോപ്പ്',
    'തൃശ്ശൂർ  ⇄  കൊച്ചി',
    '#FFFFFF',
  );
  const busSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 1.05, 3.8),
    new THREE.MeshStandardMaterial({ map: busSignTex }),
  );
  busSign.position.set(-1.85, 3.45, 0);
  busGroup.add(busSign);
  root.add(busGroup);

  // നാട്ടുവഴി (Naattuvazhi) village lane signboard near West gully entrance
  const laneGroup = new THREE.Group();
  laneGroup.position.set(-10.4, 0, -2.5);
  const lanePost = addShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x3b424d })));
  lanePost.position.y = 1.2;
  laneGroup.add(lanePost);
  const laneTex = createSignTexture('#F4C430', '#1C1F24', 'നാട്ടുവഴി ←', 'NAATTUVAZHI', '#11151D');
  const laneBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.56, 0.08),
    new THREE.MeshStandardMaterial({ map: laneTex }),
  );
  laneBoard.position.set(0, 2.35, 0);
  laneGroup.add(laneBoard);
  root.add(laneGroup);

  // Traditional Malayalam Tharavadu Team Banners
  const redBannerTex = createSignTexture('#7F1D1D', '#F87171', 'വടക്കേ തറവാട്', 'NORTH TEAM · RED', '#FEE2E2');
  const redBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 2.3),
    new THREE.MeshBasicMaterial({ map: redBannerTex }),
  );
  redBanner.position.set(0, 4.45, -35.85);
  root.add(redBanner);

  const blueBannerTex = createSignTexture('#1E3A8A', '#60A5FA', 'തെക്കേ തറവാട്', 'SOUTH TEAM · BLUE', '#DBEAFE');
  const blueBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 2.3),
    new THREE.MeshBasicMaterial({ map: blueBannerTex }),
  );
  blueBanner.position.set(0, 4.45, 35.85);
  blueBanner.rotation.y = Math.PI;
  root.add(blueBanner);

  // Subtle Kerala festive street thoranam buntings across main road
  const buntingColors = [0xf4c430, 0xd94e42, 0x1d9ba8, 0xf5ede0];
  [-12, 12].forEach((bz) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-9.5, 6.2, bz),
      new THREE.Vector3(1.5, 5.15, bz),
      new THREE.Vector3(12.5, 6.2, bz),
    );
    const pts = curve.getPoints(18);
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3b2a20 })));
    for (let i = 1; i < pts.length - 1; i += 2) {
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.52, 3),
        new THREE.MeshBasicMaterial({ color: buntingColors[i % buntingColors.length] }),
      );
      flag.rotation.x = Math.PI;
      flag.position.set(pts[i].x, pts[i].y - 0.24, pts[i].z);
      root.add(flag);
    }
  });

  // Temporary Round Preparation Barriers blocking North & South courtyard exits
  const barrierMeshes: THREE.Object3D[] = [];
  const makeBarrier = (zPos: number, colorHex: number) => {
    const bg = new THREE.Group();
    bg.position.set(0, 0, zPos);
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(MAP_HALF_W * 1.95, 3.6, 0.28),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    wall.position.y = 1.8;
    bg.add(wall);
    // Crisp glowing stripe rails across the barrier
    [0.85, 1.85, 2.85].forEach((ry) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(MAP_HALF_W * 1.95, 0.08, 0.34),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 }),
      );
      rail.position.y = ry;
      bg.add(rail);
    });
    root.add(bg);
    barrierMeshes.push(bg);
  };
  makeBarrier(-21.2, 0xef4444); // വടക്കേ തറവാട് exit barrier
  makeBarrier(21.2, 0x3b82f6);  // തെക്കേ തറവാട് exit barrier

  // Parked Vehicles (matching exact collider locations in mapLayout.ts)
  const auto1 = createAutoRickshaw();
  auto1.position.set(-5.2, 0, -1.5);
  auto1.rotation.y = 0.08;
  root.add(auto1);
  bulletColliders.push(auto1);

  const auto2 = createAutoRickshaw();
  auto2.position.set(10.5, 0, 16.5);
  auto2.rotation.y = Math.PI - 0.12;
  root.add(auto2);
  bulletColliders.push(auto2);

  const van1 = createKeralaMiniBus();
  van1.position.set(9.2, 0, -15.5);
  root.add(van1);
  bulletColliders.push(van1);

  // Tall Coconut Trees swaying gently
  COCONUT_TREES.forEach((t) => {
    const { group, canopy } = createCoconutTree(t.h, t.leanX, t.leanZ);
    group.position.set(t.x, 0, t.z);
    root.add(group);
    swayingCanopies.push(canopy);
  });

  // Electric Poles + Sagging Power Wires
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7c7f82, roughness: 0.9 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1c1d21 });

  ELECTRIC_POLES.forEach((p) => {
    const pole = addShadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 7.6, 0.26), poleMat));
    pole.position.set(p.x, 3.8, p.z);
    root.add(pole);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.16), poleMat);
    cross.position.set(p.x, 7.1, p.z);
    root.add(cross);
  });

  // Connect sagging wires lengthwise and across the street
  const wirePairs: [number, number][] = [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
    [0, 3],
    [1, 4],
    [2, 5],
  ];
  wirePairs.forEach(([aIdx, bIdx]) => {
    const a = ELECTRIC_POLES[aIdx];
    const b = ELECTRIC_POLES[bIdx];
    const mid = new THREE.Vector3((a.x + b.x) / 2, 6.45, (a.z + b.z) / 2);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(a.x, 7.1, a.z),
      mid,
      new THREE.Vector3(b.x, 7.1, b.z),
    );
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(14));
    root.add(new THREE.Line(geo, wireMat));
  });

  scene.add(root);
  return { root, bulletColliders, swayingCanopies, barrierMeshes };
}
