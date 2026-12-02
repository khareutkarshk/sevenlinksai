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
uniform vec2  uFocus;
uniform vec2  uCursor;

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
  vec2 par = uPointer * 0.035;

  vec3 VOID  = vec3(0.012, 0.040, 0.125);
  vec3 NIGHT = vec3(0.028, 0.095, 0.28);
  vec3 NEEL  = vec3(0.16, 0.31, 0.64);
  vec3 KESAR = vec3(1.0, 0.42, 0.10);

  vec2 d = (uv - uFocus - par) * vec2(0.85, 1.0);
  float r2 = dot(d, d);
  vec3 col = mix(VOID, NIGHT, exp(-r2 * 1.0));
  col += NEEL * exp(-r2 * 3.2) * 0.20;
  // one warm breath, low and to the right, echoing the saffron side of the orb
  vec2 w = uv - uFocus - vec2(0.22, -0.20) - par * 1.6;
  col += KESAR * exp(-dot(w, w) * 4.5) * 0.07;

  // very slow smoke, only enough to keep the dark from looking flat
  float n = fbm(uv * 1.3 + par * 2.0 + vec2(uTime * 0.012, 0.0));
  col *= 0.88 + 0.26 * n;

  // a quiet halo that follows the cursor
  vec2 c = uv - uCursor;
  col += vec3(0.35, 0.55, 1.0) * exp(-dot(c, c) * 9.0) * 0.045;

  gl_FragColor = vec4(col * 0.66, 1.0);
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
uniform float uTime;
varying vec3  vN;
varying float vH;
varying vec3  vD;
varying float vRelY;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 n = normalize(vN);

  // matte, wrapped light: no specular, so nothing can look glossy
  vec3 L1 = normalize(vec3(-0.50, 0.60, 0.65));   // cool key, upper left
  vec3 L2 = normalize(vec3(0.75, -0.45, 0.35));   // warm bounce, lower right
  float wrap = dot(n, L1) * 0.5 + 0.5;
  float key = pow(wrap, 2.5);
  float bounce = pow(max(dot(n, L2), 0.0), 3.2);

  vec3 deep = vec3(0.014, 0.040, 0.125);
  vec3 mid  = vec3(0.085, 0.200, 0.520);
  vec3 lite = vec3(0.330, 0.490, 0.880);
  vec3 col = mix(deep, mid, smoothstep(0.04, 0.70, key));
  col = mix(col, lite, smoothstep(0.62, 1.0, key) * 0.75);
  col += vec3(1.0, 0.50, 0.20) * bounce * 0.55;
  // a thin cool edge on the lit side to hold the silhouette against the dark
  float rimLit = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * smoothstep(0.35, 0.9, dot(n, L1) * 0.5 + 0.5);
  col += vec3(0.30, 0.45, 0.85) * rimLit * 0.30;

  // the edge falls away into the dark instead of glowing, which is what gives it weight
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.4);
  col = mix(col, deep * 0.7, fres * 0.38);
  col *= 0.9 + 0.2 * smoothstep(-0.12, 0.12, vH);

  // a slow drift of colour under the skin: cool teal-blue into soft saffron and back.
  // Kept low and soft, so it reads as life in the surface, not a pattern.
  float t = uTime;
  float f1 = 0.5 + 0.5 * sin(vD.x * 3.1 + sin(vD.y * 2.6 + t * 0.30) * 1.6 + t * 0.22);
  float f2 = 0.5 + 0.5 * sin(vD.y * 3.4 - vD.z * 2.2 + sin(vD.x * 2.1 - t * 0.26) * 1.4 - t * 0.18);
  float lit = smoothstep(0.1, 0.7, key);
  col += vec3(0.10, 0.52, 0.78) * pow(f1, 2.2) * (0.05 + 0.15 * lit);
  col += vec3(1.00, 0.52, 0.22) * pow(f2, 3.0) * (0.03 + 0.09 * lit);

  // toward the headline the orb settles back into the ground, so the text stays crisp
  col *= mix(0.46, 1.0, smoothstep(-0.92, -0.18, vRelY));

  col += (hash(gl_FragCoord.xy) - 0.5) * 0.02;       // dither, so the gradient never bands
  gl_FragColor = vec4(min(col, vec3(0.9)), 1.0);
}
`;

const CORE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main(){
  vec2 q = vUv - 0.5;
  float r = length(q) * 2.0;
  vec3 cool = vec3(0.16, 0.42, 1.0);
  vec3 warm = vec3(1.0, 0.42, 0.10);
  // blue at the heart, saffron drifting off to the lower right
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
  gl_FragColor = vec4(vec3(0.7, 0.8, 1.0) * a, a);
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
			vec2 c = vUv - 0.5;
			col *= 1.0 - 0.6 * dot(c, c) * 1.5;
			col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022;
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
	renderer.toneMapping = THREE.NeutralToneMapping;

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
			uFocus: { value: new THREE.Vector2() },
			uCursor: { value: new THREE.Vector2() },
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
	root.add(core);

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
	scene.add(dust);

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
		radius = Math.min(0.38 * Math.min(sr.width, sr.height), heroW * 0.44) * unit;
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
	hero.addEventListener('pointermove', (e) => {
		const r = hero.getBoundingClientRect();
		ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
		lastMove = performance.now() / 1000;
	});
	hero.addEventListener('pointerleave', () => {
		lastMove = -10;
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
		bgMat.uniforms.uCursor.value.set((ndcSmooth.x * heroW) / (2 * heroH), ndcSmooth.y * 0.5);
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
