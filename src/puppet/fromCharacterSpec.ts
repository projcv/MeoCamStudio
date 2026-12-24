/**
 * Strict Character Resolver & Spec Converter (P1-2)
 * Applies §3.5 aliases, then presets, archetypes, and custom workspace characters.
 * Unknown character ids or undrawable part ids THROW with id and optional script line number.
 * MUST NOT import React.
 */

import {
  ACCESSORY_IDS,
  BODY_TYPE_IDS,
  BROW_STYLE_IDS,
  EYE_STYLE_IDS,
  FOOTWEAR_IDS,
  HAND_STYLE_IDS,
  HEAD_SHAPE_IDS,
  HEADWEAR_IDS,
  OUTFIT_IDS,
  fromLegacyCharacterSpec,
  type CharacterWorkshopSpec,
} from '../../studio-core/src/character/spec/CharacterSpec';
import { CHARACTER_ARCHETYPES } from '../../studio-core/src/character/spec/archetypes';
import { CHARACTER_PRESETS } from '../../studio-core/src/content/characters/presets';
import type { CharacterSpec as LegacyCharacterSpec } from '../../studio-core/src/schemas/v2';
import type { PuppetSpec } from './types';

/** §3.5 canonical character aliases */
export const CHARACTER_ALIASES: Readonly<Record<string, string>> = {
  narrator: 'host_meocam',
  host: 'host_meocam',
  elder: 'lao_hac',
  scholar: 'ong_giao',
  chief: 'ly_truong',
};

/** Structural subset of ProjectWorkspaceState so src/puppet never imports React. */
export interface PuppetWorkspaceLike {
  readonly customCharacters?: readonly {
    readonly spec: CharacterWorkshopSpec;
  }[];
}

export interface ResolveCharacterOptions {
  readonly line?: number;
}

/** Supported drawable part registries for strict validation (rule 3). */
export const SUPPORTED_PUPPET_PARTS = {
  headShape: new Set<string>(HEAD_SHAPE_IDS),
  bodyType: new Set<string>(BODY_TYPE_IDS),
  eyes: new Set<string>(EYE_STYLE_IDS),
  brows: new Set<string>(BROW_STYLE_IDS),
  headwear: new Set<string>(HEADWEAR_IDS),
  outfit: new Set<string>(OUTFIT_IDS),
  footwear: new Set<string>(FOOTWEAR_IDS),
  hands: new Set<string>(HAND_STYLE_IDS),
  accessories: new Set<string>(ACCESSORY_IDS),
} as const;

function formatLineSuffix(line?: number): string {
  return line !== undefined ? ` (line ${line})` : '';
}

function assertDrawablePart(
  slot: keyof typeof SUPPORTED_PUPPET_PARTS,
  partId: string,
  characterId: string,
  line?: number
): void {
  if (!SUPPORTED_PUPPET_PARTS[slot].has(partId)) {
    throw new Error(
      `Unsupported puppet ${slot} "${partId}" on character "${characterId}"${formatLineSuffix(line)}`
    );
  }
}

function isLegacyCharacterSpec(
  spec: CharacterWorkshopSpec | LegacyCharacterSpec
): spec is LegacyCharacterSpec {
  return 'height_ch' in spec && 'hair_or_hat' in spec;
}

/**
 * Converts a CharacterWorkshopSpec or legacy v2 CharacterSpec into a validated PuppetSpec.
 * Throws if any referenced part has no registered drawing.
 */
export function fromCharacterSpec(
  input: CharacterWorkshopSpec | LegacyCharacterSpec,
  options?: ResolveCharacterOptions
): PuppetSpec {
  const ws: CharacterWorkshopSpec = isLegacyCharacterSpec(input)
    ? fromLegacyCharacterSpec(input)
    : input;

  const line = options?.line;
  assertDrawablePart('headShape', ws.headShape, ws.id, line);
  assertDrawablePart('bodyType', ws.bodyType, ws.id, line);
  assertDrawablePart('eyes', ws.eyeStyle, ws.id, line);
  assertDrawablePart('brows', ws.brow, ws.id, line);
  assertDrawablePart('headwear', ws.headwear, ws.id, line);
  assertDrawablePart('outfit', ws.outfit, ws.id, line);
  assertDrawablePart('footwear', ws.footwear, ws.id, line);
  assertDrawablePart('hands', ws.hands, ws.id, line);
  for (const acc of ws.accessories) {
    assertDrawablePart('accessories', acc, ws.id, line);
  }

  return {
    id: ws.id,
    heightScale: Math.max(0.6, Math.min(1.25, ws.heightScale)),
    headShape: ws.headShape,
    bodyType: ws.bodyType,
    eyes: ws.eyeStyle,
    brows: ws.brow,
    headwear: ws.headwear,
    outfit: ws.outfit,
    footwear: ws.footwear,
    hands: ws.hands,
    accessories: [...ws.accessories],
    catFeatures: {
      ears: ws.catFeatures.ears,
      whiskers: Boolean(ws.catFeatures.whiskers),
    },
    palette: {
      skin: ws.palette.skin,
      main: ws.palette.main,
      secondary: ws.palette.secondary,
      accent: ws.palette.accent,
    },
  };
}

/**
 * Strict character resolver (§3.5 & P1-2):
 * 1. Applies §3.5 aliases
 * 2. Checks CHARACTER_PRESETS
 * 3. Checks CHARACTER_ARCHETYPES
 * 4. Checks workspace.customCharacters
 * 5. Otherwise throws an Error containing the unknown id and line number (never silent fallback).
 */
export function resolveCharacter(
  id: string,
  workspace?: PuppetWorkspaceLike | null,
  options?: ResolveCharacterOptions
): PuppetSpec {
  const trimmed = id.trim();
  const canonicalId = CHARACTER_ALIASES[trimmed] ?? trimmed;

  const preset = CHARACTER_PRESETS.find((c) => c.id === canonicalId);
  if (preset) {
    return fromCharacterSpec(preset, options);
  }

  const archetype = CHARACTER_ARCHETYPES.find((a) => a.id === canonicalId);
  if (archetype) {
    return fromCharacterSpec(archetype, options);
  }

  const custom = workspace?.customCharacters?.find((c) => c.spec.id === canonicalId);
  if (custom) {
    return fromCharacterSpec(custom.spec, options);
  }

  throw new Error(`Unknown character id "${id}"${formatLineSuffix(options?.line)}`);
}
