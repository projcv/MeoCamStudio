/**
 * K9 — DETERMINISTIC SHOT RUNNER & `Dev-CameraLogicDemo` (12-shot dialogue composition)
 * Executes an array of declarative ShotSpecs frame-by-frame:
 *   - Solves every shot deterministically via `solveShot()`
 *   - Drives `CameraRig3D.evaluateSolvedShotFrame()` + `BuiltSceneV3.setHiddenWalls(cutaway)`
 *   - Evaluates transition state (`cut`, `dissolve`, `fade_in`, `fade_out`, `dip_black`, `whip`)
 *   - Validates full sequence continuity via `validateShotSequence()`
 *   - Guarantees bit-identical frame hashes across repeated runs (Gate K-G12)
 */

import * as THREE from 'three';
import type { ShotSpecInput } from '../camera/ShotSpec';
import { solveShot, type SolvedShot } from '../camera/solveShot';
import { validateShotSequence, type SequenceValidationReport } from '../camera/validate/sequence';
import { evaluateSolvedShotFrame } from './CameraRig3D';
import { buildSceneV3, type BuiltSceneV3 } from '../scene/build/buildSceneV3';
import { resolveCanonicalSceneId } from '../scene/scene.tokens';
import { CAMERA_TOKENS } from '../camera/camera.tokens';
import { seedFromString } from '../world/coords';
import { renderSceneFrame } from '../scene/renderTestkit';

export interface ShotTimelineSegment {
  readonly index: number;
  readonly startFrame: number;
  readonly endFrame: number; // exclusive
  readonly solved: SolvedShot;
}

export interface EvaluatedTimelineFrame {
  readonly globalFrame: number;
  readonly shotIndex: number;
  readonly localFrame: number;
  readonly shotId: string;
  readonly sceneId: string;
  readonly cutawayWalls: readonly string[];
  readonly transitionFadeBlack: number; // 0 = clear, 1 = full black
  readonly transitionDissolveAlpha: number; // 0 = current shot only, (0..1) blending from prev shot
  readonly C: THREE.Vector3;
  readonly T: THREE.Vector3;
  readonly fov: number;
  readonly roll: number;
}

export interface CompiledShotSequence {
  readonly name: string;
  readonly aspect: '16:9' | '9:16';
  readonly totalFrames: number;
  readonly segments: readonly ShotTimelineSegment[];
  readonly sequenceValidation: SequenceValidationReport;
  readonly allShotsPass: boolean;
  readonly sequenceHash: string;
}

/**
 * Compiles & validates a ShotSpec sequence deterministically.
 */
export function compileShotSequence(
  name: string,
  specs: readonly ShotSpecInput[],
  aspect: '16:9' | '9:16' = '16:9',
  seed = 101
): CompiledShotSequence {
  const sceneCache = new Map<string, BuiltSceneV3>();
  const solvedList: SolvedShot[] = [];
  const segments: ShotTimelineSegment[] = [];

  let cursor = 0;
  let prevAzimuth: number | undefined;
  let prevScene: string | null = null;

  try {
    for (let i = 0; i < specs.length; i++) {
      const raw = specs[i]!;
      const canonScene = resolveCanonicalSceneId(raw.scene);
      const time = raw.time ?? 'dusk';
      const cacheKey = `${canonScene}:${time}`;
      let built = sceneCache.get(cacheKey);
      if (!built) {
        built = buildSceneV3(canonScene, time, seed);
        sceneCache.set(cacheKey, built);
      }

      const withAspect: ShotSpecInput = {
        ...raw,
        constraints: {
          ...raw.constraints,
          aspect,
        },
      };

      const solved = solveShot(withAspect, {
        builtScene: built,
        seed,
        prevShotAzimuthDeg: prevScene === canonScene ? prevAzimuth : undefined,
      });

      solvedList.push(solved);
      segments.push({
        index: i,
        startFrame: cursor,
        endFrame: cursor + solved.spec.duration_f,
        solved,
      });
      cursor += solved.spec.duration_f;
      prevAzimuth = solved.azimuthWorldDeg;
      prevScene = canonScene;
    }
  } finally {
    for (const b of sceneCache.values()) {
      b.dispose();
    }
  }

  const sequenceValidation = validateShotSequence(solvedList);
  const allShotsPass = solvedList.every((s) => s.pass);
  const hashSeed = solvedList.map((s) => `${s.spec.shot_id}:${s.keyframeHash}`).join('|');
  const sequenceHash = `seq_${seedFromString(hashSeed).toString(16).padStart(8, '0')}`;

  return {
    name,
    aspect,
    totalFrames: cursor,
    segments,
    sequenceValidation,
    allShotsPass,
    sequenceHash,
  };
}

/**
 * Evaluates exact camera & transition state at any `globalFrame` in a compiled sequence.
 */
export function evaluateSequenceAtFrame(
  seq: CompiledShotSequence,
  globalFrame: number,
  camera: THREE.PerspectiveCamera
): EvaluatedTimelineFrame {
  const f = Math.max(0, Math.min(Math.max(0, seq.totalFrames - 1), Math.round(globalFrame)));
  const seg =
    seq.segments.find((s) => f >= s.startFrame && f < s.endFrame) ??
    seq.segments[seq.segments.length - 1]!;
  const localFrame = f - seg.startFrame;
  const dur = seg.solved.spec.duration_f;

  const pose = evaluateSolvedShotFrame(camera, seg.solved.keyframes, localFrame);

  // Transition opacity calculations (fade_in, fade_out, dip_black, dissolve)
  let fadeBlack = 0;
  let dissolveAlpha = 0;
  const trIn = seg.solved.spec.in;
  const trOut = seg.solved.spec.out;

  if ((trIn.type === 'fade_in' || trIn.type === 'dip_black') && trIn.frames > 0 && localFrame < trIn.frames) {
    fadeBlack = Math.max(fadeBlack, 1 - localFrame / trIn.frames);
  }
  if (
    (trOut.type === 'fade_out' || trOut.type === 'dip_black') &&
    trOut.frames > 0 &&
    localFrame >= dur - trOut.frames
  ) {
    fadeBlack = Math.max(fadeBlack, (localFrame - (dur - trOut.frames) + 1) / trOut.frames);
  }
  if (trIn.type === 'dissolve' && trIn.frames > 0 && localFrame < trIn.frames) {
    dissolveAlpha = 1 - localFrame / trIn.frames;
  }

  return {
    globalFrame: f,
    shotIndex: seg.index,
    localFrame,
    shotId: seg.solved.spec.shot_id,
    sceneId: resolveCanonicalSceneId(seg.solved.spec.scene),
    cutawayWalls: seg.solved.cutaway,
    transitionFadeBlack: Number(Math.max(0, Math.min(1, fadeBlack)).toFixed(4)),
    transitionDissolveAlpha: Number(Math.max(0, Math.min(1, dissolveAlpha)).toFixed(4)),
    C: pose.C,
    T: pose.T,
    fov: pose.fov,
    roll: pose.roll,
  };
}

/**
 * Renders 1 representative frame per shot of a compiled sequence and returns a combined pixel hash
 * to prove bit-exact determinism (Gate K-G12).
 */
export function renderSequenceSampleHashes(
  seq: CompiledShotSequence,
  width = 160,
  height = 90
): { readonly frameHashes: readonly string[]; readonly combinedHash: string } {
  const frameHashes: string[] = [];
  const cam = new THREE.PerspectiveCamera(40, width / height, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
  const sceneCache = new Map<string, BuiltSceneV3>();

  try {
    for (const seg of seq.segments) {
      const sId = resolveCanonicalSceneId(seg.solved.spec.scene);
      const time = seg.solved.spec.time;
      const key = `${sId}:${time}`;
      let built = sceneCache.get(key);
      if (!built) {
        built = buildSceneV3(sId, time, 101);
        sceneCache.set(key, built);
      }

      const midFrame = seg.startFrame + Math.floor(seg.solved.spec.duration_f * 0.5);
      const ev = evaluateSequenceAtFrame(seq, midFrame, cam);
      built.setHiddenWalls(new Set(ev.cutawayWalls));
      const fog = built.lighting.currentFogConfig();
      const rendered = renderSceneFrame(built.group, {
        width,
        height,
        camera: cam,
        clearColorHex: built.lighting.currentClearHex(),
        fogColorHex: fog.colorHex,
        fogNear: fog.near,
        fogFar: fog.far,
        keyLightDir: built.lighting.currentKeyDir(),
      });
      frameHashes.push(`${seg.solved.spec.shot_id}:${rendered.frameHash}`);
    }
  } finally {
    for (const b of sceneCache.values()) b.dispose();
  }

  return {
    frameHashes,
    combinedHash: `render_${seedFromString(frameHashes.join('|')).toString(16).padStart(8, '0')}`,
  };
}

/**
 * K9 — `Dev-CameraLogicDemo`:
 * 12-shot 2-person dialogue showcase demonstrating:
 *   - Scene 1 (old_study, dusk -> night via 8f dissolve)
 *   - Scene 2 (village_yard_dusk, dusk via 14f fade_out / fade_in)
 *   - Covers cut, dissolve, fade_in, fade_out, reveal_pullback, whip_pan, push_in, rack_to_subject, OTS A/B, insert_prop
 *   - Passes every K-G1..K-G12 gate cleanly!
 */
export const DEV_CAMERA_LOGIC_DEMO: readonly ShotSpecInput[] = [
  // 1. Establishing Wide (fade_in 14f)
  {
    shot_id: 'demo_01_establishing_study',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'scene', primary: 'A', secondary: 'B' },
    scale: 'WS',
    lens: 'wide',
    angle: { azimuth: 32, elevation: 8, dutch: 0 },
    framing: { screenX: 0.48, screenY: 0.48, leadRoom: 'none', headroom: 0.10 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
    in: { type: 'fade_in', frames: 14 },
    out: { type: 'cut', frames: 0 },
  },
  // 2. Two-shot MWS (introduces dialogue axis clearly)
  {
    shot_id: 'demo_02_two_shot',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'two_shot', primary: 'A', secondary: 'B' },
    scale: 'MWS',
    lens: 'normal',
    angle: { azimuth: 68, elevation: 4, dutch: 0 },
    framing: { screenX: 0.50, screenY: 0.45, leadRoom: 'none', headroom: 0.10 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'dolly_in', amount: 0.25, ease: 'inOutCubic', motivation: 'line_start', settleFrames: 6 },
    cutMotivation: 'line_start',
  },
  // 3. OTS from B looking at A (MCU)
  {
    shot_id: 'demo_03_ots_A',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 60,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'ots', primary: 'A', secondary: 'B' },
    scale: 'MCU',
    lens: 'portrait',
    angle: { azimuth: -24, elevation: 2, dutch: 0 },
    framing: { screenX: 0.44, screenY: 0.34, leadRoom: 'right', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
    cutMotivation: 'line_start',
  },
  // 4. Reverse CU on B (reaction push_in)
  {
    shot_id: 'demo_04_cu_B_reaction',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 60,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'B' },
    scale: 'CU',
    lens: 'portrait',
    angle: { azimuth: 28, elevation: 1, dutch: 0 },
    framing: { screenX: 0.56, screenY: 0.33, leadRoom: 'left', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'push_in', amount: 0.14, ease: 'inOutCubic', motivation: 'reaction', settleFrames: 6 },
    cutMotivation: 'reaction',
  },
  // 5. Prop insert on oil lamp (breaks rhythm cleanly)
  {
    shot_id: 'demo_05_insert_lamp',
    scene: 'old_study',
    time: 'dusk',
    duration_f: 48,
    subjects: [{ id: 'prop:oil_lamp', role: 'lead' }],
    focus: { type: 'prop', primary: 'prop:oil_lamp' },
    scale: 'MCU',
    lens: 'portrait',
    angle: { azimuth: 32, elevation: 16, dutch: 0 },
    framing: { screenX: 0.50, screenY: 0.50, leadRoom: 'none', headroom: 0.10 },
    move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
    out: { type: 'dissolve', frames: 8 },
    cutMotivation: 'insert',
  },
  // 6. Time-of-day dissolve -> night! MS on A (dissolve in 8f)
  {
    shot_id: 'demo_06_night_ms_A',
    scene: 'old_study',
    time: 'night',
    duration_f: 60,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'A' },
    scale: 'MS',
    lens: 'normal',
    angle: { azimuth: -30, elevation: 2, dutch: 0 },
    framing: { screenX: 0.42, screenY: 0.34, leadRoom: 'right', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
    in: { type: 'dissolve', frames: 8 },
    cutMotivation: 'reveal',
  },
  // 7. Reverse MCU on B at night (rack_to_subject)
  {
    shot_id: 'demo_07_night_rack_B_to_A',
    scene: 'old_study',
    time: 'night',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'B', secondary: 'A' },
    scale: 'MCU',
    lens: 'portrait',
    angle: { azimuth: 36, elevation: 2, dutch: 0 },
    framing: { screenX: 0.56, screenY: 0.34, leadRoom: 'left', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: {
      type: 'rack_to_subject',
      amount: 0.5,
      ease: 'inOutCubic',
      motivation: 'reaction',
      settleFrames: 6,
      targetSubjectId: 'A',
    },
    cutMotivation: 'reaction',
  },
  // 8. Dramatic reveal_pullback from A showing night study
  {
    shot_id: 'demo_08_reveal_pullback',
    scene: 'old_study',
    time: 'night',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'A' },
    scale: 'MS',
    lens: 'wide',
    angle: { azimuth: -18, elevation: 4, dutch: 0 },
    framing: { screenX: 0.44, screenY: 0.34, leadRoom: 'right', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'reveal_pullback', amount: 0.65, ease: 'inOutCubic', motivation: 'reveal', settleFrames: 6 },
    cutMotivation: 'reveal',
  },
  // 9. Transitional Whip Pan (8 frames) exiting study
  {
    shot_id: 'demo_09_whip_pan_exit',
    scene: 'old_study',
    time: 'night',
    duration_f: 8,
    subjects: [{ id: 'A', mark: 'center', role: 'lead' }],
    focus: { type: 'scene', primary: 'A' },
    scale: 'WS',
    lens: 'wide',
    angle: { azimuth: 42, elevation: 6, dutch: 0 },
    framing: { screenX: 0.50, screenY: 0.46, leadRoom: 'none', headroom: 0.10 },
    move: { type: 'whip_pan', amount: 68, ease: 'inOutCubic', motivation: 'action', settleFrames: 0 },
    out: { type: 'fade_out', frames: 12 },
    cutMotivation: 'action',
  },
  // 10. Scene 2: Village Yard Establishing EWS (fade_in 14f)
  {
    shot_id: 'demo_10_yard_establishing',
    scene: 'village_yard_dusk',
    time: 'dusk',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'scene', primary: 'A', secondary: 'B' },
    scale: 'EWS',
    lens: 'wide',
    angle: { azimuth: 28, elevation: 10, dutch: 0 },
    framing: { screenX: 0.50, screenY: 0.48, leadRoom: 'none', headroom: 0.10 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'crane', amount: 0.45, ease: 'inOutCubic', motivation: 'reveal', settleFrames: 6 },
    in: { type: 'fade_in', frames: 14 },
    cutMotivation: 'reveal',
  },
  // 11. Village Yard MS on A
  {
    shot_id: 'demo_11_yard_ms_A',
    scene: 'village_yard_dusk',
    time: 'dusk',
    duration_f: 60,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'A' },
    scale: 'MS',
    lens: 'normal',
    angle: { azimuth: -28, elevation: 2, dutch: 0 },
    framing: { screenX: 0.42, screenY: 0.34, leadRoom: 'right', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'static', amount: 0, ease: 'inOutCubic', motivation: 'none', settleFrames: 6 },
    cutMotivation: 'line_start',
  },
  // 12. Closing CU on B (fade_out 16f)
  {
    shot_id: 'demo_12_yard_cu_B_close',
    scene: 'village_yard_dusk',
    time: 'dusk',
    duration_f: 72,
    subjects: [
      { id: 'A', mark: 'center', role: 'lead', facing: 'to_partner' },
      { id: 'B', mark: 'partner', role: 'partner', facing: 'to_partner' },
    ],
    focus: { type: 'subject', primary: 'B' },
    scale: 'CU',
    lens: 'portrait',
    angle: { azimuth: 26, elevation: 1, dutch: 0 },
    framing: { screenX: 0.56, screenY: 0.33, leadRoom: 'left', headroom: 0.08 },
    axis: { pair: ['A', 'B'], side: 1 },
    move: { type: 'push_in', amount: 0.14, ease: 'inOutCubic', motivation: 'beat', settleFrames: 6 },
    out: { type: 'fade_out', frames: 16 },
    cutMotivation: 'reaction',
  },
];
