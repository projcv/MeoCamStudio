import {
  ActionSchema,
  CameraBeatSchema,
  CameraIntentSchema,
  CameraModeSchema,
  CameraParamsSchema,
  CrowdActionSchema,
  CrowdDirectiveSchema,
  DiagramNumberFormatSchema,
  DiagramPositionSchema,
  DiagramTypeSchema,
  ExpressionSchema,
  LightingDirectiveSchema,
  LightingPresetSchema,
  MoodSchema,
  OrbitDiagramPresetSchema,
  ParsedScriptSchema,
  ParticleFx3dDirectiveSchema,
  ParticleFx3dTypeSchema,
  SceneTransitionSchema,
  ScriptObjectInteractionSchema,
  ShotFramingSchema,
  TimeOfDaySchema,
  WeatherDirectiveSchema,
  WeatherTypeSchema,
  type CameraBeat,
  type CameraParams,
  type CastMember,
  type CrowdDirective,
  type DiagramItem,
  type ExplainerDiagram,
  type LightingDirective,
  type PackManifest,
  type ParsedScript,
  type ParticleFx3dDirective,
  type RoleRule,
  type ScriptFrontmatter,
  type ScriptLine,
  type ScriptSceneObject,
  type WeatherDirective,
} from '../studio-core/src/schemas';
import {
  Fx2dTypeSchema,
  InteractionVerbSchema,
  type Fx2dType,
  type InteractionStep,
} from '../studio-core/src/schemas/v2';
import { parseActChain } from '../studio-core/src/engine/interaction/verbs';
import { EngineStateManager } from '../studio-core/src/engine/core/StateManager';
import { INTERACTIVE_PROP_CATALOG } from '../studio-core/src/packs/storytelling/propCatalog';
import {
  BGM_ID_SET,
  DIAGRAM_NUMBER_FORMATS,
  DIAGRAM_POSITIONS,
  DIAGRAM_TYPES,
  LIGHTING_PRESETS,
  ORBIT_DIAGRAM_PRESETS,
  SFX_ID_SET,
  WEATHER_PRESETS,
  resolveLightingPreset,
} from '../studio-core/src/registry/ssot';
import { TOKENS, type ActionType, type CameraIntent, type MoodType } from '../studio-core/src/tokens/tokens';
import type { ExpressionId } from '../studio-core/src/tokens/face';
import type { TimeOfDay } from '../studio-core/src/tokens/style';

export interface ScriptValidationIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  lineNumber?: number;
  lineId?: string;
  message: string;
}

export interface ScriptParseResult {
  script: ParsedScript | null;
  issues: ScriptValidationIssue[];
}

export interface ScriptValidationOptions {
  knownObjectIds?: ReadonlySet<string>;
  knownObjectAnims?: ReadonlyMap<string, readonly string[]>;
  knownCharIds?: ReadonlySet<string>;
  knownSfxIds?: ReadonlySet<string>;
  knownBgmIds?: ReadonlySet<string>;
}

const PROP_VERB_SUPPORT = new Map<string, ReadonlySet<string>>(
  INTERACTIVE_PROP_CATALOG.map((p) => [p.id, new Set<string>(p.supportedVerbs)])
);

const PROP_TARGET_VERBS = new Set<string>([
  'pick_up',
  'drink',
  'put_down',
  'read',
  'hold',
  'carry',
  'hand_over',
  'open_door',
]);

const INTERIOR_SCENE_IDS = new Set<string>([
  'old_study',
  'bedroom_old',
  'corridor_night',
  'cafe_corner',
  'podcast_studio',
  'classroom_vn',
  'modern_office',
  'kitchen_home',
  'living_room_modern',
  'workshop_garage',
  'hospital_clinic',
]);

const HISTORICAL_RURAL_SCENES = new Set<string>([
  'old_study',
  'bedroom_old',
  'corridor_night',
  'village_yard',
  'temple_courtyard',
  'rice_field_farm',
]);

const MODERN_SCENES = new Set<string>([
  'cafe_corner',
  'podcast_studio',
  'classroom_vn',
  'modern_office',
  'night_street_neon',
  'kitchen_home',
  'living_room_modern',
  'workshop_garage',
  'hospital_clinic',
  'train_station',
  'city_street_day',
  'park_garden',
]);

const LIGHTING_DIRECTION_PRESETS: Readonly<Record<string, [number, number, number]>> = {
  left: [-7.5, 6.5, 4.0],
  right: [7.5, 6.5, 4.0],
  front: [0.5, 6.2, 8.0],
  back: [0.5, 6.8, -7.5],
  top: [0.5, 11.0, 1.5],
};

const LOW_POSTURE_STATES = new Set<string>(['sit', 'kneel', 'lie_down', 'crouch']);

const MODERN_TECH_IDS = new Set<string>([
  'smartphone',
  'tablet_screen',
  'laptop_open',
  'podcast_mic',
  'headphones',
  'boba_tea',
  'equip_smartphone',
  'equip_laptop',
  'equip_desktop_pc',
  'equip_tv',
  'equip_fridge',
  'equip_washing_machine',
  'equip_air_conditioner',
  'equip_camera',
  'equip_drone',
  'vehicle_car',
  'vehicle_taxi',
  'vehicle_bus',
  'vehicle_police_car',
  'vehicle_fire_truck',
  'vehicle_ambulance',
  'vehicle_airplane',
]);

const DEFAULT_SUPPORTED_INLINE_TAGS: readonly string[] = [
  'thở dài',
  'ngập ngừng',
  'nhấn mạnh',
  'cười nhẹ',
  'thì thầm',
  'cười',
  'hét',
  'khóc nấc',
  'ho',
];

function parseSimpleArray(raw: string): string[] {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
  }
  return trimmed ? [trimmed.replace(/^["']|["']$/g, '')] : [];
}

function parseFrontmatterBlock(yamlLines: string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const highlights: Array<{ id: string; from: string; to: string; title?: string }> = [];
  let inHighlights = false;

  for (const rawLine of yamlLines) {
    const line = rawLine.replace(/#.*$/, '').trimEnd();
    if (!line.trim()) continue;

    if (inHighlights && /^\s*-\s*\{/.test(line)) {
      const objMatch = line.match(/\{(.+)\}/);
      if (objMatch?.[1]) {
        const entry: Record<string, string> = {};
        for (const pair of objMatch[1].split(',')) {
          const idx = pair.indexOf(':');
          if (idx > 0) {
            const k = pair.slice(0, idx).trim();
            const v = pair.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
            entry[k] = v;
          }
        }
        if (entry.id && entry.from && entry.to) {
          highlights.push({
            id: entry.id,
            from: entry.from,
            to: entry.to,
            title: entry.title,
          });
        }
      }
      continue;
    }

    inHighlights = false;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();

    if (key === 'highlights') {
      inHighlights = true;
      continue;
    }

    if (key === 'formats' || key === 'sources' || key === 'tags') {
      result[key] = parseSimpleArray(val);
    } else if (key === 'target_duration_sec') {
      result[key] = Number(val);
    } else {
      result[key] = val.replace(/^["']|["']$/g, '');
    }
  }

  result.highlights = highlights;
  return result;
}

function parsePairCoords(raw: string): [number, number] | null {
  const m = raw.match(/^\(([-\d.]+),([-\d.]+)\)$/);
  if (!m?.[1] || !m?.[2]) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return [a, b];
}

function validateObjectAnim(
  assetId: string,
  anim: string,
  lineNo: number,
  issues: ScriptValidationIssue[],
  knownObjectAnims?: ReadonlyMap<string, readonly string[]>,
  lineId?: string
): void {
  if (!knownObjectAnims) return;
  const allowed = knownObjectAnims.get(assetId);
  if (allowed && allowed.length > 0 && !allowed.includes(anim)) {
    issues.push({
      severity: 'error',
      code: 'BAD_ANIM_FOR_ASSET',
      lineNumber: lineNo,
      lineId,
      message: `Hoạt ảnh anim="${anim}" không hỗ trợ cho vật thể "${assetId}" (chỉ hỗ trợ: ${allowed.join(', ')}).`,
    });
  }
}

function parseObjectDirective(
  rawBody: string,
  lineNo: number,
  currentScene: string,
  issues: ScriptValidationIssue[],
  knownObjectIds?: ReadonlySet<string>,
  knownObjectAnims?: ReadonlyMap<string, readonly string[]>
): ScriptSceneObject | null {
  // Tokenize preserving quoted values like label="DAYS SINCE LAST CRASH" or screen="Kev: BRO|Kev: bro??"
  const tokens: string[] = [];
  const tokRegex = /[a-z0-9_]+=(?:"[^"]*"|'[^']*'|[^\s]+)|[^\s]+/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tokRegex.exec(rawBody.trim())) !== null) {
    tokens.push(tm[0]);
  }
  const assetId = tokens[0];
  if (!assetId) return null;

  if (knownObjectIds && knownObjectIds.size > 0 && !knownObjectIds.has(assetId)) {
    issues.push({
      severity: 'error',
      code: 'UNKNOWN_OBJECT_3D',
      lineNumber: lineNo,
      message: `Vật thể 3D "${assetId}" không có trong Thư viện vật thể 3D dùng chung.`,
    });
    return null;
  }

  const maxBound = INTERIOR_SCENE_IDS.has(currentScene) ? 4.5 : 8.0;
  let x = 0.95;
  let y = 0;
  let z = 0.45;
  let scale = 1;
  let rotY = 0;
  let anim = 'idle';
  let interact: ScriptSceneObject['interact'] = 'none';
  let actor: 'speaker' | 'partner' = 'speaker';
  let toX: number | undefined;
  let toZ: number | undefined;
  let speed: number | undefined;
  let path: [number, number][] | undefined;
  let brakeAt: number | undefined;
  let crashAt: number | undefined;
  let state: string | undefined;
  let stateFrom: number | undefined;
  let stateTo: number | undefined;
  let label: string | undefined;
  let screenLines: string[] | undefined;

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const eq = tok.indexOf('=');
    if (eq <= 0) continue;
    const k = tok.slice(0, eq).toLowerCase();
    const rawV = tok.slice(eq + 1).trim();
    const v = rawV.replace(/^["']|["']$/g, '');
    if (k === 'x') {
      const n = Number(v);
      if (Number.isFinite(n)) {
        if (Math.abs(n) > maxBound) {
          issues.push({
            severity: 'warning',
            code: 'OUT_OF_BOUNDS',
            lineNumber: lineNo,
            message: `Tọa độ x=${n} của "${assetId}" vượt vùng an toàn ±${maxBound}m của cảnh "${currentScene}" (đã tự giới hạn).`,
          });
        }
        x = Math.max(-maxBound, Math.min(maxBound, n));
      }
    } else if (k === 'y') {
      const n = Number(v);
      if (Number.isFinite(n)) y = Math.max(0, Math.min(4.5, n));
    } else if (k === 'z') {
      const n = Number(v);
      if (Number.isFinite(n)) {
        if (Math.abs(n) > maxBound) {
          issues.push({
            severity: 'warning',
            code: 'OUT_OF_BOUNDS',
            lineNumber: lineNo,
            message: `Tọa độ z=${n} của "${assetId}" vượt vùng an toàn ±${maxBound}m của cảnh "${currentScene}" (đã tự giới hạn).`,
          });
        }
        z = Math.max(-maxBound, Math.min(maxBound, n));
      }
    } else if (k === 'scale') {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0.1) scale = Math.max(0.2, Math.min(3.5, n));
    } else if (k === 'rot' || k === 'roty' || k === 'rot_y') {
      const n = Number(v);
      if (Number.isFinite(n)) rotY = n;
    } else if (k === 'anim') {
      anim = v || 'idle';
    } else if (k === 'to') {
      const pair = parsePairCoords(v);
      if (pair) {
        toX = Math.max(-maxBound, Math.min(maxBound, pair[0]));
        toZ = Math.max(-maxBound, Math.min(maxBound, pair[1]));
      }
    } else if (k === 'path') {
      // Syntax: path=(x1,z1)>(x2,z2)>(x3,z3) or path=x1,z1>x2,z2
      const pts: [number, number][] = [];
      for (const seg of v.split('>').map((s) => s.trim()).filter(Boolean)) {
        const pair = parsePairCoords(seg.startsWith('(') ? seg : `(${seg})`);
        if (pair) {
          pts.push([
            Math.max(-maxBound * 1.6, Math.min(maxBound * 1.6, pair[0])),
            Math.max(-maxBound * 1.6, Math.min(maxBound * 1.6, pair[1])),
          ]);
        }
      }
      if (pts.length >= 2) path = pts;
    } else if (k === 'speed') {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) speed = Math.min(18, n);
    } else if (k === 'brake_at') {
      const n = Number(v);
      if (Number.isFinite(n)) brakeAt = Math.max(0, Math.min(1, n));
    } else if (k === 'crash_at') {
      const n = Number(v);
      if (Number.isFinite(n)) crashAt = Math.max(0, Math.min(1, n));
    } else if (k === 'state') {
      if (v) state = v.toLowerCase();
    } else if (k === 'state_from') {
      const n = Number(v);
      if (Number.isFinite(n)) stateFrom = n;
    } else if (k === 'state_to') {
      const n = Number(v);
      if (Number.isFinite(n)) stateTo = n;
    } else if (k === 'count') {
      // Shorthand: count=0..30 -> stateFrom=0, stateTo=30
      const parts = v.split('..').map((s) => Number(s.trim()));
      if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        stateFrom = parts[0]!;
        stateTo = parts[1]!;
      } else if (parts.length === 1 && Number.isFinite(parts[0])) {
        stateFrom = parts[0]!;
        stateTo = parts[0]!;
      }
    } else if (k === 'label' || k === 'text') {
      if (v) label = v;
    } else if (k === 'screen' || k === 'screen_lines') {
      const lines = v.split('|').map((s) => s.trim()).filter(Boolean);
      if (lines.length > 0) screenLines = lines;
    } else if (k === 'interact') {
      const parsedInt = ScriptObjectInteractionSchema.safeParse(v);
      if (parsedInt.success) {
        interact = parsedInt.data;
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_OBJECT_INTERACT',
          lineNumber: lineNo,
          message: `Chế độ tương tác interact="${v}" không hợp lệ (chỉ nhận ${ScriptObjectInteractionSchema.options.join('|')}).`,
        });
      }
    } else if (k === 'actor') {
      actor = v === 'partner' ? 'partner' : 'speaker';
    }
  }

  validateObjectAnim(assetId, anim, lineNo, issues, knownObjectAnims);

  return {
    asset_id: assetId,
    x,
    y,
    z,
    scale,
    rot_y: rotY,
    anim,
    interact,
    actor,
    to_x: toX,
    to_z: toZ,
    speed,
    ...(path ? { path } : {}),
    ...(brakeAt !== undefined ? { brake_at: brakeAt } : {}),
    ...(crashAt !== undefined ? { crash_at: crashAt } : {}),
    ...(state !== undefined ? { state } : {}),
    ...(stateFrom !== undefined ? { state_from: stateFrom } : {}),
    ...(stateTo !== undefined ? { state_to: stateTo } : {}),
    ...(label !== undefined ? { label } : {}),
    ...(screenLines ? { screen_lines: screenLines } : {}),
  };
}

function parseInlineObjAttr(
  rawAttr: string,
  lineNo: number,
  lineId: string,
  currentScene: string,
  issues: ScriptValidationIssue[],
  knownObjectIds?: ReadonlySet<string>,
  knownObjectAnims?: ReadonlyMap<string, readonly string[]>
): ScriptSceneObject[] {
  // Syntax: asset_id@(x,z[,scale[,rot]]):anim:interact:actor (separated by ;)
  const result: ScriptSceneObject[] = [];
  const maxBound = INTERIOR_SCENE_IDS.has(currentScene) ? 4.5 : 8.0;

  for (const entry of rawAttr.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = entry.match(
      /^([a-z0-9_-]+)(?:@\(([-\d.]+),([-\d.]+)(?:,([-\d.]+))?(?:,([-\d.]+))?\))?(.*)$/i
    );
    if (!m?.[1]) continue;
    const assetId = m[1];
    if (knownObjectIds && knownObjectIds.size > 0 && !knownObjectIds.has(assetId)) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_OBJECT_3D',
        lineNumber: lineNo,
        lineId,
        message: `Vật thể 3D obj="${assetId}" không có trong Thư viện vật thể 3D.`,
      });
      continue;
    }
    const rawX = m[2] !== undefined && Number.isFinite(Number(m[2])) ? Number(m[2]) : 0.95;
    const rawZ = m[3] !== undefined && Number.isFinite(Number(m[3])) ? Number(m[3]) : 0.45;
    if (Math.abs(rawX) > maxBound || Math.abs(rawZ) > maxBound) {
      issues.push({
        severity: 'warning',
        code: 'OUT_OF_BOUNDS',
        lineNumber: lineNo,
        lineId,
        message: `Tọa độ obj="${assetId}@(${rawX},${rawZ})" vượt vùng an toàn ±${maxBound}m của cảnh "${currentScene}".`,
      });
    }
    const x = Math.max(-maxBound, Math.min(maxBound, rawX));
    const z = Math.max(-maxBound, Math.min(maxBound, rawZ));
    const scale =
      m[4] !== undefined && Number.isFinite(Number(m[4])) && Number(m[4]) > 0.1
        ? Math.max(0.2, Math.min(3.5, Number(m[4])))
        : 1;
    const rotY = m[5] !== undefined && Number.isFinite(Number(m[5])) ? Number(m[5]) : 0;
    const tailParts = (m[6] ?? '').split(':').map((s) => s.trim()).filter(Boolean);
    const anim = tailParts[0] || 'idle';
    let interact: ScriptSceneObject['interact'] = 'none';
    if (tailParts[1]) {
      const check = ScriptObjectInteractionSchema.safeParse(tailParts[1]);
      if (check.success) {
        interact = check.data;
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_OBJECT_INTERACT',
          lineNumber: lineNo,
          lineId,
          message: `Chế độ tương tác "${tailParts[1]}" trong obj="${assetId}" không hợp lệ.`,
        });
      }
    }
    const actor: 'speaker' | 'partner' = tailParts[2] === 'partner' ? 'partner' : 'speaker';
    validateObjectAnim(assetId, anim, lineNo, issues, knownObjectAnims, lineId);

    result.push({
      asset_id: assetId,
      x,
      y: 0,
      z,
      scale,
      rot_y: rotY,
      anim,
      interact,
      actor,
    });
  }
  return result;
}

function checkEraCompatibility(
  sceneId: string,
  itemIds: readonly string[],
  lineNo: number,
  issues: ScriptValidationIssue[],
  lineId?: string
): void {
  for (const itemId of itemIds) {
    if (
      (HISTORICAL_RURAL_SCENES.has(sceneId) || sceneId === 'prehistoric_valley') &&
      MODERN_TECH_IDS.has(itemId)
    ) {
      issues.push({
        severity: 'warning',
        code: 'ANACHRONISM',
        lineNumber: lineNo,
        lineId,
        message: `Cảnh báo lệch thời đại: "${itemId}" (hiện đại) xuất hiện trong bối cảnh "${sceneId}".`,
      });
    } else if (
      (MODERN_SCENES.has(sceneId) || HISTORICAL_RURAL_SCENES.has(sceneId)) &&
      itemId.startsWith('animal_dino_')
    ) {
      issues.push({
        severity: 'warning',
        code: 'ANACHRONISM',
        lineNumber: lineNo,
        lineId,
        message: `Cảnh báo lệch thời đại: khủng long "${itemId}" xuất hiện trong bối cảnh "${sceneId}" (chỉ hợp với prehistoric_valley hoặc kịch bản giả tưởng).`,
      });
    }
  }
}

/**
 * Parses and validates script.md against Studio 3D syntax rules, pack manifest,
 * voice supported_tags, 3D Shared Asset Library, stateful continuity, and camera rules.
 */
export function parseAndValidateScript(
  markdown: string,
  manifest: PackManifest,
  supportedInlineTags: readonly string[] = DEFAULT_SUPPORTED_INLINE_TAGS,
  knownObjectIdsOrOptions?: ReadonlySet<string> | ScriptValidationOptions
): ScriptParseResult {
  const options: ScriptValidationOptions =
    knownObjectIdsOrOptions instanceof Set
      ? { knownObjectIds: knownObjectIdsOrOptions }
      : ((knownObjectIdsOrOptions as ScriptValidationOptions | undefined) ?? {});

  const {
    knownObjectIds,
    knownObjectAnims,
    knownCharIds,
    knownSfxIds = SFX_ID_SET,
    knownBgmIds = BGM_ID_SET,
  } = options;

  const issues: ScriptValidationIssue[] = [];
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');

  if (rawLines[0]?.trim() !== '---') {
    issues.push({
      severity: 'error',
      code: 'MISSING_FRONTMATTER',
      lineNumber: 1,
      message: 'script.md phải bắt đầu bằng khối frontmatter YAML (---).',
    });
    return { script: null, issues };
  }

  let fmEnd = -1;
  for (let i = 1; i < rawLines.length; i++) {
    if (rawLines[i]?.trim() === '---') {
      fmEnd = i;
      break;
    }
  }

  if (fmEnd === -1) {
    issues.push({
      severity: 'error',
      code: 'UNCLOSED_FRONTMATTER',
      lineNumber: 1,
      message: 'Khối frontmatter chưa đóng bằng ---.',
    });
    return { script: null, issues };
  }

  const rawFrontmatter = parseFrontmatterBlock(rawLines.slice(1, fmEnd));
  const frontmatterBgm =
    typeof rawFrontmatter.bgm === 'string' && rawFrontmatter.bgm.trim()
      ? rawFrontmatter.bgm.trim()
      : undefined;

  if (frontmatterBgm && knownBgmIds && knownBgmIds.size > 0 && !knownBgmIds.has(frontmatterBgm)) {
    issues.push({
      severity: 'error',
      code: 'UNKNOWN_BGM',
      lineNumber: 2,
      message: `Nhạc nền bgm="${frontmatterBgm}" trong frontmatter không tồn tại trong thư viện BGM.`,
    });
  }

  const lines: ScriptLine[] = [];
  const castMembers: CastMember[] = [];
  const roleRules: RoleRule[] = [];
  const seenIds = new Set<string>();
  let currentScene = manifest.environments[0]?.id ?? '';
  let currentMood: MoodType = 'neutral';
  let currentTimeOfDay: TimeOfDay | undefined;
  let currentBgm: string | undefined = frontmatterBgm;
  let currentWeather: WeatherDirective | undefined;
  let currentLighting: LightingDirective | undefined;
  let pendingTransition: 'cut' | 'fade' | 'wipe' | 'dissolve' | undefined;
  let currentSceneObjects: ScriptSceneObject[] = [];
  let currentFx3d: ParticleFx3dDirective[] = [];
  let currentDiagram: ExplainerDiagram | undefined;

  // Stateful per-scene continuity tracking (resets on every ## @scene)
  const stateManager = new EngineStateManager();
  stateManager.resetForScene(currentScene);
  const lowPostureActors = new Set<string>();
  const heldPropsByActor = new Map<string, Set<string>>();
  let recentSceneCams: Array<CameraIntent | undefined> = [];

  const envIds = new Set(manifest.environments.map((e) => e.id));
  const propIds = new Set(manifest.hero_props.map((p) => p.id));
  const tagSet = new Set(supportedInlineTags.map((t) => t.toLowerCase()));
  const validCharIds =
    knownCharIds && knownCharIds.size > 0
      ? new Set<string>([...knownCharIds, ...manifest.crowd, 'narrator'])
      : null;

  for (let i = fmEnd + 1; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const trimmed = rawLines[i]?.trim() ?? '';
    if (!trimmed) continue;

    // Cast directive: @cast thuong_nhan role=vendor home=counter may=serve,talk may_not=sit_on
    const castMatch = trimmed.match(/^@cast\s+([a-z0-9_-]+)(?:\s+(.*))?$/i);
    if (castMatch?.[1]) {
      const actorId = castMatch[1].trim();
      const rest = (castMatch[2] ?? '').trim();
      let role = 'guest';
      let home: string | undefined;
      let may: string[] = [];
      let mayNot: string[] = [];
      for (const tok of rest.split(/\s+/).filter(Boolean)) {
        const eq = tok.indexOf('=');
        if (eq <= 0) continue;
        const k = tok.slice(0, eq).toLowerCase();
        const v = tok.slice(eq + 1).trim();
        if (k === 'role') role = v;
        else if (k === 'home' || k === 'zone') home = v;
        else if (k === 'may') may = v.split(',').map((s) => s.trim()).filter(Boolean);
        else if (k === 'may_not' || k === 'forbid') mayNot = v.split(',').map((s) => s.trim()).filter(Boolean);
      }
      const existingIdx = castMembers.findIndex((c) => c.actor_id === actorId);
      const entry: CastMember = {
        actor_id: actorId,
        role,
        home,
        may,
        may_not: mayNot,
        lineNumber: lineNo,
      };
      if (existingIdx >= 0) castMembers[existingIdx] = entry;
      else castMembers.push(entry);
      continue;
    }

    // Role rule directive: @rule role=vendor forbid=sit_on,lie_down require_zone=counter
    const ruleMatch = trimmed.match(/^@rule\s+(.+)$/i);
    if (ruleMatch?.[1]) {
      const rest = ruleMatch[1].trim();
      let role = '';
      let forbid: string[] = [];
      let requireZone: string | undefined;
      for (const tok of rest.split(/\s+/).filter(Boolean)) {
        const eq = tok.indexOf('=');
        if (eq <= 0) continue;
        const k = tok.slice(0, eq).toLowerCase();
        const v = tok.slice(eq + 1).trim();
        if (k === 'role') role = v;
        else if (k === 'forbid' || k === 'may_not') forbid = v.split(',').map((s) => s.trim()).filter(Boolean);
        else if (k === 'require_zone' || k === 'zone') requireZone = v;
      }
      if (role) {
        roleRules.push({
          role,
          forbid,
          require_zone: requireZone,
          lineNumber: lineNo,
        });
      }
      continue;
    }

    // Scene heading: ## @scene corridor_night [time=night]
    const sceneMatch = trimmed.match(/^#{1,3}\s+@scene\s+([a-z0-9_-]+)(?:\s+time=(day|dusk|night))?/i);
    if (sceneMatch?.[1]) {
      currentScene = sceneMatch[1];
      currentTimeOfDay = sceneMatch[2] ? (sceneMatch[2].toLowerCase() as TimeOfDay) : undefined;
      currentWeather = undefined;
      currentLighting = undefined;
      currentSceneObjects = [];
      currentFx3d = [];
      currentDiagram = undefined;
      lowPostureActors.clear();
      heldPropsByActor.clear();
      recentSceneCams = [];
      stateManager.resetForScene(currentScene);
      if (!envIds.has(currentScene)) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_SCENE',
          lineNumber: lineNo,
          message: `Bối cảnh @scene "${currentScene}" không tồn tại trong pack "${manifest.id}".`,
        });
      }
      continue;
    }

    // Weather directive: @weather rain intensity=0.7 wind=0.4 fog=0.25 cloud=0.6 duration=2
    const weatherMatch = trimmed.match(/^@weather\s+(.+)$/i);
    if (weatherMatch?.[1]) {
      const toks = weatherMatch[1].trim().split(/\s+/).filter(Boolean);
      const rawType = (toks[0] ?? '').toLowerCase();
      const typeCheck = WeatherTypeSchema.safeParse(rawType);
      if (!typeCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_WEATHER',
          lineNumber: lineNo,
          message: `Thời tiết @weather "${rawType}" không hợp lệ (chỉ nhận ${WEATHER_PRESETS.join('|')}).`,
        });
        continue;
      }
      const wDraft: Record<string, unknown> = { type: typeCheck.data };
      let weatherParamOk = true;
      for (const tok of toks.slice(1)) {
        const eq = tok.indexOf('=');
        if (eq <= 0) continue;
        const k = tok.slice(0, eq).toLowerCase();
        const v = Number(tok.slice(eq + 1));
        if (!Number.isFinite(v)) {
          weatherParamOk = false;
          issues.push({
            severity: 'error',
            code: 'INVALID_WEATHER',
            lineNumber: lineNo,
            message: `Tham số @weather "${tok}" phải là số hợp lệ.`,
          });
          continue;
        }
        if (k === 'intensity') wDraft.intensity = v;
        else if (k === 'wind') wDraft.wind = v;
        else if (k === 'wind_dir' || k === 'wind_dir_deg') wDraft.wind_dir_deg = v;
        else if (k === 'rain' || k === 'rain_density') wDraft.rain_density = v;
        else if (k === 'fog' || k === 'fog_density') {
          wDraft.fog = v;
          wDraft.fog_density = v;
        } else if (k === 'cloud') wDraft.cloud = v;
        else if (k === 'snow' || k === 'snow_intensity') wDraft.snow_intensity = v;
        else if (k === 'duration' || k === 'duration_sec') wDraft.duration_sec = v;
        else if (k === 'hold' || k === 'hold_sec') wDraft.hold_sec = v;
      }
      const wParsed = WeatherDirectiveSchema.safeParse(wDraft);
      if (!wParsed.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_WEATHER',
          lineNumber: lineNo,
          message: `Tham số @weather không hợp lệ: ${wParsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')}`,
        });
      } else if (weatherParamOk) {
        currentWeather = wParsed.data;
        stateManager.setWeather(wParsed.data);
      }
      continue;
    }

    // Lighting directive: @lighting sunset intensity=1.3 temp=3200 duration=1.5
    const lightingMatch = trimmed.match(/^@lighting\s+(.+)$/i);
    if (lightingMatch?.[1]) {
      const toks = lightingMatch[1].trim().split(/\s+/).filter(Boolean);
      const rawPreset = (toks[0] ?? '').toLowerCase();
      const presetCheck = LightingPresetSchema.safeParse(rawPreset);
      if (!presetCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_LIGHTING',
          lineNumber: lineNo,
          message: `Preset ánh sáng @lighting "${rawPreset}" không hợp lệ (chỉ nhận ${LIGHTING_PRESETS.join('|')}).`,
        });
        continue;
      }
      // Map alias presets (e.g. cool_indoor -> cold_indoor) via SSOT resolver
      const resolvedPreset = resolveLightingPreset(presetCheck.data) ?? presetCheck.data;
      const lDraft: Record<string, unknown> = { preset: resolvedPreset };
      let lightingParamOk = true;
      for (const tok of toks.slice(1)) {
        const eq = tok.indexOf('=');
        if (eq <= 0) continue;
        const k = tok.slice(0, eq).toLowerCase();
        const rawV = tok.slice(eq + 1).trim();
        if (k === 'color') {
          lDraft.color = rawV;
          continue;
        }
        if (k === 'direction') {
          const dirLower = rawV.toLowerCase();
          const presetDir = LIGHTING_DIRECTION_PRESETS[dirLower];
          if (presetDir) {
            lDraft.direction = presetDir;
          } else {
            const vecMatch = rawV.match(/^\(([-\d.]+),([-\d.]+),([-\d.]+)\)$/);
            if (
              vecMatch?.[1] &&
              vecMatch[2] &&
              vecMatch[3] &&
              Number.isFinite(Number(vecMatch[1])) &&
              Number.isFinite(Number(vecMatch[2])) &&
              Number.isFinite(Number(vecMatch[3]))
            ) {
              lDraft.direction = [Number(vecMatch[1]), Number(vecMatch[2]), Number(vecMatch[3])];
            } else {
              lightingParamOk = false;
              issues.push({
                severity: 'error',
                code: 'INVALID_LIGHTING',
                lineNumber: lineNo,
                message: `Hướng chiếu @lighting direction="${rawV}" không hợp lệ (chỉ nhận left|right|front|back|top hoặc tọa độ (x,y,z)).`,
              });
            }
          }
          continue;
        }
        if (k === 'enabled') {
          lDraft.enabled = rawV !== 'false' && rawV !== '0';
          continue;
        }
        const v = Number(rawV);
        if (!Number.isFinite(v)) {
          lightingParamOk = false;
          issues.push({
            severity: 'error',
            code: 'INVALID_LIGHTING',
            lineNumber: lineNo,
            message: `Tham số @lighting "${tok}" phải là số hợp lệ.`,
          });
          continue;
        }
        if (k === 'intensity') lDraft.intensity = v;
        else if (k === 'temp' || k === 'color_temp_k' || k === 'kelvin') lDraft.color_temp_k = v;
        else if (k === 'duration' || k === 'duration_sec') lDraft.duration_sec = v;
        else if (k === 'fill' || k === 'fill_intensity') lDraft.fill_intensity = v;
        else if (k === 'rim' || k === 'rim_intensity') lDraft.rim_intensity = v;
      }
      const lParsed = LightingDirectiveSchema.safeParse(lDraft);
      if (!lParsed.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_LIGHTING',
          lineNumber: lineNo,
          message: `Tham số @lighting không hợp lệ: ${lParsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')}`,
        });
      } else if (lightingParamOk) {
        currentLighting = lParsed.data;
        stateManager.setLighting(lParsed.data);
      }
      continue;
    }

    // Scene BGM directive: @bgm bgm_storytelling_lantern
    const bgmMatch = trimmed.match(/^@bgm\s+([a-z0-9_-]+)/i);
    if (bgmMatch?.[1]) {
      const nextBgm = bgmMatch[1];
      if (knownBgmIds && knownBgmIds.size > 0 && !knownBgmIds.has(nextBgm)) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_BGM',
          lineNumber: lineNo,
          message: `Nhạc nền @bgm "${nextBgm}" không tồn tại trong thư viện BGM.`,
        });
      } else {
        currentBgm = nextBgm;
      }
      continue;
    }

    // Scene transition directive: @transition fade|cut|wipe
    const transitionMatch = trimmed.match(/^@transition\s+([a-z0-9_-]+)/i);
    if (transitionMatch?.[1]) {
      const check = SceneTransitionSchema.safeParse(transitionMatch[1].toLowerCase());
      if (check.success) {
        pendingTransition = check.data;
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_TRANSITION',
          lineNumber: lineNo,
          message: `Hiệu ứng chuyển cảnh @transition "${transitionMatch[1]}" không hợp lệ (chỉ nhận cut|fade|wipe|dissolve).`,
        });
      }
      continue;
    }

    // Move existing 3D object mid-scene: @move_object <asset_id> to=(x,z) [speed=1.2]
    const moveObjMatch = trimmed.match(/^@move_object\s+(.+)$/i);
    if (moveObjMatch?.[1]) {
      const parts = moveObjMatch[1].trim().split(/\s+/);
      const assetId = parts[0];
      if (assetId) {
        const target = currentSceneObjects.find((o) => o.asset_id === assetId);
        if (!target) {
          issues.push({
            severity: 'warning',
            code: 'UNKNOWN_OBJECT_3D',
            lineNumber: lineNo,
            message: `Không tìm thấy "${assetId}" đang đặt trong cảnh để thực hiện @move_object.`,
          });
        } else {
          const maxBound = INTERIOR_SCENE_IDS.has(currentScene) ? 4.5 : 8.0;
          for (const tok of parts.slice(1)) {
            const eq = tok.indexOf('=');
            if (eq <= 0) continue;
            const k = tok.slice(0, eq).toLowerCase();
            const v = tok.slice(eq + 1).trim();
            if (k === 'to') {
              const pair = parsePairCoords(v);
              if (pair) {
                target.to_x = Math.max(-maxBound, Math.min(maxBound, pair[0]));
                target.to_z = Math.max(-maxBound, Math.min(maxBound, pair[1]));
              }
            } else if (k === 'speed') {
              const n = Number(v);
              if (Number.isFinite(n) && n > 0) target.speed = Math.min(8, n);
            }
          }
        }
      }
      continue;
    }

    // Remove a 3D object mid-scene: @remove_object <asset_id>
    const removeObjMatch = trimmed.match(/^@remove_object\s+([a-z0-9_-]+)/i);
    if (removeObjMatch?.[1]) {
      const targetId = removeObjMatch[1];
      currentSceneObjects = currentSceneObjects.filter((o) => o.asset_id !== targetId);
      continue;
    }

    // Scene 3D object directive: @object <asset_id> x=-1.1 z=0.6 scale=1 rot=20 anim=walk interact=follow_character actor=speaker [to=(x,z) speed=1.2]
    const objectMatch = trimmed.match(/^@object\s+(.+)$/i);
    if (objectMatch?.[1]) {
      const parsedObj = parseObjectDirective(
        objectMatch[1],
        lineNo,
        currentScene,
        issues,
        knownObjectIds,
        knownObjectAnims
      );
      if (parsedObj) {
        const idx = currentSceneObjects.findIndex(
          (o) => o.asset_id === parsedObj.asset_id && o.actor === parsedObj.actor
        );
        if (idx >= 0) {
          currentSceneObjects[idx] = parsedObj;
        } else {
          currentSceneObjects.push(parsedObj);
        }
        stateManager.registerSceneObject(parsedObj);
        checkEraCompatibility(currentScene, [parsedObj.asset_id], lineNo, issues);
        if (currentSceneObjects.length > 6) {
          issues.push({
            severity: 'warning',
            code: 'TOO_MANY_OBJECTS',
            lineNumber: lineNo,
            message: `Cảnh "${currentScene}" đang có ${currentSceneObjects.length} vật thể @object (khuyến nghị tối đa 6 vật thể/cảnh để khung hình gọn và mượt).`,
          });
        }
      }
      continue;
    }

    if (/^@clear_objects\b/i.test(trimmed)) {
      currentSceneObjects = [];
      continue;
    }

    if (/^@clear_fx3d\b/i.test(trimmed)) {
      currentFx3d = [];
      continue;
    }

    // 3D Particle FX directive: @fx3d cash_rain x=0.2 y=1.8 z=0.4 at=0.1 scale=1.2 [color=#22c55e]
    const fx3dMatch = trimmed.match(/^@fx3d\s+([a-z0-9_-]+)(?:\s+(.*))?$/i);
    if (fx3dMatch?.[1]) {
      const rawType = fx3dMatch[1].toLowerCase();
      const tCheck = ParticleFx3dTypeSchema.safeParse(rawType);
      if (!tCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_FX3D',
          lineNumber: lineNo,
          message: `Hiệu ứng 3D @fx3d "${rawType}" không hợp lệ (chỉ nhận dust_cloud|leaf_burst|debris_shockwave|smoke_plume|cash_rain|rain_streaks).`,
        });
        continue;
      }
      const rest = (fx3dMatch[2] ?? '').trim();
      const draft: Record<string, unknown> = { type: tCheck.data };
      for (const tok of rest.split(/\s+/).filter(Boolean)) {
        const eq = tok.indexOf('=');
        if (eq <= 0) continue;
        const k = tok.slice(0, eq).toLowerCase();
        const v = tok.slice(eq + 1).trim();
        if (k === 'color') {
          draft.color = v;
        } else if (k === 'target') {
          draft.target = v;
        } else {
          const num = Number(v);
          if (Number.isFinite(num)) {
            if (k === 'x') draft.x = num;
            else if (k === 'y') draft.y = num;
            else if (k === 'z') draft.z = num;
            else if (k === 'at') draft.at = Math.max(0, Math.min(0.95, num));
            else if (k === 'scale' && num > 0) draft.scale = Math.min(5, num);
          } else if (k === 'at' && v.length > 0) {
            draft.target = v;
          }
        }
      }
      const fxParsed = ParticleFx3dDirectiveSchema.safeParse(draft);
      if (fxParsed.success) {
        currentFx3d.push(fxParsed.data);
      }
      continue;
    }

    if (/^@clear_diagram\b/i.test(trimmed)) {
      currentDiagram = undefined;
      continue;
    }

    // Explainer diagram directive:
    // @diagram bar title="Lực thủy triều" data="Có Mặt Trăng:100|Mất Mặt Trăng:30" unit="%" pos=top_right
    // @diagram orbit preset=earth_moon_tide title="Cơ chế thủy triều"
    const diagramMatch = trimmed.match(/^@diagram\s+([a-z0-9_-]+)(?:\s+(.*))?$/i);
    if (diagramMatch?.[1]) {
      const rawType = diagramMatch[1].toLowerCase();
      const typeCheck = DiagramTypeSchema.safeParse(rawType);
      if (!typeCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_DIAGRAM',
          lineNumber: lineNo,
          message: `Loại biểu đồ @diagram "${rawType}" không hợp lệ (chỉ nhận ${DIAGRAM_TYPES.join('|')}).`,
        });
        continue;
      }

      const rest = (diagramMatch[2] ?? '').trim();
      const dAttrs: Record<string, string> = {};
      const attrRegex = /([a-zA-Z0-9_]+)=(?:"([^"]*)"|'([^']*)'|(\S+))/g;
      let am: RegExpExecArray | null;
      while ((am = attrRegex.exec(rest)) !== null) {
        const key = am[1]!.toLowerCase();
        const val = am[2] ?? am[3] ?? am[4] ?? '';
        dAttrs[key] = val.trim();
      }

      const dType = typeCheck.data;
      let validDiagram = true;
      let preset: ExplainerDiagram['preset'] = undefined;
      if (dAttrs.preset) {
        const pCheck = OrbitDiagramPresetSchema.safeParse(dAttrs.preset.toLowerCase());
        if (!pCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_DIAGRAM',
            lineNumber: lineNo,
            message: `Preset mô phỏng @diagram orbit "${dAttrs.preset}" không hợp lệ (chỉ nhận ${ORBIT_DIAGRAM_PRESETS.join('|')}).`,
          });
          validDiagram = false;
        } else {
          preset = pCheck.data;
        }
      } else if (dType === 'orbit') {
        preset = 'earth_moon_tide';
      }

      let position: ExplainerDiagram['position'] = 'top_right';
      const rawPos = dAttrs.pos ?? dAttrs.position;
      if (rawPos) {
        const posCheck = DiagramPositionSchema.safeParse(rawPos.toLowerCase());
        if (!posCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_DIAGRAM',
            lineNumber: lineNo,
            message: `Vị trí @diagram pos="${rawPos}" không hợp lệ (chỉ nhận ${DIAGRAM_POSITIONS.join('|')}).`,
          });
          validDiagram = false;
        } else {
          position = posCheck.data;
        }
      }

      let accent: string | undefined;
      if (dAttrs.accent) {
        if (/^#[0-9a-fA-F]{6}$/.test(dAttrs.accent)) {
          accent = dAttrs.accent;
        } else {
          issues.push({
            severity: 'warning',
            code: 'INVALID_DIAGRAM',
            lineNumber: lineNo,
            message: `Màu accent="${dAttrs.accent}" của @diagram cần dạng mã hex 6 ký tự (vd: #38bdf8).`,
          });
        }
      }

      let numberFormat: ExplainerDiagram['format'] = undefined;
      if (dAttrs.format) {
        const fmtCheck = DiagramNumberFormatSchema.safeParse(dAttrs.format.toLowerCase());
        if (!fmtCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_DIAGRAM',
            lineNumber: lineNo,
            message: `Định dạng số @diagram format="${dAttrs.format}" không hợp lệ (chỉ nhận ${DIAGRAM_NUMBER_FORMATS.join('|')}).`,
          });
          validDiagram = false;
        } else {
          numberFormat = fmtCheck.data;
        }
      }

      let diagramStyle: ExplainerDiagram['style'] = undefined;
      if (dAttrs.style) {
        const rawStyle = dAttrs.style.toLowerCase();
        if (rawStyle === '3d' || rawStyle === 'slot' || rawStyle === '2d') {
          diagramStyle = rawStyle;
        } else {
          issues.push({
            severity: 'warning',
            code: 'INVALID_DIAGRAM',
            lineNumber: lineNo,
            message: `Kiểu hiển thị @diagram style="${dAttrs.style}" không hợp lệ (chỉ nhận 3d|slot|2d).`,
          });
        }
      }

      const diagramPersist =
        dAttrs.persist === 'true' || dAttrs.persist === '1' || dAttrs.hold === 'true';

      const parseRealWorldNumber = (raw: string): number => {
        const cleaned = raw.trim().replace(/^=\s*/, '');
        const match = cleaned.match(/[+-]?\d[\d.,\s]*/);
        if (!match) return Number.NaN;
        const token = match[0].replace(/\s+/g, '');
        const dotCount = (token.match(/\./g) ?? []).length;
        const commaCount = (token.match(/,/g) ?? []).length;
        let normalized = token;
        if (dotCount > 0 && commaCount > 0) {
          normalized =
            token.lastIndexOf(',') > token.lastIndexOf('.')
              ? token.replace(/\./g, '').replace(',', '.')
              : token.replace(/,/g, '');
        } else if (dotCount > 1) {
          normalized = token.replace(/\./g, '');
        } else if (commaCount > 1) {
          normalized = token.replace(/,/g, '');
        } else if (dotCount === 1) {
          const [intRaw = '', fracPart = ''] = token.split('.');
          const intPart = intRaw.replace(/^[+-]/, '');
          const looksLikeThousands =
            fracPart.length === 3 &&
            intPart !== '0' &&
            (/(?:đ|vnđ|vnd|triệu|nghìn|ngàn|tỷ)/i.test(raw) || fracPart.endsWith('0'));
          normalized = looksLikeThousands ? `${intRaw}${fracPart}` : token;
        } else if (commaCount === 1) {
          const [intRaw = '', fracPart = ''] = token.split(',');
          const intPart = intRaw.replace(/^[+-]/, '');
          normalized =
            fracPart.length === 3 && intPart !== '0'
              ? `${intRaw}${fracPart}`
              : `${intRaw}.${fracPart}`;
        }
        const num = Number(normalized);
        return Number.isFinite(num) ? num : Number.NaN;
      };

      const items: DiagramItem[] = [];
      const rawData = dAttrs.data ?? '';
      if (rawData) {
        const chunks =
          (dType === 'flow' || dType === 'timeline') && !rawData.includes('|') && rawData.includes('->')
            ? rawData.split('->')
            : rawData.split('|');
        for (const chunk of chunks) {
          const entry = chunk.trim();
          if (!entry) continue;
          if (dType === 'bar' || dType === 'line' || dType === 'pie' || dType === 'ledger' || dType === 'gauge') {
            const colonIdx = entry.indexOf(':');
            if (colonIdx > 0) {
              const label = entry.slice(0, colonIdx).trim();
              const rawValText = entry.slice(colonIdx + 1).trim();
              const numVal = parseRealWorldNumber(rawValText);
              const hasExplicitFormat =
                /[.,]\d{3}|[$₫€£¥%]|vnđ|vnd|đ\b|triệu|tỷ|^[+=]|\.\d{2,}/i.test(rawValText);
              items.push({
                label: label || entry,
                value: Number.isFinite(numVal) ? numVal : 0,
                displayValue: hasExplicitFormat ? rawValText : undefined,
              });
            } else {
              items.push({ label: entry, value: 0 });
            }
          } else if (dType === 'compare' || dType === 'timeline') {
            const colonIdx = entry.indexOf(':');
            if (colonIdx > 0) {
              items.push({
                label: entry.slice(0, colonIdx).trim() || entry,
                detail: entry.slice(colonIdx + 1).trim(),
              });
            } else {
              items.push({ label: entry });
            }
          } else {
            items.push({ label: entry });
          }
        }
      }

      if (validDiagram) {
        currentDiagram = {
          type: dType,
          title: dAttrs.title || 'Minh họa nguyên lý',
          subtitle: dAttrs.subtitle || undefined,
          items,
          value: dAttrs.value || undefined,
          unit: dAttrs.unit || undefined,
          format: numberFormat,
          preset,
          position,
          accent,
          style: diagramStyle,
          persist: diagramPersist || undefined,
        };
      }
      continue;
    }

    if (trimmed.startsWith('#')) {
      continue;
    }

    // Dialogue line: {#L001 mood=dramatic speaker=host_meocam visual=oil_lamp+tea_cup action=walk} Text...
    const lineMatch = trimmed.match(/^\{#(L\d{3,})\s*([^}]*)\}\s*(.+)$/);
    if (!lineMatch) {
      issues.push({
        severity: 'error',
        code: 'INVALID_LINE_SYNTAX',
        lineNumber: lineNo,
        message: `Dòng ${lineNo} thiếu đầu mục bắt buộc {#Lxxx ...}.`,
      });
      continue;
    }

    const id = lineMatch[1]!;
    const attrsRaw = lineMatch[2] ?? '';
    const rawText = lineMatch[3]!.trim();

    if (seenIds.has(id)) {
      issues.push({
        severity: 'error',
        code: 'DUPLICATE_LINE_ID',
        lineNumber: lineNo,
        lineId: id,
        message: `Trùng mã câu thoại ${id}. Không được đánh trùng ID.`,
      });
    }
    seenIds.add(id);

    const attrs: Record<string, string> = {};
    for (const token of attrsRaw.split(/\s+/).filter(Boolean)) {
      const eq = token.indexOf('=');
      if (eq > 0) {
        attrs[token.slice(0, eq).trim()] = token.slice(eq + 1).trim();
      }
    }

    // Mood inherits from previous line if omitted
    let mood: MoodType = currentMood;
    if (attrs.mood) {
      const parsedMood = MoodSchema.safeParse(attrs.mood);
      if (!parsedMood.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_MOOD',
          lineNumber: lineNo,
          lineId: id,
          message: `Mood "${attrs.mood}" không hợp lệ (chỉ nhận ${MoodSchema.options.join('|')}).`,
        });
      } else {
        mood = parsedMood.data;
        currentMood = mood;
      }
    }

    // Optional explicit facial expression override (17 expressions)
    let expression: ExpressionId | undefined;
    if (attrs.expression) {
      const parsedExpr = ExpressionSchema.safeParse(attrs.expression);
      if (!parsedExpr.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_EXPRESSION',
          lineNumber: lineNo,
          lineId: id,
          message: `Biểu cảm expression="${attrs.expression}" ở câu ${id} không hợp lệ (chỉ nhận ${ExpressionSchema.options.join('|')}).`,
        });
      } else {
        expression = parsedExpr.data;
      }
    }

    const speaker = attrs.speaker || 'narrator';
    const voiceOver = attrs.voice_over === 'true' || speaker === 'narrator';
    const partner = attrs.partner;
    const extras = attrs.extras
      ? attrs.extras
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    if (validCharIds) {
      if (!validCharIds.has(speaker)) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_CHAR',
          lineNumber: lineNo,
          lineId: id,
          message: `Nhân vật speaker="${speaker}" ở câu ${id} không có trong Thư viện nhân vật 3D.`,
        });
      }
      if (partner && !validCharIds.has(partner)) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_CHAR',
          lineNumber: lineNo,
          lineId: id,
          message: `Nhân vật partner="${partner}" ở câu ${id} không có trong Thư viện nhân vật 3D.`,
        });
      }
      for (const ex of extras) {
        if (!validCharIds.has(ex)) {
          issues.push({
            severity: 'error',
            code: 'UNKNOWN_CHAR',
            lineNumber: lineNo,
            lineId: id,
            message: `Nhân vật phụ extras="${ex}" ở câu ${id} không có trong Thư viện nhân vật 3D.`,
          });
        }
      }
    }

    // visual= accepts one or more IDs separated by '+', '|', or ',' (recommended '+' to avoid colliding with obj=)
    const visual = attrs.visual
      ? Array.from(
          new Set(
            attrs.visual
              .split(/[+|,]/)
              .map((v) => v.trim())
              .filter(Boolean)
          )
        )
      : [];

    if (visual.length === 0) {
      issues.push({
        severity: 'error',
        code: 'MISSING_VISUAL',
        lineNumber: lineNo,
        lineId: id,
        message: `Câu ${id} bắt buộc có thuộc tính visual=... (hoặc visual=host).`,
      });
    } else {
      for (const v of visual) {
        const isKnown3D = knownObjectIds?.has(v) ?? false;
        if (v !== 'host' && !propIds.has(v) && !isKnown3D) {
          issues.push({
            severity: 'error',
            code: 'UNKNOWN_VISUAL',
            lineNumber: lineNo,
            lineId: id,
            message: `Asset visual="${v}" ở câu ${id} không có trong danh sách đạo cụ hoặc thư viện 3D.`,
          });
        }
      }
      checkEraCompatibility(currentScene, visual, lineNo, issues, id);
    }

    // Optional explicit camera angle
    let cameraIntent: CameraIntent | undefined;
    if (attrs.cam) {
      const parsedCam = CameraIntentSchema.safeParse(attrs.cam);
      if (!parsedCam.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_CAMERA',
          lineNumber: lineNo,
          lineId: id,
          message: `Góc quay cam="${attrs.cam}" ở câu ${id} không hợp lệ (chỉ nhận ${CameraIntentSchema.options.join('|')}).`,
        });
      } else {
        cameraIntent = parsedCam.data;
      }
    }

    // Optional inline 3D objects merged with active scene @object directives
    const inlineObjects = attrs.obj
      ? parseInlineObjAttr(
          attrs.obj,
          lineNo,
          id,
          currentScene,
          issues,
          knownObjectIds,
          knownObjectAnims
        )
      : [];
    const mergedSceneObjects: ScriptSceneObject[] = [
      ...currentSceneObjects.map((o) => ({ ...o })),
    ];
    for (const obj of inlineObjects) {
      const idx = mergedSceneObjects.findIndex(
        (o) => o.asset_id === obj.asset_id && o.actor === obj.actor
      );
      if (idx >= 0) mergedSceneObjects[idx] = obj;
      else mergedSceneObjects.push(obj);
    }
    if (inlineObjects.length > 0) {
      checkEraCompatibility(
        currentScene,
        inlineObjects.map((o) => o.asset_id),
        lineNo,
        issues,
        id
      );
    }

    // Phase 7 camera context & variety validation
    if (cameraIntent) {
      const rawCamMode = attrs.cam_mode?.trim().toLowerCase();
      const isSoloPovOrInterior = rawCamMode === 'pov' || rawCamMode === 'interior';
      if (cameraIntent === 'ots' && !partner && !isSoloPovOrInterior) {
        issues.push({
          severity: 'warning',
          code: 'BAD_CAM_FOR_CONTEXT',
          lineNumber: lineNo,
          lineId: id,
          message: `Góc quay cam=ots ở câu ${id} yêu cầu có partner= để quay qua vai đối thoại (trừ khi dùng cam_mode=pov|interior).`,
        });
      }
      if (
        cameraIntent === 'insert' &&
        visual.every((v) => v === 'host') &&
        mergedSceneObjects.length === 0
      ) {
        issues.push({
          severity: 'warning',
          code: 'BAD_CAM_FOR_CONTEXT',
          lineNumber: lineNo,
          lineId: id,
          message: `Góc quay cam=insert ở câu ${id} cần có đạo cụ trong visual= hoặc vật thể 3D để lấy cận cảnh.`,
        });
      }
      if (
        recentSceneCams.length >= 2 &&
        recentSceneCams[recentSceneCams.length - 1] === cameraIntent &&
        recentSceneCams[recentSceneCams.length - 2] === cameraIntent
      ) {
        issues.push({
          severity: 'warning',
          code: 'CAM_REPEAT_3X',
          lineNumber: lineNo,
          lineId: id,
          message: `Góc quay cam=${cameraIntent} lặp 3 dòng liên tiếp ở câu ${id} — nên đổi góc máy để nhịp dựng sinh động hơn.`,
        });
      }
    }
    recentSceneCams.push(cameraIntent);

    // Phase 1 Advanced Camera Parameters (`cam_target`, `cam_duration`, `cam_shake`, `dolly`, `pan`, `tilt`, `track`, `dutch_angle`, `close_up`, `two_shot`, `framing`, `slow`, `dynamic`)
    let cameraParams: CameraParams | undefined;
    const hasCamParams =
      attrs.cam_target !== undefined ||
      attrs.cam_duration !== undefined ||
      attrs.cam_shake !== undefined ||
      attrs.dolly !== undefined ||
      attrs.pan !== undefined ||
      attrs.tilt !== undefined ||
      attrs.track !== undefined ||
      attrs.dutch_angle !== undefined ||
      attrs.close_up !== undefined ||
      attrs.two_shot !== undefined ||
      attrs.framing !== undefined ||
      attrs.cam_mode !== undefined ||
      attrs.mount !== undefined ||
      attrs.beats !== undefined ||
      attrs.slow !== undefined ||
      attrs.dynamic !== undefined;

    if (hasCamParams) {
      const cpDraft: Record<string, unknown> = {};
      if (attrs.cam_target !== undefined) cpDraft.cam_target = attrs.cam_target;
      if (attrs.cam_duration !== undefined) cpDraft.cam_duration = Number(attrs.cam_duration);
      if (attrs.cam_shake !== undefined) cpDraft.cam_shake = Number(attrs.cam_shake);
      if (attrs.dolly !== undefined) {
        const n = Number(attrs.dolly);
        cpDraft.dolly = Number.isFinite(n) ? n : attrs.dolly.toLowerCase();
      }
      if (attrs.pan !== undefined) {
        const n = Number(attrs.pan);
        cpDraft.pan = Number.isFinite(n) ? n : attrs.pan.toLowerCase();
      }
      if (attrs.tilt !== undefined) {
        const n = Number(attrs.tilt);
        cpDraft.tilt = Number.isFinite(n) ? n : attrs.tilt.toLowerCase();
      }
      if (attrs.track !== undefined) {
        cpDraft.track =
          attrs.track === 'true' ? true : attrs.track === 'false' ? false : attrs.track;
      }
      if (attrs.dutch_angle !== undefined) cpDraft.dutch_angle = Number(attrs.dutch_angle);
      if (attrs.close_up !== undefined) cpDraft.close_up = attrs.close_up === 'true' || attrs.close_up === '1';
      if (attrs.two_shot !== undefined) cpDraft.two_shot = attrs.two_shot === 'true' || attrs.two_shot === '1';
      if (attrs.framing !== undefined) {
        const fCheck = ShotFramingSchema.safeParse(attrs.framing);
        if (fCheck.success) cpDraft.framing = fCheck.data;
        else cpDraft.framing = attrs.framing;
      }
      if (attrs.cam_mode !== undefined) {
        const mCheck = CameraModeSchema.safeParse(attrs.cam_mode.toLowerCase());
        cpDraft.cam_mode = mCheck.success ? mCheck.data : attrs.cam_mode;
      }
      if (attrs.mount !== undefined) cpDraft.mount = attrs.mount;
      if (attrs.beats !== undefined) {
        // Syntax: beats=0.0:establishing_wide|0.45:reaction:interior:vehicle_sedan_car|0.75:insert:macro:prop_phone_display
        const parsedBeats: CameraBeat[] = [];
        for (const seg of attrs.beats.split('|').map((s) => s.trim()).filter(Boolean)) {
          const bParts = seg.split(':').map((s) => s.trim());
          const atNum = Number(bParts[0]);
          const intentStr = bParts[1];
          if (!Number.isFinite(atNum) || !intentStr) continue;
          const bObj: Record<string, unknown> = {
            at: Math.max(0, Math.min(0.98, atNum)),
            camera_intent: intentStr,
          };
          for (const extra of bParts.slice(2)) {
            if (!extra) continue;
            if (CameraModeSchema.safeParse(extra).success) bObj.cam_mode = extra;
            else if (ShotFramingSchema.safeParse(extra).success) bObj.framing = extra;
            else if (extra.startsWith('mount=')) bObj.mount = extra.slice(6);
            else if (extra.startsWith('dutch=')) bObj.dutch_angle = Number(extra.slice(6));
            else if (!bObj.cam_target) bObj.cam_target = extra;
          }
          const bCheck = CameraBeatSchema.safeParse(bObj);
          if (bCheck.success) parsedBeats.push(bCheck.data);
        }
        if (parsedBeats.length > 0) {
          parsedBeats.sort((a, b) => a.at - b.at);
          cpDraft.beats = parsedBeats;
        }
      }
      if (attrs.slow !== undefined) cpDraft.slow = attrs.slow === 'true' || attrs.slow === '1';
      if (attrs.dynamic !== undefined) cpDraft.dynamic = attrs.dynamic === 'true' || attrs.dynamic === '1';

      const cpCheck = CameraParamsSchema.safeParse(cpDraft);
      if (!cpCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_CAMERA_PARAMETER',
          lineNumber: lineNo,
          lineId: id,
          message: `Tham số camera ở câu ${id} không hợp lệ: ${cpCheck.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')}`,
        });
      } else {
        cameraParams = cpCheck.data;
        const targetRef =
          cameraParams.cam_target ??
          (typeof cameraParams.track === 'string' ? cameraParams.track : undefined);
        if (targetRef) {
          const knownStageKeywords = new Set([
            'speaker',
            'partner',
            'host',
            'center',
            'table_front',
            'door',
            'window',
            'chair_spot',
          ]);
          const foundInLine =
            knownStageKeywords.has(targetRef) ||
            targetRef === speaker ||
            targetRef === partner ||
            extras.includes(targetRef) ||
            visual.includes(targetRef) ||
            mergedSceneObjects.some((o) => o.asset_id === targetRef) ||
            propIds.has(targetRef) ||
            Boolean(validCharIds?.has(targetRef));
          if (!foundInLine) {
            issues.push({
              severity: 'warning',
              code: 'CAMERA_TARGET_NOT_FOUND',
              lineNumber: lineNo,
              lineId: id,
              message: `Mục tiêu camera "${targetRef}" ở câu ${id} không tìm thấy trong nhân vật, đạo cụ hoặc vật thể 3D của cảnh.`,
            });
          }
        }
      }
    }

    // Phase 1 Crowd Animation Parameters (`extras_action` canonical, `extras_act` alias, `extras_delay`, `extras_stagger`, `extras_intensity`, `extras_formation`, `extras_target`)
    let crowdDirective: CrowdDirective | undefined;
    const rawCrowdAttr = attrs.extras_action ?? attrs.extras_act;
    const hasCrowdParams =
      rawCrowdAttr !== undefined ||
      attrs.extras_delay !== undefined ||
      attrs.extras_stagger !== undefined ||
      attrs.extras_intensity !== undefined ||
      attrs.extras_formation !== undefined ||
      attrs.extras_target !== undefined;

    if (hasCrowdParams) {
      const rawCrowdAct = (rawCrowdAttr ?? 'idle').toLowerCase();
      const actCheck = CrowdActionSchema.safeParse(rawCrowdAct);
      if (!actCheck.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_CROWD_ACTION',
          lineNumber: lineNo,
          lineId: id,
          message: `Hành động đám đông extras_action="${rawCrowdAttr}" ở câu ${id} không hợp lệ (chỉ nhận ${CrowdActionSchema.options.join('|')}).`,
        });
      } else {
        const cDraft: Record<string, unknown> = { action: actCheck.data };
        if (attrs.extras_target !== undefined) cDraft.target = attrs.extras_target;
        if (attrs.extras_delay !== undefined) cDraft.delay_sec = Number(attrs.extras_delay);
        if (attrs.extras_stagger !== undefined) cDraft.stagger_sec = Number(attrs.extras_stagger);
        if (attrs.extras_intensity !== undefined) cDraft.intensity = Number(attrs.extras_intensity);
        if (attrs.extras_formation !== undefined) cDraft.formation = attrs.extras_formation;
        const cCheck = CrowdDirectiveSchema.safeParse(cDraft);
        if (!cCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_CROWD_ACTION',
            lineNumber: lineNo,
            lineId: id,
            message: `Tham số đám đông ở câu ${id} không hợp lệ: ${cCheck.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')}`,
          });
        } else {
          crowdDirective = cCheck.data;
        }
      }
    }

    let action: ActionType | undefined;
    if (attrs.action) {
      const parsedAction = ActionSchema.safeParse(attrs.action);
      if (!parsedAction.success) {
        issues.push({
          severity: 'error',
          code: 'UNKNOWN_ACTION',
          lineNumber: lineNo,
          lineId: id,
          message: `Hành động action="${attrs.action}" không tồn tại trong engine.`,
        });
      } else {
        action = parsedAction.data;
        const allowed = TOKENS.moodActions[mood] as readonly string[];
        if (!allowed.includes(action)) {
          issues.push({
            severity: expression ? 'info' : 'error',
            code: 'MOOD_ACTION_MISMATCH',
            lineNumber: lineNo,
            lineId: id,
            message: expression
              ? `Hành động "${action}" đối lập với mood="${mood}" nhưng đã được cho phép nhờ biểu cảm tường minh expression="${expression}".`
              : `Hành động "${action}" không nằm trong bộ cho phép của mood="${mood}" (gợi ý: ${allowed.slice(0, 8).join(', ')}... hoặc thêm expression=).`,
          });
        }
      }
    }

    const sfx = attrs.sfx
      ? attrs.sfx
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    if (knownSfxIds && knownSfxIds.size > 0) {
      for (const sfxId of sfx) {
        if (!knownSfxIds.has(sfxId)) {
          issues.push({
            severity: 'error',
            code: 'UNKNOWN_SFX',
            lineNumber: lineNo,
            lineId: id,
            message: `Âm thanh sfx="${sfxId}" ở câu ${id} không có trong Thư viện SFX.`,
          });
        }
      }
    }

    // Optional pause=<seconds>
    let pauseSec: number | undefined;
    if (attrs.pause) {
      const p = Number(attrs.pause);
      if (Number.isFinite(p) && p >= 0 && p <= 10) {
        pauseSec = p;
      }
    }

    // Optional v2 act=verb(arg);verb2(arg2) with stateful sit/kneel/lie_down/crouch -> stand_up & prop/verb validation
    const actSteps: InteractionStep[] = [];
    const actorHeld = heldPropsByActor.get(speaker) ?? new Set<string>();
    heldPropsByActor.set(speaker, actorHeld);
    const visualSet = new Set(visual);
    const sceneObjectIds = new Set(mergedSceneObjects.map((o) => o.asset_id));

    if (attrs.act) {
      const parsedSteps = parseActChain(attrs.act);
      for (const st of parsedSteps) {
        const verbCheck = InteractionVerbSchema.safeParse(st.verb);
        if (!verbCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_ACT_VERB',
            lineNumber: lineNo,
            lineId: id,
            message: `Động từ tương tác "${st.verb}" trong act= ở câu ${id} không hợp lệ.`,
          });
          continue;
        }
        const verb = verbCheck.data;
        actSteps.push({ verb, args: st.args });

        const targetArg = st.args[0];
        if (LOW_POSTURE_STATES.has(verb)) {
          lowPostureActors.add(speaker);
        } else if (verb === 'stand_up') {
          if (!lowPostureActors.has(speaker)) {
            issues.push({
              severity: 'warning',
              code: 'INVALID_STAND_UP',
              lineNumber: lineNo,
              lineId: id,
              message: `Câu ${id} gọi stand_up(${targetArg ?? ''}) nhưng "${speaker}" chưa ngồi/quỳ/nằm (sit/kneel/lie_down/crouch) trong cảnh "${currentScene}".`,
            });
          }
          lowPostureActors.delete(speaker);
        } else if (verb === 'stand') {
          lowPostureActors.delete(speaker);
        } else if (PROP_TARGET_VERBS.has(verb) && targetArg) {
          const supported = PROP_VERB_SUPPORT.get(targetArg);
          if (supported && !supported.has(verb)) {
            issues.push({
              severity: 'error',
              code: 'BAD_PROP_VERB',
              lineNumber: lineNo,
              lineId: id,
              message: `Đạo cụ "${targetArg}" ở câu ${id} không hỗ trợ động từ "${verb}" (chỉ hỗ trợ: ${Array.from(supported).join(', ')}).`,
            });
          }

          const isVisibleOrHeld =
            visualSet.has(targetArg) ||
            sceneObjectIds.has(targetArg) ||
            actorHeld.has(targetArg);
          if (!isVisibleOrHeld && propIds.has(targetArg)) {
            issues.push({
              severity: 'warning',
              code: 'MISSING_ACT_VISUAL',
              lineNumber: lineNo,
              lineId: id,
              message: `Đạo cụ "${targetArg}" được dùng trong act=${verb}(${targetArg}) ở câu ${id} nhưng chưa khai báo trong visual=.`,
            });
          }

          if (verb === 'pick_up' || verb === 'hold' || verb === 'carry') {
            actorHeld.add(targetArg);
          } else if (verb === 'put_down' || verb === 'hand_over') {
            actorHeld.delete(targetArg);
          }
        }
      }
    }

    // Also update low-posture tracking from standalone action= after act= has been validated on this line
    if (action) {
      if (LOW_POSTURE_STATES.has(action)) {
        lowPostureActors.add(speaker);
      } else if (action === 'stand_up' || action === 'stand') {
        lowPostureActors.delete(speaker);
      }
    }

    // Optional v2 fx=question,exclaim
    const fxList: Fx2dType[] = [];
    if (attrs.fx) {
      for (const fxRaw of attrs.fx.split(',').map((s) => s.trim()).filter(Boolean)) {
        const fxCheck = Fx2dTypeSchema.safeParse(fxRaw);
        if (!fxCheck.success) {
          issues.push({
            severity: 'error',
            code: 'INVALID_FX2D',
            lineNumber: lineNo,
            lineId: id,
            message: `Hiệu ứng 2D fx="${fxRaw}" ở câu ${id} không nằm trong thư viện FX2D.`,
          });
        } else {
          fxList.push(fxCheck.data);
        }
      }
    }

    let lineTimeOfDay = currentTimeOfDay;
    if (attrs.time) {
      const parsedTod = TimeOfDaySchema.safeParse(attrs.time);
      if (parsedTod.success) {
        lineTimeOfDay = parsedTod.data;
      }
    }

    // Extract inline emotion tags [thở dài] and validate against profiles.json supported_tags
    const inlineTags: string[] = [];
    const tagRegex = /\[([^\]]+)\]/g;
    let m: RegExpExecArray | null;
    while ((m = tagRegex.exec(rawText)) !== null) {
      const tag = m[1]!.trim();
      if (tag.toLowerCase() === 'im lặng') continue;
      inlineTags.push(tag);
      if (!tagSet.has(tag.toLowerCase())) {
        issues.push({
          severity: 'error',
          code: 'UNSUPPORTED_INLINE_TAG',
          lineNumber: lineNo,
          lineId: id,
          message: `Thẻ cảm xúc inline "[${tag}]" ở câu ${id} không nằm trong profiles.json -> supported_tags.`,
        });
      }
    }

    const displayText = rawText.replace(/\[[^\]]+\]/g, '').replace(/\s+/g, ' ').trim();

    // Run EngineStateManager continuity & transition validation for the character line
    for (const obj of inlineObjects) {
      stateManager.registerSceneObject(obj);
    }
    const stateIssues = stateManager.applyCharacterLine({
      characterId: speaker,
      action: action ?? 'idle',
      mood,
      expression,
      propId: visual.find((v) => propIds.has(v)),
      actSteps,
    });
    for (const si of stateIssues) {
      issues.push({
        severity: si.severity,
        code: si.code,
        lineNumber: lineNo,
        lineId: id,
        message: si.message,
      });
    }

    let lineTransition = pendingTransition;
    if (attrs.transition !== undefined) {
      const trCheck = SceneTransitionSchema.safeParse(attrs.transition.toLowerCase());
      if (trCheck.success) {
        lineTransition = trCheck.data;
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_TRANSITION',
          lineNumber: lineNo,
          lineId: id,
          message: `Hiệu ứng chuyển cảnh transition="${attrs.transition}" ở câu ${id} không hợp lệ (chỉ nhận cut|fade|wipe|dissolve).`,
        });
      }
    }
    pendingTransition = undefined;

    lines.push({
      id,
      scene: currentScene,
      mood,
      expression,
      speaker,
      visual: visual.length > 0 ? visual : ['host'],
      camera_intent: cameraIntent,
      camera_params: cameraParams,
      action,
      act: actSteps,
      fx: fxList,
      look_at: attrs.look_at,
      partner,
      extras,
      crowd: crowdDirective,
      scene_objects: mergedSceneObjects,
      fx3d: currentFx3d.map((f) => ({ ...f })),
      diagram: currentDiagram
        ? { ...currentDiagram, items: currentDiagram.items.map((it) => ({ ...it })) }
        : undefined,
      time_of_day: lineTimeOfDay,
      weather: currentWeather ? { ...currentWeather } : undefined,
      lighting: currentLighting ? { ...currentLighting } : undefined,
      bgm: currentBgm,
      transition: lineTransition,
      pause_sec: pauseSec,
      voice_over: voiceOver || undefined,
      sfx,
      inlineTags,
      displayText: displayText || rawText,
      rawText,
      lineNumber: lineNo,
    });

    // Shot-scoped by default: prevent @diagram from sticking across subsequent shots unless persist=true!
    if (currentDiagram && !currentDiagram.persist) {
      currentDiagram = undefined;
    }
  }

  const parsed = ParsedScriptSchema.safeParse({
    frontmatter: rawFrontmatter as ScriptFrontmatter,
    cast: castMembers,
    rules: roleRules,
    lines,
  });

  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        severity: 'error',
        code: 'SCHEMA_VALIDATION',
        message: `${err.path.join('.')}: ${err.message}`,
      });
    }
    return { script: null, issues };
  }

  const fm = parsed.data.frontmatter;
  if ((fm.pack === 'history' || fm.pack === 'explainer') && fm.sources.length < 2) {
    issues.push({
      severity: 'error',
      code: 'MISSING_SOURCES',
      message: `Mảng "${fm.pack}" bắt buộc có ít nhất 2 nguồn tham khảo trong frontmatter.sources.`,
    });
  }

  // Validate highlight line references exist & are ordered
  const lineOrder = new Map<string, number>(lines.map((l, idx) => [l.id, idx]));
  for (const h of fm.highlights) {
    const fromIdx = lineOrder.get(h.from);
    const toIdx = lineOrder.get(h.to);
    if (fromIdx === undefined || toIdx === undefined || toIdx < fromIdx) {
      issues.push({
        severity: 'error',
        code: 'INVALID_HIGHLIGHT_RANGE',
        message: `Highlight "${h.id}" tham chiếu khoảng câu không hợp lệ (${h.from} → ${h.to}).`,
      });
    }
  }

  return {
    script: parsed.data,
    issues,
  };
}
