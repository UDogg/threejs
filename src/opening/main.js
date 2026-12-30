import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import * as THREE from "three";
import { BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, NoiseEffect, BlendFunction, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import content from "../content/portfolio.json";
import { createSystem, ORBITS } from "../lib/threebody";
import { BlueprintEffect, facing } from "./blueprint";
import { createCity, createTrain } from "./city";
import { createScore } from "./score";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches, phone = matchMedia("(max-width: 799px)").matches;
const sentence = (text = "") => text.split(/(?<=[.!?])\s/)[0];
const project = (name) => content.projects.find((p) => p.name === name);
const job = content.experiences[0], study = content.education[0];

// Played over the portfolio, leaving means closing. On its own, links are links.
if (window.parent !== window) {
  const close = () => window.parent.postMessage("film:close", window.location.origin);
  for (const a of document.querySelectorAll("a")) {
    if (a.getAttribute("href") === "/") a.addEventListener("click", (e) => { e.preventDefault(); close(); });
    else a.target = "_top";
  }
  document.querySelector(".home").textContent = "Back to the portfolio";
  addEventListener("keydown", (e) => e.key === "Escape" && close());
}

/* ---------------------------------------------------------------- the plot */
// The score runs at 150 beats a minute in 3/4, and every city gets eight bars of it.
const BAR = 1.2, PHRASE = BAR * 8, END = 104, SUN = [-6, 10.5, -4];
const about = (name) => sentence(project(name)?.description), story = (name) => [`/projects/${name.toLowerCase()}/`, "how it works"];
// shots: seconds after the city starts, then angle, distance, height and what height to look at.
const CITIES = [
  { name: "university", at: [-19.5, -10.2], ground: 0.46, gears: [[0, 48, 2.9], [1, 18, 4.1], [0, 24, 0.1], [3, 12, -0.9]], title: "Penn State", text: `${study.degree}, ${study.date.replace(/[A-Z][a-z]+ /g, "").replace(" - ", " to ")}`,
    shots: [[0.6, 1.05, 7.6, 2.4, 0.9], [4, 1.75, 7, 3, 1.5], [7.8, 2.2, 8.8, 4.4, 1.7]], way: [-14.5, 5.6, 1, -16, 0.8, -3] },
  { name: "memanalyzer", at: [-16.9, 4.8], ground: 0.46, gears: [[0, 36, 2.6], [1, 24, 3.6], [0, 48, 0.4], [3, 12, 1.7]], title: "MemAnalyzer", text: about("MemAnalyzer"), link: story("MemAnalyzer"),
    shots: [[2.6, 1.95, 7.6, 2.6, 1.3], [7.8, 1.1, 8, 4.4, 1.5]], way: [-8.5, 5.2, 4.6, -9.4, 0.8, -4] },
  { name: "distkv", at: [-8.8, -6.4], ground: 0.06, gears: [[0, 36, 3.5], [1, 24, 4.4], [0, 48, 0.7], [3, 12, 1.9]], title: "DistKV", text: about("DistKV"), link: story("DistKV"),
    shots: [[2.8, 1.2, 7.6, 2.8, 1.4], [7.6, 0.35, 7.6, 4.8, 1.5]], way: [0.5, 5.4, -2.4, 3.2, 0.9, -11] },
  { name: "siegeseal", at: [3.4, -11.4], ground: 0.46, gears: [[0, 24, 2.4], [1, 36, 3.2], [0, 48, 4.4], [3, 18, 5.4]], title: "SiegeSeal", text: about("SiegeSeal"), link: story("SiegeSeal"),
    shots: [[3.2, 1.45, 8.6, 2.6, 1.7], [7.6, 0.75, 9.4, 4.6, 1.9]], way: [9.6, 4.8, 1.2, 10.4, 1, -7.2] },
  { name: "babel", at: [11.2, -7.6], ground: 0.46, gears: [[0, 36, 5.1], [1, 18, 4.2], [0, 24, 1.3], [3, 12, 2.1]], title: "Babel Bazaar", text: about("Babel Bazaar"), link: [project("Babel Bazaar")?.source_code_link, "see the code"],
    shots: [[2.6, 1.7, 8, 2.6, 1.6], [7.6, 2.3, 9, 4.6, 1.8]], way: [14.6, 4.4, 2, 17.2, 0.9, -4.2] },
  { name: "mumbai", at: [18.6, -4.9], ground: 0.46, gears: [[0, 48, 5.7], [1, 12, 0.9], [0, 36, 0.5], [3, 24, -0.4]], title: "Mumbai", text: `${job.title} at ${job.company_name}`.replace(/ (Pvt\.?|Private) .*$/, ""),
    shots: [[3, 1.35, 6.9, 2.1, 1.3], [7.6, 0.75, 8.6, 4.2, 1.6]], way: [24.4, 4.6, 7.4, 27.4, 0.9, 1.6] },
  { name: "forgekey", at: [27.8, 0.7], ground: 0.3, gears: [[0, 48, 2.5], [1, 18, 1.7], [0, 24, 4.4], [3, 12, 5.3]], title: "ForgeKey", text: about("ForgeKey"), link: [project("ForgeKey")?.source_code_link, "open it"],
    shots: [[2.4, 1.2, 8.2, 2.4, 1.7], [7.4, 1.8, 10.6, 4.2, 2.5]], way: [20.5, 6.4, 12.4, 17.4, 1, 4.4] },
  { name: "ensuretech", at: [17.4, 4.4], ground: 0.06, size: 1.14, bars: 9, gears: [[0, 48, 2.7], [1, 24, 3.7], [0, 36, 5.9], [3, 18, 0.9]], title: "Ensuretech", text: `My biggest project. ${about("Ensuretech")}`, link: [project("Ensuretech")?.source_code_link, "visit the site"],
    shots: [[2.4, 1.25, 9.4, 2.4, 1.9], [6.6, 1.8, 10.2, 2.9, 2.6], [10.4, 2.3, 14.4, 5.6, 2.9], [14, 2.1, 16.5, 8.4, 2.8]] },
];
CITIES.forEach((c, i) => { c.from = PHRASE * (i + 1); c.to = c.from + BAR * (c.bars ?? 6); c.size ??= 0.82; });
const LAST = CITIES.at(-1), OUTRO = LAST.from + BAR * 12;
const CAPTIONS = [
  { from: 1.6, to: 6.8, title: content.contact.fullName, text: "", big: true },
  ...CITIES.map((c, i) => ({ from: c.from + 2.2, to: c === LAST ? OUTRO - 0.4 : c.to + 1.4, title: c.title, text: c.text, right: i % 2 === 1 })),
  { from: OUTRO + 2.6, to: END + 1, title: content.contact.fullName, text: content.hero.tagline, big: true, last: true },
];
const round = (city, angle, far, high, look = 1.5) => ({ p: [city.at[0] + Math.cos(angle) * far, city.ground + high, city.at[1] + Math.sin(angle) * far], l: [city.at[0], city.ground + look, city.at[1]] });
const FLIGHT = [
  { t: 0, p: [SUN[0] + 1.1, SUN[1] + 0.5, SUN[2] + 2.6], l: SUN },
  { t: 3.5, p: [SUN[0] + 3.4, SUN[1] + 1.4, SUN[2] + 4.4], l: SUN },
  { t: 7, p: [-13, 9, 2], l: [-17, 1, -9] },
  ...CITIES.flatMap((c) => [
    ...c.shots.map(([after, ...shot]) => ({ t: c.from + after, ...round(c, ...shot) })),
    ...(c.way ? [{ t: c.from + PHRASE + 0.1, p: c.way.slice(0, 3), l: c.way.slice(3) }] : []),
  ]),
  { t: OUTRO + 5, p: [8, 24, 17], l: [3, 0, -2] },
  { t: END, p: [2.5, 41, 25], l: [2.5, 0, 0.6] },
];
// A smooth way through all the points, with a steady pace across uneven gaps.
function along(time, key, out) {
  let i = FLIGHT.findIndex((k) => k.t > time) - 1;
  if (i < 0) i = time <= 0 ? 0 : FLIGHT.length - 2;
  const a = FLIGHT[i], b = FLIGHT[i + 1], u = Math.min(1, (time - a.t) / (b.t - a.t)), span = b.t - a.t;
  const pace = (n, c) => { const x = FLIGHT[n - 1], y = FLIGHT[n + 1]; return x && y ? (y[key][c] - x[key][c]) / (y.t - x.t) : 0; };
  const u2 = u * u, u3 = u2 * u;
  return out.set(...[0, 1, 2].map((c) => (2 * u3 - 3 * u2 + 1) * a[key][c] + (u3 - 2 * u2 + u) * span * pace(i, c) + (3 * u2 - 2 * u3) * b[key][c] + (u3 - u2) * span * pace(i + 1, c)));
}

/* ---------------------------------------------------------------- the set */
const canvas = $("film");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: "high-performance" });
} catch {
  $("loading").innerHTML = 'Your browser can\'t draw 3D graphics here. <a href="/">Go to the portfolio</a>';
  throw new Error("No WebGL");
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);
scene.background = new THREE.Color("#0a0608");
scene.fog = new THREE.Fog("#0a0608", 20, 62);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.34;
const key = new THREE.DirectionalLight("#ffd9a3", 3.4), sunlight = new THREE.PointLight("#ffb060", 60, 40, 1.7), cool = new THREE.DirectionalLight("#6f86ff", 0.45);
key.castShadow = true;
key.shadow.mapSize.setScalar(phone ? 1024 : 2048);
key.shadow.bias = -0.0006;
key.shadow.normalBias = 0.03;
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
cool.position.set(-20, 14, -30);
sunlight.position.set(...SUN);
scene.add(key, key.target, sunlight, cool);

const dust = new THREE.BufferGeometry(), specks = [];
for (let i = 0; i < 1400; i++) specks.push((Math.random() - 0.5) * 60, Math.random() * 12 + 0.8, -5 + (Math.random() - 0.5) * 26);
dust.setAttribute("position", new THREE.Float32BufferAttribute(specks, 3));
const motes = new THREE.Points(dust, new THREE.PointsMaterial({ color: "#ffc98a", size: 0.028, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(motes);

const focus = new THREE.Vector3();
const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
composer.addPass(new RenderPass(scene, camera));
const drawing = new EffectPass(camera, new BlueprintEffect());
drawing.enabled = false;
composer.addPass(drawing);
let blur = null, soft = null;
if (!phone) {
  blur = new DepthOfFieldEffect(camera, { worldFocusDistance: 8, worldFocusRange: 9, bokehScale: 3.2, resolutionScale: 0.5 });
  blur.target = focus;
  soft = new EffectPass(camera, blur);
  composer.addPass(soft);
}
const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
grain.blendMode.opacity.value = 0.12;
composer.addPass(new EffectPass(camera, new BloomEffect({ intensity: 0.9, luminanceThreshold: 0.9, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.7 }), new SMAAEffect(), grain, new VignetteEffect({ darkness: 0.62, offset: 0.28 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));

let ratio = Math.min(devicePixelRatio, phone ? 1.4 : 1.75);
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(ratio);
  composer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = THREE.MathUtils.clamp(36 / Math.min(1, camera.aspect / 1.25), 36, 64);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

const names = [...CITIES.map((c) => c.name), "chart", "sky", "gears"], amounts = {};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = (name) => new Promise((done, fail) => loader.load(`/models/opening/${name}.glb`, done, (e) => {
  amounts[name] = e.total ? e.loaded / e.total : 0;
  $("loading-count").textContent = Math.round((Object.values(amounts).reduce((a, b) => a + b, 0) / names.length) * 100);
}, fail));

const rings = [], suns = [], eight = createSystem({ ...ORBITS[0], tolerance: 1e-9 });
function furnish(models) {
  const { chart, sky, gears } = models, wheels = {};
  const done = new Set();
  const sharp = (o) => {
    const map = o.isMesh && o.material.map;
    if (!map || done.has(map)) return;
    done.add(map);
    map.anisotropy = 8;
    if (!phone) return;
    const half = document.createElement("canvas"); // a quarter of the memory
    half.width = map.image.width / 2;
    half.height = map.image.height / 2;
    half.getContext("2d").drawImage(map.image, 0, 0, half.width, half.height);
    map.image.close?.();
    map.image = half;
  };
  chart.scene.traverse((o) => { sharp(o); if (o.isMesh) { o.receiveShadow = true; o.castShadow = !/^sea/.test(o.name); } });
  scene.add(chart.scene);
  gears.scene.traverse((o) => { if (o.isMesh) { sharp(o); const z = /gear(\d+)/.exec(o.name) ?? /gear(\d+)/.exec(o.parent.name); if (z) wheels[z[1]] = o; } });
  for (const city of CITIES) {
    models[city.name].scene.traverse(sharp);
    city.town = createCity(models[city.name], { quavers: (city.bars ?? 6) * 6 });
    city.train = createTrain(wheels, 76, city.gears.map(([from, z, at]) => ({ from, z, at })));
    city.root = new THREE.Group();
    city.root.add(city.town.group, city.train.group);
    city.root.position.set(city.at[0], 0, city.at[1]);
    city.root.scale.setScalar(city.size);
    scene.add(city.root);
  }
  // The lamp over the table: three rings, and three suns on a figure eight.
  sky.scene.traverse((o) => { if (o.isMesh) rings.push(o); });
  rings.sort((a, b) => a.name.localeCompare(b.name));
  sky.scene.position.set(...SUN);
  scene.add(sky.scene);
  for (const hue of ["#ff8a4c", "#ffc05a", "#ffe08a"]) {
    const sun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(hue).multiplyScalar(4) }));
    suns.push(sun);
    sky.scene.add(sun);
  }
}

/* ---------------------------------------------------------------- the film */
const shift = new THREE.Vector2(), look = new THREE.Vector3(), aim = new THREE.Vector3(), sight = new THREE.Frustum(), seen = new THREE.Matrix4(), whole = new THREE.Sphere();
const ease = (u) => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
let apart = 0, time = 0, playing = false, free = false, ready = false, clock = 0, ended = false;
const score = createScore("/media/opening-score.mp3");

function pose(dt) {
  for (const c of CITIES) {
    const done = Math.min(THREE.MathUtils.clamp((time - c.from) / (c.to - c.from), 0, 1), 1 - apart * 0.98), up = ease(done / 0.3), turn = -(1 - ease(done)) * 1.9;
    c.root.position.y = c.ground - (1 - up) * 0.62 * c.size;
    c.town.group.rotation.y = turn;
    c.train.turn(turn);
    c.standing = done > 0;
    c.town.build(done, clock);
  }
  rings.forEach((ring, i) => ring.rotation.set(0.5 + i * 0.6 + clock * [0.13, -0.19, 0.26][i], clock * [0.2, 0.15, -0.22][i], i * 0.9));
  eight.advance(eight.time + dt * 0.9, 400);
  suns.forEach((sun, i) => sun.position.set(eight.state[i * 3] * 0.8, eight.state[i * 3 + 1] * 0.8, 0));
  motes.position.set(Math.sin(clock * 0.07) * 0.8, Math.sin(clock * 0.11) * 0.3, 0);
  if (!free) {
    along(time, "p", camera.position);
    along(time, "l", look);
    camera.lookAt(look);
  } else look.copy(controls.target);
  // The city stands clear of its caption: beside it, or below it on a phone.
  const word = free ? null : CAPTIONS.find((c) => time >= c.from - 1.2 && time < c.to + 0.4), tall = camera.aspect < 1;
  const over = !word || word.big ? 0 : word.right ? 1 : -1;
  shift.x += ((tall ? 0 : over * (word === CAPTIONS.at(-2) ? 0.26 : 0.16)) - shift.x) * (dt ? Math.min(1, dt * 1.6) : 1);
  shift.y += ((free ? (tall ? 0.15 : 0.08) : tall && over ? -0.09 : 0) - shift.y) * (dt ? Math.min(1, dt * 1.6) : 1);
  const broad = canvas.clientWidth, high = canvas.clientHeight;
  camera.setViewOffset(broad, high, shift.x * broad, shift.y * high, broad, high);
  // Cities out of sight are not drawn.
  camera.updateMatrixWorld();
  sight.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const c of CITIES) c.root.visible = c.standing && sight.intersectsSphere(whole.set(aim.set(c.at[0], 2, c.at[1]), 6.5 * c.size));
  focus.copy(look);
  if (blur) { // a shallow focus near the table, none from high above
    const far = camera.position.distanceTo(look);
    blur.cocMaterial.worldFocusRange = far * (far > 13 ? 3 : 1.05);
  }
  scene.fog.near = Math.max(20, camera.position.distanceTo(look));
  scene.fog.far = scene.fog.near + 42;
  key.target.position.copy(look).setY(0);
  key.position.copy(key.target.position).add(aim.set(5.5, 13, 7));
  const wide = camera.position.distanceTo(look) > 13 ? 26 : 8;
  if (key.shadow.camera.right !== wide) { Object.assign(key.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide }); key.shadow.camera.updateProjectionMatrix(); }
}

let blueprint = false;
const kept = new Map(); // the real surfaces, while the blueprint is up
function setBlueprint(next) {
  if (next === blueprint || !ready) return;
  blueprint = drawing.enabled = next;
  if (soft) soft.enabled = !next;
  motes.visible = !next;
  $("blueprint").setAttribute("aria-pressed", next);
  scene.traverse((o) => {
    if (!o.isMesh || suns.includes(o)) return;
    if (next) { kept.set(o, o.material); o.material = facing; } else o.material = kept.get(o) ?? o.material;
  });
}

let shown = null;
function words() {
  const next = free ? null : CAPTIONS.find((c) => time >= c.from && time < c.to) ?? null;
  if (next === shown) return;
  shown = next;
  const box = $("caption");
  box.classList.toggle("on", !!next);
  $("ending").hidden = !next?.last;
  if (!next) return;
  box.classList.toggle("right", !!next.right);
  box.classList.toggle("big", !!next.big);
  box.classList.toggle("last", !!next.last);
  $("caption-title").textContent = next.title;
  $("caption-text").textContent = next.text;
}

const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enabled: false, enableDamping: true, minDistance: 4, maxDistance: 52, maxPolarAngle: 1.45, enablePan: false });
let last = 0, slow = 0, flight = null;
function frame(now) {
  requestAnimationFrame(frame);
  const passed = (now - last) / 1000 || 0.016, dt = Math.min(passed, 0.1);
  last = now;
  if (document.hidden) return;
  slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 50 && ratio > 0.7) { slow = 0; ratio = Math.max(0.7, ratio * 0.8); resize(); }
  if (!still || playing || free) clock += dt;
  if (playing) {
    const heard = score.time;
    time = Math.min(END, heard === null ? time + dt : Math.abs(heard - time - passed) > 0.3 ? heard : time + passed + (heard - time - passed) * 0.08);
    if (time === END && !ended) { ended = true; setPlaying(false); }
  }
  if (flight) {
    flight.u = Math.min(1, flight.u + dt / (still ? 0.01 : 1.8));
    const u = ease(flight.u);
    controls.target.lerpVectors(flight.look, flight.toLook, u);
    camera.position.lerpVectors(flight.p, flight.toP, u);
    camera.position.y += Math.sin(u * Math.PI) * 2.5;
    if (flight.u === 1) flight = null;
  }
  if (free) controls.update();
  score.follow(time, playing, time === END && !free);
  pose(dt);
  words();
  $("seek").value = time;
  composer.render(dt);
}

function setPlaying(next) {
  playing = next;
  $("play").textContent = free ? "Back to the film" : playing ? "Pause" : time >= END ? "Play again" : "Play";
}
function setFree(next) {
  if (free === next) return;
  if (next) { along(time, "l", controls.target); setPlaying(false); }
  free = controls.enabled = next;
  flight = null;
  if (!next) setPlaying(false);
  $("look").setAttribute("aria-pressed", next);
  $("tools").hidden = !next;
  $("seek").hidden = $("sound").hidden = next;
  $("play").textContent = next ? "Back to the film" : $("play").textContent;
  if (!next) { $("apart").value = 0; apart = 0; }
}
function seek(to) { setFree(false); time = to; score.seek(to); ended = to >= END; setPlaying(playing); }
$("play").addEventListener("click", () => {
  const go = !playing;
  setFree(false);
  if (go && time >= END) { time = 0; ended = false; score.seek(0); }
  setPlaying(go);
});
$("seek").max = END;
$("seek").addEventListener("input", (e) => seek(Number(e.target.value)));
const heard = () => { $("sound").textContent = score.on ? "Sound off" : "Sound on"; };
$("sound").addEventListener("click", () => { score.set(!score.on); heard(); });
score.refused = heard;
$("apart").addEventListener("input", (e) => {
  apart = Number(e.target.value);
  time = END; ended = true; setPlaying(false); // everything stands, so that it can come apart
});
$("blueprint").addEventListener("click", () => setBlueprint(!blueprint));
$("look").addEventListener("click", () => setFree(!free));
canvas.addEventListener("pointerdown", (e) => {
  if (!ready || free) return;
  const from = [e.clientX, e.clientY];
  const moved = (m) => { if (Math.hypot(m.clientX - from[0], m.clientY - from[1]) > 8) { stop(); setFree(true); canvas.dispatchEvent(new PointerEvent("pointerdown", m)); } };
  const stop = () => { canvas.removeEventListener("pointermove", moved); removeEventListener("pointerup", stop); };
  canvas.addEventListener("pointermove", moved);
  addEventListener("pointerup", stop);
});
for (const city of [...CITIES, { title: "Whole map" }]) {
  const b = document.createElement("button");
  Object.assign(b, { type: "button", textContent: city.title });
  b.addEventListener("click", () => {
    time = END; ended = true; setPlaying(false);
    const to = city.at ? round(city, 1.2, 9.7 * city.size, 4.9 * city.size, 1.8 * city.size) : FLIGHT.at(-1);
    flight = { u: 0, p: camera.position.clone(), look: controls.target.clone(), toP: new THREE.Vector3(...to.p), toLook: new THREE.Vector3(...to.l) };
    $("more").hidden = !city.link;
    if (city.link) { $("more").href = city.link[0]; $("more").textContent = `${city.title}: ${city.link[1]}`; }
  });
  $("places").insertBefore(b, $("more"));
}

Promise.all(names.map(async (name) => [name, await load(name)])).then(async (list) => {
  furnish(Object.fromEntries(list));
  await document.fonts.load('900 1em "Archivo Variable"').catch(() => {});
  if (still) { time = END; ended = true; }
  for (const c of CITIES) c.root.visible = true; // so that every surface is ready before the first frame
  pose(0);
  composer.render(0);
  ready = true;
  document.body.classList.add("ready");
  setPlaying(!still);
  if (window.parent !== window && !still) { score.set(true); heard(); } // someone pressed "Watch the opening"
  if (import.meta.env.DEV) window.reel = { free() { setFree(true); }, at(t, dt = 0) { playing = false; time = t; clock = t; pose(dt); words(); composer.render(0); } };
  requestAnimationFrame((now) => { last = now; frame(now); });
}).catch((error) => {
  console.error(error);
  $("loading").innerHTML = 'The models did not arrive. <a href="">Try again</a> or <a href="/">go to the portfolio</a>.';
});
