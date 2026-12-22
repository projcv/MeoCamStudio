import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { resolveActorSampleFrame } from '../src/engine/style/quantize';
import { evaluateActionPose } from '../src/engine/actions';
import { CinematicCameraController } from '../src/engine/CinematicCameraController';
import {
  computeRecommendedBitrate,
  packJpegFramesBatch,
  unpackJpegFramesBatch,
} from '../../src/studio/mp4Exporter';

describe('True 60fps Export Engine & Batch Streaming Pipeline', () => {
  it('preserves continuous 60Hz sub-frame interpolation (0.5 steps) for actors instead of duplicating 30fps integer frames', () => {
    // Stepped-twos enabled still quantizes cleanly for stylized 15fps look
    expect(resolveActorSampleFrame(10.5, { enabled: true })).toBe(10);
    // High-FPS smooth mode preserves exact fractional sub-frames!
    expect(resolveActorSampleFrame(10.5, { enabled: false })).toBe(10.5);
    expect(resolveActorSampleFrame(11.0, { enabled: false })).toBe(11.0);

    const common = {
      fps: 30,
      mood: 'happy' as const,
      characterId: 'host_meocam',
      isTalking: true,
      hasProp: false,
    };
    const p10 = evaluateActionPose('walk', 10.0, common);
    const p105 = evaluateActionPose('walk', 10.5, common);
    const p11 = evaluateActionPose('walk', 11.0, common);

    // Sub-frame 10.5 MUST produce a distinct intermediate hip swing strictly between frame 10 and 11
    expect(p105.leftHipRotX).not.toBe(p10.leftHipRotX);
    expect(p105.leftHipRotX).not.toBe(p11.leftHipRotX);
    const minHip = Math.min(p10.leftHipRotX, p11.leftHipRotX);
    const maxHip = Math.max(p10.leftHipRotX, p11.leftHipRotX);
    expect(p105.leftHipRotX).toBeGreaterThanOrEqual(minHip - 1e-4);
    expect(p105.leftHipRotX).toBeLessThanOrEqual(maxHip + 1e-4);
  });

  it('evaluates CinematicCameraController smoothly at true 60Hz (0.5-frame increments on a 30fps plan)', () => {
    const ctrl = new CinematicCameraController();
    const cam = new THREE.PerspectiveCamera(42, 9 / 16, 0.1, 100);
    const positions: THREE.Vector3[] = [];

    // Simulate a full 3.0-second dolly shot at 60fps (180 output frames -> 0.0, 0.5, 1.0, ..., 89.5 source frames)
    for (let outIdx = 0; outIdx < 180; outIdx++) {
      const srcFrame = (outIdx / 60) * 30;
      ctrl.evaluateAndApply(cam, {
        shotId: 'S_60FPS',
        env: 'rice_field_farm',
        aspect: '9x16',
        intent: 'establishing_wide',
        speaker: 'host_meocam',
        partner: null,
        shotLocalFrame: srcFrame,
        shotTotalFrames: 90,
        globalFrame: srcFrame,
        fps: 30,
        subjectFeetWorld: [0, 0, 0],
        headTopWorldY: 1.75,
        headRadiusM: 0.2,
        subjectYawRad: 0,
        secondarySubjectWorld: null,
        targetWorldOverride: null,
        targetIsProp: false,
        actorCount: 1,
        roomBounds: null,
        clampCamVolume: null,
        cameraParams: { dolly: 'in' },
      });
      expect(Number.isFinite(cam.position.x)).toBe(true);
      expect(Number.isFinite(cam.position.z)).toBe(true);
      positions.push(cam.position.clone());
    }

    // Verify true 60Hz camera movement (distinct positions on >80% of 1/60s steps, silky low velocity per step)
    let distinctPairs = 0;
    let maxStep = 0;
    for (let i = 1; i < positions.length; i++) {
      const d = positions[i]!.distanceTo(positions[i - 1]!);
      if (d > 1e-5) distinctPairs += 1;
      maxStep = Math.max(maxStep, d);
    }
    expect(distinctPairs).toBeGreaterThan(145);
    expect(maxStep).toBeLessThan(0.12);
  });

  it('scales recommended bitrate for 60fps and packs/unpacks binary JPEG frame batches losslessly', () => {
    expect(computeRecommendedBitrate('hd', 60)).toBe(12_000_000);
    expect(computeRecommendedBitrate('hd', 30)).toBe(8_000_000);
    expect(computeRecommendedBitrate('hd', 24)).toBe(6_500_000);
    expect(computeRecommendedBitrate('preview', 60)).toBe(4_000_000);
    expect(computeRecommendedBitrate('preview', 30)).toBe(2_500_000);

    // Drift-free 60fps timestamp math across 60 seconds (3600 frames)
    const tsAt60SecUs = Math.round((3600 * 1_000_000) / 60);
    expect(tsAt60SecUs).toBe(60_000_000);

    // Binary batch pack/unpack roundtrip for 8 variable-sized frames
    const mockFrames = Array.from({ length: 8 }, (_, idx) => {
      const buf = new Uint8Array(64 + idx * 17);
      buf[0] = 0xff;
      buf[1] = 0xd8;
      for (let j = 2; j < buf.length; j++) buf[j] = (idx * 31 + j) & 0xff;
      return buf;
    });
    const packed = packJpegFramesBatch(mockFrames);
    const unpacked = unpackJpegFramesBatch(packed);
    expect(unpacked).toHaveLength(8);
    for (let i = 0; i < mockFrames.length; i++) {
      expect(Array.from(unpacked[i]!)).toEqual(Array.from(mockFrames[i]!));
    }
  });
});
