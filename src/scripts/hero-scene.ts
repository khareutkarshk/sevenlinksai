/*
  Hero scene: one orb, nothing else competing with it.

  A sphere of fine particles, lit cold blue from the upper left and warm saffron from the
  lower right (the AI and the human, meeting at a thin bright seam). It is rim-lit like glass,
  so the middle stays quiet for the headline. It breathes slowly, leans toward the cursor and
  its surface swells where the cursor points. The ground behind it is plain navy with a soft
  glow, and a handful of far-off specks for depth.
*/
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createFlow } from './hero-flow';

interface Options {
	hero: HTMLElement;
	canvas: HTMLCanvasElement;
	stage: HTMLElement; // the orb is fitted to this box
	reduceMotion: boolean;
}

const CAM_Z = 12;
const FOV = 35;

/* ---------------------------------------------------------------- ground */

const BG_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }
`;

const BG_FRAG = /* glsl */ `
precision highp float;
uniform vec2  uRes;
uniform float uTime;
uniform vec2  uPointer;
uniform sampler2D tFlow; // how far the cursor has carried each point of the smoke; zero when nothing is moving
uniform float uFlowOn;
uniform vec2  uFocus;   // orb centre, height-normalised
uniform float uOrbR;    // orb radius, height-normalised

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + vec2(7.1, 3.7); a *= 0.5; }
  return s;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 par = uPointer * 0.02;

  // sky: pale at the top, a deeper blue at the foot
  vec2 st = gl_FragCoord.xy / uRes;
  float t = uTime * 0.05;
  vec3 TOP = vec3(0.933, 0.965, 1.000);   // #eef6ff
  vec3 BOT = vec3(0.812, 0.886, 0.973);   // #cfe2f8
  vec3 col = mix(BOT, TOP, smoothstep(0.0, 1.0, st.y));
  col = mix(col, vec3(1.0), exp(-dot(st - vec2(0.0, 1.0), st - vec2(0.0, 1.0)) * 2.6) * 0.55);

  // the sky deepens toward the right, so the orb has a richer blue to sit in
  col = mix(col, vec3(0.34, 0.57, 0.93), smoothstep(0.30, 1.05, st.x) * 0.62);

  // a deeper, richer sky: the base is blended toward a saturated azure, deepest behind the words and lighter toward the orb.
  // This happens before the aurora and fog, so those still drift over it as pale light.
  // (values are linear; the output is gamma-encoded, so these land at roughly #3a58b4 on the left and #2280e0 toward the orb)
  vec3 deepSky = mix(vec3(0.000, 0.090, 0.380), vec3(0.008, 0.240, 0.700), smoothstep(0.05, 0.95, st.x));
  col = mix(col, deepSky, 0.95);

  // light gathered round the orb
  vec2 b = uv - uFocus - par * 0.4;
  float r = length(b) / uOrbR;
  col = mix(col, vec3(0.58, 0.80, 0.99), exp(-r * r / 2.6) * 0.36);
  col = mix(col, vec3(0.62, 0.82, 0.99), exp(-r * r / 0.9) * 0.10);

  // aurora: slow silk ribbons of aqua, azure and lilac drifting behind the orb.
  // They fade out toward the left so the words stay on quiet sky.
  vec2 wp = vec2(fbm(uv * 0.9 + vec2(t, 0.0)), fbm(uv * 0.9 + vec2(4.2, -t))) - 0.5;
  float away = smoothstep(uFocus.x - 0.95, uFocus.x - 0.05, uv.x);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float y = uFocus.y + 0.30 - 0.24 * k + 0.17 * sin(uv.x * 1.6 + t * 3.0 + k * 1.9 + wp.x * 3.2) + wp.y * 0.55;
    float d = uv.y - y;
    float band = exp(-d * d * (30.0 - 7.0 * k));
    vec3 rc = k < 0.5 ? vec3(0.42, 0.86, 0.96) : (k < 1.5 ? vec3(0.30, 0.58, 0.98) : vec3(0.70, 0.64, 0.99));
    col = mix(col, rc, band * 0.36 * away);
  }

  // fog: warped noise that curls and drifts like smoke. Thin on the left so the words stay clear,
  // thicker toward the orb, pale where it catches the light and soft azure in its folds.
  vec2 fp = uv * 1.05 + vec2(t * 0.9, -t * 0.35);

  // the cursor moves through the smoke like a hand through air: the fluid solver carries the fog along
  vec2 carried = texture2D(tFlow, st).xy * uFlowOn;
  fp += vec2(carried.x * uRes.x / uRes.y, carried.y) * 1.05 * 0.8;
  vec2 q = vec2(fbm(fp), fbm(fp + vec2(5.2, 1.3)));
  vec2 rw = vec2(fbm(fp + 3.0 * q + vec2(1.7, 9.2) + t * 1.1), fbm(fp + 3.0 * q + vec2(8.3, 2.8) - t * 0.8));
  float f = fbm(fp + 3.2 * rw);
  float fmask = mix(0.38, 1.0, smoothstep(uFocus.x - 1.1, uFocus.x - 0.1, uv.x));
  fmask *= mix(0.65, 1.0, smoothstep(0.55, -0.35, uv.y));            // a little more toward the foot
  float dens = smoothstep(0.36, 0.66, f) * fmask;
  float lit = smoothstep(0.38, 0.78, f + 0.55 * (q.y - 0.5));
  vec3 fogCol = mix(vec3(0.20, 0.46, 0.92), vec3(0.80, 0.90, 1.0), lit);
  fogCol = mix(fogCol, mix(vec3(0.55, 0.90, 0.96), vec3(0.74, 0.70, 0.99), rw.y), 0.22);
  col = mix(col, fogCol, dens * 0.37);

  float tooth = fbm(uv * 2.4 + vec2(uTime * 0.004, 0.0));
  col *= 0.992 + 0.016 * tooth;

  // a long, soft blue shadow under the orb, as if lit from the upper left
  vec2 c = uv - (uFocus + vec2(0.18 * uOrbR, -1.0 * uOrbR)) - par * 0.6;
  c *= vec2(1.0, 3.2);
  float sh = exp(-dot(c, c) / (uOrbR * uOrbR * 0.62));
  col *= 1.0 - 0.22 * sh;
  col *= mix(vec3(1.0), vec3(0.82, 0.90, 1.0), sh * 0.7);

  gl_FragColor = vec4(col, 1.0);
}
`;

/* ---------------------------------------------------------------- the orb */

const SNOISE = /* glsl */ `
vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
`;

const ORB_VERT = /* glsl */ `
${SNOISE}
uniform float uTime;
uniform vec3  uPtr;      // where the cursor points on the sphere (orb space)
uniform float uPtrAmt;
uniform float uCentreY;
uniform float uRadius;
varying vec3  vN;
varying float vH;
varying vec3  vD;
varying float vRelY;

// the shape: a sphere that slowly breathes in broad, soft lobes
float shape(vec3 d) {
  float t = uTime;
  vec3 q = d * 0.95 + vec3(t * 0.10, t * 0.07, -t * 0.08);
  float w = snoise(q * 1.2 + vec3(0.0, t * 0.09, 0.0));
  float a = snoise(q + w * 0.45);
  float b = snoise(d * 1.9 - vec3(t * 0.12, 0.0, t * 0.07) + w * 0.3);
  float h = a * 0.062 + b * 0.02;
  // the cursor lifts a soft swell toward itself
  float pa = acos(clamp(dot(d, uPtr), -1.0, 1.0));
  h += exp(-pow(pa * 1.9, 2.0)) * uPtrAmt * 0.11;
  return h;
}

void main(){
  vec3 d0 = normalize(position);
  float h0 = shape(d0);
  vec3 p0 = d0 * (1.0 + h0);

  // smooth normal from two neighbouring samples
  vec3 up = abs(d0.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t1 = normalize(cross(d0, up));
  vec3 t2 = cross(d0, t1);
  vec3 d1 = normalize(d0 + t1 * 0.02);
  vec3 d2 = normalize(d0 + t2 * 0.02);
  vec3 p1 = d1 * (1.0 + shape(d1));
  vec3 p2 = d2 * (1.0 + shape(d2));
  vec3 n = normalize(cross(p1 - p0, p2 - p0));
  if (dot(n, d0) < 0.0) n = -n;

  vN = normalize(mat3(modelViewMatrix) * n);
  vH = h0;
  vD = d0;
  vRelY = ((modelMatrix * vec4(p0, 1.0)).y - uCentreY) / uRadius;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
}
`;

const ORB_FRAG = /* glsl */ `
precision highp float;
${SNOISE}
uniform float uTime;
varying vec3  vN;
varying float vH;
varying vec3  vD;
varying float vRelY;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 n = normalize(vN);

  // soft wrapped light
  vec3 L1 = normalize(vec3(-0.45, 0.60, 0.66));   // key, upper left
  vec3 L2 = normalize(vec3(0.80, -0.50, 0.30));   // bounce off the paper, lower right
  float key = pow(dot(n, L1) * 0.5 + 0.5, 2.1);
  float bounce = pow(max(dot(n, L2), 0.0), 2.6);

  vec3 deep = vec3(0.040, 0.140, 0.560);          // deep water, #1b44b0
  vec3 mid  = vec3(0.100, 0.370, 0.940);          // azure, #3c7df6
  vec3 lite = vec3(0.690, 0.850, 1.000);          // sky light
  vec3 aqua = vec3(0.440, 0.840, 0.920);          // a trace of lagoon
  vec3 col = mix(deep, mid, smoothstep(0.02, 0.5, key));
  col = mix(col, lite, smoothstep(0.72, 1.0, key) * 0.62);
  col += aqua * bounce * 0.30;                     // cool light bounced up from the sky

  // the rim glows softly, so the sphere floats instead of sitting
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.4);
  col = mix(col, lite, fres * 0.46);
  col *= 0.95 + 0.10 * smoothstep(-0.12, 0.12, vH);

  // a slow drift under the skin: aqua and a trace of lavender. Kept low.
  float t = uTime;
  float f1 = 0.5 + 0.5 * sin(vD.x * 3.1 + sin(vD.y * 2.6 + t * 0.30) * 1.6 + t * 0.22);
  float f2 = 0.5 + 0.5 * sin(vD.y * 3.4 - vD.z * 2.2 + sin(vD.x * 2.1 - t * 0.26) * 1.4 - t * 0.18);
  float lit = smoothstep(0.1, 0.7, key);
  col += aqua * pow(f1, 2.2) * (0.03 + 0.12 * lit);
  col += vec3(0.62, 0.58, 0.98) * pow(f2, 3.0) * (0.03 + 0.10 * lit);

  // a broad, soft highlight where the key light lands, for volume, and a very fine tooth across the surface
  vec3 H = normalize(L1 + vec3(0.0, 0.0, 1.0));
  col += lite * pow(max(dot(n, H), 0.0), 7.0) * 0.045;
  col += (snoise(vD * 46.0) * 0.5 + snoise(vD * 97.0) * 0.25) * 0.012;

  col += (hash(gl_FragCoord.xy) - 0.5) * 0.02;
  gl_FragColor = vec4(min(col, vec3(0.97)), 1.0);
}
`;

const CORE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main(){
  vec2 q = vUv - 0.5;
  float r = length(q) * 2.0;
  vec3 cool = vec3(0.30, 0.60, 1.0);
  vec3 warm = vec3(0.35, 0.85, 0.92);
  // blue at the heart, lagoon drifting off to the lower right
  float g = exp(-r * r * 3.6) * 0.10;
  float w = exp(-dot(q - vec2(0.12, -0.10), q - vec2(0.12, -0.10)) * 34.0) * 0.07;
  gl_FragColor = vec4(cool * g + warm * w, g + w);
}
`;

/* ---------------------------------------------------------------- far specks */

const DUST_VERT = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uPx;
uniform float uH;
varying float vA;
void main(){
  vec3 p = position;
  p.y = mod(p.y + uTime * (0.03 + aSeed * 0.05) + uH, 2.0 * uH) - uH;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (0.8 + aSeed * 1.2) * uPx * (16.0 / -mv.z);
  vA = 0.15 + 0.5 * aSeed;
}
`;
const DUST_FRAG = /* glsl */ `
precision highp float;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d) * vA;
  gl_FragColor = vec4(vec3(0.55, 0.72, 1.0) * a, a);
}
`;

/* ---------------------------------------------------------------- final pass */

const FINISH = {
	uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uTime: { value: 0 } },
	vertexShader: /* glsl */ `
		varying vec2 vUv;
		void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
	`,
	fragmentShader: /* glsl */ `
		precision highp float;
		uniform sampler2D tDiffuse;
		uniform float uTime;
		varying vec2 vUv;
		float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
		void main(){
			vec3 col = texture2D(tDiffuse, vUv).rgb;
			col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.026;
			gl_FragColor = vec4(col, 1.0);
		}
	`,
};

/* ---------------------------------------------------------------- scene */

export function mountHeroScene({ hero, canvas, stage, reduceMotion }: Options) {
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
	} catch {
		return; // the CSS gradient underneath stays
	}
	const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
	renderer.setPixelRatio(dpr);
	renderer.toneMapping = THREE.NoToneMapping; // the sky has to stay exactly the sky

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
	camera.position.set(0, 0, CAM_Z);

	/* ground */
	const bgMat = new THREE.ShaderMaterial({
		vertexShader: BG_VERT,
		fragmentShader: BG_FRAG,
		depthWrite: false,
		depthTest: false,
		uniforms: {
			uRes: { value: new THREE.Vector2(1, 1) },
			uTime: { value: 0 },
			uPointer: { value: new THREE.Vector2() },
			tFlow: { value: null as THREE.Texture | null },
			uFlowOn: { value: 0 },
			uFocus: { value: new THREE.Vector2() },
			uOrbR: { value: 0.3 },
		},
	});
	const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
	bg.frustumCulled = false;
	bg.renderOrder = -10;
	scene.add(bg);

	/* orb */
	const root = new THREE.Group();
	scene.add(root);
	const spin = new THREE.Group();
	root.add(spin);

	const orbMat = new THREE.ShaderMaterial({
		vertexShader: ORB_VERT,
		fragmentShader: ORB_FRAG,
		uniforms: {
			uTime: { value: 0 },
			uPtr: { value: new THREE.Vector3(0, 0, 1) },
			uPtrAmt: { value: 0 },
			uCentreY: { value: 0 },
			uRadius: { value: 1 },
		},
	});
	const orb = new THREE.Mesh(new THREE.SphereGeometry(1, window.innerWidth < 760 ? 128 : 224, window.innerWidth < 760 ? 96 : 160), orbMat);
	orb.frustumCulled = false;
	spin.add(orb);

	/* a little light inside it */
	const core = new THREE.Mesh(
		new THREE.PlaneGeometry(1, 1),
		new THREE.ShaderMaterial({
			vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
			fragmentShader: CORE_FRAG,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
		}),
	);
	core.scale.setScalar(3.4);
	core.position.z = -1.8;
	core.renderOrder = -5;

	/* a few far specks */
	const DN = 140;
	const dp = new Float32Array(DN * 3);
	const ds = new Float32Array(DN);
	for (let i = 0; i < DN; i++) {
		dp[i * 3] = (Math.random() - 0.5) * 24;
		dp[i * 3 + 1] = (Math.random() - 0.5) * 14;
		dp[i * 3 + 2] = -9 + Math.random() * 6;
		ds[i] = Math.random();
	}
	const dustGeo = new THREE.BufferGeometry();
	dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
	dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(ds, 1));
	const dustMat = new THREE.ShaderMaterial({
		vertexShader: DUST_VERT,
		fragmentShader: DUST_FRAG,
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: { uTime: { value: 0 }, uPx: { value: dpr }, uH: { value: 7 } },
	});
	const dust = new THREE.Points(dustGeo, dustMat);
	dust.frustumCulled = false;

	/* post */
	const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }));
	composer.addPass(new RenderPass(scene, camera));
	composer.addPass(new OutputPass());
	const finish = new ShaderPass(FINISH);
	composer.addPass(finish);

	/* fit the orb to the stage box */
	let heroW = 1;
	let heroH = 1;
	let radius = 2;
	const centre = new THREE.Vector3();
	function resize() {
		const hr = hero.getBoundingClientRect();
		heroW = Math.max(2, Math.round(hr.width));
		heroH = Math.max(2, Math.round(hr.height));
		renderer.setSize(heroW, heroH, false);
		composer.setPixelRatio(dpr);
		composer.setSize(heroW, heroH);
		camera.aspect = heroW / heroH;
		camera.updateProjectionMatrix();
		bgMat.uniforms.uRes.value.set(heroW * dpr, heroH * dpr);

		const viewH = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);
		const unit = viewH / heroH;
		const sr = stage.getBoundingClientRect();
		const cx = sr.left - hr.left + sr.width / 2;
		const cy = sr.top - hr.top + sr.height / 2;
		const rPx = Math.min(0.38 * Math.min(sr.width, sr.height), heroW * 0.44);
		radius = rPx * unit;
		bgMat.uniforms.uOrbR.value = rPx / heroH;
		centre.set((cx - heroW / 2) * unit, -(cy - heroH / 2) * unit, 0);
		root.position.copy(centre);
		root.scale.setScalar(radius);
		orbMat.uniforms.uCentreY.value = centre.y;
		orbMat.uniforms.uRadius.value = radius;
		dustMat.uniforms.uH.value = viewH / 2 + 1;
		bgMat.uniforms.uFocus.value.set((cx - heroW / 2) / heroH, -(cy - heroH / 2) / heroH);
	}
	resize();

	/* cursor */
	const ndc = new THREE.Vector2(0, 0);
	const ndcSmooth = new THREE.Vector2(0, 0);
	let lastMove = -10;
	// the smoke moves in a small fluid simulation; where it cannot run, the fog just drifts on its own
	const flow = reduceMotion ? null : createFlow(renderer);
	if (flow) {
		bgMat.uniforms.tFlow.value = flow.texture;
		bgMat.uniforms.uFlowOn.value = 1;
	}
	const flowPoint = new THREE.Vector2(0.5, 0.5);
	const flowPrev = new THREE.Vector2(0.5, 0.5);
	const flowDelta = new THREE.Vector2();
	let flowStamp = -1e9; // when the pointer last moved over the hero, in ms
	hero.addEventListener('pointermove', (e) => {
		const r = hero.getBoundingClientRect();
		ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
		lastMove = performance.now() / 1000;
		const now = performance.now();
		if (now - flowStamp > 300) flowPrev.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5); // a fresh entry pushes nothing
		flowStamp = now;
	});
	hero.addEventListener('pointerleave', () => {
		lastMove = -10;
		flowStamp = -1e9;
		ndc.set(0, 0);
	});

	const ptrDir = new THREE.Vector3(0, 0, 1);
	const tmp = new THREE.Vector3();
	const ray = new THREE.Vector3();
	const quatInv = new THREE.Quaternion();
	function cursorOnSphere(): number {
		ray.set(ndcSmooth.x, ndcSmooth.y, 0.5).unproject(camera).sub(camera.position).normalize();
		const k = -camera.position.z / ray.z;
		tmp.copy(camera.position).addScaledVector(ray, k).sub(centre).divideScalar(radius);
		const r2 = tmp.x * tmp.x + tmp.y * tmp.y;
		const rr = Math.sqrt(r2);
		if (r2 < 1) ptrDir.set(tmp.x, tmp.y, Math.sqrt(1 - r2));
		else ptrDir.set(tmp.x / rr, tmp.y / rr, 0);
		ptrDir.normalize();
		return 1 - THREE.MathUtils.smoothstep(rr, 1.0, 2.2);
	}

	/* loop */
	let t = 3;
	let lastNow = performance.now();
	let visible = true;
	let raf = 0;
	let rotY = 0;
	let tiltX = 0;
	let tiltY = 0;

	function render(dt: number) {
		t += dt;
		ndcSmooth.lerp(ndc, dt === 0 ? 1 : 1 - Math.exp(-dt * 5));

		// slow turn, and a lean toward the cursor
		rotY += dt * 0.07;
		tiltY += (ndcSmooth.x * 0.3 - tiltY) * 0.04;
		tiltX += (-ndcSmooth.y * 0.2 - tiltX) * 0.04;
		spin.rotation.set(tiltX, rotY + tiltY, 0);
		spin.updateMatrixWorld(true);

		const U = orbMat.uniforms;
		const amt = cursorOnSphere();
		const active = t - lastMove < 3.5 ? 1 : 0;
		U.uPtrAmt.value += (amt * active - U.uPtrAmt.value) * (dt === 0 ? 1 : Math.min(1, dt * 4));
		quatInv.copy(spin.quaternion).invert();
		U.uPtr.value.copy(ptrDir).applyQuaternion(quatInv);
		U.uTime.value = t;

		bgMat.uniforms.uTime.value = t;
		bgMat.uniforms.uPointer.value.copy(ndcSmooth);

		// the cursor pushes the air where it is, by as much as it moved since the last frame
		if (flow) {
			flowPoint.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
			const live = performance.now() - flowStamp < 90; // only while the pointer is actually moving
			flowDelta.set(live ? flowPoint.x - flowPrev.x : 0, live ? flowPoint.y - flowPrev.y : 0);
			flowPrev.copy(flowPoint);
			flow.step(dt, flowPoint, flowDelta, heroW / Math.max(1, heroH));
			bgMat.uniforms.tFlow.value = flow.texture;
		}
		dustMat.uniforms.uTime.value = t;
		finish.uniforms.uTime.value = t;

		camera.position.x += (ndcSmooth.x * 0.35 - camera.position.x) * (dt === 0 ? 0 : 0.04);
		camera.position.y += (ndcSmooth.y * 0.22 - camera.position.y) * (dt === 0 ? 0 : 0.04);
		camera.lookAt(0, 0, 0);

		composer.render();
	}

	function frame() {
		raf = requestAnimationFrame(frame);
		const now = performance.now();
		const dt = Math.min(0.1, (now - lastNow) / 1000);
		lastNow = now;
		if (!visible || document.hidden) return;
		render(dt);
	}

	const onResize = () => {
		resize();
		if (reduceMotion) render(0);
	};
	new ResizeObserver(onResize).observe(hero);
	new ResizeObserver(onResize).observe(stage);

	if (reduceMotion) {
		render(0);
		canvas.classList.add('is-live');
		return;
	}

	new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
	}).observe(hero);
	canvas.addEventListener('webglcontextlost', (e) => {
		e.preventDefault();
		cancelAnimationFrame(raf);
		canvas.classList.remove('is-live');
	});

	render(0);
	canvas.classList.add('is-live');
	raf = requestAnimationFrame(frame);
}
