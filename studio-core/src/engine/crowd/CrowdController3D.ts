import type { CrowdAction, CrowdDirective } from '../../schemas/index';
import type { ActionType, MoodType } from '../../tokens/tokens';
import type { ExpressionId } from '../../tokens/face';
import { evaluateActionPose } from '../actions/index';
import type { ActorPose } from '../actions/types';
import { seededRandom } from '../random';

export const MAX_CROWD_ACTORS = 12;

export interface CrowdActorFrame {
  readonly characterId: string;
  readonly index: number;
  readonly action: ActionType;
  readonly expression: ExpressionId;
  readonly pose: ActorPose;
  readonly position: readonly [number, number, number];
  readonly yaw: number;
  readonly phaseOffsetFrames: number;
  readonly speedMul: number;
}

const CROWD_ACTION_MAP: Record<
  CrowdAction,
  {
    bodyAction: ActionType;
    expression: ExpressionId;
    moveSpeed: number;
    moveMode: 'none' | 'forward' | 'flee' | 'gather' | 'march';
  }
> = {
  idle: { bodyAction: 'idle', expression: 'neutral', moveSpeed: 0, moveMode: 'none' },
  walk: { bodyAction: 'walk', expression: 'neutral', moveSpeed: 0.72, moveMode: 'forward' },
  run: { bodyAction: 'run', expression: 'confident', moveSpeed: 1.55, moveMode: 'forward' },
  clap: { bodyAction: 'clap', expression: 'happy', moveSpeed: 0, moveMode: 'none' },
  cheer: { bodyAction: 'celebrate', expression: 'laugh', moveSpeed: 0, moveMode: 'none' },
  raise_hand: { bodyAction: 'wave', expression: 'confident', moveSpeed: 0, moveMode: 'none' },
  look_at: { bodyAction: 'idle', expression: 'surprised', moveSpeed: 0, moveMode: 'none' },
  react: { bodyAction: 'shock_jump', expression: 'surprised', moveSpeed: 0, moveMode: 'none' },
  panic: { bodyAction: 'shock_jump', expression: 'scared', moveSpeed: 0.6, moveMode: 'flee' },
  flee: { bodyAction: 'run', expression: 'scared', moveSpeed: 1.85, moveMode: 'flee' },
  gather: { bodyAction: 'walk', expression: 'confused', moveSpeed: 0.65, moveMode: 'gather' },
  chat: { bodyAction: 'talk', expression: 'happy', moveSpeed: 0, moveMode: 'none' },
  march: { bodyAction: 'walk', expression: 'confident', moveSpeed: 0.88, moveMode: 'march' },
  sit: { bodyAction: 'sit', expression: 'neutral', moveSpeed: 0, moveMode: 'none' },
  wave: { bodyAction: 'wave', expression: 'happy', moveSpeed: 0, moveMode: 'none' },
  bow: { bodyAction: 'bow', expression: 'neutral', moveSpeed: 0, moveMode: 'none' },
  dance: { bodyAction: 'dance', expression: 'laugh', moveSpeed: 0, moveMode: 'none' },
  celebrate: { bodyAction: 'celebrate', expression: 'proud', moveSpeed: 0, moveMode: 'none' },
  clean_up: { bodyAction: 'sweep', expression: 'confident', moveSpeed: 0, moveMode: 'none' },
};

/**
 * Evaluates a multi-character crowd directive deterministically with per-actor
 * seeded phase offset, speed variation, stagger delay, and formation layout.
 */
export function evaluateCrowdFrame(params: {
  extraIds: readonly string[];
  directive?: CrowdDirective | null;
  shotLocalFrame: number;
  fps: number;
  mood: MoodType;
  centerWorld?: readonly [number, number, number];
  lookTargetWorld?: readonly [number, number, number];
  actorScale?: number;
}): CrowdActorFrame[] {
  const cappedIds = params.extraIds.slice(0, MAX_CROWD_ACTORS);
  if (cappedIds.length === 0) return [];

  const dir: CrowdDirective = params.directive ?? {
    action: 'idle',
    delay_sec: 0,
    stagger_sec: 0.14,
    intensity: 1,
    formation: 'arc',
  };

  const mapped = CROWD_ACTION_MAP[dir.action] ?? CROWD_ACTION_MAP.idle;
  // Normalize fallback expression cleanly
  const baseExpression: ExpressionId =
    dir.action === 'gather' ? 'confused' : mapped.expression;

  const scale = params.actorScale ?? 1.0;
  const cx = params.centerWorld?.[0] ?? 0;
  const cz = params.centerWorld?.[2] ?? -1.4 * scale;
  const lookX = params.lookTargetWorld?.[0] ?? cx;
  const lookZ = params.lookTargetWorld?.[2] ?? cz + 2.2 * scale;
  const intensity = Math.max(0.2, Math.min(1.5, dir.intensity ?? 1.0));
  const formation = dir.formation ?? 'arc';
  const baseDelaySec = Math.max(0, dir.delay_sec ?? 0);
  const staggerSec = Math.max(0, dir.stagger_sec ?? 0.14);

  const results: CrowdActorFrame[] = [];

  for (let i = 0; i < cappedIds.length; i++) {
    const id = cappedIds[i]!;
    const rand = seededRandom(`crowd:${id}:${i}`);
    const phaseOffsetFrames = Math.floor(rand() * 24);
    const speedMul = 0.86 + rand() * 0.28; // natural human variance (never robotic sync!)
    const yawJitter = (rand() - 0.5) * 0.22;

    const actorStartFrame = Math.round((baseDelaySec + i * staggerSec) * params.fps);
    const activeLocalFrame = params.shotLocalFrame - actorStartFrame;
    const isStarted = activeLocalFrame >= 0;

    // Compute formation base coordinates
    let bx = cx;
    let bz = cz;
    const count = cappedIds.length;
    const frac = count > 1 ? i / (count - 1) - 0.5 : 0;

    if (formation === 'line') {
      bx = cx + frac * Math.min(4.8, count * 1.05) * scale;
      bz = cz - 0.45 * scale;
    } else if (formation === 'cluster') {
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + 0.4;
      const rad = (0.75 + (i % 2) * 0.55) * scale;
      bx = cx + Math.cos(angle) * rad;
      bz = cz + Math.sin(angle) * rad * 0.65;
    } else if (formation === 'scatter') {
      bx = cx + (rand() - 0.5) * 4.6 * scale;
      bz = cz + (rand() - 0.5) * 2.4 * scale;
    } else {
      // 'arc' semicircle behind focal point
      const angle = frac * Math.PI * 0.72;
      const rad = (1.65 + (i % 2) * 0.35) * scale;
      bx = cx + Math.sin(angle) * rad;
      bz = cz - Math.cos(angle) * rad * 0.55;
    }

    const elapsedSec = isStarted ? activeLocalFrame / Math.max(1, params.fps) : 0;
    let x = bx;
    let z = bz;
    let yaw = Math.atan2(lookX - bx, lookZ - bz) + yawJitter;

    if (isStarted && mapped.moveSpeed > 0) {
      const dist = elapsedSec * mapped.moveSpeed * speedMul * intensity * scale;
      if (mapped.moveMode === 'flee') {
        const awayYaw = Math.atan2(bx - lookX, bz - lookZ) + yawJitter * 1.4;
        x = bx + Math.sin(awayYaw) * Math.min(3.5 * scale, dist);
        z = bz + Math.cos(awayYaw) * Math.min(3.5 * scale, dist);
        yaw = awayYaw;
      } else if (mapped.moveMode === 'gather') {
        const toYaw = Math.atan2(lookX - bx, lookZ - bz);
        const step = Math.min(0.65 * scale, dist);
        x = bx + Math.sin(toYaw) * step;
        z = bz + Math.cos(toYaw) * step;
        yaw = toYaw;
      } else if (mapped.moveMode === 'march') {
        const marchYaw = Math.PI * 0.5;
        x = bx + Math.min(2.6 * scale, dist);
        yaw = marchYaw;
      } else {
        x = bx + Math.sin(yaw) * Math.min(2.0 * scale, dist);
        z = bz + Math.cos(yaw) * Math.min(2.0 * scale, dist);
      }
    } else if (dir.action === 'chat' && count >= 2) {
      // Pairwise turn toward neighbor when chatting
      const pairSign = i % 2 === 0 ? 1 : -1;
      yaw = pairSign * 0.55 + yawJitter * 0.5;
    }

    const effectiveAction: ActionType = isStarted ? mapped.bodyAction : 'idle';
    const evalFrame = Math.round(
      (isStarted ? activeLocalFrame : params.shotLocalFrame) * speedMul + phaseOffsetFrames
    );

    const pose = evaluateActionPose(effectiveAction, evalFrame, {
      fps: params.fps,
      mood: params.mood,
      characterId: id,
      isTalking: effectiveAction === 'talk',
      hasProp: false,
    });

    if (dir.action === 'look_at' && isStarted) {
      pose.headTurnY = Math.max(-0.45, Math.min(0.45, (Math.atan2(lookX - x, lookZ - z) - yaw) * 0.65));
    }

    results.push({
      characterId: id,
      index: i,
      action: effectiveAction,
      expression: isStarted ? baseExpression : 'neutral',
      pose,
      position: [x, 0, z],
      yaw,
      phaseOffsetFrames,
      speedMul,
    });
  }

  // CỤM 3 Anti-Body-Clipping Spacing: enforce >= 0.95m horizontal separation
  // between extras and the focal speaker/center AND pairwise between all extras!
  const minSpacing = Math.max(0.95, 0.95 * scale);
  const mutablePos = results.map((r) => [r.position[0], r.position[1], r.position[2]] as [number, number, number]);

  for (let pass = 0; pass < 3; pass++) {
    // Keep extras clear of focal lookTarget / speaker
    for (let i = 0; i < mutablePos.length; i++) {
      const p = mutablePos[i]!;
      const dx = p[0] - lookX;
      const dz = p[2] - lookZ;
      const d = Math.hypot(dx, dz);
      if (d < minSpacing) {
        const angle = d > 1e-4 ? Math.atan2(dx, dz) : ((i + 1) * 1.15);
        p[0] = lookX + Math.sin(angle) * minSpacing;
        p[2] = lookZ + Math.cos(angle) * minSpacing;
      }
    }
    // Pairwise separation among extras
    for (let i = 0; i < mutablePos.length; i++) {
      for (let j = i + 1; j < mutablePos.length; j++) {
        const a = mutablePos[i]!;
        const b = mutablePos[j]!;
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const d = Math.hypot(dx, dz);
        if (d < minSpacing) {
          const push = (minSpacing - d) * 0.52;
          const nx = d > 1e-4 ? dx / d : Math.cos(i + j);
          const nz = d > 1e-4 ? dz / d : Math.sin(i + j);
          a[0] -= nx * push;
          a[2] -= nz * push;
          b[0] += nx * push;
          b[2] += nz * push;
        }
      }
    }
  }

  return results.map((r, idx) => ({
    ...r,
    position: [mutablePos[idx]![0], mutablePos[idx]![1], mutablePos[idx]![2]] as const,
  }));
}

export const MIN_ACTOR_SPACING_M = 0.95;

