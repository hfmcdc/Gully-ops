// Geometry used by the server to check movement and decide hits.
import { MOVE_BOXES, BULLET_BOXES } from './map.js';

export const EYE_HEIGHT = 1.68;
const BODY_HEIGHT = 1.9;

// Distance along a ray to a box [minX,maxX,minY,maxY,minZ,maxZ], or null.
function rayBox(o, d, b) {
  let near = 0;
  let far = Infinity;
  for (let axis = 0; axis < 3; axis += 1) {
    const min = b[axis * 2];
    const max = b[axis * 2 + 1];
    if (Math.abs(d[axis]) < 1e-9) {
      if (o[axis] < min || o[axis] > max) return null;
      continue;
    }
    let t1 = (min - o[axis]) / d[axis];
    let t2 = (max - o[axis]) / d[axis];
    if (t1 > t2) [t1, t2] = [t2, t1];
    near = Math.max(near, t1);
    far = Math.min(far, t2);
    if (near > far) return null;
  }
  return near;
}

// Same sizes as the player model in src/game/models.ts
const HITBOXES = [
  { box: [-0.31, 0.31, 0.77, 1.55, -0.17, 0.17], head: false },
  { box: [-0.19, 0.19, 1.56, 1.96, -0.19, 0.19], head: true },
  { box: [-0.29, -0.05, 0, 0.76, -0.12, 0.12], head: false },
  { box: [0.05, 0.29, 0, 0.76, -0.12, 0.12], head: false },
];

export function rayPlayer(origin, dir, pose) {
  const c = Math.cos(pose.yaw);
  const s = Math.sin(pose.yaw);
  // Rotate the ray into the player's own frame
  const ox = origin[0] - pose.x;
  const oz = origin[2] - pose.z;
  const o = [ox * c - oz * s, origin[1] - pose.y, ox * s + oz * c];
  const d = [dir[0] * c - dir[2] * s, dir[1], dir[0] * s + dir[2] * c];
  let best = null;
  for (const h of HITBOXES) {
    const t = rayBox(o, d, h.box);
    if (t !== null && (!best || t < best.t)) best = { t, head: h.head };
  }
  return best;
}

export function rayWorld(origin, dir, maxDist) {
  let best = maxDist;
  for (const b of BULLET_BOXES) {
    const t = rayBox(origin, dir, b);
    if (t !== null && t < best) best = t;
  }
  // Ground
  if (dir[1] < -1e-6) best = Math.min(best, -origin[1] / dir[1]);
  return best;
}

// True if walking from a to b would pass into a wall from outside it.
export function crossesWall(from, to) {
  const shrink = 0.2; // tolerance so sliding round corners is never rejected
  const d = [to.x - from.x, 0, to.z - from.z];
  const len = Math.hypot(d[0], d[2]);
  if (len < 1e-6) return false;
  const dir = [d[0] / len, 0, d[2] / len];
  const y = Math.max(from.y, to.y);
  const origin = [from.x, y + 0.01, from.z];
  for (const b of MOVE_BOXES) {
    if (y + BODY_HEIGHT <= b[2] || y >= b[3]) continue;
    const box = [b[0] - shrink, b[1] + shrink, -10, 100, b[4] - shrink, b[5] + shrink];
    const inside = from.x > box[0] && from.x < box[1] && from.z > box[4] && from.z < box[5];
    if (inside) continue;
    const t = rayBox(origin, dir, box);
    if (t !== null && t <= len) return true;
  }
  return false;
}
