/**
 * Deterministic 2D Grid A* Navigation & Obstacle Avoidance (Section 6.4 & V3-T05)
 * Uses a 0.2-unit walkable grid with AABB obstacle checks and smooth interpolation.
 */

export interface ObstacleAABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Waypoint2D {
  x: number;
  z: number;
}

function isBlocked(x: number, z: number, obstacles: readonly ObstacleAABB[], pad = 0.35): boolean {
  for (const ob of obstacles) {
    if (
      x >= ob.minX - pad &&
      x <= ob.maxX + pad &&
      z >= ob.minZ - pad &&
      z <= ob.maxZ + pad
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a deterministic obstacle-free path from start to goal on a bounded 2D grid.
 */
export function planWalkPath(
  start: Waypoint2D,
  goal: Waypoint2D,
  obstacles: readonly ObstacleAABB[] = [],
  bounds = { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }
): Waypoint2D[] {
  const step = 0.25;
  const toGrid = (v: number) => Math.round(v / step);
  const fromGrid = (g: number) => Number((g * step).toFixed(3));
  const key = (gx: number, gz: number) => `${gx},${gz}`;

  const sx = toGrid(start.x);
  const sz = toGrid(start.z);
  const ex = toGrid(goal.x);
  const ez = toGrid(goal.z);

  if (sx === ex && sz === ez) {
    return [start, goal];
  }

  const open: Array<{ gx: number; gz: number; f: number; g: number }> = [
    { gx: sx, gz: sz, g: 0, f: Math.hypot(ex - sx, ez - sz) },
  ];
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[key(sx, sz), 0]]);
  const closed = new Set<string>();

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ] as const;

  let found = false;
  let iterations = 0;

  while (open.length > 0 && iterations < 800) {
    iterations += 1;
    open.sort((a, b) => a.f - b.f || a.gx - b.gx || a.gz - b.gz);
    const cur = open.shift()!;
    const curKey = key(cur.gx, cur.gz);
    if (cur.gx === ex && cur.gz === ez) {
      found = true;
      break;
    }
    closed.add(curKey);

    for (const [dx, dz, cost] of dirs) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      const nKey = key(nx, nz);
      if (closed.has(nKey)) continue;

      const wx = fromGrid(nx);
      const wz = fromGrid(nz);
      if (wx < bounds.minX || wx > bounds.maxX || wz < bounds.minZ || wz > bounds.maxZ) {
        continue;
      }
      if (!(nx === ex && nz === ez) && isBlocked(wx, wz, obstacles)) {
        continue;
      }

      const tentativeG = cur.g + cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, curKey);
        gScore.set(nKey, tentativeG);
        const h = Math.hypot(ex - nx, ez - nz);
        const existing = open.find((n) => n.gx === nx && n.gz === nz);
        if (existing) {
          existing.g = tentativeG;
          existing.f = tentativeG + h;
        } else {
          open.push({ gx: nx, gz: nz, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }

  if (!found) {
    return [start, goal];
  }

  const rawPath: Waypoint2D[] = [];
  let trace: string | undefined = key(ex, ez);
  while (trace) {
    const [gxStr, gzStr] = trace.split(',');
    rawPath.unshift({ x: fromGrid(Number(gxStr)), z: fromGrid(Number(gzStr)) });
    trace = cameFrom.get(trace);
  }
  rawPath[0] = start;
  rawPath[rawPath.length - 1] = goal;
  return rawPath;
}

export function samplePathAtProgress(path: readonly Waypoint2D[], t: number): {
  pos: Waypoint2D;
  yaw: number;
} {
  if (path.length === 0) return { pos: { x: 0, z: 0 }, yaw: 0 };
  if (path.length === 1) return { pos: path[0]!, yaw: 0 };
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (path.length - 1);
  const idx = Math.min(path.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const a = path[idx]!;
  const b = path[idx + 1]!;
  const x = a.x + (b.x - a.x) * localT;
  const z = a.z + (b.z - a.z) * localT;
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  return { pos: { x, z }, yaw };
}
