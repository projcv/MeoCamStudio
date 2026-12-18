/**
 * C0 DIAGNOSTIC SCRIPT — char-render-diff
 * Compares two character specs (or a slot mutation) at 390px height and prints
 * exact silhouette XOR %, IoU, and region color diff %.
 * Usage: tsx scripts/char-render-diff.ts <slot> <optionValue>
 */

import { Actor3DRig } from '../studio-core/src/engine/Actor3D';
import { CHARACTER_PRESETS } from '../studio-core/src/content/characters/presets';
import type { CharacterSpec } from '../studio-core/src/schemas/v2';
import {
  RASTER_PRESETS,
  colorDiffPct,
  computeObjectSignature,
  maxMultiViewXorPct,
  renderColorBuffer,
  renderSilhouette,
  silhouetteIoU,
} from '../studio-core/src/character/testkit';

const [, , slotArg = 'outfit.top', valueArg = 'tunic_merchant'] = process.argv;

const baseSpec: CharacterSpec = { ...CHARACTER_PRESETS[0]! };
const mutatedSpec: CharacterSpec = JSON.parse(JSON.stringify(baseSpec));

if (slotArg === 'body.type') {
  mutatedSpec.body.type = valueArg as CharacterSpec['body']['type'];
} else if (slotArg === 'head.shape') {
  mutatedSpec.head.shape = valueArg as CharacterSpec['head']['shape'];
} else if (slotArg === 'face.eyes') {
  mutatedSpec.face.eyes = valueArg as CharacterSpec['face']['eyes'];
} else if (slotArg === 'hair_or_hat.id') {
  mutatedSpec.hair_or_hat.id = valueArg as CharacterSpec['hair_or_hat']['id'];
} else if (slotArg === 'outfit.top') {
  mutatedSpec.outfit.top = valueArg as CharacterSpec['outfit']['top'];
} else if (slotArg === 'outfit.bottom') {
  mutatedSpec.outfit.bottom = valueArg as CharacterSpec['outfit']['bottom'];
} else if (slotArg === 'accessories') {
  mutatedSpec.accessories = [valueArg as CharacterSpec['accessories'][number]];
}

const baseRig = new Actor3DRig({
  characterId: baseSpec.id,
  outfitId: baseSpec.id,
  variant: baseSpec.body.type,
  isHost: baseSpec.archetype === 'cat_host',
  qualityTier: 'mid',
  spec: baseSpec,
});
const nextRig = new Actor3DRig({
  characterId: mutatedSpec.id,
  outfitId: mutatedSpec.id,
  variant: mutatedSpec.body.type,
  isHost: mutatedSpec.archetype === 'cat_host',
  qualityTier: 'mid',
  spec: mutatedSpec,
});

const sigA = computeObjectSignature(baseRig.root);
const sigB = computeObjectSignature(nextRig.root);
const xor = maxMultiViewXorPct(baseRig.root, nextRig.root);
const iou = silhouetteIoU(
  renderSilhouette(baseRig.root, RASTER_PRESETS.fullBody),
  renderSilhouette(nextRig.root, RASTER_PRESETS.fullBody)
);
const faceDiff = colorDiffPct(
  renderColorBuffer(baseRig.root, RASTER_PRESETS.faceClose),
  renderColorBuffer(nextRig.root, RASTER_PRESETS.faceClose)
);
const torsoDiff = colorDiffPct(
  renderColorBuffer(baseRig.root, RASTER_PRESETS.torsoClose),
  renderColorBuffer(nextRig.root, RASTER_PRESETS.torsoClose)
);

console.log(
  JSON.stringify(
    {
      slot: slotArg,
      value: valueArg,
      sigChanged: sigA.signature !== sigB.signature,
      baseSig: sigA.signature,
      nextSig: sigB.signature,
      frontXorPct: xor.frontXor,
      threeQuarterXorPct: xor.threeQuarterXor,
      sideXorPct: xor.sideXor,
      maxXorPct: xor.maxXor,
      frontIoU: iou,
      faceColorDiffPct: faceDiff,
      torsoColorDiffPct: torsoDiff,
    },
    null,
    2
  )
);
