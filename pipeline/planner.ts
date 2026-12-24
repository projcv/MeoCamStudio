import {
  ALL_CAMERA_INTENTS,
  TOKENS,
  type ActionType,
  type CameraIntent,
  type MoodType,
  type QualityTier,
} from '../studio-core/src/tokens/tokens';
import type {
  PackManifest,
  ParsedScript,
  ScriptLine,
  Shot,
  ShotPlan,
  Timings,
} from '../studio-core/src/schemas';
import { deterministicHashHex } from '../studio-core/src/engine/random';

const ROTATION_INTENTS: readonly CameraIntent[] = [
  'readable_action',
  'reaction',
  'low_angle',
  'ots',
  'insert',
  'reveal_pullback',
  'high_angle',
  'orbit',
];

function chooseNextCameraIntent(
  isSceneStart: boolean,
  prevIntent: CameraIntent | null,
  prevPrevIntent: CameraIntent | null,
  hasHandProp: boolean,
  shotIndex: number
): CameraIntent {
  if (isSceneStart) {
    return prevIntent === 'establishing_wide' ? 'reveal_pullback' : 'establishing_wide';
  }
  if (hasHandProp && prevIntent !== 'insert' && shotIndex % 3 === 2) {
    return 'insert';
  }
  for (let offset = 0; offset < ROTATION_INTENTS.length; offset++) {
    const candidate = ROTATION_INTENTS[(shotIndex + offset) % ROTATION_INTENTS.length]!;
    if (candidate === prevIntent) continue;
    if (candidate === prevPrevIntent && prevIntent === candidate) continue;
    return candidate;
  }
  return ALL_CAMERA_INTENTS[shotIndex % ALL_CAMERA_INTENTS.length]!;
}

function chooseDefaultAction(mood: MoodType, hasHandProp: boolean): ActionType {
  const allowed = TOKENS.moodActions[mood];
  if (hasHandProp && (allowed as readonly string[]).includes('hold')) {
    return 'hold';
  }
  return allowed[0] ?? 'idle';
}

function buildShotRangePlan(
  script: ParsedScript,
  timings: Timings,
  manifest: PackManifest,
  linesSubset: ScriptLine[],
  format: 'long_16x9' | 'short_9x16',
  existingPlan?: ShotPlan,
  highlightId?: string
): ShotPlan {
  const fps = TOKENS.fps;
  const timingMap = new Map(timings.lines.map((l) => [l.id, l]));
  const handGripProps = new Set(
    manifest.hero_props.filter((p) => p.grip !== 'scene').map((p) => p.id)
  );

  // Offset so Shorts start cleanly at t=0
  const baseTimeOffset =
    linesSubset.length > 0 ? (timingMap.get(linesSubset[0]!.id)?.start ?? 0) : 0;

  const lockedByLineKey = new Map<string, Shot>();
  if (existingPlan) {
    for (const s of existingPlan.shots) {
      if (s.locked) {
        lockedByLineKey.set(s.line_ids.join(','), s);
      }
    }
  }

  // Group lines into shots respecting [2.5s, 8.0s], @scene changes, and mood changes
  const groups: ScriptLine[][] = [];
  let bucket: ScriptLine[] = [];

  for (const line of linesSubset) {
    if (bucket.length === 0) {
      bucket.push(line);
      continue;
    }

    const first = bucket[0]!;
    const firstT = timingMap.get(first.id);
    const curT = timingMap.get(line.id);
    const candidateDuration =
      firstT && curT ? curT.end - firstT.start : bucket.length * 3.2;

    const sceneChanged = line.scene !== first.scene;
    const moodChanged = line.mood !== first.mood;
    const expressionChanged = line.expression !== first.expression;
    const speakerChanged = line.speaker !== first.speaker;
    const cameraChanged = Boolean(line.camera_intent && line.camera_intent !== first.camera_intent);
    const cameraParamsChanged =
      JSON.stringify(line.camera_params ?? null) !== JSON.stringify(first.camera_params ?? null);
    const extrasChanged = (line.extras?.join(',') ?? '') !== (first.extras?.join(',') ?? '');
    const crowdChanged =
      JSON.stringify(line.crowd ?? null) !== JSON.stringify(first.crowd ?? null);
    const weatherChanged =
      JSON.stringify(line.weather ?? null) !== JSON.stringify(first.weather ?? null);
    const lightingChanged =
      JSON.stringify(line.lighting ?? null) !== JSON.stringify(first.lighting ?? null);
    const objectsChanged =
      JSON.stringify(line.scene_objects ?? []) !== JSON.stringify(first.scene_objects ?? []);
    const fx3dChanged =
      JSON.stringify(line.fx3d ?? []) !== JSON.stringify(first.fx3d ?? []);
    const diagramChanged =
      JSON.stringify(line.diagram ?? null) !== JSON.stringify(first.diagram ?? null);
    const hasDistinctAct = (line.act?.length ?? 0) > 0 && (first.act?.length ?? 0) > 0;
    const exceedsMax = candidateDuration > 3.8;

    if (
      sceneChanged ||
      moodChanged ||
      expressionChanged ||
      speakerChanged ||
      cameraChanged ||
      cameraParamsChanged ||
      extrasChanged ||
      crowdChanged ||
      weatherChanged ||
      lightingChanged ||
      objectsChanged ||
      fx3dChanged ||
      diagramChanged ||
      hasDistinctAct ||
      exceedsMax
    ) {
      groups.push(bucket);
      bucket = [line];
    } else {
      bucket.push(line);
    }
  }
  if (bucket.length > 0) {
    groups.push(bucket);
  }

  const shots: Shot[] = [];
  let prevScene = '';
  let prevIntent: CameraIntent | null = null;
  let prevPrevIntent: CameraIntent | null = null;

  for (let i = 0; i < groups.length; i++) {
    const groupLines = groups[i]!;
    const lineIds = groupLines.map((l) => l.id);
    const lockedShot = lockedByLineKey.get(lineIds.join(','));

    if (lockedShot) {
      shots.push(lockedShot);
      prevScene = lockedShot.env;
      prevPrevIntent = prevIntent;
      prevIntent = lockedShot.camera_intent;
      continue;
    }

    const firstLine = groupLines[0]!;
    const lastLine = groupLines[groupLines.length - 1]!;
    const firstT = timingMap.get(firstLine.id);
    const lastT = timingMap.get(lastLine.id);

    const startSec = Math.max(0, Number(((firstT?.start ?? 0) - baseTimeOffset).toFixed(3)));
    const nextGroupFirstT =
      i + 1 < groups.length ? timingMap.get(groups[i + 1]![0]!.id) : undefined;
    const trailingHold = Math.max(0.35, lastLine.pause_sec ?? 0);
    const rawEndSec = nextGroupFirstT
      ? Math.max(lastT?.end ?? startSec + 3.0, nextGroupFirstT.start) - baseTimeOffset
      : (lastT?.end ?? startSec + 3.0) + trailingHold - baseTimeOffset;

    const endSec = Number(Math.max(startSec + 0.5, rawEndSec).toFixed(3));
    const startFrame = Math.round(startSec * fps);
    const endFrame = Math.max(startFrame + 15, Math.round(endSec * fps));

    const visuals = Array.from(new Set(groupLines.flatMap((l) => l.visual)));
    const holdingProp = visuals.find((v) => handGripProps.has(v)) ?? null;
    const isSceneStart = firstLine.scene !== prevScene;

    const explicitCamera = groupLines.find((l) => l.camera_intent)?.camera_intent;
    const cameraIntent: CameraIntent =
      explicitCamera ??
      chooseNextCameraIntent(
        isSceneStart,
        prevIntent,
        prevPrevIntent,
        holdingProp !== null,
        i
      );

    const explicitAction = groupLines.find((l) => l.action)?.action;
    const action = explicitAction ?? chooseDefaultAction(firstLine.mood, holdingProp !== null);

    const sfxCues = groupLines.flatMap((l) => {
      const lt = timingMap.get(l.id);
      const cueFrame = Math.max(
        startFrame,
        Math.round(((lt?.start ?? baseTimeOffset) - baseTimeOffset) * fps)
      );
      return l.sfx.map((sfxId) => ({ id: sfxId, at_frame: cueFrame }));
    });

    const actSteps = groupLines.flatMap((l) => l.act ?? []);
    const fxList = Array.from(new Set(groupLines.flatMap((l) => l.fx ?? [])));
    const partner = groupLines.find((l) => l.partner)?.partner ?? null;
    const extras = Array.from(
      new Set(
        groupLines
          .flatMap((l) => l.extras ?? [])
          .filter((cid) => cid !== firstLine.speaker && cid !== partner)
      )
    );
    const sceneObjectsMap = new Map<string, (typeof firstLine.scene_objects)[number]>();
    for (const gl of groupLines) {
      for (const obj of gl.scene_objects ?? []) {
        sceneObjectsMap.set(`${obj.asset_id}:${obj.actor}:${obj.x}:${obj.z}`, obj);
      }
    }
    const sceneObjects = Array.from(sceneObjectsMap.values());
    const fx3dList = groupLines.flatMap((l) => l.fx3d ?? []);
    const diagram = groupLines.find((l) => l.diagram)?.diagram;
    const lookAt = groupLines.find((l) => l.look_at)?.look_at ?? null;
    const timeOfDay = groupLines.find((l) => l.time_of_day)?.time_of_day;
    const expression = groupLines.find((l) => l.expression)?.expression;
    const cameraParams = groupLines.find((l) => l.camera_params)?.camera_params;
    const crowd = groupLines.find((l) => l.crowd)?.crowd;
    const weather = groupLines.find((l) => l.weather)?.weather;
    const lighting = groupLines.find((l) => l.lighting)?.lighting;
    const bgm = groupLines.find((l) => l.bgm)?.bgm ?? script.frontmatter.bgm;
    const transition = groupLines.find((l) => l.transition)?.transition;
    const voiceOver = firstLine.voice_over;

    const shotId = `S${String(i + 1).padStart(3, '0')}`;

    shots.push({
      shot_id: shotId,
      time: {
        start_sec: startSec,
        end_sec: endSec,
        start_frame: startFrame,
        end_frame: endFrame,
      },
      line_ids: lineIds,
      env: firstLine.scene,
      required_visual: visuals,
      assets: [firstLine.scene, ...visuals, ...sceneObjects.map((o) => o.asset_id)],
      camera_intent: cameraIntent,
      camera_params: cameraParams,
      mood: firstLine.mood,
      expression,
      action,
      speaker: firstLine.speaker,
      partner,
      extras,
      crowd,
      scene_objects: sceneObjects,
      fx3d: fx3dList,
      diagram,
      holding_prop: holdingProp,
      act: actSteps,
      fx: fxList,
      look_at: lookAt,
      time_of_day: timeOfDay,
      weather,
      lighting,
      bgm,
      transition,
      voice_over: voiceOver,
      sfx: sfxCues,
      locked: false,
      status: 'Pending',
      gates: {
        g1: 'pending',
        g2: 'pending',
        g3: 'pending',
        g4: 'pending',
        g5: 'pending',
        g6: 'pending',
        g7: 'pending',
        g8: 'pending',
        g9: 'pending',
      },
      fix_note: '',
      fixed_in_commit: '',
    });

    prevScene = firstLine.scene;
    prevPrevIntent = prevIntent;
    prevIntent = cameraIntent;
  }

  // Shot Lock & Continuity:
  // Each dialogue line MUST own ONE consistent camera configuration (or ONE continuous trajectory
  // from t = 0 to t = duration). NEVER split a single dialogue line mid-sentence and NEVER reset
  // camera intent when an `act=` sequence (`pick_up`, `read`, `put_down`, etc.) finishes.
  // Only multi-line grouped shots (> 3.9s with >= 2 lines and no active `act=` chain) may be
  // split strictly AT line boundaries.
  const SUB_SHOT_INTENTS: readonly CameraIntent[] = [
    'readable_action',
    'reaction',
    'low_angle',
    'readable_action',
  ];
  const splitShots: Shot[] = [];
  for (const shot of shots) {
    const dur = shot.time.end_sec - shot.time.start_sec;
    const isSingleDialogueLine = shot.line_ids.length <= 1;
    const hasActSequence = (shot.act?.length ?? 0) > 0;
    const isContinuousCamMove =
      shot.camera_intent === 'orbit' ||
      shot.camera_intent === 'reveal_pullback' ||
      Boolean(
        shot.camera_params?.dolly ||
          shot.camera_params?.pan ||
          shot.camera_params?.tilt
      );
    const isLocomoting =
      shot.action === 'run' ||
      shot.action === 'walk' ||
      Boolean(shot.act?.some((st) => st.verb === 'walk_to' || st.verb === 'run_to'));

    if (
      dur <= 3.9 ||
      shot.locked ||
      isSingleDialogueLine ||
      hasActSequence ||
      isContinuousCamMove ||
      isLocomoting
    ) {
      splitShots.push(shot);
      continue;
    }

    // Multi-line shot (> 1 line, no act=): split cleanly AT line boundaries only (never mid-line!)
    const lineBoundaries: number[] = [shot.time.start_sec];
    for (let li = 1; li < shot.line_ids.length; li++) {
      const lt = timingMap.get(shot.line_ids[li]!);
      if (!lt) continue;
      const boundarySec = Number(Math.max(shot.time.start_sec, lt.start - baseTimeOffset).toFixed(3));
      const prevBoundary = lineBoundaries[lineBoundaries.length - 1]!;
      if (boundarySec - prevBoundary >= 1.2 && shot.time.end_sec - boundarySec >= 0.8) {
        lineBoundaries.push(boundarySec);
      }
    }
    lineBoundaries.push(shot.time.end_sec);

    if (lineBoundaries.length <= 2) {
      splitShots.push(shot);
      continue;
    }

    let lineCursor = 0;
    for (let p = 0; p < lineBoundaries.length - 1; p++) {
      const sSec = lineBoundaries[p]!;
      const eSec = lineBoundaries[p + 1]!;
      const sFrame = Math.round(sSec * fps);
      const eFrame = Math.max(sFrame + 2, Math.round(eSec * fps));
      const partLineIds: string[] = [];
      while (lineCursor < shot.line_ids.length) {
        const lid = shot.line_ids[lineCursor]!;
        const lt = timingMap.get(lid);
        const relStart = lt ? lt.start - baseTimeOffset : sSec;
        if (p < lineBoundaries.length - 2 && relStart >= eSec - 0.05 && partLineIds.length > 0) {
          break;
        }
        partLineIds.push(lid);
        lineCursor++;
      }
      const baseIntent =
        p === 0
          ? shot.camera_intent
          : SUB_SHOT_INTENTS[(splitShots.length + p) % SUB_SHOT_INTENTS.length]!;
      const nextIntent: CameraIntent =
        splitShots.length > 0 && splitShots[splitShots.length - 1]!.camera_intent === baseIntent
          ? SUB_SHOT_INTENTS[(splitShots.length + p + 1) % SUB_SHOT_INTENTS.length]!
          : baseIntent;
      splitShots.push({
        ...shot,
        shot_id: `S${String(splitShots.length + 1).padStart(3, '0')}`,
        line_ids: partLineIds.length > 0 ? partLineIds : shot.line_ids,
        camera_intent: nextIntent,
        time: {
          start_sec: Number(sSec.toFixed(3)),
          end_sec: Number(eSec.toFixed(3)),
          start_frame: sFrame,
          end_frame: eFrame,
        },
        act: p === 0 ? shot.act : [],
      });
    }
  }
  const finalShots = splitShots.map((s, idx) => ({
    ...s,
    shot_id: `S${String(idx + 1).padStart(3, '0')}`,
  }));

  const lastShot = finalShots[finalShots.length - 1];
  const totalFrames = lastShot ? lastShot.time.end_frame : 90;
  const totalSec = lastShot ? lastShot.time.end_sec : 3.0;

  return {
    version: 1,
    slug: script.frontmatter.slug,
    pack: script.frontmatter.pack,
    format,
    rig_style: script.frontmatter.rig_style,
    highlight_id: highlightId,
    fps,
    total_frames: totalFrames,
    total_sec: totalSec,
    ...(script.cast && script.cast.length > 0 ? { cast: script.cast } : {}),
    ...(script.rules && script.rules.length > 0 ? { rules: script.rules } : {}),
    shots: finalShots,
  };
}

/**
 * Deterministic `ep:plan` for FULL 16:9 episode.
 */
export function buildFullShotPlan(
  script: ParsedScript,
  timings: Timings,
  manifest: PackManifest,
  existingPlan?: ShotPlan
): ShotPlan {
  return buildShotRangePlan(
    script,
    timings,
    manifest,
    script.lines,
    'long_16x9',
    existingPlan
  );
}

/**
 * Deterministic `ep:plan` for Shorts 9:16 highlights defined in script.md frontmatter.
 */
export function buildShortShotPlans(
  script: ParsedScript,
  timings: Timings,
  manifest: PackManifest
): ShotPlan[] {
  const plans: ShotPlan[] = [];
  for (const h of script.frontmatter.highlights) {
    const fromIdx = script.lines.findIndex((l) => l.id === h.from);
    const toIdx = script.lines.findIndex((l) => l.id === h.to);
    if (fromIdx === -1 || toIdx === -1 || toIdx < fromIdx) continue;
    const subset = script.lines.slice(fromIdx, toIdx + 1);
    plans.push(
      buildShotRangePlan(script, timings, manifest, subset, 'short_9x16', undefined, h.id)
    );
  }
  return plans;
}

/**
 * Deterministic chunk cache hash per Section 3.5:
 * hash = f(shot JSON + line text + manifest versions + tokens + quality tier)
 */
export function computeShotChunkHash(
  shot: Shot,
  script: ParsedScript,
  manifest: PackManifest,
  tier: QualityTier
): string {
  const lineTexts = shot.line_ids
    .map((id) => script.lines.find((l) => l.id === id)?.displayText ?? '')
    .join('|');
  const envVersion = manifest.environments.find((e) => e.id === shot.env)?.version ?? 1;
  const propVersions = shot.required_visual
    .map((v) => `${v}:${manifest.hero_props.find((p) => p.id === v)?.version ?? 1}`)
    .join(',');

  const payload = JSON.stringify({
    shot_id: shot.shot_id,
    time: shot.time,
    env: shot.env,
    envVersion,
    propVersions,
    camera_intent: shot.camera_intent,
    camera_params: shot.camera_params,
    mood: shot.mood,
    expression: shot.expression,
    action: shot.action,
    holding_prop: shot.holding_prop,
    act: shot.act,
    fx: shot.fx,
    partner: shot.partner,
    extras: shot.extras,
    crowd: shot.crowd,
    scene_objects: shot.scene_objects,
    diagram: shot.diagram,
    time_of_day: shot.time_of_day,
    weather: shot.weather,
    lighting: shot.lighting,
    lineTexts,
    tier,
    tokenH: TOKENS.H,
    tokenOutline: TOKENS.colors.outline,
  });

  return deterministicHashHex(payload);
}
