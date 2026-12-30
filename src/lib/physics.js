// A small 2D physics engine: points joined by links, solved with XPBD
// (position based dynamics whose stiffness does not depend on the frame rate).
// Units are metres, kilograms, seconds and newtons, and y points down. Because
// the solver works in real units, a link's `force` is the force it carries.
const STEPS = 16; // per 1/60 s; many small steps converge better than many iterations
const H = 1 / 60 / STEPS;

export function createWorld({ gravity = 9.81, damping = 0.4, floor = Infinity, left = -Infinity, right = Infinity, friction = 6 } = {}) {
  const world = {
    gravity, damping, floor, left, right,
    points: [], links: [],
    onBreak: null, // (link) called when a link gives way
    onTouch: null, // (link) called when a body lands on a link
  };

  // mass 0 fixes a point in place. A radius makes it a body that collides.
  world.point = (x, y, { mass = 1, radius = 0, ...more } = {}) => {
    const p = { x, y, px: x, py: y, vx: 0, vy: 0, fx: 0, fy: 0, w: mass ? 1 / mass : 0, radius, ...more };
    world.points.push(p);
    return p;
  };

  // compliance: metres of stretch per newton. rope: carries no compression.
  // strength(link): the newtons it survives. snap: the stretch it survives, as a ratio.
  world.link = (a, b, { rest = Math.hypot(a.x - b.x, a.y - b.y), compliance = 0, rope = false, strength = null, snap = 0, ...more } = {}) => {
    const l = { a, b, rest, compliance, rope, strength, snap, force: 0, ...more };
    world.links.push(l);
    return l;
  };

  world.remove = (link) => (world.links = world.links.filter((l) => l !== link));

  const solve = (l) => {
    const { a, b } = l;
    const w = a.w + b.w;
    if (!w) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1e-9;
    const stretch = length - l.rest;
    const push = l.rope && stretch < 0 ? 0 : stretch / (w + l.compliance / (H * H));
    const nx = (dx / length) * push;
    const ny = (dy / length) * push;
    a.x += nx * a.w;
    a.y += ny * a.w;
    b.x -= nx * b.w;
    b.y -= ny * b.w;
    // Averaged over a few hundredths of a second, so that a jolt is not a break.
    l.force += (push / (H * H) - l.force) * 0.02;
    if (l.snap && length > l.rest * l.snap) l.broken = true;
  };

  // Keeps a body out of another body, or out of the line of a link.
  const separate = (p, q, r, s, t) => {
    // The obstacle is the point (1 - t) q + t s, sharing the push with both ends.
    const ox = q.x + (s.x - q.x) * t;
    const oy = q.y + (s.y - q.y) * t;
    const dx = p.x - ox;
    const dy = p.y - oy;
    const gap = Math.hypot(dx, dy);
    if (gap >= r || gap < 1e-9) return false;
    const w = p.w + q.w * (1 - t) ** 2 + s.w * t ** 2;
    if (!w) return false;
    const k = (r - gap) / gap / w;
    p.x += dx * k * p.w;
    p.y += dy * k * p.w;
    q.x -= dx * k * q.w * (1 - t);
    q.y -= dy * k * q.w * (1 - t);
    s.x -= dx * k * s.w * t;
    s.y -= dy * k * s.w * t;
    return true;
  };

  const collide = (bodies) => {
    for (let i = 0; i < bodies.length; i++) {
      const p = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const q = bodies[j];
        if (p.body && p.body === q.body) continue;
        const r = p.radius + q.radius;
        if (Math.abs(p.x - q.x) < r && Math.abs(p.y - q.y) < r) separate(p, q, r, q, 0);
      }
      for (const l of world.links) {
        if (!l.solid || l.a === p || l.b === p || (p.body && p.body === l.body)) continue;
        const dx = l.b.x - l.a.x;
        const dy = l.b.y - l.a.y;
        const t = Math.max(0, Math.min(1, ((p.x - l.a.x) * dx + (p.y - l.a.y) * dy) / (dx * dx + dy * dy || 1)));
        if (separate(p, l.a, p.radius + l.solid, l.b, t)) world.onTouch?.(l);
      }
    }
  };

  // Advances by 1/60 s.
  world.step = () => {
    const bodies = world.points.filter((p) => p.radius);
    const keep = 1 - world.damping * H;
    for (let i = 0; i < STEPS; i++) {
      for (const p of world.points) {
        p.px = p.x;
        p.py = p.y;
        if (!p.w) continue;
        p.vx = (p.vx + p.fx * p.w * H) * keep;
        p.vy = (p.vy + (world.gravity + p.fy * p.w) * H) * keep;
        p.x += p.vx * H;
        p.y += p.vy * H;
      }
      for (const l of world.links) solve(l);
      if (bodies.length) collide(bodies);
      for (const p of world.points) {
        if (!p.w) continue;
        p.x = Math.min(world.right - p.radius, Math.max(world.left + p.radius, p.x));
        if (p.y > world.floor - p.radius) {
          p.y = world.floor - p.radius;
          p.x -= (p.x - p.px) * Math.min(1, friction * H * 10);
        }
        p.vx = (p.x - p.px) / H;
        p.vy = (p.y - p.py) / H;
      }
    }
    const gone = world.links.filter((l) => l.broken || (l.strength && Math.abs(l.force) > l.strength(l)));
    if (gone.length) {
      world.links = world.links.filter((l) => !gone.includes(l));
      gone.forEach((l) => world.onBreak?.(l));
    }
  };

  return world;
}
