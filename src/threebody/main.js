import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import * as THREE from "three";
import { centred, createSystem, dropped, escaped, ORBITS } from "../lib/threebody";
import { createMap } from "./map";
import { createSpace, HUES, TRAIL } from "./space";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const NAMES = ["Orange", "Violet", "Yellow"];
const TWINS = 60, APART = 1e-6;

let space = null;
try {
  space = createSpace($("space"));
} catch {
  $("space").remove();
  $("nogl").hidden = false;
}

/* ---------------------------------------------------------------- the run */
let start = null, system = null, first = 0, head = 0, count = 0, gone = -1, twins = [], planet = null, held = null, frozen = 0;
let playing = !still, speed = 1, tilt = 0, view = "free", fit = 3, twinsOn = false, planetOn = false;

function begin(next = start) {
  start = next;
  const masses = [...start.masses], state = centred(start.state, masses);
  if (tilt) { state[11] += tilt / masses[0]; state[14] -= tilt / masses[1]; } // out of the plane, without a drift
  system = createSystem({ masses, state, tolerance: 1e-12 });
  first = system.energy();
  head = count = 0; gone = -1; frozen = 0;
  mark(system);
  addTwins();
  addPlanet();
  say("");
}

function mark({ state: s, time }) {
  if (!space) return;
  head = (head + 1) % TRAIL;
  count = Math.min(count + 1, TRAIL);
  for (let i = 0; i < 3; i++) space.path.set([s[i * 3], s[i * 3 + 1], s[i * 3 + 2], time], (i * TRAIL + head) * 4);
}

function stepped(sys) {
  const s = sys.state, at = (((head) % TRAIL)) * 4;
  let far = 0;
  for (let i = 0; i < 3; i++) far = Math.max(far, Math.abs(s[i * 3] - space.path[at + i * TRAIL * 4]) + Math.abs(s[i * 3 + 1] - space.path[at + i * TRAIL * 4 + 1]) + Math.abs(s[i * 3 + 2] - space.path[at + i * TRAIL * 4 + 2]));
  if (far > 0.022) mark(sys);
  if (planet) movePlanet(sys);
}

function addTwins() {
  twins = !twinsOn ? [] : Array.from({ length: TWINS }, () => {
    const state = Float64Array.from(system.state), a = Math.random() * Math.PI * 2;
    state[6] += Math.cos(a) * APART;
    state[7] += Math.sin(a) * APART;
    return createTwin(state);
  });
}
function createTwin(state) {
  const twin = createSystem({ masses: system.masses, state, tolerance: 1e-10 });
  twin.time = system.time;
  return twin;
}
const apart = (twin) => Math.max(...[0, 3, 6].map((i) => Math.hypot(...[0, 1, 2].map((n) => twin.state[i + n] - system.state[i + n]))));

/* The planet weighs nothing: the suns pull it and it pulls nobody. */
const warmth = [0, 0, 0];
function addPlanet() {
  planet = null;
  if (!planetOn) return;
  const s = system.state, m = system.masses[2], r = 0.16, v = Math.sqrt(m / r);
  planet = { p: [s[6] + r, s[7], s[8]], v: [s[15], s[16] + v, s[17] + v * 0.15], time: system.time, heat: 1, born: system.time, end: null, unit: 0 };
  planet.unit = light(planet);
}
function light({ p }) {
  let sum = 0;
  for (let i = 0; i < 3; i++) {
    const d2 = (p[0] - system.state[i * 3]) ** 2 + (p[1] - system.state[i * 3 + 1]) ** 2 + (p[2] - system.state[i * 3 + 2]) ** 2;
    warmth[i] = system.masses[i] ** 3.5 / Math.max(d2, 1e-6);
    sum += warmth[i];
  }
  return sum;
}
function movePlanet(sys) {
  if (planet.end) return;
  const s = sys.state, whole = sys.time - planet.time, parts = Math.max(1, Math.ceil(whole / 0.002)), dt = whole / parts;
  planet.time = sys.time;
  for (let n = 0; n < parts; n++) {
    for (let i = 0; i < 3; i++) planet.p[i] += (planet.v[i] * dt) / 2;
    for (let b = 0; b < 3; b++) {
      const back = (parts - n - 0.5) * dt; // where the sun was at this moment
      const d = [0, 1, 2].map((i) => s[b * 3 + i] - s[b * 3 + i + 9] * back - planet.p[i]);
      const r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      if (r2 < 0.018 ** 2) return (planet.end = `fell into the ${NAMES[b].toLowerCase()} sun`);
      const k = (sys.masses[b] * dt) / (r2 * Math.sqrt(r2));
      for (let i = 0; i < 3; i++) planet.v[i] += d[i] * k;
    }
    for (let i = 0; i < 3; i++) planet.p[i] += (planet.v[i] * dt) / 2;
  }
  planet.heat += (light(planet) / planet.unit - planet.heat) * Math.min(1, whole * 6);
  if (Math.hypot(...planet.p) > 25) planet.end = "was thrown into the dark";
}

/* ---------------------------------------------------------------- words */
let said = "";
function say(text) { if (text !== said) $("news").textContent = said = text; }
const small = (v) => (v < 1e-3 ? v.toExponential(0).replace("e-", " × 10⁻").replace(/⁻(\d+)$/, (_, d) => "⁻" + [...d].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")) : v.toPrecision(2));
function report() {
  $("time").textContent = system.time.toFixed(1);
  $("drift").textContent = small(Math.max(Math.abs((system.energy() - first) / first), 1e-16));
  const level = twins.filter((t) => t.time === system.time); // some lag for a moment after a close pass
  if (level.length) {
    const gaps = level.map(apart).sort((a, b) => a - b), gap = gaps[gaps.length >> 1];
    $("gap").textContent = gap > 1 ? gap.toFixed(1) : small(Math.max(gap, 1e-9));
    $("gap-note").textContent = gap < 0.05 ? "Still one system to the eye." : gap < 0.6 ? "They are coming apart." : "The forecast is worthless now.";
  }
  if (planet) {
    const c = 288 * planet.heat ** 0.25 - 273;
    $("weather").textContent = planet.end ? `Your planet ${planet.end} after ${(planet.time - planet.born).toFixed(1)}.` : `${c > 70 || c < -40 ? "Chaotic Era" : "Stable Era"}, ${Math.round(c)} °C`;
  }
  if (gone < 0 && !start.quiet) {
    gone = escaped(system.state, system.masses);
    if (gone >= 0) say(`${NAMES[gone]} was thrown out at ${system.time.toFixed(1)} and will never come back. The other two are left as a pair, which is easy to predict.`);
  }
}

/* ---------------------------------------------------------------- frames */
const middle = new THREE.Vector3(), spot = new THREE.Vector3(), looking = new THREE.Vector3(), want = new THREE.Vector3();
const place = (s, i, out) => out.set(s[i * 3], s[i * 3 + 2], -s[i * 3 + 1]);
let last = 0, seen = true, slow = 0, told = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000 || 0.016, 0.1);
  last = now;
  if (!seen || document.hidden) return;
  slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 45) { slow = 0; space.ease(); }
  tick(dt);
  if (now - told > 120) { told = now; report(); }
}
function tick(dt) {
  if (playing && !held) {
    const before = system.time;
    system.advance(system.time + dt * speed * 0.8, 1600, stepped);
    frozen = system.time - before < 1e-6 ? frozen + 1 : 0;
    if (frozen > 120) { playing = false; paused(); say("Two suns have all but collided. Real ones would have merged here."); }
    for (const t of twins) t.advance(system.time, 220);
  }
  draw(dt);
}

function draw(dt) {
  const s = system.state, { suns, ribbonUniforms: ribbon, sheetUniforms: sheet } = space;
  space.clock.value += dt;
  // Follow what is still together.
  middle.set(0, 0, 0);
  let total = 0, reach = 0;
  for (let i = 0; i < 3; i++) if (i !== gone) { middle.addScaledVector(place(s, i, spot), system.masses[i]); total += system.masses[i]; }
  middle.divideScalar(total);
  for (let i = 0; i < 3; i++) if (i !== gone) reach = Math.max(reach, place(s, i, spot).distanceTo(middle));
  const now = Math.min(Math.max(reach * 2.25, gone < 0 ? 2.6 : 1.4), 26) * Math.min(1.7, Math.max(1, 1.1 / space.camera.aspect)); // narrow screens step back
  const old = fit;
  fit += (now - fit) * Math.min(1, dt * (now > fit ? 1.8 : 0.6));
  for (let i = 0; i < 3; i++) {
    place(s, i, suns[i].position);
    suns[i].scale.setScalar(0.075 * Math.cbrt(system.masses[i]) * Math.max(1, Math.sqrt(fit / 3)) * (view === "sky" ? 0.55 : 1));
    sheet.a.value[i].set(suns[i].position.x, suns[i].position.y, suns[i].position.z, system.masses[i] / Math.max(1, total / 3));
  }
  sheet.middle.value.set(middle.x, middle.z);
  sheet.size.value = fit * 5;
  sheet.shown.value += ((view === "braid" || view === "sky" ? 0 : 1) - sheet.shown.value) * Math.min(1, dt * 4);
  ribbon.lift.value += ((view === "braid" ? 0.3 : 0) - ribbon.lift.value) * Math.min(1, dt * 3);
  ribbon.fade.value += ((view === "braid" ? 26 : 12) - ribbon.fade.value) * Math.min(1, dt * 3);
  for (let i = 0; i < 3; i++) space.path.set([s[i * 3], s[i * 3 + 1], s[i * 3 + 2], system.time], (i * TRAIL + ((head + 1) % TRAIL)) * 4); // the live end
  ribbon.head.value = (head + 1) % TRAIL;
  ribbon.count.value = Math.min(count + 1, TRAIL);
  ribbon.now.value = system.time;
  space.picture.needsUpdate = true;
  space.twins.visible = twins.length > 0;
  twins.forEach((t, n) => { for (let i = 0; i < 3; i++) space.twinSpots.set([t.state[i * 3], t.state[i * 3 + 2], -t.state[i * 3 + 1]], (n * 3 + i) * 3); });
  space.twinShape.attributes.position.needsUpdate = true;
  space.planet.visible = !!planet && !planet.end && view !== "sky";
  if (planet) space.planet.position.set(planet.p[0], planet.p[2], -planet.p[1]);

  const { camera, controls } = space;
  if (view === "sky" && planet && !planet.end) { // standing on the planet, facing the brightest suns
    light(planet);
    want.set(0, 0, 0);
    const sum = warmth[0] + warmth[1] + warmth[2];
    for (let i = 0; i < 3; i++) want.addScaledVector(spot.copy(suns[i].position).sub(space.planet.position).normalize(), warmth[i] / sum);
    looking.lerp(want.normalize(), Math.min(1, dt * 1.6));
    camera.position.copy(space.planet.position);
    camera.lookAt(spot.copy(camera.position).add(looking));
  } else {
    const target = spot.copy(middle);
    if (view === "braid") target.y -= fit * 0.32;
    want.copy(camera.position).sub(controls.target);
    if (old) want.multiplyScalar(fit / old);
    controls.target.lerp(target, Math.min(1, dt * 4));
    camera.position.copy(controls.target).add(want);
    controls.autoRotate = playing && !still;
    controls.autoRotateSpeed = 0.35;
    controls.update(dt);
  }
  space.render(dt);
}

/* ---------------------------------------------------------------- controls */
function paused() { $("play").textContent = playing ? "Pause" : "Play"; }
function setView(next) {
  if (view === "sky" && next !== "sky" && space) { // step back out to a wide view
    space.camera.position.copy(space.controls.target).add(want.set(0, 0.62, 0.9).multiplyScalar(fit * 1.6));
    space.camera.up.set(0, 1, 0);
  }
  view = next;
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
}
function masses() {
  for (let i = 0; i < 3; i++) {
    $(`m${i}`).value = start.masses[i];
    $(`m${i}-out`).textContent = Number(start.masses[i]).toFixed(1);
  }
}
function choose(orbit, note) {
  tilt = Number($("tilt").value);
  begin(orbit);
  masses();
  $("about").textContent = note ?? orbit.text;
  for (const b of document.querySelectorAll("[data-orbit]")) b.setAttribute("aria-pressed", b.dataset.orbit === orbit.id);
  if (still && space) { system.advance(orbit.period || 8, 40000, stepped); report(); }
}

for (const orbit of ORBITS) {
  const b = document.createElement("button");
  Object.assign(b, { type: "button", textContent: orbit.name });
  b.dataset.orbit = orbit.id;
  b.addEventListener("click", () => choose(orbit));
  $("orbits").append(b);
}
$("random").addEventListener("click", () => {
  const r = (n) => (Math.random() - 0.5) * n;
  const around = [0, 1, 2].map((i) => { const a = i * 2.09 + r(1.2), d = 0.7 + Math.random() * 0.7; return [d * Math.cos(a), d * Math.sin(a), 0]; });
  const push = [0, 1, 2].map(() => [r(1), r(1), 0]);
  choose({ id: "random", masses: [0, 1, 2].map(() => +(0.6 + Math.random() * 1.6).toFixed(1)), state: [...around.flat(), ...push.flat()], period: 0 }, "Three suns thrown down at random. Almost every start like this ends the same way: one is flung out and two are left dancing.");
});
$("play").addEventListener("click", () => { playing = !playing; frozen = 0; paused(); });
$("restart").addEventListener("click", () => { begin(); });
$("speed").addEventListener("input", (e) => { speed = 2 ** Number(e.target.value); $("speed-out").textContent = `${speed < 1 ? speed.toFixed(2) : speed.toFixed(1)}×`; });
$("tilt").addEventListener("input", (e) => { tilt = Number(e.target.value); $("tilt-out").textContent = tilt.toFixed(2); begin(); });
for (let i = 0; i < 3; i++) {
  $(`m${i}`).addEventListener("input", (e) => {
    const heavy = [...start.masses];
    heavy[i] = Number(e.target.value);
    begin({ ...start, id: "own", masses: heavy });
    masses();
    for (const b of document.querySelectorAll("[data-orbit]")) b.setAttribute("aria-pressed", false);
    $("about").textContent = "Your own system now. Change one mass a little and the pattern that repeated for ever falls apart.";
  });
}
$("twins").addEventListener("click", () => {
  twinsOn = !twinsOn;
  $("twins").setAttribute("aria-pressed", twinsOn);
  $("twin-report").hidden = !twinsOn;
  addTwins();
  if (system) report();
});
$("planet").addEventListener("click", () => {
  planetOn = !planetOn;
  $("planet").setAttribute("aria-pressed", planetOn);
  $("planet-report").hidden = $("sky").hidden = !planetOn;
  if (!planetOn && view === "sky") setView("free");
  addPlanet();
  report();
});
for (const b of document.querySelectorAll("[data-view]")) b.addEventListener("click", () => setView(b.dataset.view));
$("closer").addEventListener("click", () => zoom(0.75));
$("further").addEventListener("click", () => zoom(1.33));
function zoom(by) { space?.camera.position.sub(space.controls.target).multiplyScalar(by).add(space.controls.target); }

/* Take hold of a sun, move it, and let go to throw it. */
if (space) {
  const canvas = $("space"), ray = new THREE.Raycaster(), floor = new THREE.Plane(), hit = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const aim = (e) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), space.camera);
  };
  const near = (e) => {
    aim(e);
    let best = -1, least = e.pointerType === "touch" ? 0.05 : 0.032;
    space.suns.forEach((sun, i) => {
      const d = ray.ray.distanceToPoint(sun.position) / sun.position.distanceTo(space.camera.position);
      if (d < least) (least = d), (best = i);
    });
    return best;
  };
  canvas.addEventListener("pointerdown", (e) => {
    const i = view === "sky" ? -1 : near(e);
    if (i < 0) return;
    e.stopImmediatePropagation();
    canvas.setPointerCapture(e.pointerId);
    held = { i, path: [] };
    space.controls.enabled = false;
    floor.setFromNormalAndCoplanarPoint(up, space.suns[i].position);
  }, { capture: true });
  canvas.addEventListener("touchmove", (e) => held && e.preventDefault(), { passive: false });
  canvas.addEventListener("touchstart", (e) => held && e.preventDefault(), { passive: false });
  canvas.addEventListener("pointermove", (e) => {
    if (!held) return void (canvas.style.cursor = near(e) >= 0 ? "grab" : "");
    canvas.style.cursor = "grabbing";
    aim(e);
    if (!ray.ray.intersectPlane(floor, hit)) return;
    const s = system.state, i = held.i * 3;
    s[i] = hit.x; s[i + 1] = -hit.z;
    held.path.push([hit.x, -hit.z, e.timeStamp]);
    if (held.path.length > 6) held.path.shift();
  });
  const drop = (e) => {
    if (!held) return;
    const { i, path } = held;
    held = null;
    space.controls.enabled = true;
    if (path.length > 1) {
      const [x, y, t] = path[0], [u, v, w] = path.at(-1), took = Math.max(0.03, (w - t) / 1000);
      const rest = e.timeStamp - w > 90 ? 0 : 0.35, most = 2.5;
      const state = Float64Array.from(system.state);
      state[i * 3 + 9] = Math.max(-most, Math.min(most, ((u - x) / took) * rest));
      state[i * 3 + 10] = Math.max(-most, Math.min(most, ((v - y) / took) * rest));
      const kept = tilt;
      tilt = 0;
      begin({ id: "own", masses: [...system.masses], state, period: 0 });
      tilt = kept;
      $("about").textContent = "Your own throw. Restart plays it again from here.";
      for (const b of document.querySelectorAll("[data-orbit]")) b.setAttribute("aria-pressed", false);
    }
  };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(canvas);
}

/* ---------------------------------------------------------------- the map */
const board = $("map");
const map = createMap(board, { onStatus: (text) => { $("map-status").textContent = text; } });
const chosen = () => { $("spot").textContent = `Third body at ${map.spot.x.toFixed(map.zoom > 9 ? 5 : 2)}, ${map.spot.y.toFixed(map.zoom > 9 ? 5 : 2)}. Zoom ${map.zoom}×.`; $("whole").disabled = map.zoom === 1; $("deeper").disabled = map.zoom >= 3000; };
board.addEventListener("click", (e) => {
  const box = board.getBoundingClientRect();
  map.pick((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  chosen();
});
board.addEventListener("keydown", (e) => {
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (!way) return;
  e.preventDefault();
  map.nudge(way[0] * 0.02, way[1] * 0.02);
  chosen();
});
$("deeper").addEventListener("click", () => { map.closer(); chosen(); });
$("whole").addEventListener("click", () => { map.whole(); chosen(); });
$("launch").addEventListener("click", () => {
  const { x, y } = map.spot;
  $("tilt").value = 0; $("tilt-out").textContent = "0.00";
  choose({ id: "map", masses: [1, 1, 1], state: dropped(x, y), period: 0 }, "Let go from rest at the point you picked on the map.");
  playing = true; paused();
  document.querySelector(".stage").scrollIntoView({ behavior: still ? "auto" : "smooth" });
});
chosen();

choose(ORBITS[0]);
paused();
if (space) requestAnimationFrame(frame);
if (import.meta.env.DEV) window.bodies = { tick, begin, report };
