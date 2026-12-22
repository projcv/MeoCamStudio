// @ts-nocheck
import * as THREE from 'three';
import {
  Matrix4,
  Vector3,
  Object3D,
  MeshBasicMaterial,
  Color,
  Group,
  QuadraticBezierCurve3,
  Mesh,
  TubeGeometry,
  CircleGeometry,
  RingGeometry,
  PlaneGeometry,
  BufferAttribute,
  MathUtils,
  CatmullRomCurve3,
  Shape,
  ShapeGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACE_TOKENS } from '../../tokens/face';
import { EXPRESSIONS_REGISTRY } from '../registry/expressions';
import { VISEMES_REGISTRY } from '../registry/visemes';
import { evaluateG12EyeContrast } from '../registry/palettes';

/**
* BUILDER 6.3–6.6 — SURFACE-MAPPED FACE RIG
* Places 9 eyeStyles, 7 brows, 8 expressions, 9 visemes, and optional cat whiskers
* directly on the deformed head surface via `projectSurface` (zero floating/clipping).
* Preserves 2D-on-3D face slide (>35° yaw) and Gate G12 contrast across all 6 skin tones.
*/
var _localLookMat = new Matrix4();
var _localOrigin = new Vector3(0, 0, 0);
var _localUpY = new Vector3(0, 1, 0);
var _localUpZ = new Vector3(0, 0, 1);
/**
* Pure local-space surface-normal orientation (aligns local +Z strictly with `normal`).
* NEVER uses Object3D.lookAt(), which interprets targets in WORLD space and rotates
* eyes/brows/mouth sideways into the skull whenever headPivot or character root moves/rotates.
*/
function orientToNormal(obj, normal) {
	const up = Math.abs(normal.y) > .98 ? _localUpZ : _localUpY;
	_localLookMat.lookAt(normal, _localOrigin, up);
	obj.quaternion.setFromRotationMatrix(_localLookMat);
}
function makeFlatMat(color, side = 0) {
	return new MeshBasicMaterial({
		color: new Color(color),
		side,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -2
	});
}
export function buildFace(resolved, builtHead) {
	const group = new Group();
	group.name = "face_surface_group";
	const eyeParams = resolved.eye.params;
	const browParams = resolved.brow.params;
	const headScaleMul = resolved.body.params.headScaleMul;
	const g12 = evaluateG12EyeContrast(resolved.spec.palette.skin, eyeParams.kind);
	const inkMat = makeFlatMat("#14100e", 2);
	const whiteMat = makeFlatMat("#ffffff", 2);
	const tongueMat = makeFlatMat("#e15b64", 2);
	const mouthInsideMat = makeFlatMat("#4a1924", 2);
	const browMat = makeFlatMat(browParams.colorMode === "elder_white" ? "#dcd8d0" : browParams.colorMode === "secondary" ? resolved.spec.palette.secondary : "#181412", 2);
	const eyeAz = Math.atan2(eyeParams.spacing * .5, .48);
	const eyeEl = -.05;
	const buildEye = (side) => {
		const eyeGroup = new Group();
		eyeGroup.name = side < 0 ? "eye_L_group" : "eye_R_group";
		const rx = eyeParams.rx * headScaleMul;
		const ry = eyeParams.ry * headScaleMul;
		const pupilGroup = new Group();
		pupilGroup.name = side < 0 ? "pupil_L" : "pupil_R";
		if (eyeParams.kind === "arc") {
			const arcCurve = new QuadraticBezierCurve3(new Vector3(-rx, -ry * .4, 0), new Vector3(0, ry * 1.35, 0), new Vector3(rx, -ry * .4, 0));
			const arcMesh = new Mesh(new TubeGeometry(arcCurve, 10, .017 * headScaleMul, 6, false), inkMat);
			eyeGroup.add(arcMesh);
			if (g12.usesWhiteSclera) {
				const backing = new Mesh(new TubeGeometry(arcCurve, 8, .024 * headScaleMul, 6, false), whiteMat);
				backing.position.z = -.004;
				eyeGroup.add(backing);
			}
		} else if (eyeParams.kind === "dot") {
			if (g12.usesWhiteSclera) {
				const ring = new Mesh(new CircleGeometry(rx * 1.55, 16), whiteMat);
				ring.position.z = -.002;
				eyeGroup.add(ring);
			}
			const dot = new Mesh(new CircleGeometry(rx, 16), inkMat);
			pupilGroup.add(dot);
			const glint = new Mesh(new CircleGeometry(rx * .28, 10), whiteMat);
			glint.position.set(rx * .26, ry * .26, .004);
			pupilGroup.add(glint);
			eyeGroup.add(pupilGroup);
		} else {
			const isHalfLid = eyeParams.kind === "halfLid";
			const scleraGeom = isHalfLid ? new CircleGeometry(1, 16, Math.PI, Math.PI) : new CircleGeometry(1, 16);
			scleraGeom.scale(rx, ry, 1);
			const sclera = new Mesh(scleraGeom, whiteMat);
			eyeGroup.add(sclera);
			const eyeInkParts = [];
			const rimGeom = isHalfLid ? new RingGeometry(.92, 1.08, 16, 1, Math.PI, Math.PI) : new RingGeometry(.92, 1.08, 16);
			rimGeom.scale(rx, ry, 1);
			rimGeom.translate(0, 0, .002);
			eyeInkParts.push(rimGeom);
			const pRad = Math.min(rx, ry) * eyeParams.pupilRatio;
			const pupil = new Mesh(new CircleGeometry(pRad, 12), inkMat);
			pupil.position.set(0, isHalfLid ? -ry * .32 : 0, .005);
			pupilGroup.add(pupil);
			const glint = new Mesh(new CircleGeometry(pRad * .34, 8), whiteMat);
			glint.position.set(pRad * .3, (isHalfLid ? -ry * .32 : 0) + pRad * .32, .008);
			pupilGroup.add(glint);
			eyeGroup.add(pupilGroup);
			if (isHalfLid) {
				const lidLineGeo = new PlaneGeometry(rx * 2.25, .024 * headScaleMul);
				lidLineGeo.translate(0, .006, .011);
				eyeInkParts.push(lidLineGeo);
			} else if (eyeParams.lidLine) {
				const lidLineGeo = new PlaneGeometry(rx * 2.3, .022 * headScaleMul);
				lidLineGeo.translate(0, ry * .94, .01);
				eyeInkParts.push(lidLineGeo);
			}
			if (eyeParams.lashes > 0) {
				const archGeo = new RingGeometry(.84, 1.24, 14, 1, 0, Math.PI);
				archGeo.scale(rx * 1.05, ry * 1.05, 1);
				archGeo.translate(0, 0, .01);
				eyeInkParts.push(archGeo);
				for (let l = 0; l < eyeParams.lashes; l++) {
					const lashGeo = new PlaneGeometry(.118 * headScaleMul, .034 * headScaleMul);
					lashGeo.rotateZ(side * (.58 - l * .28));
					lashGeo.translate(side * (rx * 1.08 + l * .028), ry * (.74 - l * .3), .011);
					eyeInkParts.push(lashGeo);
				}
			}
			const preppedInk = eyeInkParts.map((g) => {
				if (!g.getAttribute("normal")) g.computeVertexNormals();
				if (!g.getAttribute("uv")) g.setAttribute("uv", new BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2));
				return g;
			});
			const mergedInk = mergeGeometries(preppedInk, false);
			for (const g of preppedInk) g.dispose();
			if (mergedInk) eyeGroup.add(new Mesh(mergedInk, inkMat));
		}
		const baseTiltRad = MathUtils.degToRad(side * eyeParams.tiltDeg);
		eyeGroup.userData = {
			side,
			baseTiltRad,
			pupilGroup
		};
		return {
			eyeGroup,
			pupilGroup,
			baseTiltRad
		};
	};
	const leftEye = buildEye(-1);
	const rightEye = buildEye(1);
	group.add(leftEye.eyeGroup, rightEye.eyeGroup);
	const tearMat = new MeshBasicMaterial({
		color: new Color("#38bdf8"),
		transparent: true,
		opacity: .88,
		side: 2,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -2
	});
	const heartMat = makeFlatMat("#f43f5e", 2);
	const fireOuterMat = makeFlatMat("#f97316", 2);
	const fireInnerMat = makeFlatMat("#facc15", 2);
	const targetRedMat = makeFlatMat("#ef4444", 2);
	const shadesMat = makeFlatMat("#0f172a", 2);
	const shadesGlintMat = makeFlatMat("#f8fafc", 2);
	const blushMat = new MeshBasicMaterial({
		color: new Color("#fb7185"),
		transparent: true,
		opacity: 0,
		side: 2,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -1
	});
	const buildOverlayEye = (side) => {
		const r = Math.max(eyeParams.rx, eyeParams.ry) * headScaleMul * 1.05;
		const spiralGrp = new Group();
		spiralGrp.name = side < 0 ? "spiral_L" : "spiral_R";
		const spiralPts = [];
		for (let i = 0; i <= 24; i++) {
			const frac = i / 24;
			const ang = frac * Math.PI * 4.5 * side;
			const rad = frac * r * .98;
			spiralPts.push(new Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, .008));
		}
		const spiralCurve = new CatmullRomCurve3(spiralPts);
		spiralGrp.add(new Mesh(new TubeGeometry(spiralCurve, 28, .015 * headScaleMul, 5, false), inkMat));
		spiralGrp.visible = false;
		group.add(spiralGrp);
		const heartGrp = new Group();
		heartGrp.name = side < 0 ? "heart_L" : "heart_R";
		const hs = new Shape();
		const s = r * .95;
		hs.moveTo(0, -s * .72);
		hs.bezierCurveTo(-s * 1.15, -s * .05, -s * .95, s * .95, 0, s * .34);
		hs.bezierCurveTo(s * .95, s * .95, s * 1.15, -s * .05, 0, -s * .72);
		const heartMesh = new Mesh(new ShapeGeometry(hs, 12), heartMat);
		heartMesh.position.z = .009;
		heartGrp.add(heartMesh);
		heartGrp.visible = false;
		group.add(heartGrp);
		// Angry fire flame eyes
		const fireGrp = new Group();
		fireGrp.name = side < 0 ? "fire_L" : "fire_R";
		const fs = r * 1.28;
		const fOuter = new Shape();
		fOuter.moveTo(0, -fs * .72);
		fOuter.bezierCurveTo(-fs * 1.05, -fs * .3, -fs * .88, fs * .45, -fs * .22, fs * 1.08);
		fOuter.quadraticCurveTo(0, fs * .62, fs * .22, fs * 1.18);
		fOuter.bezierCurveTo(fs * .92, fs * .45, fs * 1.05, -fs * .3, 0, -fs * .72);
		const fOuterMesh = new Mesh(new ShapeGeometry(fOuter, 12), fireOuterMat);
		fOuterMesh.position.z = .011;
		const fInner = new Shape();
		const fi = fs * .56;
		fInner.moveTo(0, -fi * .68);
		fInner.bezierCurveTo(-fi * .85, -fi * .15, -fi * .6, fi * .65, 0, fi * 1.05);
		fInner.bezierCurveTo(fi * .6, fi * .65, fi * .85, -fi * .15, 0, -fi * .68);
		const fInnerMesh = new Mesh(new ShapeGeometry(fInner, 10), fireInnerMat);
		fInnerMesh.position.set(0, -fs * .12, .014);
		fireGrp.add(fOuterMesh, fInnerMesh);
		fireGrp.visible = false;
		group.add(fireGrp);
		// Target lock crosshair eyes (merged into 1 red mesh + 1 center dot = 2 DC/eye)
		const targetGrp = new Group();
		targetGrp.name = side < 0 ? "target_L" : "target_R";
		const tr = r * 1.18;
		const tParts = [
			new RingGeometry(tr * .78, tr * 1.02, 20),
			new RingGeometry(tr * .34, tr * .52, 16),
			new PlaneGeometry(tr * 2.25, tr * .18),
			new PlaneGeometry(tr * .18, tr * 2.25)
		];
		tParts[0].translate(0, 0, .011);
		tParts[1].translate(0, 0, .012);
		tParts[2].translate(0, 0, .013);
		tParts[3].translate(0, 0, .013);
		const preppedTarget = tParts.map((g) => {
			const out = g.index ? g.toNonIndexed() : g;
			if (out !== g) g.dispose();
			if (!out.getAttribute("normal")) out.computeVertexNormals();
			if (!out.getAttribute("uv")) out.setAttribute("uv", new BufferAttribute(new Float32Array(out.getAttribute("position").count * 2), 2));
			return out;
		});
		const mergedTarget = mergeGeometries(preppedTarget, false);
		for (const g of preppedTarget) g.dispose();
		if (mergedTarget) targetGrp.add(new Mesh(mergedTarget, targetRedMat));
		const tDot = new Mesh(new CircleGeometry(tr * .18, 10), fireInnerMat);
		tDot.position.z = .015;
		targetGrp.add(tDot);
		targetGrp.visible = false;
		group.add(targetGrp);
		const tearGrp = new Group();
		tearGrp.name = side < 0 ? "tear_L" : "tear_R";
		const stream = new Mesh(new PlaneGeometry(.056 * headScaleMul, .22 * headScaleMul), tearMat);
		stream.position.set(0, -.11 * headScaleMul, .008);
		const drop = new Mesh(new CircleGeometry(.032 * headScaleMul, 10), tearMat);
		drop.position.set(0, -.16 * headScaleMul, .011);
		tearGrp.add(stream, drop);
		tearGrp.visible = false;
		group.add(tearGrp);
		const blushGeom = new CircleGeometry(1, 14);
		blushGeom.scale(.072 * headScaleMul, .042 * headScaleMul, 1);
		const blushMesh = new Mesh(blushGeom, blushMat);
		blushMesh.visible = false;
		group.add(blushMesh);
		return {
			spiralGrp,
			heartGrp,
			fireGrp,
			targetGrp,
			tearGrp,
			drop,
			blushMesh
		};
	};
	const leftOverlay = buildOverlayEye(-1);
	const rightOverlay = buildOverlayEye(1);
	// Cool glossy black cartoon sunglasses spanning both eyes
	const shadesGrp = new Group();
	shadesGrp.name = "cool_shades_group";
	{
		const sHalfX = Math.max(.14, eyeParams.spacing * .52) * headScaleMul;
		const lensW = Math.max(.19, eyeParams.rx * 2.55) * headScaleMul;
		const lensH = Math.max(.13, eyeParams.ry * 1.95) * headScaleMul;
		const lensParts = [];
		for (const side of [-1, 1]) {
			const lens = new PlaneGeometry(lensW, lensH);
			lens.translate(side * sHalfX, 0, .018);
			lensParts.push(lens);
		}
		const bridge = new PlaneGeometry(sHalfX * 2.15 + lensW * .65, lensH * .28);
		bridge.translate(0, lensH * .34, .018);
		lensParts.push(bridge);
		const mergedShades = mergeGeometries(lensParts, false);
		for (const g of lensParts) g.dispose();
		if (mergedShades) shadesGrp.add(new Mesh(mergedShades, shadesMat));
		const glintParts = [];
		for (const side of [-1, 1]) {
			const g1 = new PlaneGeometry(lensW * .16, lensH * .88);
			g1.rotateZ(-.45);
			g1.translate(side * sHalfX - lensW * .18, 0, .022);
			glintParts.push(g1);
		}
		const mergedGlint = mergeGeometries(glintParts, false);
		for (const g of glintParts) g.dispose();
		if (mergedGlint) shadesGrp.add(new Mesh(mergedGlint, shadesGlintMat));
	}
	shadesGrp.visible = false;
	group.add(shadesGrp);
	const buildBrow = (side) => {
		const bGroup = new Group();
		bGroup.name = side < 0 ? "brow_L_group" : "brow_R_group";
		if (browParams.visible) {
			const len = browParams.length * headScaleMul;
			const thick = browParams.thickness * headScaleMul;
			const curve = new QuadraticBezierCurve3(new Vector3(-len * .5, -browParams.archLift * .55 * headScaleMul, 0), new Vector3(0, browParams.archLift * 1.95 * headScaleMul, 0), new Vector3(len * .5, -browParams.archLift * .55 * headScaleMul, 0));
			const mesh = new Mesh(new TubeGeometry(curve, 8, thick * .5, 6, false), browMat);
			bGroup.add(mesh);
		}
		return bGroup;
	};
	const leftBrow = buildBrow(-1);
	const rightBrow = buildBrow(1);
	group.add(leftBrow, rightBrow);
	const mouthGroup = new Group();
	mouthGroup.name = "mouth_group";
	group.add(mouthGroup);
	const whiskersGroup = new Group();
	whiskersGroup.name = "cat_whiskers_group";
	if (resolved.spec.catFeatures.whiskers) {
		const whiskerGeos = [];
		const dummy = new Object3D();
		for (const side of [-1, 1]) for (let w = -1; w <= 1; w++) {
			const az = side * .62;
			const el = -.22 + w * .11;
			const proj = builtHead.projectSurface(az, el, .019);
			const wGeo = new PlaneGeometry(.16 * headScaleMul, .013 * headScaleMul);
			dummy.position.copy(proj.position);
			orientToNormal(dummy, proj.normal);
			dummy.rotateZ(side * w * .14);
			dummy.updateMatrix();
			wGeo.applyMatrix4(dummy.matrix);
			whiskerGeos.push(wGeo);
		}
		const mergedW = mergeGeometries(whiskerGeos, false);
		for (const g of whiskerGeos) g.dispose();
		if (mergedW) whiskersGroup.add(new Mesh(mergedW, inkMat));
	}
	group.add(whiskersGroup);
	let lastMouthKey = "";
	const rebuildMouth = (visemeId, curveAmt, wavy) => {
		const mouthKey = `${visemeId}|${curveAmt.toFixed(3)}|${wavy ? 1 : 0}`;
		if (mouthKey === lastMouthKey && mouthGroup.children.length > 0) return;
		lastMouthKey = mouthKey;
		while (mouthGroup.children.length > 0) {
			const ch = mouthGroup.children.pop();
			if (ch instanceof Mesh) ch.geometry.dispose();
		}
		const vp = (VISEMES_REGISTRY.has(visemeId) ? VISEMES_REGISTRY.getOrThrow(visemeId) : VISEMES_REGISTRY.getOrThrow("rest")).params;
		const w = vp.width * headScaleMul;
		const openH = vp.open * .16 * headScaleMul;
		if (vp.open <= .05) {
			const pts = [];
			const segs = wavy ? 10 : 8;
			const halfSpan = w * (vp.lipPinch > .5 ? .94 : .64);
			for (let i = 0; i <= segs; i++) {
				const u = i / segs * 2 - 1;
				const smileY = curveAmt * .052 * headScaleMul * (u * u - .5);
				const waveY = wavy ? Math.sin(u * Math.PI * 2.5) * .013 * headScaleMul : 0;
				const hugZ = -.014 * headScaleMul * (u * u);
				pts.push(new Vector3(u * halfSpan, smileY + waveY, hugZ));
			}
			const lineCurve = new CatmullRomCurve3(pts);
			const thick = (vp.lipPinch > .5 ? .014 : .0082) * headScaleMul;
			mouthGroup.add(new Mesh(new TubeGeometry(lineCurve, 14, thick, 6, false), inkMat));
			if (vp.lipPinch > .5) {
				const padGeom = new CircleGeometry(1, 18);
				padGeom.scale(halfSpan * .96, .034 * headScaleMul, 1);
				const pad = new Mesh(padGeom, tongueMat);
				pad.position.set(0, -.002 * headScaleMul, -.003);
				mouthGroup.add(pad);
			}
		} else {
			const rx = Math.max(.068 * headScaleMul, w * (.56 + (1 - vp.round) * .24));
			const ry = Math.max(.032 * headScaleMul, openH * (.68 + vp.round * .38));
			const cavityGeom = new CircleGeometry(1, 22);
			cavityGeom.scale(rx, ry, 1);
			const cavity = new Mesh(cavityGeom, mouthInsideMat);
			mouthGroup.add(cavity);
			const borderGeom = new RingGeometry(.945, 1.045, 22);
			borderGeom.scale(rx, ry, 1);
			const border = new Mesh(borderGeom, inkMat);
			border.position.z = .002;
			mouthGroup.add(border);
			if (vp.teeth > .2) {
				const teethH = ry * .42 * vp.teeth;
				const teeth = new Mesh(new PlaneGeometry(rx * 1.44, teethH), whiteMat);
				teeth.position.set(0, ry * .52 - teethH * .3, .004);
				mouthGroup.add(teeth);
			}
			if (vp.tongue > .2) {
				const tongueGeom = new CircleGeometry(1, 14);
				tongueGeom.scale(rx * .66, ry * .45 * vp.tongue, 1);
				const tongue = new Mesh(tongueGeom, tongueMat);
				tongue.position.set(0, -ry * .44, .004);
				mouthGroup.add(tongue);
			}
		}
		mouthGroup.visible = true;
	};
	const applyState = (opts) => {
		const exp = (EXPRESSIONS_REGISTRY.has(opts.expression) ? EXPRESSIONS_REGISTRY.getOrThrow(opts.expression) : EXPRESSIONS_REGISTRY.getOrThrow("neutral")).params;
		const yawDeg = opts.headYawRelativeToCameraDeg ?? 0;
		const absYaw = Math.abs(yawDeg);
		const frame = opts.frame ?? 0;
		let slideDeg = 0;
		if (absYaw > FACE_TOKENS.faceCheat.yawThresholdDeg) {
			const ratio = Math.min(1, (absYaw - FACE_TOKENS.faceCheat.yawThresholdDeg) / 45);
			slideDeg = Math.sign(yawDeg) * ratio * FACE_TOKENS.faceCheat.maxSlideDeg;
		}
		const slideRad = MathUtils.degToRad(slideDeg);
		const farEyeHidden = absYaw > FACE_TOKENS.faceCheat.farEyeHideYawDeg;
		const trembleX = exp.trembleAmp > 0 ? Math.sin(frame * 1.9) * exp.trembleAmp : 0;
		const trembleY = exp.trembleAmp > 0 ? Math.cos(frame * 2.3) * exp.trembleAmp * .6 : 0;
		const skinCol = new Color(builtHead.baseSkinHex);
		if (exp.angrySkinTintRatio > 0) skinCol.lerp(new Color(exp.angrySkinHex), exp.angrySkinTintRatio);
		builtHead.headMaterial.color.copy(skinCol);
		const showSpiral = Boolean(exp.spiralEyes);
		const showHeart = Boolean(exp.heartEyes);
		const showFire = Boolean(exp.fireEyes);
		const showTarget = Boolean(exp.targetEyes);
		const showShades = Boolean(exp.coolShades);
		const showTears = Boolean(exp.tearFlow);
		const blushOpacity = MathUtils.clamp(exp.blushBoost ?? 0, 0, .85) * .55;
		blushMat.opacity = blushOpacity;
		shadesGrp.visible = showShades;
		if (showShades) {
			const shadesProj = builtHead.projectSurface(slideRad + trembleX, eyeEl + trembleY, .032);
			shadesGrp.position.copy(shadesProj.position);
			orientToNormal(shadesGrp, shadesProj.normal);
		}
		for (const [side, eyeObj, ov] of [[
			-1,
			leftEye,
			leftOverlay
		], [
			1,
			rightEye,
			rightOverlay
		]]) {
			const isFar = yawDeg > 0 && side < 0 || yawDeg < 0 && side > 0;
			const visibleEye = !(farEyeHidden && isFar);
			eyeObj.eyeGroup.visible = visibleEye && !showSpiral && !showHeart && !showFire && !showTarget && !showShades;
			const farShrink = absYaw > FACE_TOKENS.faceCheat.yawThresholdDeg && isFar ? 1 - FACE_TOKENS.faceCheat.farEyeShrinkRatio : 1;
			const proj = builtHead.projectSurface(side * eyeAz + slideRad + trembleX, eyeEl + trembleY, .022);
			eyeObj.eyeGroup.position.copy(proj.position);
			orientToNormal(eyeObj.eyeGroup, proj.normal);
			eyeObj.eyeGroup.rotateZ(eyeObj.baseTiltRad);
			const scaleY = opts.blinkClosed ? .12 : eyeParams.kind === "arc" ? 1 : exp.lidOpen;
			eyeObj.eyeGroup.scale.set(farShrink, scaleY, 1);
			eyeObj.pupilGroup.scale.setScalar(exp.pupilMul);
			eyeObj.pupilGroup.position.set(exp.gazeOffset[0] * eyeParams.rx * .65, exp.gazeOffset[1] * eyeParams.ry * .55, 0);
			ov.spiralGrp.visible = visibleEye && showSpiral;
			if (ov.spiralGrp.visible) {
				ov.spiralGrp.position.copy(proj.position);
				orientToNormal(ov.spiralGrp, proj.normal);
				ov.spiralGrp.rotateZ(frame * .22 * side);
				ov.spiralGrp.scale.set(farShrink, 1, 1);
			}
			ov.heartGrp.visible = visibleEye && showHeart;
			if (ov.heartGrp.visible) {
				ov.heartGrp.position.copy(proj.position);
				orientToNormal(ov.heartGrp, proj.normal);
				const pulse = 1 + Math.sin(frame * .25) * .14;
				ov.heartGrp.scale.set(farShrink * pulse, pulse, 1);
			}
			ov.fireGrp.visible = visibleEye && showFire;
			if (ov.fireGrp.visible) {
				ov.fireGrp.position.copy(proj.position);
				orientToNormal(ov.fireGrp, proj.normal);
				const flicker = 1 + Math.sin(frame * .55 + side) * .12;
				ov.fireGrp.scale.set(farShrink, flicker, 1);
			}
			ov.targetGrp.visible = visibleEye && showTarget;
			if (ov.targetGrp.visible) {
				ov.targetGrp.position.copy(proj.position);
				orientToNormal(ov.targetGrp, proj.normal);
				ov.targetGrp.rotateZ(frame * .08 * side);
				const lockPulse = 1 + Math.sin(frame * .35) * .08;
				ov.targetGrp.scale.set(farShrink * lockPulse, lockPulse, 1);
			}
			ov.tearGrp.visible = visibleEye && showTears;
			if (ov.tearGrp.visible) {
				const tearProj = builtHead.projectSurface(side * (eyeAz * 1.04) + slideRad + trembleX, -.16999999999999998 + trembleY, .025);
				ov.tearGrp.position.copy(tearProj.position);
				orientToNormal(ov.tearGrp, tearProj.normal);
				const fallCycle = (frame * .08 + (side < 0 ? 0 : .5)) % 1;
				ov.drop.position.y = -(.04 + fallCycle * .24) * headScaleMul;
				const dropS = 1 - fallCycle * .32;
				ov.drop.scale.set(dropS, dropS * 1.25, 1);
			}
			ov.blushMesh.visible = visibleEye && blushOpacity > .04;
			if (ov.blushMesh.visible) {
				const blushProj = builtHead.projectSurface(side * (eyeAz * 1.28) + slideRad + trembleX, -.29 + trembleY, .02);
				ov.blushMesh.position.copy(blushProj.position);
				orientToNormal(ov.blushMesh, blushProj.normal);
			}
		}
		const browShift = browParams.baseAngleDeg <= -15 ? -.042 : browParams.baseAngleDeg >= 15 ? .036 : 0;
		const angleBoost = Math.abs(browParams.baseAngleDeg) >= 15 ? 1.28 : 1;
		const browBaseEl = .26 + (browParams.archLift > .025 ? .055 : 0) + browShift;
		for (const [side, browObj, bY, bAng] of [[
			-1,
			leftBrow,
			exp.browYL,
			exp.browAngleL
		], [
			1,
			rightBrow,
			exp.browYR,
			exp.browAngleR
		]]) {
			const proj = builtHead.projectSurface(side * eyeAz + slideRad + trembleX, browBaseEl + bY * .18 + trembleY, .026);
			browObj.position.copy(proj.position);
			orientToNormal(browObj, proj.normal);
			browObj.rotateZ(MathUtils.degToRad(side * (browParams.baseAngleDeg * angleBoost + bAng)));
		}
		const effectiveViseme = opts.viseme !== "rest" ? opts.viseme : exp.defaultViseme;
		rebuildMouth(effectiveViseme, exp.mouthCurve, exp.wavyMouth);
		const mouthProj = builtHead.projectSurface(slideRad + exp.mouthOffsetX * 1.4 + trembleX, -.42 + trembleY, .026);
		mouthGroup.position.copy(mouthProj.position);
		orientToNormal(mouthGroup, mouthProj.normal);
		return {
			slideDeg,
			farEyeHidden,
			g12Contrast: g12.contrast
		};
	};
	applyState({
		expression: resolved.spec.expression,
		viseme: resolved.spec.viseme,
		headYawRelativeToCameraDeg: 0,
		frame: 0
	});
	return {
		group,
		applyState
	};
}

