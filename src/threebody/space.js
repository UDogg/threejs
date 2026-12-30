import * as THREE from "three";
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/* Everything that is drawn: three suns, their trails, the sheet of space they
   bend, the twins and the planet. The orbit plane is the floor of the scene:
   (x, y, z) of the physics becomes (x, z, -y). */
export const TRAIL = 4096;
export const HUES = ["#ff7a45", "#966eff", "#ffd646"];
const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.; a *= .5; } return s; }`;

export function createSpace(canvas) {
  const phone = matchMedia("(max-width: 799px)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
  renderer.setClearColor("#05030b");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 400);
  camera.position.set(0, 3, 4.4);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, enableZoom: false, minDistance: 0.6, maxDistance: 60, maxPolarAngle: Math.PI * 0.94 });
  canvas.style.touchAction = "pan-y"; // a phone can still scroll past
  const clock = { value: 0 };

  // Stars far away, and a faint band of milky light.
  const stars = new THREE.BufferGeometry(), spots = [], tints = [];
  for (let i = 0; i < (phone ? 2500 : 6000); i++) {
    const v = new THREE.Vector3().randomDirection();
    if (i % 2) v.y *= 0.25;
    v.normalize().multiplyScalar(180);
    spots.push(v.x, v.y, v.z);
    const c = new THREE.Color().setHSL(Math.random() < 0.5 ? 0.62 : 0.08, 0.5, 0.4 + 0.5 * Math.random() ** 4);
    tints.push(c.r, c.g, c.b);
  }
  stars.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  stars.setAttribute("color", new THREE.Float32BufferAttribute(tints, 3));
  const sky = new THREE.Points(stars, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  sky.rotation.z = 0.5;
  scene.add(sky);

  // The suns: boiling surface, darker towards the edge, with a glow outside it.
  const ball = new THREE.IcosahedronGeometry(1, 6), flat = new THREE.PlaneGeometry(2, 2);
  const suns = HUES.map((hue, i) => {
    const group = new THREE.Group(), uniforms = { hue: { value: new THREE.Color(hue) }, time: clock, seed: { value: i * 11.3 } };
    const surface = new THREE.Mesh(ball, new THREE.ShaderMaterial({
      uniforms,
      vertexShader: "varying vec3 p, n, e; void main() { p = position; vec4 v = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); gl_Position = projectionMatrix * v; }",
      fragmentShader: `${NOISE} uniform vec3 hue; uniform float time, seed; varying vec3 p, n, e;
        void main() {
          vec3 q = p * 3. + seed; float w = fbm(q + vec3(0., time * .13, 0.));
          float boil = fbm(q * 2. + w * 2.6 - time * .09), spots = smoothstep(.36, .2, fbm(p * 2.2 + seed * 2. + time * .02));
          float rim = pow(max(dot(normalize(n), normalize(e)), 0.), .55);
          vec3 c = mix(hue * hue * .35, mix(hue, vec3(1.), .28) * 1.5, smoothstep(.22, .75, boil)) * (1. - spots * .6);
          gl_FragColor = vec4(c * (.35 + 1.1 * rim), 1.);
        }`,
    }));
    const glow = new THREE.Mesh(flat, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 q; void main() { q = position.xy * 4.2; vec4 v = modelViewMatrix * vec4(0., 0., 0., 1.); v.xy += q * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * v; }",
      fragmentShader: `${NOISE} uniform vec3 hue; uniform float time, seed; varying vec2 q;
        void main() {
          float r = length(q), a = atan(q.y, q.x);
          float rays = .55 + .9 * noise(vec3(cos(a) * 3.4, sin(a) * 3.4, r * .9 - time * .35 + seed));
          float l = smoothstep(4.2, 1., r) * (.34 / (r * r)) * rays * step(.9, r);
          gl_FragColor = vec4(hue * l * 1.5, 1.);
        }`,
    }));
    glow.frustumCulled = false;
    group.add(surface, glow);
    scene.add(group);
    return group;
  });

  // The sheet: how deep each sun presses it is its pull at that spot.
  const sheetUniforms = { a: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, hues: { value: HUES.map((h) => new THREE.Color(h)) }, middle: { value: new THREE.Vector2() }, size: { value: 14 }, shown: { value: 1 } };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, phone ? 140 : 240, phone ? 140 : 240).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: sheetUniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform vec4 a[3]; uniform vec2 middle; uniform float size; varying vec2 w; varying float d;
      void main() {
        w = position.xz * size + middle; d = 0.;
        for (int i = 0; i < 3; i++) d += a[i].w / sqrt(dot(w - a[i].xz, w - a[i].xz) + a[i].y * a[i].y * .3 + .05);
        gl_Position = projectionMatrix * viewMatrix * vec4(w.x, -.34 - .3 * d, w.y, 1.);
      }`,
    fragmentShader: `uniform vec4 a[3]; uniform vec3 hues[3]; uniform vec2 middle; uniform float size, shown; varying vec2 w; varying float d;
      float grid(vec2 p) { vec2 g = abs(fract(p - .5) - .5) / fwidth(p); return 1. - min(min(g.x, g.y) / 1.25, 1.); }
      void main() {
        vec3 c = vec3(.2, .15, .42);
        for (int i = 0; i < 3; i++) { float r = length(w - a[i].xz); c += hues[i] * a[i].w * .34 / (.12 + r * r); }
        float far = smoothstep(size * .5, size * .12, length(w - middle));
        float l = max(grid(w * 4.) * .4, grid(w));
        gl_FragColor = vec4(c * (l * .9 + .05), far * shown * (l + .16));
      }`,
  }));
  sheet.frustumCulled = false;
  scene.add(sheet);

  // Trails: a texture holds the path, one row for each body; the graphics card
  // builds a ribbon of constant width from it.
  const path = new Float32Array(TRAIL * 3 * 4), picture = new THREE.DataTexture(path, TRAIL, 3, THREE.RGBAFormat, THREE.FloatType);
  const ribbonShape = new THREE.InstancedBufferGeometry();
  ribbonShape.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  ribbonShape.setIndex([0, 1, 2, 0, 2, 3]);
  ribbonShape.instanceCount = TRAIL * 3;
  const ribbonUniforms = { path: { value: picture }, head: { value: 0 }, count: { value: 0 }, now: { value: 0 }, lift: { value: 0 }, fade: { value: 12 }, view: { value: new THREE.Vector2() }, hues: { value: HUES.map((h) => new THREE.Color(h)) }, wide: { value: phone ? 1.5 : 2.2 } };
  const ribbons = new THREE.Mesh(ribbonShape, new THREE.ShaderMaterial({
    uniforms: ribbonUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform sampler2D path; uniform float head, count, now, lift, fade, wide; uniform vec2 view; uniform vec3 hues[3]; varying vec4 c; varying float s;
      vec4 at(float i, int row) { return texelFetch(path, ivec2(int(mod(head - i + ${TRAIL}. * 2., ${TRAIL}.)), row), 0); }
      vec4 put(vec4 p) { return projectionMatrix * viewMatrix * vec4(p.x, p.z - (now - p.w) * lift, -p.y, 1.); }
      void main() {
        int row = gl_InstanceID / ${TRAIL}; float i = float(gl_InstanceID - row * ${TRAIL});
        if (i >= count - 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 p = at(i, row), q = at(i + 1., row), a = put(p), b = put(q);
        vec2 along = normalize((b.xy / b.w - a.xy / a.w) * view + 1e-5), side = vec2(-along.y, along.x);
        vec4 o = position.x < .5 ? a : b; float age = (now - (position.x < .5 ? p.w : q.w)) / fade;
        float l = clamp(1. - age, 0., 1.);
        o.xy += side * position.y * wide * (.35 + .65 * l) * 2. / view * o.w;
        if (a.w < .02 || b.w < .02) o = vec4(2., 2., 2., 1.);
        c = vec4(hues[row], l * l); s = position.y; gl_Position = o;
      }`,
    fragmentShader: "varying vec4 c; varying float s; void main() { float e = 1. - s * s; gl_FragColor = vec4(c.rgb * c.a * e * 1.5, 1.); }",
  }));
  ribbons.frustumCulled = false;
  scene.add(ribbons);

  // Twins: the same three bodies, started a hair's breadth away.
  const MOST = 60, twinSpots = new Float32Array(MOST * 9), twinTints = new Float32Array(MOST * 9);
  for (let i = 0; i < MOST * 3; i++) twinTints.set(new THREE.Color(HUES[i % 3]).toArray(), i * 3);
  const twinShape = new THREE.BufferGeometry();
  twinShape.setAttribute("position", new THREE.BufferAttribute(twinSpots, 3));
  twinShape.setAttribute("color", new THREE.BufferAttribute(twinTints, 3));
  const twins = new THREE.Points(twinShape, new THREE.PointsMaterial({ size: phone ? 4 : 5, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  twins.frustumCulled = false;
  scene.add(twins);

  // The planet, lit by the real suns.
  const lamps = HUES.map((h) => new THREE.PointLight(new THREE.Color(h).lerp(new THREE.Color("#fff"), 0.4), 1.4, 0, 1.6));
  lamps.forEach((l, i) => suns[i].add(l));
  const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(0.034, 4), new THREE.MeshStandardMaterial({ color: "#5fb4d6", roughness: 0.8 }));
  scene.add(planet, new THREE.AmbientLight("#8877cc", 0.25));

  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new EffectPass(camera, new BloomEffect({ intensity: 1.25, luminanceThreshold: 0.55, luminanceSmoothing: 0.4, mipmapBlur: true, radius: 0.72 }), new SMAAEffect(), new VignetteEffect({ darkness: 0.55, offset: 0.25 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

  let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 2);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    composer.setSize(w, h, false);
    ribbonUniforms.view.value.set(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 58 : 42;
    camera.setViewOffset(w, h, w < 1000 ? 0 : -w * 0.09, h * (w < h ? 0.06 : 0.07), w, h); // room for the words and the controls
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    scene, camera, controls, suns, ribbonUniforms, sheetUniforms, twinSpots, twinShape, twins, planet, path, picture, clock,
    render: (dt) => composer.render(dt),
    // Fewer pixels for a graphics card that cannot keep up.
    ease() { if (ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.8); resize(); } },
  };
}
