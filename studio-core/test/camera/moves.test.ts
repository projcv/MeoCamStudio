/**
 * K6 — ALL 15 CAMERA MOVES SMOOTHNESS & VELOCITY TESTS (Gate K-G8)
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ShotSpecSchema, type ShotMoveType } from '../../src/camera/ShotSpec';
import { generateCameraMoveTrack, validateCameraMoveTrack } from '../../src/camera/moves';

const ALL_15_MOVES: readonly {
  type: ShotMoveType;
  amount: number;
  duration_f: number;
  motivation: 'none' | 'reveal' | 'action' | 'follow' | 'beat' | 'reaction';
}[] = [
  { type: 'static', amount: 0, duration_f: 48, motivation: 'none' },
  { type: 'pan', amount: 14, duration_f: 72, motivation: 'reveal' },
  { type: 'tilt', amount: 10, duration_f: 72, motivation: 'reveal' },
  { type: 'dolly_in', amount: 0.45, duration_f: 72, motivation: 'beat' },
  { type: 'dolly_out', amount: 0.50, duration_f: 72, motivation: 'reveal' },
  { type: 'truck', amount: 0.55, duration_f: 72, motivation: 'follow' },
  { type: 'pedestal', amount: 0.35, duration_f: 72, motivation: 'reveal' },
  { type: 'push_in', amount: 0.32, duration_f: 72, motivation: 'reaction' },
  { type: 'pull_out', amount: 0.45, duration_f: 72, motivation: 'reveal' },
  { type: 'reveal_pullback', amount: 0.95, duration_f: 72, motivation: 'reveal' },
  { type: 'orbit', amount: 22, duration_f: 72, motivation: 'beat' },
  { type: 'follow', amount: 0.55, duration_f: 72, motivation: 'follow' },
  { type: 'crane', amount: 0.65, duration_f: 72, motivation: 'reveal' },
  { type: 'whip_pan', amount: 65, duration_f: 8, motivation: 'action' },
  { type: 'rack_to_subject', amount: 0.65, duration_f: 72, motivation: 'reaction' },
];

describe('K6 Camera Moves (All 15 Types & K-G8 Smoothness)', () => {
  const baseC = new THREE.Vector3(0.4, 1.45, 2.6);
  const baseT = new THREE.Vector3(0.0, 1.35, -0.3);
  const secondaryT = new THREE.Vector3(0.8, 1.35, -0.2);

  for (const m of ALL_15_MOVES) {
    it(`generates smooth, zero-overshoot, bounded-jerk track for "${m.type}"`, () => {
      const spec = ShotSpecSchema.parse({
        shot_id: `move_test_${m.type}`,
        scene: 'old_study',
        time: 'dusk',
        duration_f: m.duration_f,
        subjects: [{ id: 'lead', mark: 'center' }],
        focus: { type: 'subject', primary: 'lead' },
        scale: 'MS',
        move: {
          type: m.type,
          amount: m.amount,
          ease: 'inOutCubic',
          motivation: m.motivation,
          settleFrames: m.type === 'whip_pan' ? 0 : 6,
        },
      });

      const track = generateCameraMoveTrack({
        spec,
        baseC,
        baseT,
        baseFov: 36,
        secondaryTarget: secondaryT,
      });

      expect(track.length).toBe(m.duration_f);
      const res = validateCameraMoveTrack(spec, track);
      expect(res.pass, `${m.type} errors: ${res.errors.join('; ')}`).toBe(true);
      expect(res.hasOvershoot).toBe(false);
      expect(res.rollValid).toBe(true);

      // Verify 6-frame start & end settle hold for non-whip/non-static moves
      if (m.type !== 'static' && m.type !== 'whip_pan') {
        expect(track[0]!.C).toEqual(track[6]!.C);
        expect(track[track.length - 1]!.C).toEqual(track[track.length - 7]!.C);
      }
    });
  }

  it('rejects unmotivated non-static moves and excessive pan speeds', () => {
    const badSpec = ShotSpecSchema.parse({
      shot_id: 'bad_pan',
      scene: 'old_study',
      duration_f: 24,
      subjects: [{ id: 'lead', mark: 'center' }],
      focus: { type: 'subject', primary: 'lead' },
      scale: 'MS',
      move: { type: 'pan', amount: 45, ease: 'linear', motivation: 'none', settleFrames: 0 },
    });
    const track = generateCameraMoveTrack({ spec: badSpec, baseC, baseT, baseFov: 36 });
    const res = validateCameraMoveTrack(badSpec, track);
    expect(res.pass).toBe(false);
    expect(res.motivationValid).toBe(false);
    expect(res.maxAngularSpeedDegPerS).toBeGreaterThan(20);
  });
});
