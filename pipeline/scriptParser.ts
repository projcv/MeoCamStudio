import {
  ActionSchema,
  CameraIntentSchema,
  MoodSchema,
  ParsedScriptSchema,
  ScriptObjectInteractionSchema,
  TimeOfDaySchema,
  type PackManifest,
  type ParsedScript,
  type ScriptFrontmatter,
  type ScriptLine,
  type ScriptSceneObject,
} from '../studio-core/src/schemas';
import {
  Fx2dTypeSchema,
  InteractionVerbSchema,
  type Fx2dType,
  type InteractionStep,
} from '../studio-core/src/schemas/v2';
import { parseActChain } from '../studio-core/src/engine/interaction/verbs';
import { TOKENS, type ActionType, type CameraIntent, type MoodType } from '../studio-core/src/tokens/tokens';
import type { TimeOfDay } from '../studio-core/src/tokens/style';

export interface ScriptValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  lineNumber?: number;
  lineId?: string;
  message: string;
}

export interface ScriptParseResult {
  script: ParsedScript | null;
  issues: ScriptValidationIssue[];
}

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

    if (key === 'formats' || key === 'sources') {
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

function parseObjectDirective(
  rawBody: string,
  lineNo: number,
  issues: ScriptValidationIssue[],
  knownObjectIds?: ReadonlySet<string>
): ScriptSceneObject | null {
  const tokens = rawBody.trim().split(/\s+/).filter(Boolean);
  const assetId = tokens[0];
  if (!assetId) return null;

  if (knownObjectIds && knownObjectIds.size > 0 && !knownObjectIds.has(assetId)) {
    issues.push({
      severity: 'error',
      code: 'UNKNOWN_OBJECT_3D',
      lineNumber: lineNo,
      message: `Vật thể 3D "${assetId}" không có trong Thư viện 82 vật thể 3D dùng chung.`,
    });
    return null;
  }

  let x = 0.95;
  let y = 0;
  let z = 0.45;
  let scale = 1;
  let rotY = 0;
  let anim = 'idle';
  let interact: ScriptSceneObject['interact'] = 'none';
  let actor: 'speaker' | 'partner' = 'speaker';

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const eq = tok.indexOf('=');
    if (eq <= 0) continue;
    const k = tok.slice(0, eq).toLowerCase();
    const v = tok.slice(eq + 1).trim();
    if (k === 'x') {
      const n = Number(v);
      if (Number.isFinite(n)) x = Math.max(-4.5, Math.min(4.5, n));
    } else if (k === 'y') {
      const n = Number(v);
      if (Number.isFinite(n)) y = Math.max(0, Math.min(3.0, n));
    } else if (k === 'z') {
      const n = Number(v);
      if (Number.isFinite(n)) z = Math.max(-4.5, Math.min(4.5, n));
    } else if (k === 'scale') {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0.1) scale = Math.max(0.2, Math.min(3.5, n));
    } else if (k === 'rot' || k === 'roty' || k === 'rot_y') {
      const n = Number(v);
      if (Number.isFinite(n)) rotY = n;
    } else if (k === 'anim') {
      anim = v || 'idle';
    } else if (k === 'interact') {
      const parsedInt = ScriptObjectInteractionSchema.safeParse(v);
      if (parsedInt.success) {
        interact = parsedInt.data;
      } else {
        issues.push({
          severity: 'error',
          code: 'INVALID_OBJECT_INTERACT',
          lineNumber: lineNo,
          message: `Chế độ tương tác interact="${v}" không hợp lệ (chỉ nhận none|hold_in_hand|sit_on|walk_and_interact|look_at|follow_character).`,
        });
      }
    } else if (k === 'actor') {
      actor = v === 'partner' ? 'partner' : 'speaker';
    }
  }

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
  };
}

function parseInlineObjAttr(
  rawAttr: string,
  lineNo: number,
  issues: ScriptValidationIssue[],
  knownObjectIds?: ReadonlySet<string>
): ScriptSceneObject[] {
  // Syntax: asset_id@(x,z):anim:interact:actor (separated by ;)
  const result: ScriptSceneObject[] = [];
  for (const entry of rawAttr.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = entry.match(/^([a-z0-9_-]+)(?:@\(([-\d.]+),([-\d.]+)(?:,([-\d.]+))?\))?(.*)$/i);
    if (!m?.[1]) continue;
    const assetId = m[1];
    if (knownObjectIds && knownObjectIds.size > 0 && !knownObjectIds.has(assetId)) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_OBJECT_3D',
        lineNumber: lineNo,
        message: `Vật thể 3D obj="${assetId}" không có trong Thư viện vật thể 3D.`,
      });
      continue;
    }
    const x = m[2] !== undefined && Number.isFinite(Number(m[2])) ? Number(m[2]) : 0.95;
    const z = m[3] !== undefined && Number.isFinite(Number(m[3])) ? Number(m[3]) : 0.45;
    const scale = m[4] !== undefined && Number.isFinite(Number(m[4])) && Number(m[4]) > 0.1 ? Number(m[4]) : 1;
    const tailParts = (m[5] ?? '').split(':').map((s) => s.trim()).filter(Boolean);
    const anim = tailParts[0] || 'idle';
    let interact: ScriptSceneObject['interact'] = 'none';
    if (tailParts[1]) {
      const check = ScriptObjectInteractionSchema.safeParse(tailParts[1]);
      if (check.success) interact = check.data;
    }
    const actor: 'speaker' | 'partner' = tailParts[2] === 'partner' ? 'partner' : 'speaker';
    result.push({
      asset_id: assetId,
      x,
      y: 0,
      z,
      scale,
      rot_y: 0,
      anim,
      interact,
      actor,
    });
  }
  return result;
}

/**
 * Parses and validates script.md against Section 5.2 rules, pack manifest,
 * voice supported_tags, and the 3D Shared Asset Library catalog.
 */
export function parseAndValidateScript(
  markdown: string,
  manifest: PackManifest,
  supportedInlineTags: readonly string[] = ['thở dài', 'ngập ngừng', 'nhấn mạnh', 'cười nhẹ', 'thì thầm'],
  knownObjectIds?: ReadonlySet<string>
): ScriptParseResult {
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
  const lines: ScriptLine[] = [];
  const seenIds = new Set<string>();
  let currentScene = manifest.environments[0]?.id ?? '';
  let currentMood: MoodType = 'neutral';
  let currentTimeOfDay: TimeOfDay | undefined;
  let currentSceneObjects: ScriptSceneObject[] = [];

  const envIds = new Set(manifest.environments.map((e) => e.id));
  const propIds = new Set(manifest.hero_props.map((p) => p.id));
  const tagSet = new Set(supportedInlineTags.map((t) => t.toLowerCase()));

  for (let i = fmEnd + 1; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const trimmed = rawLines[i]?.trim() ?? '';
    if (!trimmed) continue;

    // Scene heading: ## @scene corridor_night [time=night]
    const sceneMatch = trimmed.match(/^#{1,3}\s+@scene\s+([a-z0-9_-]+)(?:\s+time=(day|dusk|night))?/i);
    if (sceneMatch?.[1]) {
      currentScene = sceneMatch[1];
      currentTimeOfDay = sceneMatch[2] ? (sceneMatch[2].toLowerCase() as TimeOfDay) : undefined;
      currentSceneObjects = [];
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

    // Scene 3D object directive: @object <asset_id> x=-1.1 z=0.6 scale=1 rot=20 anim=walk interact=follow_character actor=speaker
    const objectMatch = trimmed.match(/^@object\s+(.+)$/i);
    if (objectMatch?.[1]) {
      const parsedObj = parseObjectDirective(objectMatch[1], lineNo, issues, knownObjectIds);
      if (parsedObj) {
        // Replace existing object with same asset_id+actor or append
        const idx = currentSceneObjects.findIndex(
          (o) => o.asset_id === parsedObj.asset_id && o.actor === parsedObj.actor
        );
        if (idx >= 0) {
          currentSceneObjects[idx] = parsedObj;
        } else {
          currentSceneObjects.push(parsedObj);
        }
      }
      continue;
    }

    if (/^@clear_objects\b/i.test(trimmed)) {
      currentSceneObjects = [];
      continue;
    }

    if (trimmed.startsWith('#')) {
      continue;
    }

    // Dialogue line: {#L001 mood=dramatic speaker=narrator visual=oil_lamp action=walk} Text...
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
          message: `Mood "${attrs.mood}" không hợp lệ (chỉ nhận dramatic|intense|sad|witty|neutral).`,
        });
      } else {
        mood = parsedMood.data;
        currentMood = mood;
      }
    }

    const speaker = attrs.speaker || 'narrator';
    const visual = attrs.visual
      ? attrs.visual
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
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
            message: `Asset visual="${v}" ở câu ${id} không có trong manifest pack "${manifest.id}" hoặc thư viện 3D.`,
          });
        }
      }
    }

    // Optional explicit camera angle: cam=establishing_wide|readable_action|reaction|insert|reveal_pullback|orbit|ots|low_angle|high_angle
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

    // Optional extra background/supporting characters in frame: extras=ba_ban_nuoc,cau_be_ban_bao
    const extras = attrs.extras
      ? attrs.extras
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    // Optional inline 3D objects merged with active scene @object directives
    const inlineObjects = attrs.obj
      ? parseInlineObjAttr(attrs.obj, lineNo, issues, knownObjectIds)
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

    let action: ActionType | undefined;
    if (attrs.action) {
      const parsedAction = ActionSchema.safeParse(attrs.action);
      if (!parsedAction.success) {
        issues.push({
          severity: 'error',
          code: 'INVALID_ACTION',
          lineNumber: lineNo,
          lineId: id,
          message: `Hành động action="${attrs.action}" không tồn tại trong engine.`,
        });
      } else {
        action = parsedAction.data;
        const allowed = TOKENS.moodActions[mood] as readonly string[];
        if (!allowed.includes(action)) {
          issues.push({
            severity: 'error',
            code: 'MOOD_ACTION_MISMATCH',
            lineNumber: lineNo,
            lineId: id,
            message: `Hành động "${action}" không nằm trong bộ cho phép của mood="${mood}" (${allowed.join(', ')}).`,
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

    // Optional v2 act=verb(arg);verb2(arg2)
    const actSteps: InteractionStep[] = [];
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
        } else {
          actSteps.push({ verb: verbCheck.data, args: st.args });
        }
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

    lines.push({
      id,
      scene: currentScene,
      mood,
      speaker,
      visual: visual.length > 0 ? visual : ['host'],
      camera_intent: cameraIntent,
      action,
      act: actSteps,
      fx: fxList,
      look_at: attrs.look_at,
      partner: attrs.partner,
      extras,
      scene_objects: mergedSceneObjects,
      time_of_day: lineTimeOfDay,
      sfx,
      inlineTags,
      displayText: displayText || rawText,
      rawText,
      lineNumber: lineNo,
    });
  }

  const parsed = ParsedScriptSchema.safeParse({
    frontmatter: rawFrontmatter as ScriptFrontmatter,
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

  // Validate highlight line references exist
  for (const h of fm.highlights) {
    if (!seenIds.has(h.from) || !seenIds.has(h.to)) {
      issues.push({
        severity: 'error',
        code: 'INVALID_HIGHLIGHT_RANGE',
        message: `Highlight "${h.id}" tham chiếu câu không tồn tại (${h.from} → ${h.to}).`,
      });
    }
  }

  return {
    script: parsed.data,
    issues,
  };
}
