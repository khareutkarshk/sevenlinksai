/*
  A small fluid simulation for the smoke to move in.

  It is the classic stable-fluids loop on a coarse grid: the cursor pushes the air, the air carries
  itself along, a little vorticity keeps the curls alive, and a pressure solve keeps the flow from
  piling up or thinning out, which is what makes it look like air moving round an object.

  The smoke itself stays the procedural fog from the background shader. What this module hands it is a
  displacement field: how far each point of the fog has been carried from where it would have been.
  The field is advected by the flow and relaxes back to nothing, so a wake forms behind the cursor,
  curls, drifts, and then the smoke settles back into its own slow drift.
*/
import * as THREE from 'three';

const SIM = 128; // grid resolution; the fog is soft, so this is plenty
const PRESSURE_ITERATIONS = 18;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const HEAD = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 texel;
`;

/* carry any field along the velocity */
const ADVECT = HEAD + /* glsl */ `
uniform sampler2D uVel;
uniform sampler2D uSrc;
uniform float dt;
uniform float dissipation;
void main() {
  vec2 coord = vUv - dt * texture2D(uVel, vUv).xy;
  gl_FragColor = dissipation * texture2D(uSrc, coord);
}
`;

/* the displacement field: carried by the flow, topped up by it, and slowly relaxing */
const ADVECT_DISPLACEMENT = HEAD + /* glsl */ `
uniform sampler2D uVel;
uniform sampler2D uSrc;
uniform float dt;
uniform float relax;
uniform float gain;
void main() {
  vec2 v = texture2D(uVel, vUv).xy;
  vec2 d = texture2D(uSrc, vUv - dt * v).xy * relax + v * dt * gain;
  gl_FragColor = vec4(clamp(d, vec2(-0.1), vec2(0.1)), 0.0, 1.0);
}
`;

/* a gaussian puff of push where the cursor is */
const SPLAT = HEAD + /* glsl */ `
uniform sampler2D uTarget;
uniform vec2 point;
uniform vec2 force;
uniform float radius;
uniform float aspect;
void main() {
  vec2 p = vUv - point;
  p.x *= aspect;
  vec2 add = exp(-dot(p, p) / radius) * force;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xy + add, 0.0, 1.0);
}
`;

const CURL = HEAD + /* glsl */ `
uniform sampler2D uVel;
void main() {
  float L = texture2D(uVel, vUv - vec2(texel.x, 0.0)).y;
  float R = texture2D(uVel, vUv + vec2(texel.x, 0.0)).y;
  float T = texture2D(uVel, vUv + vec2(0.0, texel.y)).x;
  float B = texture2D(uVel, vUv - vec2(0.0, texel.y)).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}
`;

/* vorticity confinement: put back the small curls the grid would smear away */
const VORTICITY = HEAD + /* glsl */ `
uniform sampler2D uVel;
uniform sampler2D uCurl;
uniform float strength;
uniform float dt;
void main() {
  float L = texture2D(uCurl, vUv - vec2(texel.x, 0.0)).x;
  float R = texture2D(uCurl, vUv + vec2(texel.x, 0.0)).x;
  float T = texture2D(uCurl, vUv + vec2(0.0, texel.y)).x;
  float B = texture2D(uCurl, vUv - vec2(0.0, texel.y)).x;
  float C = texture2D(uCurl, vUv).x;
  vec2 f = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  f /= length(f) + 1e-4;
  f *= strength * C;
  f.y *= -1.0;
  vec2 v = texture2D(uVel, vUv).xy + f * dt;
  gl_FragColor = vec4(clamp(v, vec2(-6.0), vec2(6.0)), 0.0, 1.0);
}
`;

const DIVERGENCE = HEAD + /* glsl */ `
uniform sampler2D uVel;
void main() {
  float L = texture2D(uVel, vUv - vec2(texel.x, 0.0)).x;
  float R = texture2D(uVel, vUv + vec2(texel.x, 0.0)).x;
  float T = texture2D(uVel, vUv + vec2(0.0, texel.y)).y;
  float B = texture2D(uVel, vUv - vec2(0.0, texel.y)).y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}
`;

const PRESSURE = HEAD + /* glsl */ `
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float L = texture2D(uPressure, vUv - vec2(texel.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(texel.x, 0.0)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, texel.y)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, texel.y)).x;
  float div = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}
`;

const GRADIENT = HEAD + /* glsl */ `
uniform sampler2D uPressure;
uniform sampler2D uVel;
void main() {
  float L = texture2D(uPressure, vUv - vec2(texel.x, 0.0)).x;
  float R = texture2D(uPressure, vUv + vec2(texel.x, 0.0)).x;
  float T = texture2D(uPressure, vUv + vec2(0.0, texel.y)).x;
  float B = texture2D(uPressure, vUv - vec2(0.0, texel.y)).x;
  vec2 v = texture2D(uVel, vUv).xy - 0.5 * vec2(R - L, T - B);
  gl_FragColor = vec4(v, 0.0, 1.0);
}
`;

/* eases the pressure between frames instead of starting from nothing, so the solve converges faster */
const CLEAR = HEAD + /* glsl */ `
uniform sampler2D uSrc;
uniform float value;
void main() { gl_FragColor = value * texture2D(uSrc, vUv); }
`;

interface Pair {
	read: THREE.WebGLRenderTarget;
	write: THREE.WebGLRenderTarget;
	swap(): void;
}

export interface Flow {
	/** the displacement field; sample it with the screen's 0..1 coordinates */
	texture: THREE.Texture;
	/** advance the flow. `point` is the cursor in 0..1, `delta` how far it moved since the last call, also in 0..1 */
	step(dt: number, point: THREE.Vector2, delta: THREE.Vector2, aspect: number): void;
	dispose(): void;
}

export function createFlow(renderer: THREE.WebGLRenderer): Flow | null {
	// the solver needs to render into float textures; where that is not possible the fog simply stays as it is
	const gl = renderer.getContext();
	const canFloat = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
	if (!canFloat || !gl) return null;

	const opts: THREE.RenderTargetOptions = {
		type: THREE.HalfFloatType,
		format: THREE.RGBAFormat,
		minFilter: THREE.LinearFilter,
		magFilter: THREE.LinearFilter,
		wrapS: THREE.ClampToEdgeWrapping,
		wrapT: THREE.ClampToEdgeWrapping,
		depthBuffer: false,
		stencilBuffer: false,
	};
	const target = () => new THREE.WebGLRenderTarget(SIM, SIM, opts);
	const pair = (): Pair => {
		const p: Pair = {
			read: target(),
			write: target(),
			swap() {
				const t = p.read;
				p.read = p.write;
				p.write = t;
			},
		};
		return p;
	};

	const velocity = pair();
	const displacement = pair();
	const pressure = pair();
	const curl = target();
	const divergence = target();

	const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
	quad.frustumCulled = false;
	const scene = new THREE.Scene();
	scene.add(quad);
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
	const texel = new THREE.Vector2(1 / SIM, 1 / SIM);

	const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
		new THREE.ShaderMaterial({
			vertexShader: VERT,
			fragmentShader: frag,
			uniforms: { texel: { value: texel }, ...uniforms },
			depthTest: false,
			depthWrite: false,
		});

	const u = (value: unknown): THREE.IUniform => ({ value });
	const advectMat = mat(ADVECT, { uVel: u(null), uSrc: u(null), dt: u(0), dissipation: u(1) });
	const dispMat = mat(ADVECT_DISPLACEMENT, { uVel: u(null), uSrc: u(null), dt: u(0), relax: u(1), gain: u(1) });
	const splatMat = mat(SPLAT, { uTarget: u(null), point: u(new THREE.Vector2()), force: u(new THREE.Vector2()), radius: u(0.012), aspect: u(1) });
	const curlMat = mat(CURL, { uVel: u(null) });
	const vortMat = mat(VORTICITY, { uVel: u(null), uCurl: u(null), strength: u(0), dt: u(0) });
	const divMat = mat(DIVERGENCE, { uVel: u(null) });
	const pressMat = mat(PRESSURE, { uPressure: u(null), uDivergence: u(null) });
	const gradMat = mat(GRADIENT, { uPressure: u(null), uVel: u(null) });
	const clearMat = mat(CLEAR, { uSrc: u(null), value: u(0.8) });

	function pass(material: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget) {
		quad.material = material;
		renderer.setRenderTarget(out);
		renderer.render(scene, camera);
	}

	// start from stillness
	for (const t of [velocity.read, velocity.write, displacement.read, displacement.write, pressure.read, pressure.write, curl, divergence]) {
		renderer.setRenderTarget(t);
		renderer.setClearColor(0x000000, 1);
		renderer.clear();
	}
	renderer.setRenderTarget(null);

	return {
		get texture() {
			return displacement.read.texture;
		},
		step(dt, point, delta, aspect) {
			const h = Math.min(dt, 1 / 30); // a long frame must not blow the flow up
			if (h <= 0) return;
			const prevClear = new THREE.Color();
			renderer.getClearColor(prevClear);
			const prevAlpha = renderer.getClearAlpha();
			const prevAuto = renderer.autoClear;
			const prevTarget = renderer.getRenderTarget();
			renderer.autoClear = false;

			// 1. the cursor pushes the air: the push is how far it travelled, spread over a soft puff
			const speed = delta.length() / h;
			if (speed > 1e-4) {
				const f = Math.min(1, 0.5 / speed); // cap the push, so a flick is a strong gust, not an explosion
				splatMat.uniforms.uTarget.value = velocity.read.texture;
				splatMat.uniforms.point.value.copy(point);
				splatMat.uniforms.force.value.set((delta.x / h) * f * 0.13, (delta.y / h) * f * 0.13);
				splatMat.uniforms.aspect.value = aspect;
				pass(splatMat, velocity.write);
				velocity.swap();
			}

			// 2. keep the small curls alive
			curlMat.uniforms.uVel.value = velocity.read.texture;
			pass(curlMat, curl);
			vortMat.uniforms.uVel.value = velocity.read.texture;
			vortMat.uniforms.uCurl.value = curl.texture;
			vortMat.uniforms.strength.value = 0.35;
			vortMat.uniforms.dt.value = h;
			pass(vortMat, velocity.write);
			velocity.swap();

			// 3. no piling up, no thinning out: make the flow divergence-free
			divMat.uniforms.uVel.value = velocity.read.texture;
			pass(divMat, divergence);
			clearMat.uniforms.uSrc.value = pressure.read.texture;
			pass(clearMat, pressure.write);
			pressure.swap();
			for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
				pressMat.uniforms.uPressure.value = pressure.read.texture;
				pressMat.uniforms.uDivergence.value = divergence.texture;
				pass(pressMat, pressure.write);
				pressure.swap();
			}
			gradMat.uniforms.uPressure.value = pressure.read.texture;
			gradMat.uniforms.uVel.value = velocity.read.texture;
			pass(gradMat, velocity.write);
			velocity.swap();

			// 4. the air carries itself, and slows the way air does
			advectMat.uniforms.uVel.value = velocity.read.texture;
			advectMat.uniforms.uSrc.value = velocity.read.texture;
			advectMat.uniforms.dt.value = h;
			advectMat.uniforms.dissipation.value = Math.exp(-h * 2.2);
			pass(advectMat, velocity.write);
			velocity.swap();

			// 5. the smoke is carried along, and drifts back to where it would have been
			dispMat.uniforms.uVel.value = velocity.read.texture;
			dispMat.uniforms.uSrc.value = displacement.read.texture;
			dispMat.uniforms.dt.value = h;
			dispMat.uniforms.relax.value = Math.exp(-h * 1.4);
			dispMat.uniforms.gain.value = 1.0;
			pass(dispMat, displacement.write);
			displacement.swap();

			renderer.autoClear = prevAuto;
			renderer.setClearColor(prevClear, prevAlpha);
			renderer.setRenderTarget(prevTarget);
		},
		dispose() {
			for (const t of [velocity.read, velocity.write, displacement.read, displacement.write, pressure.read, pressure.write, curl, divergence]) t.dispose();
			quad.geometry.dispose();
			for (const m of [advectMat, dispMat, splatMat, curlMat, vortMat, divMat, pressMat, gradMat, clearMat]) m.dispose();
		},
	};
}
