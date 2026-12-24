import * as THREE from 'three';
import { Team, WeaponId } from '../types';

export interface WeaponViewmodels {
  root: THREE.Group;
  ak47: THREE.Group;
  pistol: THREE.Group;
  muzzleFlash: THREE.Mesh;
  setActive: (weapon: WeaponId) => void;
}

/**
 * Distinct first-person AK-47 (wood stock + curved mag) and Pistol sidearm viewmodels.
 */
export function createWeaponViewmodels(): WeaponViewmodels {
  const root = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e222a,
    metalness: 0.78,
    roughness: 0.3,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    roughness: 0.65,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8f4e27,
    roughness: 0.62,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6a82e,
    metalness: 0.55,
    roughness: 0.35,
  });

  // -------- AK-47 VIEWMODEL --------
  const ak47 = new THREE.Group();
  // Receiver
  const akBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.42), steelMat);
  akBody.position.set(0, 0, -0.18);
  ak47.add(akBody);
  // Wooden upper & lower handguard
  const akGuard = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.28), woodMat);
  akGuard.position.set(0, 0.004, -0.49);
  ak47.add(akGuard);
  // Wooden rear stock
  const akStock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, 0.26), woodMat);
  akStock.position.set(0, -0.02, 0.14);
  akStock.rotation.x = 0.08;
  ak47.add(akStock);
  // Gas tube + barrel
  const akTube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8), steelMat);
  akTube.rotation.x = Math.PI / 2;
  akTube.position.set(0, 0.056, -0.49);
  ak47.add(akTube);
  const akBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.36, 10), steelMat);
  akBarrel.rotation.x = Math.PI / 2;
  akBarrel.position.set(0, 0.015, -0.76);
  ak47.add(akBarrel);
  // Iconic front sight post
  const akSight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.065, 0.022), steelMat);
  akSight.position.set(0, 0.055, -0.88);
  ak47.add(akSight);
  // Curved banana magazine (two angled segments)
  const magTop = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.13, 0.072), steelMat);
  magTop.position.set(0, -0.1, -0.25);
  magTop.rotation.x = 0.22;
  ak47.add(magTop);
  const magBot = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.12, 0.068), brassMat);
  magBot.position.set(0, -0.19, -0.29);
  magBot.rotation.x = 0.45;
  ak47.add(magBot);
  root.add(ak47);

  // -------- PISTOL VIEWMODEL --------
  const pistol = new THREE.Group();
  // Frame
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.056, 0.26), darkPolymer);
  pFrame.position.set(0, -0.015, -0.24);
  pistol.add(pFrame);
  // Steel slide + gold trim line
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.28), steelMat);
  pSlide.position.set(0, 0.032, -0.24);
  pistol.add(pSlide);
  const pTrim = new THREE.Mesh(new THREE.BoxGeometry(0.053, 0.009, 0.24), brassMat);
  pTrim.position.set(0, 0.034, -0.24);
  pistol.add(pTrim);
  // Grip angled back
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.15, 0.068), darkPolymer);
  pGrip.position.set(0, -0.09, -0.16);
  pGrip.rotation.x = -0.22;
  pistol.add(pGrip);
  // Glowing iron sight dot
  const pDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.006, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x38f2ff }),
  );
  pDot.position.set(0, 0.061, -0.35);
  pistol.add(pDot);
  pistol.visible = false;
  root.add(pistol);

  // Shared muzzle flash cone
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 7), flashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.02, -0.96);
  root.add(muzzleFlash);

  const setActive = (weapon: WeaponId) => {
    const isAk = weapon === 'ak47';
    ak47.visible = isAk;
    pistol.visible = !isAk;
    muzzleFlash.position.set(0, isAk ? 0.02 : 0.035, isAk ? -0.98 : -0.45);
    muzzleFlash.scale.setScalar(isAk ? 1 : 0.68);
  };

  root.position.set(0.27, -0.24, -0.34);
  return { root, ak47, pistol, muzzleFlash, setActive };
}

export interface RemotePlayerRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  head: THREE.Mesh;
  body: THREE.Mesh;
  setHp: (ratio: number) => void;
  tagSprite: THREE.Sprite;
  hitMeshes: THREE.Object3D[];
}

function makeNameTagTexture(name: string, team: Team) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = team === 'red' ? 'rgba(153, 27, 27, 0.85)' : 'rgba(30, 64, 175, 0.85)';
  ctx.fillRect(10, 8, 236, 40);
  ctx.strokeStyle = team === 'red' ? '#f87171' : '#60a5fa';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 8, 236, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14).toUpperCase(), 128, 29);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRemotePlayerRig(
  playerId: string,
  name: string,
  team: Team,
): RemotePlayerRig {
  const group = new THREE.Group();
  const jerseyColor = team === 'red' ? 0xdc2626 : 0x2563eb;
  const vestColor = team === 'red' ? 0x7f1d1d : 0x1e3a8a;
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9926b, roughness: 0.72 });
  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.6 });
  const vestMat = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.7 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x272a33, roughness: 0.82 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x17191f, metalness: 0.7, roughness: 0.35 });

  // Torso
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.34), jerseyMat);
  body.position.y = 1.16;
  body.castShadow = true;
  body.userData = { playerId, headshot: false };
  group.add(body);

  // Tactical vest overlay
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.38), vestMat);
  vest.position.y = 1.2;
  vest.castShadow = true;
  group.add(vest);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.38), skinMat);
  head.position.y = 1.76;
  head.castShadow = true;
  head.userData = { playerId, headshot: true };
  group.add(head);

  // Team cap/band
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.14, 0.42), vestMat);
  cap.position.set(0, 1.94, -0.02);
  group.add(cap);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.24, 0.76, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.17, 0.38, 0);
  leftLeg.castShadow = true;
  leftLeg.userData = { playerId, headshot: false };
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.17, 0.38, 0);
  rightLeg.castShadow = true;
  rightLeg.userData = { playerId, headshot: false };
  group.add(rightLeg);

  // Rifle in right hand
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.62), gunMat);
  gun.position.set(0.38, 1.22, -0.32);
  group.add(gun);

  // Floating Name Tag
  const tagMat = new THREE.SpriteMaterial({
    map: makeNameTagTexture(name, team),
    transparent: true,
  });
  const tagSprite = new THREE.Sprite(tagMat);
  tagSprite.scale.set(1.5, 0.34, 1);
  tagSprite.position.set(0, 2.38, 0);
  group.add(tagSprite);

  // Health bar: one camera-facing sprite, so the colour and black backing can never drift apart
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 128;
  hpCanvas.height = 16;
  const hpTexture = new THREE.CanvasTexture(hpCanvas);
  const setHp = (ratio: number) => {
    const ctx = hpCanvas.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 128, 16);
    ctx.fillStyle = team === 'red' ? '#ef4444' : '#3b82f6';
    ctx.fillRect(2, 2, 124 * Math.max(0, Math.min(1, ratio)), 12);
    hpTexture.needsUpdate = true;
  };
  setHp(1);
  const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTexture }));
  hpSprite.scale.set(1, 0.125, 1);
  hpSprite.position.set(0, 2.14, 0);
  group.add(hpSprite);

  return {
    group,
    leftLeg,
    rightLeg,
    head,
    body,
    setHp,
    tagSprite,
    hitMeshes: [body, head, leftLeg, rightLeg],
  };
}
