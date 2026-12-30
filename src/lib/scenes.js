import { paint } from "../components/Meme";
import { createWorld } from "./physics";
import { readServices, stopped } from "./services";

// The four things on the bench. Each scene has a world, the area of it to
// show ([left, top, right, bottom] in metres), tick() to run before every
// step and draw(ctx) in metres.
const INK = "#0d0a1c";
const CHALK = "#f4f0ff";
const QUIET = "#b3a9d6";
const HOT = [255, 106, 61];
const COLD = [0, 191, 255];
const REST = [120, 108, 170];
const FONT = "'Archivo Variable', Arial, sans-serif";
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;

const line = (ctx, a, b, color, width) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
};
const disc = (ctx, p, r, fill, stroke, width = 0.08) => {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  if (fill) (ctx.fillStyle = fill), ctx.fill();
  if (stroke) (ctx.strokeStyle = stroke), (ctx.lineWidth = width), ctx.stroke();
};
const write = (ctx, text, x, y, size, color, align = "center", weight = 650) => {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
};

/* ---------- Bridge ---------- */

export const SPAN = 24;
export const LONGEST = 6.1; // metres a single beam can reach
const STEEL = 40; // kg per metre
const LIMIT = 400e3; // newtons a beam survives when pulled
// Pushed, a long thin beam bends out of the way first (Euler buckling).
const crush = (length) => LIMIT * Math.min(1, (3 / length) ** 2);

const DECK = Array.from({ length: 7 }, (_, i) => [i * 4, 0]);
const ROAD = Array.from({ length: 6 }, (_, i) => [i, i + 1, 1]);
export const EXAMPLE = {
  joints: [...DECK, ...Array.from({ length: 6 }, (_, i) => [i * 4 + 2, -3])],
  beams: [...ROAD, ...Array.from({ length: 6 }, (_, i) => [[i, i + 7, 0], [i + 7, i + 1, 0]]).flat(), ...Array.from({ length: 5 }, (_, i) => [i + 7, i + 8, 0])],
};
export const BARE = { joints: DECK, beams: ROAD };

export const steelIn = ({ joints, beams }) =>
  beams.reduce((sum, [a, b]) => sum + Math.hypot(joints[a][0] - joints[b][0], joints[a][1] - joints[b][1]), 0) * STEEL;

export function bridge(design) {
  const world = createWorld({ damping: 4, floor: 7 });
  const points = design.joints.map(([x, y], i) => world.point(x, y, { mass: i === 0 ? 0 : 60 }));
  // One end is held, the other rests on a roller, as on a real bridge.
  world.link(points[6], world.point(SPAN, 60, { mass: 0 }), { hidden: true });
  design.beams.forEach(([a, b, road], index) => {
    const [p, q] = [points[a], points[b]];
    const length = Math.hypot(p.x - q.x, p.y - q.y);
    for (const end of [p, q]) if (end.w) end.w = 1 / (1 / end.w + (length * STEEL) / 2);
    world.link(p, q, { compliance: length / 2e8, road, index, strength: (l) => (l.force > 0 ? LIMIT : crush(l.rest)) });
  });

  const scene = {
    world, points, view: [-3.4, -7.4, SPAN + 3.4, 7.6], hand: 2e-5,
    truck: { tonnes: 10, x: -6, down: false, test: false, y: 0 },
    failure: null,
    peak: { use: 0, force: 0 },
  };
  world.onBreak = (l) => {
    scene.failure ??= { length: l.rest, pulled: l.force > 0, tonnes: scene.truck.tonnes };
  };
  scene.tick = () => {
    const { truck } = scene;
    points.forEach((p) => (p.fy = 0));
    if (truck.down) {
      truck.speed += 9.81 / 60;
      truck.y = Math.min(6.4, truck.y + truck.speed / 60);
    } else {
      truck.x += 7 / 60;
      if (truck.x > SPAN + 5) truck.x = -6;
      // Two axles, each shared between the joints at the ends of its beam.
      const wheels = [truck.x - 1.5, truck.x + 1.5].map((x) => {
        if (x <= 0 || x >= SPAN) return 0;
        const beam = world.links.find((l) => l.road && Math.min(l.a.x, l.b.x) <= x && Math.max(l.a.x, l.b.x) >= x);
        if (!beam) return null;
        const t = (x - beam.a.x) / (beam.b.x - beam.a.x);
        const load = truck.tonnes * 500 * world.gravity;
        beam.a.fy += load * (1 - t);
        beam.b.fy += load * t;
        return beam.a.y + (beam.b.y - beam.a.y) * t;
      });
      if (wheels.includes(null) || wheels.some((y) => y > 3)) Object.assign(truck, { down: true, speed: 0 });
      else [truck.y, truck.tilt] = [(wheels[0] + wheels[1]) / 2, Math.atan2(wheels[1] - wheels[0], 3)];
    }
    const now = { use: 0, force: 0 };
    for (const l of world.links) {
      if (l.hidden || l.hand) continue;
      l.use = Math.abs(l.force) / l.strength(l);
      if (l.use > now.use) Object.assign(now, { use: l.use, force: l.force });
    }
    // The reading falls slowly, so that it can be read as the truck moves on.
    scene.peak = now.use > scene.peak.use * 0.995 ? now : { ...scene.peak, use: scene.peak.use * 0.995 };
  };
  scene.draw = (ctx) => {
    ctx.fillStyle = "#1d3d6b";
    ctx.beginPath();
    ctx.moveTo(-9, 9);
    for (let x = -9; x <= SPAN + 9; x += 0.5) ctx.lineTo(x, 6 + Math.sin(x * 1.3 + performance.now() / 700) * 0.12);
    ctx.lineTo(SPAN + 9, 9);
    ctx.fill();
    ctx.fillStyle = "#3a2d73";
    for (const [from, to] of [[-9, 0.35], [SPAN - 0.35, SPAN + 9]]) ctx.fillRect(from, 0.3, to - from, 9);
    const { truck } = scene;
    ctx.save();
    ctx.translate(truck.x, truck.y);
    ctx.rotate(truck.down ? 0.5 : truck.tilt || 0);
    ctx.fillStyle = CHALK;
    ctx.fillRect(-2.6, -2.7, 3.7, 1.9);
    ctx.fillStyle = `rgb(${HOT})`;
    ctx.beginPath();
    ctx.roundRect(1.25, -2.2, 1.4, 1.4, [0.1, 0.5, 0, 0]);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(1.85, -1.95, 0.55, 0.55);
    write(ctx, `${Math.round(truck.tonnes)} t`, -0.75, -1.72, 1.15, INK, "center", 850);
    ctx.fillStyle = QUIET;
    ctx.fillRect(-2.6, -0.8, 5.25, 0.22);
    for (const x of [-1.5, 1.5]) disc(ctx, { x, y: -0.45 }, 0.45, INK, CHALK, 0.16);
    ctx.restore();
    for (const l of world.links) {
      if (l.hidden || l.hand) continue;
      const use = Math.min(1, (l.use || 0) * 1.15);
      line(ctx, l.a, l.b, mix(REST, l.force > 0 ? HOT : COLD, use), l.road ? 0.34 : 0.14 + use * 0.16);
    }
    points.forEach((p, i) => disc(ctx, p, i === 0 || i === 6 ? 0.3 : 0.17, i === 0 || i === 6 ? CHALK : "#cbbdff", INK));
  };
  return scene;
}

// The heaviest truck, in whole tonnes, that crosses without breaking anything.
export const HEAVIEST = 200;
export function strongest(design, gravity) {
  const crosses = (tonnes) => {
    const scene = bridge(design);
    scene.world.gravity = gravity;
    scene.truck.tonnes = tonnes;
    for (let i = 0; i < 330 && !scene.failure && !scene.truck.down; i++) (scene.tick(), scene.world.step());
    return !scene.failure && !scene.truck.down;
  };
  let [good, bad] = [0, HEAVIEST + 1];
  while (bad - good > 1) {
    const middle = Math.floor((good + Math.min(bad, good * 3 + 20)) / 2);
    if (crosses(middle)) good = middle;
    else bad = middle;
  }
  return good;
}

/* ---------- Dependencies ---------- */

export const SHOP = `storefront -> gateway
admin -> gateway
gateway -> auth, catalog, orders
orders -> payments, queue, postgres
catalog -> postgres, search
auth -> redis, postgres
emails -> queue`;

export function dependencies(text) {
  const graph = readServices(text);
  const world = createWorld({ gravity: 0, damping: 5 });
  const { names, edges } = graph;
  // What needs others sits above what it needs.
  const depth = names.map(() => 0);
  for (let i = 0; i < names.length; i++) for (const [a, b] of edges) if (depth[b] <= depth[a] && depth[a] < names.length - 1) depth[b] = depth[a] + 1;
  const cyclic = names.length > 0 && Math.max(0, ...depth) >= names.length - 1 && edges.length >= names.length;
  if (cyclic) depth.fill(0); // services that need each other have no order
  const points = names.map((name, i) => world.point(Math.sin(i * 2.4) * 5, depth[i] * 2.6 + Math.cos(i * 2.4), { name, i, half: Math.max(0.9, name.length * 0.155 + 0.35) }));
  edges.forEach(([a, b]) => world.link(points[a], points[b], { rest: 2.8, compliance: 0.12 }));

  const scene = { world, graph, points, view: [-8, -2, 8, 8], hand: 1e-3, down: new Set() };
  scene.tick = () => {
    for (const p of points) {
      p.fx = -p.x * 0.5;
      p.fy = (depth[p.i] * 2.6 - p.y) * (cyclic ? 1 : 14);
    }
    points.forEach((p, i) => {
      for (const q of points.slice(i + 1)) {
        const dx = p.x - q.x || 0.01 * (i + 1);
        const dy = (p.y - q.y) * 1.6;
        const d2 = dx * dx + dy * dy + 0.3;
        const push = 36 / d2;
        const d = Math.sqrt(d2);
        p.fx += (dx / d) * push;
        q.fx -= (dx / d) * push;
        p.fy += (dy / d) * push * 0.5;
        q.fy -= (dy / d) * push * 0.5;
      }
    });
    // Names must not cover each other: those that would are moved apart sideways.
    for (let pass = 0; pass < 4; pass++) {
      points.forEach((p, i) => {
        for (const q of points.slice(i + 1)) {
          const over = p.half + q.half + 0.35 - Math.abs(p.x - q.x);
          if (over <= 0 || Math.abs(p.y - q.y) > 1.15) continue;
          const side = p.x < q.x ? -1 : 1;
          p.x += side * over * 0.2;
          q.x -= side * over * 0.2;
        }
      });
    }
    const box = [
      Math.min(-4, ...points.map((p) => p.x - p.half)) - 0.8, Math.min(0, ...points.map((p) => p.y)) - 1.4,
      Math.max(4, ...points.map((p) => p.x + p.half)) + 0.8, Math.max(4, ...points.map((p) => p.y)) + 1.4,
    ];
    scene.view = scene.view.map((v, i) => v + (box[i] - v) * 0.06);
  };
  scene.failed = () => stopped(graph, scene.down);
  scene.draw = (ctx) => {
    const failed = scene.failed();
    for (const [a, b] of edges) {
      const [p, q] = [points[a], points[b]];
      const lost = failed.has(b);
      const color = lost ? `rgb(${HOT})` : "#7f70c4";
      ctx.setLineDash(lost ? [0.25, 0.2] : []);
      line(ctx, p, q, color, 0.07);
      ctx.setLineDash([]);
      // An arrowhead half way: names cover the ends.
      const angle = Math.atan2(q.y - p.y, q.x - p.x);
      ctx.save();
      ctx.translate(p.x + (q.x - p.x) * 0.55, p.y + (q.y - p.y) * 0.55);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0.26, 0);
      ctx.lineTo(-0.16, 0.2);
      ctx.lineTo(-0.16, -0.2);
      ctx.fill();
      ctx.restore();
    }
    points.forEach((p, i) => {
      const down = scene.down.has(i);
      ctx.beginPath();
      ctx.roundRect(p.x - p.half, p.y - 0.42, p.half * 2, 0.84, 0.42);
      ctx.fillStyle = down ? INK : failed.has(i) ? `rgb(${HOT})` : "#cbbdff";
      ctx.fill();
      if (down) (ctx.strokeStyle = `rgb(${HOT})`), (ctx.lineWidth = 0.09), ctx.stroke();
      write(ctx, p.name, p.x, p.y + 0.03, 0.46, down ? `rgb(${HOT})` : INK);
    });
  };
  // A finished layout for people who prefer no motion, and for the first look.
  scene.settle = (steps) => {
    for (let i = 0; i < steps; i++) (scene.tick(), world.step());
  };
  scene.settle(40);
  return scene;
}

export function toSvg({ graph, points }) {
  const n = (v) => (v * 40).toFixed(1);
  const x0 = Math.min(...points.map((p) => p.x - p.half)) - 0.6;
  const y0 = Math.min(...points.map((p) => p.y)) - 1;
  const w = Math.max(...points.map((p) => p.x + p.half)) + 0.6 - x0;
  const h = Math.max(...points.map((p) => p.y)) + 1 - y0;
  const safe = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const lines = graph.edges.map(([a, b]) => {
    const [p, q] = [points[a], points[b]];
    const m = [p.x + (q.x - p.x) * 0.55, p.y + (q.y - p.y) * 0.55];
    return `<polyline points="${n(p.x)},${n(p.y)} ${n(m[0])},${n(m[1])} ${n(q.x)},${n(q.y)}" marker-mid="url(#a)"/>`;
  });
  const boxes = points.map((p) =>
    `<rect x="${n(p.x - p.half)}" y="${n(p.y - 0.42)}" width="${n(p.half * 2)}" height="33.6" rx="16.8" fill="#e4dcff" stroke="#6b3cf0"/><text x="${n(p.x)}" y="${n(p.y)}">${safe(p.name)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(w)} ${n(h)}" font-family="Arial, sans-serif" font-size="18">
<defs><marker id="a" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 10 5 0 10z" fill="#6b3cf0"/></marker></defs>
<g fill="none" stroke="#6b3cf0" stroke-width="2">${lines.join("")}</g>
<g text-anchor="middle" dominant-baseline="central" fill="#14101f">${boxes.join("")}</g>
</svg>`;
}

/* ---------- Cloth ---------- */

export function cloth() {
  const [cols, rows, gap] = [28, 16, 0.5];
  const world = createWorld({ damping: 0.5, floor: 10.6 });
  const at = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => world.point(c * gap, r * gap, { mass: r === 0 && c % 3 === 0 ? 0 : 0.05, c, r })));
  const snap = { compliance: 2e-5, rope: true, snap: 2.6 };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c < cols - 1) at[r][c].across = world.link(at[r][c], at[r][c + 1], snap);
      if (r < rows - 1) at[r][c].downward = world.link(at[r][c], at[r + 1][c], snap);
    }
  }
  const picture = document.createElement("canvas");
  picture.width = 960;
  picture.height = 540;
  const ink = picture.getContext("2d");
  let frame = 0;
  const w = 960 / (cols - 1);
  const h = 540 / (rows - 1);
  const scene = { world, view: [-1.6, -0.8, (cols - 1) * gap + 1.6, 10.9], hand: 2e-4, torn: 0 };
  world.onBreak = (l) => {
    l.gone = true;
    scene.torn++;
  };
  scene.tick = () => {
    frame++;
    const wind = Math.sin(frame / 50) * 0.05 + Math.sin(frame / 17) * 0.04;
    for (const p of world.points) p.fx = wind * (p.r / rows);
    if (frame % 8 === 1) paint(ink, frame / 8);
  };
  scene.draw = (ctx) => {
    line(ctx, { x: -9, y: 0 }, { x: 30, y: 0 }, QUIET, 0.12);
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const [p, q, s, t] = [at[r][c], at[r][c + 1], at[r + 1][c], at[r + 1][c + 1]];
        if (p.across.gone || p.downward.gone || q.downward.gone || s.across.gone) continue;
        // Each cell is a small piece of the picture, sheared into place.
        ctx.save();
        ctx.transform((q.x - p.x) / w, (q.y - p.y) / w, (s.x - p.x) / h, (s.y - p.y) / h, p.x, p.y);
        ctx.drawImage(picture, c * w, r * h, w, h, 0, 0, w * 1.06, h * 1.06);
        ctx.restore();
        const slope = Math.max(-0.35, Math.min(0.35, (t.x - s.x - gap) * 1.6 + (q.y - p.y) * 0.5));
        ctx.fillStyle = slope > 0 ? `rgb(255 255 255 / ${slope * 0.5})` : `rgb(0 0 0 / ${-slope})`;
        ctx.beginPath();
        for (const e of [p, q, t, s]) ctx.lineTo(e.x, e.y);
        ctx.fill();
      }
    }
    for (const p of at[0]) if (!p.w) disc(ctx, p, 0.13, `rgb(${HOT})`);
  };
  return scene;
}

/* ---------- Friday ---------- */

const STAGES = ["Lint", "Unit tests", "Code review", "Staging", "Production"];
export function friday() {
  const world = createWorld({ damping: 0.1, floor: 15.2, left: -1, right: 25 });
  const fixed = { mass: 0 };
  STAGES.forEach((name, i) => {
    const last = i === STAGES.length - 1;
    const x = last ? 6.5 : i % 2 ? 12.6 : 1.9;
    const y = last ? 14.6 : 3.6 + i * 2.7;
    world.link(world.point(x, y, fixed), world.point(x + (last ? 11 : 9.5), y + (last ? 0 : i % 2 ? -2 : 2), fixed), { name, solid: 0.24, last });
  });
  const o = [4 + Math.random() * 1.5, 0.6];
  const body = "dev";
  const limb = (x, y, radius, mass = 5) => world.point(o[0] + x, o[1] + y, { mass, radius, body });
  const head = limb(0, -0.75, 0.42, 5);
  const neck = limb(0, -0.2, 0.2);
  const hips = limb(0, 1, 0.24, 9);
  const arms = [-1, 1].map((s) => [limb(s * 0.55, 0.2, 0.14, 2), limb(s * 1.05, 0.5, 0.16, 2)]);
  const legs = [-1, 1].map((s) => [limb(s * 0.28, 1.75, 0.17, 4), limb(s * 0.4, 2.5, 0.2, 3)]);
  const bone = (a, b, more) => world.link(a, b, { compliance: 1e-6, body, ...more });
  const bones = [bone(neck, hips), ...arms.flatMap(([elbow, wrist]) => [bone(neck, elbow), bone(elbow, wrist)]), ...legs.flatMap(([knee, foot]) => [bone(hips, knee), bone(knee, foot)])];
  bone(head, neck);
  bone(head, hips, { compliance: 1e-4 }); // keeps the head up
  [...arms, ...legs].forEach(([, end], i) => bone(i < 2 ? neck : hips, end, { compliance: 2e-3 })); // joints that do not fold flat
  for (const p of world.points) if (p.body) p.vx = 2.5;

  const scene = { world, view: [-1.4, -1.6, 25.4, 15.6], hand: 2e-4, touched: [], stages: STAGES };
  world.onTouch = (l) => {
    if (l.name && !scene.touched.includes(l.name)) scene.touched.push(l.name);
  };
  scene.tick = () => {};
  scene.draw = (ctx) => {
    for (const l of world.links) {
      if (!l.solid) continue;
      const hit = scene.touched.includes(l.name);
      line(ctx, l.a, l.b, hit ? `rgb(${HOT})` : "#5a4d96", l.solid * 2);
      ctx.save();
      ctx.translate((l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2);
      ctx.rotate(Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x));
      write(ctx, l.name, 0, l.last ? 0.62 : 0.72, 0.66, hit ? CHALK : QUIET);
      ctx.restore();
    }
    ctx.lineCap = "round";
    bones.forEach((b, i) => line(ctx, b.a, b.b, i === 0 ? "#8a5cff" : i < 5 ? "#cbbdff" : "#5fe07a", i === 0 ? 0.62 : 0.3));
    disc(ctx, head, 0.46, "#e0a080");
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(Math.atan2(neck.x - head.x, neck.y - head.y) * -1);
    for (const x of [-0.17, 0.17]) disc(ctx, { x, y: -0.04 }, 0.1, CHALK), disc(ctx, { x, y: -0.04 }, 0.045, INK);
    disc(ctx, { x: 0, y: 0.22 }, 0.09, INK);
    ctx.restore();
  };
  return scene;
}
