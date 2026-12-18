import * as THREE from 'three';
import { STYLE } from '../../tokens/style';
import { seededRandom } from '../random';

export interface ScreenPxOutlineOptions {
  baseColorHex: string;
  pxAt1920?: number;
  isHeroProp?: boolean;
  lineBoil?: boolean;
  lightDir?: THREE.Vector3;
}

/**
 * Computes darkened outline ink from a surface's base color (Section 2A.1 & 2A.2):
 * hero props use heroColor (#14100e), character/other parts darken base color by colorValMul (0.4).
 */
export function computeOutlineInkColor(baseColorHex: string, isHeroProp = false): THREE.Color {
  if (isHeroProp) {
    return new THREE.Color(STYLE.outline.heroColor);
  }
  const c = new THREE.Color(baseColorHex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), Math.max(0.06, hsl.l * STYLE.outline.colorValMul));
  return c;
}

/**
 * Screen-space pixel-consistent Inverted-Hull outline ShaderMaterial (Section 2A.3):
 * - Extrudes normals proportionally to camera distance & FOV so line width stays constant in screen pixels.
 * - Varies weight along light direction (weightRange [0.6, 1.0], thicker on shadowed side).
 * - Compensates inversely for squash & stretch via uInvScale.
 * - Supports deterministic 2-frame "line boil" wobble (±0.4px) seeded by characterId + floor(frame/2).
 */
export function createScreenPxOutlineMaterial(
  options: ScreenPxOutlineOptions
): THREE.ShaderMaterial {
  const ink = computeOutlineInkColor(options.baseColorHex, options.isHeroProp);
  const px = options.pxAt1920 ?? STYLE.outline.charPxAt1920;
  const lightDir = options.lightDir?.clone().normalize() ?? new THREE.Vector3(0.5, 0.8, 0.5).normalize();

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: ink },
      uOutlinePx: { value: px },
      uViewportHeight: { value: 1080.0 },
      uTanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(40 * 0.5)) },
      uWeightMin: { value: STYLE.outline.weightRange[0] },
      uWeightMax: { value: STYLE.outline.weightRange[1] },
      uLightDir: { value: lightDir },
      uInvScale: { value: new THREE.Vector3(1, 1, 1) },
      uBoilAmpPx: { value: options.lineBoil ? STYLE.lineBoil.px : 0.0 },
      uBoilPhase: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uOutlinePx;
      uniform float uViewportHeight;
      uniform float uTanHalfFov;
      uniform float uWeightMin;
      uniform float uWeightMax;
      uniform vec3 uLightDir;
      uniform vec3 uInvScale;
      uniform float uBoilAmpPx;
      uniform float uBoilPhase;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vec3 worldNormal = normalize(mat3(modelMatrix) * normal);

        // Thicker line on shadow side, thinner on lit side
        float ndl = clamp(dot(worldNormal, normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
        float weightMul = mix(uWeightMax, uWeightMin, ndl);

        // Deterministic subtle line boil
        float boilWave = sin(dot(position, vec3(19.7, 31.3, 13.1)) + uBoilPhase * 6.28318);
        float pxWidth = max(0.5, uOutlinePx * weightMul + boilWave * uBoilAmpPx);

        // Exact world-space thickness matching target screen pixels at current distance
        float dist = max(0.35, distance(cameraPosition, worldPos.xyz));
        float worldPerPixel = (2.0 * dist * uTanHalfFov) / max(360.0, uViewportHeight);
        float thickness = clamp(pxWidth * worldPerPixel * 0.52, 0.004, 0.065);

        vec3 compensatedNormal = normalize(normal * uInvScale);
        vec3 extruded = position + compensatedNormal * thickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });

  mat.userData.toonCertified = true;
  mat.userData.isScreenPxOutline = true;
  return mat;
}

/**
 * Updates line boil phase & viewport projection parameters deterministically per frame.
 */
export function updateOutlineUniforms(
  mat: THREE.ShaderMaterial,
  params: {
    characterId: string;
    frame: number;
    viewportHeight: number;
    fovDeg: number;
    lineBoilEnabled: boolean;
    squashScale?: THREE.Vector3;
  }
): void {
  if (!mat.uniforms.uViewportHeight) return;
  mat.uniforms.uViewportHeight.value = Math.max(360, params.viewportHeight);
  mat.uniforms.uTanHalfFov.value = Math.tan(THREE.MathUtils.degToRad(params.fovDeg * 0.5));
  mat.uniforms.uBoilAmpPx.value = params.lineBoilEnabled ? STYLE.lineBoil.px : 0.0;

  const boilBucket = Math.floor(params.frame / STYLE.lineBoil.everyFrames);
  mat.uniforms.uBoilPhase.value = seededRandom(`boil:${params.characterId}:${boilBucket}`)();

  if (params.squashScale && mat.uniforms.uInvScale) {
    mat.uniforms.uInvScale.value.set(
      1 / Math.max(0.5, params.squashScale.x),
      1 / Math.max(0.5, params.squashScale.y),
      1 / Math.max(0.5, params.squashScale.z)
    );
  }
}
