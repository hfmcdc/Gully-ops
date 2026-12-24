import { Team } from '../types';

export interface BoxDef {
  id: string;
  x: number; // center X
  y: number; // bottom Y
  z: number; // center Z
  w: number; // width X
  h: number; // height Y
  d: number; // depth Z
  collide?: boolean;
  blocksBullets?: boolean;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  climbable?: boolean;
}

export const MAP_HALF_W = 34;
export const MAP_HALF_D = 40;

export const SPAWN_POINTS: Record<Team, { x: number; y: number; z: number; yaw: number }[]> = {
  red: [
    { x: -4, y: 0, z: -31, yaw: Math.PI },
    { x: 4, y: 0, z: -31, yaw: Math.PI },
    { x: -9, y: 0, z: -29, yaw: Math.PI },
    { x: 9, y: 0, z: -29, yaw: Math.PI },
  ],
  blue: [
    { x: -4, y: 0, z: 31, yaw: 0 },
    { x: 4, y: 0, z: 31, yaw: 0 },
    { x: -9, y: 0, z: 29, yaw: 0 },
    { x: 9, y: 0, z: 29, yaw: 0 },
  ],
};

export interface HouseDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wallColor: string;
  trimColor: string;
  roofColor: string;
  verandaSide?: 'east' | 'west' | 'north' | 'south';
}

export const HOUSES: HouseDef[] = [
  // West Narrow Gully Houses (North to South)
  {
    id: 'house-w1',
    x: -25,
    z: -24,
    w: 11,
    d: 12,
    h: 5.2,
    wallColor: '#E8C56E', // Kerala warm mustard
    trimColor: '#2B5B6C',
    roofColor: '#9E3E26',
    verandaSide: 'east',
  },
  {
    id: 'house-w2',
    x: -26,
    z: -5,
    w: 10,
    d: 13,
    h: 5.6,
    wallColor: '#E38A6F', // muted terracotta coral
    trimColor: '#F3EBD8',
    roofColor: '#8B3522',
    verandaSide: 'east',
  },
  {
    id: 'house-w3',
    x: -25,
    z: 14,
    w: 11,
    d: 12,
    h: 5.0,
    wallColor: '#82B9B4', // coastal teal
    trimColor: '#F4EDE0',
    roofColor: '#9C4228',
    verandaSide: 'east',
  },
  // West inner gully house creating classic flanking lane
  {
    id: 'house-wgully',
    x: -13.5,
    z: -12,
    w: 6.2,
    d: 8.5,
    h: 4.4,
    wallColor: '#F0E4CC', // lime cream
    trimColor: '#285A6D',
    roofColor: '#A1432A',
  },
  {
    id: 'house-wgully-s',
    x: -13.5,
    z: 12,
    w: 6.2,
    d: 8.5,
    h: 4.4,
    wallColor: '#D9A760',
    trimColor: '#4E372A',
    roofColor: '#8F3620',
  },
  // East Houses framing tea shop & bus stop
  {
    id: 'house-e1',
    x: 25.5,
    z: -24,
    w: 11,
    d: 12,
    h: 5.4,
    wallColor: '#E6D6B8',
    trimColor: '#3A6B78',
    roofColor: '#9B3D24',
    verandaSide: 'west',
  },
  {
    id: 'house-e2',
    x: 26,
    z: 24,
    w: 10.5,
    d: 11.5,
    h: 5.0,
    wallColor: '#9DC3C0',
    trimColor: '#F3EBDC',
    roofColor: '#8D3620',
    verandaSide: 'west',
  },
  // North-side flanking backdrop building behind Red Spawn
  {
    id: 'house-n-back',
    x: 0,
    z: -38.5,
    w: 22,
    d: 5,
    h: 5.8,
    wallColor: '#C96E5B', // subtle Red spawn architectural hint
    trimColor: '#F5EDE0',
    roofColor: '#7C2B1D',
  },
  // South-side flanking backdrop building behind Blue Spawn
  {
    id: 'house-s-back',
    x: 0,
    z: 38.5,
    w: 22,
    d: 5,
    h: 5.8,
    wallColor: '#4E8BA8', // subtle Blue spawn architectural hint
    trimColor: '#F5EDE0',
    roofColor: '#2A4E60',
  },
];

// Tactical cover walls, compound fences, crates, vehicles
export const WALL_COLLIDERS: BoxDef[] = [
  // Perimeter walls (keeps players cleanly inside Kerala Town)
  { id: 'bound-w', x: -MAP_HALF_W, y: 0, z: 0, w: 1.4, h: 4.5, d: MAP_HALF_D * 2 + 2 },
  { id: 'bound-e', x: MAP_HALF_W, y: 0, z: 0, w: 1.4, h: 4.5, d: MAP_HALF_D * 2 + 2 },
  { id: 'bound-n', x: 0, y: 0, z: -MAP_HALF_D, w: MAP_HALF_W * 2 + 2, h: 4.5, d: 1.4 },
  { id: 'bound-s', x: 0, y: 0, z: MAP_HALF_D, w: MAP_HALF_W * 2 + 2, h: 4.5, d: 1.4 },

  // Central Open Ground low laterite cover walls
  { id: 'mid-wall-n', x: -1.5, y: 0, z: -7.5, w: 6.4, h: 1.35, d: 0.9 },
  { id: 'mid-wall-s', x: 2.0, y: 0, z: 7.5, w: 6.4, h: 1.35, d: 0.9 },
  { id: 'mid-crate-1', x: 5.4, y: 0, z: -1.4, w: 1.8, h: 1.3, d: 1.8 },
  { id: 'mid-crate-2', x: 5.4, y: 0, z: 0.7, w: 1.6, h: 2.1, d: 1.6 },
  { id: 'mid-crate-3', x: -7.2, y: 0, z: 5.0, w: 1.9, h: 1.25, d: 1.5 },

  // Parked Auto-Rickshaw collider (West-Center junction)
  { id: 'auto-1', x: -5.2, y: 0, z: -1.5, w: 1.9, h: 1.95, d: 3.1 },
  // Parked Auto-Rickshaw collider (East side near bus stop)
  { id: 'auto-2', x: 10.5, y: 0, z: 16.5, w: 1.9, h: 1.95, d: 3.1 },
  // Parked Vintage Kerala Mini-Bus / Tempo Van (North-East road)
  { id: 'van-1', x: 9.2, y: 0, z: -15.5, w: 2.5, h: 2.6, d: 5.8 },

  // Red spawn tactical head-glitch compound walls
  { id: 'red-wall-l', x: -6.5, y: 0, z: -22.5, w: 6.5, h: 1.6, d: 0.85 },
  { id: 'red-wall-r', x: 6.5, y: 0, z: -22.5, w: 6.5, h: 1.6, d: 0.85 },

  // Blue spawn tactical compound walls
  { id: 'blue-wall-l', x: -6.5, y: 0, z: 22.5, w: 6.5, h: 1.6, d: 0.85 },
  { id: 'blue-wall-r', x: 6.5, y: 0, z: 22.5, w: 6.5, h: 1.6, d: 0.85 },

  // Tea shop rear wall & counter (East mid: x=20, z=-2)
  { id: 'tea-back', x: 24.5, y: 0, z: -2, w: 1.1, h: 3.6, d: 9.5 },
  { id: 'tea-side-n', x: 21.5, y: 0, z: -6.6, w: 6.5, h: 3.4, d: 0.9 },
  { id: 'tea-side-s', x: 21.5, y: 0, z: 2.6, w: 6.5, h: 3.4, d: 0.9 },
  { id: 'tea-counter', x: 19.6, y: 0, z: -2, w: 1.4, h: 1.18, d: 5.8 },

  // Bus stop back wall (East south: x=20, z=13)
  { id: 'bus-back', x: 22.2, y: 0, z: 12.2, w: 0.8, h: 2.8, d: 7.4 },
  { id: 'bus-bench', x: 20.8, y: 0, z: 12.2, w: 0.95, h: 0.65, d: 4.4 },

  // Side gully cover walls
  { id: 'gully-wall-1', x: -18.5, y: 0, z: -18, w: 0.8, h: 1.35, d: 3.2 },
  { id: 'gully-wall-2', x: -18.5, y: 0, z: 2, w: 0.8, h: 1.35, d: 3.2 },
  { id: 'gully-wall-3', x: -18.5, y: 0, z: 21, w: 0.8, h: 1.35, d: 3.2 },
];

export const COCONUT_TREES: { x: number; z: number; h: number; leanX: number; leanZ: number }[] = [
  { x: -16, z: -28, h: 11.5, leanX: 1.2, leanZ: 0.6 },
  { x: -15, z: -1, h: 12.2, leanX: 0.8, leanZ: -0.9 },
  { x: -17, z: 28, h: 11.0, leanX: 1.3, leanZ: -0.5 },
  { x: 15, z: -26, h: 12.0, leanX: -1.1, leanZ: 0.8 },
  { x: 16, z: -10, h: 10.6, leanX: -1.3, leanZ: 0.4 },
  { x: 17, z: 6, h: 11.8, leanX: -1.0, leanZ: -0.7 },
  { x: 15, z: 28, h: 12.4, leanX: -0.9, leanZ: -1.0 },
  { x: -29, z: -14, h: 13.0, leanX: 1.1, leanZ: 0.5 },
  { x: -29, z: 6, h: 11.6, leanX: 1.0, leanZ: -0.6 },
  { x: 29, z: -13, h: 12.6, leanX: -1.2, leanZ: 0.3 },
  { x: 29, z: 10, h: 11.4, leanX: -1.0, leanZ: 0.5 },
];

export const ELECTRIC_POLES: { x: number; z: number }[] = [
  { x: -9.5, z: -21 },
  { x: -9.5, z: -3 },
  { x: -9.5, z: 15 },
  { x: 12.5, z: -21 },
  { x: 12.5, z: -3 },
  { x: 12.5, z: 15 },
];

export function buildAllColliders(): AABB[] {
  const list: AABB[] = [];

  for (const h of HOUSES) {
    list.push({
      minX: h.x - h.w / 2,
      maxX: h.x + h.w / 2,
      minY: 0,
      maxY: h.h + 1.5,
      minZ: h.z - h.d / 2,
      maxZ: h.z + h.d / 2,
    });
  }

  for (const b of WALL_COLLIDERS) {
    list.push({
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minY: b.y,
      maxY: b.y + b.h,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      climbable: b.id.includes('crate'),
    });
  }

  for (const t of COCONUT_TREES) {
    list.push({
      minX: t.x - 0.45,
      maxX: t.x + 0.45,
      minY: 0,
      maxY: 6,
      minZ: t.z - 0.45,
      maxZ: t.z + 0.45,
    });
  }

  for (const p of ELECTRIC_POLES) {
    list.push({
      minX: p.x - 0.25,
      maxX: p.x + 0.25,
      minY: 0,
      maxY: 7,
      minZ: p.z - 0.25,
      maxZ: p.z + 0.25,
    });
  }

  return list;
}
