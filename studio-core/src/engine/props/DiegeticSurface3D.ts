import * as THREE from 'three';

/**
 * UNIVERSAL DIEGETIC 3D SURFACE & STATEFUL SUB-PART CONTROLLER
 *
 * Powers crisp, frame-deterministic 3D storytelling surfaces & mechanical sub-part states:
 * 1. Dynamic Canvas2D textures (`SRGBColorSpace`) rendered directly onto 3D objects:
 *    - Mechanical split-flap counter boards (`prop_flip_counter`, e.g. "DAYS SINCE LAST CRASH: 0 -> 30")
 *    - Live 3D smartphone notification displays (`prop_phone_display`, sequential messages)
 *    - Custom diegetic street signs / crate stencils / billboards (`prop_diegetic_sign`, `label="..."`)
 * 2. Stateful Sub-Part Animations driven by script `@object ... state=<name>`:
 *    - Vehicle sub-parts: `spike_install`, `spike_on`, `airbag_inflate`, `seatbelt_latch`, `buckled`, `wheel_swap`
 *    - Traffic light (`prop_traffic_light`): `green`, `yellow`, `red`, `traffic_cycle`
 *    - Split-flap counter (`prop_flip_counter`): `flip_counter` (`state_from` -> `state_to`)
 *    - Window blinds (`prop_window_blinds`): `blinds_open`, `blinds_close`
 *    - Phone notifications (`prop_phone_display`): `phone_notify`
 */

export interface StatefulPropEvalOptions {
  readonly state?: string;
  readonly stateFrom?: number;
  readonly stateTo?: number;
  readonly label?: string;
  readonly screenLines?: readonly string[];
  /** Normalized progress inside current shot [0, 1] */
  readonly progress01: number;
  /** Optional steering wheel turn angle in radians when vehicle is steering */
  readonly steerAngleRad?: number;
}

export interface StatefulPropEvalResult {
  readonly displayedCount: number | null;
  readonly activeSignalLight: 'red' | 'yellow' | 'green' | null;
  readonly blindsOpen01: number | null;
  readonly airbagScale: number;
  readonly spikeVisible: boolean;
  readonly seatbeltVisible: boolean;
  readonly wheelOffsetX: number;
  readonly visibleScreenLines: number;
  readonly growthScale: number;
  readonly chopFallAngleRad: number;
  readonly crashDamaged: boolean;
  readonly radarSpeed: number | null;
  readonly wipersActive: boolean;
  readonly doorOpenAngleRad: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  if (e1 <= e0) return x >= e1 ? 1 : 0;
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

function createOrReuseCanvasTexture(
  mesh: THREE.Mesh,
  cacheKey: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  if (mesh.userData.diegeticCacheKey === cacheKey) return;
  mesh.userData.diegeticCacheKey = cacheKey;
  if (typeof document === 'undefined') return;
  try {
    let canvas = mesh.userData.diegeticCanvas as HTMLCanvasElement | undefined;
    let tex = mesh.userData.diegeticTexture as THREE.CanvasTexture | undefined;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      mesh.userData.diegeticCanvas = canvas;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    draw(ctx, canvas.width, canvas.height);
    if (!tex) {
      tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      mesh.userData.diegeticTexture = tex;
    }
    tex.needsUpdate = true;
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial) {
      if (mat.map !== tex) {
        mat.map = tex;
        mat.needsUpdate = true;
      }
    }
  } catch {
    // Headless / non-canvas environment safe no-op
  }
}

export function drawFlipCounterCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  headerText: string,
  countValue: number
): void {
  // Marquee header (emerald green)
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, w, h * 0.30);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `bold ${Math.round(h * 0.13)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headerText.toUpperCase().slice(0, 26), w * 0.5, h * 0.155);

  // Split-flap charcoal housing
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, h * 0.30, w, h * 0.70);

  const digitStr = String(Math.max(0, Math.round(countValue))).padStart(2, '0');
  const cardW = w * 0.38;
  const cardH = h * 0.56;
  const cardY = h * 0.36;
  const xs = [w * 0.09, w * 0.53];
  for (let i = 0; i < 2; i++) {
    const cx = xs[i]!;
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(cx, cardY, cardW, cardH);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx, cardY, cardW, cardH);

    // Bold split-flap numeral
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(cardH * 0.80)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(digitStr[i] ?? '0', cx + cardW * 0.5, cardY + cardH * 0.54);

    // Center mechanical split hinge seam
    ctx.fillStyle = '#090d16';
    ctx.fillRect(cx, cardY + cardH * 0.485, cardW, 5);
  }
}

export function drawPhoneScreenCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lines: readonly string[],
  visibleCount: number
): void {
  // Vibrant modern lock-screen gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#4f46e5');
  grad.addColorStop(0.55, '#a855f7');
  grad.addColorStop(1, '#f472b6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Clock & date header
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `bold ${Math.round(h * 0.045)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('LIVE ALERT', w * 0.5, h * 0.12);
  ctx.font = `800 ${Math.round(h * 0.14)}px sans-serif`;
  ctx.fillText('5:47', w * 0.5, h * 0.25);

  // Sequential popping notification cards
  const shown = lines.slice(0, Math.max(1, visibleCount));
  let curY = h * 0.34;
  const cardH = h * 0.145;
  for (let i = 0; i < shown.length && i < 4; i++) {
    const raw = shown[i]!;
    const colon = raw.indexOf(':');
    const sender = colon > 0 ? raw.slice(0, colon).trim() : 'Tin nhắn';
    const body = colon > 0 ? raw.slice(colon + 1).trim() : raw;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(w * 0.08, curY, w * 0.84, cardH);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(w * 0.11, curY + cardH * 0.24, cardH * 0.44, cardH * 0.44);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = `bold ${Math.round(cardH * 0.28)}px sans-serif`;
    ctx.fillText(sender.slice(0, 16), w * 0.27, curY + cardH * 0.38);
    ctx.fillStyle = '#334155';
    ctx.font = `${Math.round(cardH * 0.26)}px sans-serif`;
    ctx.fillText(body.slice(0, 22), w * 0.27, curY + cardH * 0.74);

    curY += cardH + h * 0.03;
  }
}

export function drawDiegeticSignCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  labelText: string
): void {
  const upper = labelText.toUpperCase();
  const isStop = upper.includes('STOP') || upper.includes('DỪNG') || upper.includes('CẤM');
  const isCaution = upper.includes('WARN') || upper.includes('CHÚ Ý') || upper.includes('SPIKE');

  ctx.fillStyle = isStop ? '#dc2626' : isCaution ? '#facc15' : '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = isStop ? '#ffffff' : '#0f172a';
  ctx.lineWidth = Math.max(8, Math.round(w * 0.04));
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = isStop ? '#ffffff' : '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const words = labelText.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    if ((cur + ' ' + word).trim().length > 11 && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = (cur + ' ' + word).trim();
    }
  }
  if (cur) lines.push(cur);

  const fontSize = Math.round(
    lines.length <= 1 ? h * 0.30 : lines.length === 2 ? h * 0.22 : h * 0.16
  );
  ctx.font = `900 ${fontSize}px sans-serif`;
  const lineGap = fontSize * 1.15;
  const startY = h * 0.5 - ((lines.length - 1) * lineGap) * 0.5;
  for (let i = 0; i < lines.length && i < 4; i++) {
    ctx.fillText(lines[i]!, w * 0.5, startY + i * lineGap);
  }
}

export function drawMarqueeArrowCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  labelText: string,
  flashPhase: number
): void {
  const pulse = flashPhase % 2 === 0;
  ctx.fillStyle = pulse ? '#dc2626' : '#b91c1c';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = pulse ? '#fef08a' : '#facc15';
  ctx.lineWidth = Math.max(8, Math.round(h * 0.06));
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Bold illuminated text + directional arrow chevrons
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.34)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((labelText || 'LOOK HERE ->').toUpperCase().slice(0, 18), w * 0.5, h * 0.52);
}

export function drawSpeedRadarCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  speedValue: number,
  headerLabel: string
): void {
  // Top reflective white Speed Limit header
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, h * 0.34);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h * 0.34 - 8);
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${Math.round(h * 0.11)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((headerLabel || 'YOUR SPEED').toUpperCase().slice(0, 16), w * 0.5, h * 0.17);

  // Dark LED matrix screen below
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, h * 0.34, w, h * 0.66);
  const isOver = speedValue >= 70;
  ctx.fillStyle = isOver ? '#ef4444' : '#facc15';
  ctx.font = `900 ${Math.round(h * 0.44)}px monospace`;
  ctx.fillText(String(Math.max(0, Math.round(speedValue))).padStart(2, '0'), w * 0.5, h * 0.67);
}

/**
 * Applies deterministic stateful sub-part animation & diegetic Canvas2D updates
 * to any built 3D asset (vehicles, flip counters, phone displays, traffic lights,
 * window blinds, custom signs). 100% scrub-safe and Node/headless safe.
 */
export function applyStatefulSubPartAnimation(
  root: THREE.Object3D,
  opts: StatefulPropEvalOptions
): StatefulPropEvalResult {
  const u = clamp01(opts.progress01);
  const st = (opts.state ?? '').toLowerCase();

  let displayedCount: number | null = null;
  let activeSignalLight: 'red' | 'yellow' | 'green' | null = null;
  let blindsOpen01: number | null = null;
  let airbagScale = 0;
  let spikeVisible = false;
  let seatbeltVisible = false;
  let wheelOffsetX = 0;
  let visibleScreenLines = 0;
  let growthScale = 1;
  let chopFallAngleRad = 0;
  let crashDamaged = false;
  let radarSpeed: number | null = null;
  let wipersActive = false;
  let doorOpenAngleRad = 0;

  // 1. Vehicle Mechanical Sub-Parts (steering wheel, spike, airbag, seatbelt, removable wheel)
  const steering = root.getObjectByName('part_steering_wheel');
  if (steering && opts.steerAngleRad !== undefined) {
    steering.rotation.z = opts.steerAngleRad;
  }

  const spike = root.getObjectByName('part_steering_spike');
  if (spike) {
    if (st === 'spike_install') {
      spike.visible = u > 0.08;
      spikeVisible = spike.visible;
      const t = smoothstep(0.08, 0.85, u);
      spike.scale.setScalar(0.35 + 0.65 * t);
      spike.position.z = -0.035 - (1 - t) * 0.09;
      spike.rotation.z = t * Math.PI * 6; // spinning tightening bolt!
    } else if (st === 'spike_on' || st === 'armed') {
      spike.visible = true;
      spikeVisible = true;
      spike.scale.setScalar(1);
      spike.position.z = -0.035;
      spike.rotation.z = 0;
    } else {
      spike.visible = false;
    }
  }

  const airbag = root.getObjectByName('part_airbag');
  if (airbag) {
    if (st === 'airbag_inflate') {
      const pop = smoothstep(0.08, 0.26, u);
      const settle = 1 - smoothstep(0.75, 1.0, u) * 0.28;
      airbagScale = pop * settle;
      airbag.visible = airbagScale > 0.02;
      airbag.scale.set(
        Math.max(0.01, airbagScale * 1.15),
        Math.max(0.01, airbagScale * 1.05),
        Math.max(0.01, airbagScale * 0.95)
      );
    } else {
      airbag.visible = false;
      airbag.scale.set(0.01, 0.01, 0.01);
    }
  }

  const seatbelt = root.getObjectByName('part_seatbelt');
  if (seatbelt) {
    if (st === 'seatbelt_latch') {
      const t = smoothstep(0.15, 0.72, u);
      seatbelt.visible = t > 0.04;
      seatbeltVisible = seatbelt.visible;
      seatbelt.scale.set(1, Math.max(0.05, t), 1);
    } else if (st === 'buckled') {
      seatbelt.visible = true;
      seatbeltVisible = true;
      seatbelt.scale.set(1, 1, 1);
    } else {
      seatbelt.visible = false;
    }
  }

  const wheelFl = root.getObjectByName('part_wheel_fl');
  if (wheelFl) {
    const baseX = typeof wheelFl.userData.basePosX === 'number' ? wheelFl.userData.basePosX : -0.45;
    if (st === 'wheel_swap') {
      // Pull wheel off hub to expose brake rotor & red caliper, then slide back on!
      const outEnv = Math.sin(smoothstep(0.05, 0.92, u) * Math.PI);
      wheelOffsetX = -outEnv * 0.34;
      wheelFl.position.x = baseX + wheelOffsetX;
      wheelFl.rotation.x += outEnv * 0.8;
    } else {
      wheelFl.position.x = baseX;
    }
  }

  // 2. Traffic Light (`prop_traffic_light`)
  const lightR = root.getObjectByName('part_light_red') as THREE.Mesh | undefined;
  const lightY = root.getObjectByName('part_light_yellow') as THREE.Mesh | undefined;
  const lightG = root.getObjectByName('part_light_green') as THREE.Mesh | undefined;
  if (lightR && lightY && lightG) {
    let phase: 'red' | 'yellow' | 'green' = 'green';
    if (st === 'red') phase = 'red';
    else if (st === 'yellow') phase = 'yellow';
    else if (st === 'green') phase = 'green';
    else if (st === 'traffic_cycle' || !st) {
      phase = u < 0.38 ? 'green' : u < 0.72 ? 'yellow' : 'red';
    }
    activeSignalLight = phase;
    const setBulb = (m: THREE.Mesh, on: boolean) => {
      const mat = m.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.emissiveIntensity = on ? 1.45 : 0.08;
      }
    };
    setBulb(lightR, phase === 'red');
    setBulb(lightY, phase === 'yellow');
    setBulb(lightG, phase === 'green');
  }

  // 3. Split-Flap Counter Board (`prop_flip_counter`)
  const counterFace = root.getObjectByName('part_counter_face') as THREE.Mesh | undefined;
  const flapHinge = root.getObjectByName('part_flap_hinge');
  if (counterFace) {
    const fromVal = opts.stateFrom ?? 0;
    const toVal = opts.stateTo ?? (st === 'flip_counter' ? 30 : fromVal);
    const eased = smoothstep(0.08, 0.92, u);
    const exactFloat = fromVal + (toVal - fromVal) * eased;
    const curInt = Math.round(exactFloat);
    displayedCount = curInt;
    const header = opts.label || 'DAYS SINCE LAST CRASH';
    createOrReuseCanvasTexture(
      counterFace,
      `counter:${header}:${curInt}`,
      512,
      384,
      (ctx, w, h) => drawFlipCounterCanvas(ctx, w, h, header, curInt)
    );
    if (flapHinge && Math.abs(toVal - fromVal) > 0.01) {
      const frac = exactFloat - Math.floor(exactFloat);
      flapHinge.rotation.x = -Math.sin(frac * Math.PI) * 1.15;
    }
  }

  // 4. Live 3D Smartphone Display (`prop_phone_display`)
  const phoneScreen = root.getObjectByName('part_phone_screen') as THREE.Mesh | undefined;
  if (phoneScreen) {
    const lines =
      opts.screenLines && opts.screenLines.length > 0
        ? opts.screenLines
        : opts.label
          ? [opts.label]
          : ['Kev: blink twice if ok', 'Kev: BRO', 'Kev: bro??'];
    const count =
      st === 'phone_notify' || lines.length > 1
        ? Math.max(1, Math.min(lines.length, Math.floor(u * lines.length + 0.65)))
        : lines.length;
    visibleScreenLines = count;
    createOrReuseCanvasTexture(
      phoneScreen,
      `phone:${lines.join('|')}:${count}`,
      256,
      512,
      (ctx, w, h) => drawPhoneScreenCanvas(ctx, w, h, lines, count)
    );
  }

  // 5. Venetian Window Blinds (`prop_window_blinds`)
  const blindCord = root.getObjectByName('part_blind_cord');
  let foundBlinds = false;
  const targetOpen =
    st === 'blinds_open'
      ? smoothstep(0.10, 0.85, u)
      : st === 'blinds_close'
        ? 1 - smoothstep(0.10, 0.85, u)
        : 0.45;
  for (let i = 0; i < 9; i++) {
    const slat = root.getObjectByName(`part_blind_slat_${i}`);
    if (!slat) continue;
    foundBlinds = true;
    // Rotate slats open horizontally (0 rad = open gap, 1.32 rad = tilted closed)
    slat.rotation.x = (1 - targetOpen) * 1.32;
    const baseY = typeof slat.userData.basePosY === 'number' ? slat.userData.basePosY : slat.position.y;
    // Lift lower slats upward slightly as blinds open
    slat.position.y = baseY + targetOpen * 0.24 * (1 - i / 8);
  }
  if (foundBlinds) {
    blindsOpen01 = targetOpen;
    if (blindCord) {
      const cordBaseY =
        typeof blindCord.userData.basePosY === 'number' ? blindCord.userData.basePosY : blindCord.position.y;
      blindCord.position.y = cordBaseY - targetOpen * 0.16;
    }
  }

  // 6. Custom Diegetic Sign (`prop_diegetic_sign` / tow truck roof sign)
  const signFace = root.getObjectByName('part_sign_face') as THREE.Mesh | undefined;
  if (signFace) {
    const text = opts.label || 'STOP';
    createOrReuseCanvasTexture(
      signFace,
      `sign:${text}`,
      256,
      256,
      (ctx, w, h) => drawDiegeticSignCanvas(ctx, w, h, text)
    );
  }

  // 7. Universal Growth & Chop/Fall Lifecycle (`plant_tree` or any prop with `part_upper_trunk`)
  const upperTrunk = root.getObjectByName('part_upper_trunk');
  if (st === 'grow') {
    const t = smoothstep(0.04, 0.88, u);
    const bounce = Math.sin(t * Math.PI) * 0.08;
    growthScale = Math.max(0.12, 0.14 + 0.86 * t + bounce);
    if (upperTrunk) {
      upperTrunk.scale.set(growthScale, growthScale, growthScale);
      upperTrunk.rotation.z = 0;
    } else {
      root.scale.setScalar(growthScale);
    }
  } else if (st === 'chop_fall') {
    // Timber fall: brief notch shudder [0..0.24], accelerating fall [0.24..0.82], ground bounce [0.82..1.0]
    if (u < 0.24) {
      chopFallAngleRad = Math.sin(u * Math.PI * 16) * 0.05;
    } else if (u < 0.82) {
      const f = clamp01((u - 0.24) / 0.58);
      chopFallAngleRad = f * f * (Math.PI * 0.48);
    } else {
      const b = clamp01((u - 0.82) / 0.18);
      chopFallAngleRad = Math.PI * 0.48 - Math.sin(b * Math.PI) * 0.09 * (1 - b);
    }
    if (upperTrunk) {
      upperTrunk.scale.set(1, 1, 1);
      upperTrunk.rotation.z = -chopFallAngleRad;
    }
  } else if (upperTrunk) {
    upperTrunk.scale.set(1, 1, 1);
    upperTrunk.rotation.z = 0;
  }

  // 8. Universal Vehicle Crash Deformation, Flip, Wipers, Driver Door & Police Siren
  const hood = root.getObjectByName('part_hood');
  const crackGlass = root.getObjectByName('part_crack_glass');
  const isCrash = st === 'crash_damage' || st === 'flip_crash';
  if (isCrash) {
    crashDamaged = true;
    const dmg = smoothstep(0.0, 0.35, u);
    if (hood) {
      hood.scale.set(1 + dmg * 0.04, 1 + dmg * 0.14, 1 - dmg * 0.28);
      hood.rotation.x = -dmg * 0.24;
    }
    if (crackGlass) {
      crackGlass.visible = dmg > 0.12;
    }
    if (st === 'flip_crash') {
      const flipT = smoothstep(0.05, 0.65, u);
      root.rotation.z = flipT * Math.PI;
      root.position.y = Math.sin(flipT * Math.PI) * 0.55 + flipT * 0.86;
    }
  } else {
    if (hood) {
      hood.scale.set(1, 1, 1);
      hood.rotation.x = 0;
    }
    if (crackGlass) {
      crackGlass.visible = false;
    }
  }

  const wiperL = root.getObjectByName('part_wiper_l');
  const wiperR = root.getObjectByName('part_wiper_r');
  if (wiperL || wiperR) {
    wipersActive = st === 'wipers_on';
    const sweep = wipersActive ? Math.sin(u * Math.PI * 10) * 0.62 : 0;
    if (wiperL) wiperL.rotation.z = -0.35 + sweep;
    if (wiperR) wiperR.rotation.z = -0.35 + sweep;
  }

  const driverDoor = root.getObjectByName('part_driver_door');
  if (driverDoor) {
    if (st === 'door_open') {
      doorOpenAngleRad = smoothstep(0.10, 0.72, u) * 1.05;
      // Front-hinged left door extends toward -Z; positive Y rotation maps -Z to -X (clean outward swing!)
      driverDoor.rotation.y = doorOpenAngleRad;
    } else {
      driverDoor.rotation.y = 0;
    }
  }

  const sirenR = root.getObjectByName('part_siren_red') as THREE.Mesh | undefined;
  const sirenB = root.getObjectByName('part_siren_blue') as THREE.Mesh | undefined;
  if (sirenR && sirenB) {
    const phase = Math.floor(u * 14) % 2 === 0;
    const matR = sirenR.material;
    const matB = sirenB.material;
    if (matR instanceof THREE.MeshStandardMaterial) {
      matR.emissiveIntensity = phase ? 1.8 : 0.15;
    }
    if (matB instanceof THREE.MeshStandardMaterial) {
      matB.emissiveIntensity = phase ? 0.15 : 1.8;
    }
  }

  // 9. Flashing Marquee Arrow (`prop_marquee_arrow`)
  const marqueeFace = root.getObjectByName('part_marquee_face') as THREE.Mesh | undefined;
  if (marqueeFace) {
    const flashStep = Math.floor(u * 12);
    const label = opts.label || 'LOOK HERE ->';
    createOrReuseCanvasTexture(
      marqueeFace,
      `marquee:${label}:${flashStep % 2}`,
      512,
      256,
      (ctx, w, h) => drawMarqueeArrowCanvas(ctx, w, h, label, flashStep)
    );
    for (let i = 0; i < 14; i++) {
      const bulb = root.getObjectByName(`part_bulb_${i}`) as THREE.Mesh | undefined;
      if (!bulb) continue;
      const mat = bulb.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const lit = st === 'marquee_flash' || !st ? (i + flashStep) % 2 === 0 : true;
        mat.emissiveIntensity = lit ? 1.85 : 0.12;
      }
    }
  }

  // 10. Roadside LED Speed Radar (`prop_speed_radar`)
  const radarFace = root.getObjectByName('part_radar_face') as THREE.Mesh | undefined;
  if (radarFace) {
    const fromSpd = opts.stateFrom ?? 45;
    const toSpd = opts.stateTo ?? (st === 'speed_radar' ? 88 : fromSpd);
    const eased = smoothstep(0.08, 0.90, u);
    const curSpd = Math.round(fromSpd + (toSpd - fromSpd) * eased);
    radarSpeed = curSpd;
    const header = opts.label || 'YOUR SPEED';
    createOrReuseCanvasTexture(
      radarFace,
      `radar:${header}:${curSpd}`,
      256,
      320,
      (ctx, w, h) => drawSpeedRadarCanvas(ctx, w, h, curSpd, header)
    );
  }

  return {
    displayedCount,
    activeSignalLight,
    blindsOpen01,
    airbagScale,
    spikeVisible,
    seatbeltVisible,
    wheelOffsetX,
    visibleScreenLines,
    growthScale,
    chopFallAngleRad,
    crashDamaged,
    radarSpeed,
    wipersActive,
    doorOpenAngleRad,
  };
}
