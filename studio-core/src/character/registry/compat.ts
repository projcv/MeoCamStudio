/**
 * COMPATIBILITY MATRIX (Section 7)
 * Pure data-driven compatibility validator, UI disabled-reason provider,
 * reversible auto-adjustment helper, and valid baseline provider `baseFor(slot, opt)`.
 */

import type {
  AccessoryId,
  CharacterWorkshopSpec,
  CompatAutoAdjustment,
  HeadwearId,
  OutfitId,
} from '../spec/CharacterSpec';
import { DEFAULT_CHARACTER_SPEC } from '../spec/defaults';
import { ACCESSORIES_REGISTRY } from './accessories';
import { HEADWEAR_REGISTRY } from './headwear';
import { OUTFITS_REGISTRY } from './outfits';

export interface CompatViolation {
  readonly ruleId: string;
  readonly slot: string;
  readonly option: string;
  readonly reason: string;
}

/**
 * Checks whether selecting `option` in `slot` is allowed for the given current `spec`.
 * Returns `null` if compatible, or a human-readable Vietnamese reason string if disabled.
 */
export function getDisabledReason(
  spec: CharacterWorkshopSpec,
  slot: 'headwear' | 'outfit' | 'accessories' | 'bodyType',
  option: string
): string | null {
  if (slot === 'headwear') {
    const hw = HEADWEAR_REGISTRY.getOrThrow(option);
    const outfit = OUTFITS_REGISTRY.getOrThrow(spec.outfit);
    if (hw.params.requiresCatEarsInHeadwear && spec.catFeatures.ears !== 'in_headwear') {
      return 'Chỉ dùng khi bật tính năng tai mèo trong mũ (catFeatures.ears=in_headwear)';
    }
    if (outfit.params.collar === 'hood' && hw.params.isHardHat) {
      return `Mũ cứng "${hw.label}" không hợp với áo có mũ trùm (hood) — chỉ chọn beanie/tóc/không`;
    }
  }

  if (slot === 'outfit') {
    const out = OUTFITS_REGISTRY.getOrThrow(option);
    const hw = HEADWEAR_REGISTRY.getOrThrow(spec.headwear);
    if (spec.bodyType === 'child' && !out.params.childAllowed) {
      return `Trang phục "${out.label}" không hợp với dáng thân Trẻ em`;
    }
    if (out.params.collar === 'hood' && hw.params.isHardHat) {
      return `Áo có mũ trùm không hợp với mũ cứng "${hw.label}" đang đội`;
    }
  }

  if (slot === 'accessories') {
    const acc = ACCESSORIES_REGISTRY.getOrThrow(option);
    if (spec.bodyType === 'child' && acc.params.isBeard) {
      return 'Không dùng râu với dáng thân Trẻ em';
    }
    // Check explicit conflicts against currently equipped accessories (unless already active)
    if (!spec.accessories.includes(option as AccessoryId)) {
      for (const existing of spec.accessories) {
        if (acc.conflicts.includes(existing)) {
          const other = ACCESSORIES_REGISTRY.getOrThrow(existing);
          return `Xung đột với "${other.label}" đang đeo`;
        }
        const existingRec = ACCESSORIES_REGISTRY.getOrThrow(existing);
        if (acc.params.handSlot && existingRec.params.handSlot === acc.params.handSlot) {
          return `Tay ${acc.params.handSlot} đã cầm "${existingRec.label}" (tối đa 1 vật/tay)`;
        }
      }
    }
  }

  if (slot === 'bodyType' && option === 'child') {
    const out = OUTFITS_REGISTRY.getOrThrow(spec.outfit);
    if (!out.params.childAllowed) {
      return `Đang mặc "${out.label}" không hỗ trợ Trẻ em (đổi sang đồng phục/áo thun/bà ba trước)`;
    }
  }

  return null;
}

/** Validates a full CharacterWorkshopSpec against ALL Section 7 compatibility rules */
export function validateCompatibility(spec: CharacterWorkshopSpec): CompatViolation[] {
  const violations: CompatViolation[] = [];
  const hw = HEADWEAR_REGISTRY.getOrThrow(spec.headwear);
  const out = OUTFITS_REGISTRY.getOrThrow(spec.outfit);

  if (hw.params.requiresCatEarsInHeadwear && spec.catFeatures.ears !== 'in_headwear') {
    violations.push({
      ruleId: 'wool_cap_cat_requires_cat_ears',
      slot: 'headwear',
      option: spec.headwear,
      reason: 'wool_cap_cat chỉ hợp lệ khi catFeatures.ears = in_headwear',
    });
  }

  if (out.params.collar === 'hood' && hw.params.isHardHat) {
    violations.push({
      ruleId: 'hood_conflicts_hardhat',
      slot: 'headwear',
      option: spec.headwear,
      reason: `outfit.collar=hood xung đột với mũ cứng ${spec.headwear}`,
    });
  }

  if (spec.bodyType === 'child' && !out.params.childAllowed) {
    violations.push({
      ruleId: 'child_outfit_restriction',
      slot: 'outfit',
      option: spec.outfit,
      reason: `bodyType=child không hỗ trợ trang phục ${spec.outfit}`,
    });
  }

  const usedHands = new Set<'L' | 'R'>();
  const seenAcc = new Set<string>();

  for (const accId of spec.accessories) {
    const acc = ACCESSORIES_REGISTRY.getOrThrow(accId);
    if (spec.bodyType === 'child' && acc.params.isBeard) {
      violations.push({
        ruleId: 'child_no_beard',
        slot: 'accessories',
        option: accId,
        reason: `bodyType=child không được đeo râu ${accId}`,
      });
    }
    if (acc.params.handSlot) {
      if (usedHands.has(acc.params.handSlot)) {
        violations.push({
          ruleId: 'max_one_prop_per_hand',
          slot: 'accessories',
          option: accId,
          reason: `Quá 1 phụ kiện cầm trên tay ${acc.params.handSlot}`,
        });
      }
      usedHands.add(acc.params.handSlot);
    }
    for (const conflict of acc.conflicts) {
      if (seenAcc.has(conflict)) {
        violations.push({
          ruleId: 'accessory_conflict',
          slot: 'accessories',
          option: accId,
          reason: `${accId} xung đột với ${conflict}`,
        });
      }
    }
    seenAcc.add(accId);
  }

  return violations;
}

/**
 * Applies deterministic, transparent auto-adjustments when resolving a spec
 * (e.g., if switching to `child` disables beards, records the exact reversible adjustment).
 */
export function applyCompatAutoRules(spec: CharacterWorkshopSpec): {
  adjusted: CharacterWorkshopSpec;
  adjustments: CompatAutoAdjustment[];
} {
  const adjustments: CompatAutoAdjustment[] = [];
  let next: CharacterWorkshopSpec = {
    ...spec,
    accessories: [...spec.accessories],
    catFeatures: { ...spec.catFeatures },
    palette: { ...spec.palette },
  };

  // Rule: wool_cap_cat requires catFeatures.ears = in_headwear
  const hw = HEADWEAR_REGISTRY.getOrThrow(next.headwear);
  if (hw.params.requiresCatEarsInHeadwear && next.catFeatures.ears !== 'in_headwear') {
    adjustments.push({
      ruleId: 'wool_cap_cat_auto_ears',
      slot: 'catFeatures.ears',
      previousValue: next.catFeatures.ears,
      appliedValue: 'in_headwear',
      reason: 'Mũ len tai mèo tự bật catFeatures.ears = in_headwear',
    });
    next = { ...next, catFeatures: { ...next.catFeatures, ears: 'in_headwear' } };
  }

  // Rule: hood disables hard hats -> switch to beanie
  const out = OUTFITS_REGISTRY.getOrThrow(next.outfit);
  if (out.params.collar === 'hood' && hw.params.isHardHat) {
    adjustments.push({
      ruleId: 'hood_disables_hardhat',
      slot: 'headwear',
      previousValue: next.headwear,
      appliedValue: 'beanie',
      reason: 'Áo có mũ trùm không hợp mũ cứng → chuyển tạm sang mũ len mềm',
    });
    next = { ...next, headwear: 'beanie' };
  }

  // Rule: child disables beards and restricts non-child outfits
  if (next.bodyType === 'child') {
    const filteredAcc = next.accessories.filter((a) => !ACCESSORIES_REGISTRY.getOrThrow(a).params.isBeard);
    if (filteredAcc.length !== next.accessories.length) {
      adjustments.push({
        ruleId: 'child_disable_beards',
        slot: 'accessories',
        previousValue: next.accessories.join(','),
        appliedValue: filteredAcc.join(','),
        reason: 'Dáng thân Trẻ em tự tắt phụ kiện râu',
      });
      next = { ...next, accessories: filteredAcc };
    }
    if (!out.params.childAllowed) {
      adjustments.push({
        ruleId: 'child_outfit_fallback',
        slot: 'outfit',
        previousValue: next.outfit,
        appliedValue: 'dong_phuc_hoc_sinh',
        reason: `Dáng thân Trẻ em không hợp "${out.label}" → chuyển sang Đồng phục học sinh`,
      });
      next = { ...next, outfit: 'dong_phuc_hoc_sinh' };
    }
  }

  // Rule: max 1 hand-held accessory per hand & deduplicate conflicting pairs
  const keptAcc: AccessoryId[] = [];
  const usedHands = new Set<'L' | 'R'>();
  for (const a of next.accessories) {
    const rec = ACCESSORIES_REGISTRY.getOrThrow(a);
    const hasConflict = keptAcc.some((k) => rec.conflicts.includes(k));
    if (hasConflict) continue;
    if (rec.params.handSlot) {
      if (usedHands.has(rec.params.handSlot)) continue;
      usedHands.add(rec.params.handSlot);
    }
    keptAcc.push(a);
  }
  if (keptAcc.length !== next.accessories.length) {
    adjustments.push({
      ruleId: 'accessory_slot_dedupe',
      slot: 'accessories',
      previousValue: next.accessories.join(','),
      appliedValue: keptAcc.join(','),
      reason: 'Giới hạn tối đa 1 phụ kiện mỗi tay / loại bỏ xung đột',
    });
    next = { ...next, accessories: keptAcc };
  }

  // Rule: hand-held accessory auto-suggests grip_handle/pinch if hand is still default mitten
  for (const a of next.accessories) {
    const rec = ACCESSORIES_REGISTRY.getOrThrow(a);
    if (rec.params.preferredHandPose && next.hands === 'mitten') {
      adjustments.push({
        ruleId: 'hand_prop_grip',
        slot: 'hands',
        previousValue: 'mitten',
        appliedValue: rec.params.preferredHandPose,
        reason: `Phụ kiện cầm tay "${rec.label}" chuyển dáng tay sang ${rec.params.preferredHandPose}`,
      });
      next = { ...next, hands: rec.params.preferredHandPose };
      break;
    }
  }

  return { adjusted: next, adjustments };
}

/**
 * Returns a guaranteed-valid baseline spec for testing any (slot, option) pair in C1/C2 tests
 * (Appendix A: `compat.baseFor(slot, opt)`).
 */
export function baseFor(
  slot: 'bodyType' | 'headShape' | 'eyeStyle' | 'brow' | 'headwear' | 'outfit' | 'footwear' | 'hands' | 'accessories' | 'expression' | 'viseme',
  option: string
): CharacterWorkshopSpec {
  const base: CharacterWorkshopSpec = {
    ...DEFAULT_CHARACTER_SPEC,
    accessories: [...DEFAULT_CHARACTER_SPEC.accessories],
    catFeatures: { ...DEFAULT_CHARACTER_SPEC.catFeatures },
    palette: { ...DEFAULT_CHARACTER_SPEC.palette },
  };

  if (slot === 'headwear' && option === 'wool_cap_cat') {
    base.catFeatures = { ears: 'in_headwear', whiskers: true };
  }
  if (slot === 'outfit') {
    const out = OUTFITS_REGISTRY.getOrThrow(option as OutfitId);
    if (out.params.collar === 'hood' && HEADWEAR_REGISTRY.getOrThrow(base.headwear).params.isHardHat) {
      base.headwear = 'none';
    }
  }
  if (slot === 'headwear') {
    const hw = HEADWEAR_REGISTRY.getOrThrow(option as HeadwearId);
    if (hw.params.isHardHat && OUTFITS_REGISTRY.getOrThrow(base.outfit).params.collar === 'hood') {
      base.outfit = 'ao_ba_ba';
    }
  }
  if (slot === 'headShape') {
    // Use bare head ('none') when testing headShape silhouette so hair does not mask crown/jaw deformation
    base.headwear = 'none';
  }
  if (slot === 'footwear') {
    // Use pants/legs_bare so footwear is unobstructed
    base.outfit = 'ao_cuoc_ngu_dan';
  }
  if (slot === 'hands') {
    // Use short-sleeve outfit so hands are unobstructed
    base.outfit = 'ao_thun_jeans';
  }

  return base;
}
