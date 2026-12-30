/* The three-body problem: Newton's law for three points, followed with the
   Dormand-Prince 5(4) method. The step shrinks by itself when two bodies pass
   close. Units: G = 1. A state is 18 numbers: x y z of each body, then their
   velocities. */

const A = [
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

function slope(s, m, out) {
  for (let i = 0; i < 9; i++) (out[i] = s[i + 9]), (out[i + 9] = 0);
  for (let i = 0; i < 2; i++) {
    for (let j = i + 1; j < 3; j++) {
      const a = i * 3, b = j * 3;
      const x = s[b] - s[a], y = s[b + 1] - s[a + 1], z = s[b + 2] - s[a + 2];
      const d2 = x * x + y * y + z * z, k = 1 / (d2 * Math.sqrt(d2));
      const p = m[j] * k, q = m[i] * k;
      out[a + 9] += p * x; out[a + 10] += p * y; out[a + 11] += p * z;
      out[b + 9] -= q * x; out[b + 10] -= q * y; out[b + 11] -= q * z;
    }
  }
}

export function createSystem({ masses, state, tolerance = 1e-10 }) {
  const m = Float64Array.from(masses), s = Float64Array.from(state);
  const k = Array.from({ length: 7 }, () => new Float64Array(18)), next = new Float64Array(18);
  let h = 1e-3;
  slope(s, m, k[0]);
  const system = { masses: m, state: s, time: 0, steps: 0, advance, energy: () => energy(s, m) };

  // Goes on to the given time, or as far as `budget` steps reach.
  function advance(until, budget = Infinity, eachStep) {
    while (system.time < until && budget-- > 0) {
      const left = until - system.time, dt = Math.min(h, left);
      for (let stage = 0; stage < 6; stage++) {
        const row = A[stage];
        for (let i = 0; i < 18; i++) {
          let sum = 0;
          for (let j = 0; j <= stage; j++) sum += row[j] * k[j][i];
          next[i] = s[i] + dt * sum;
        }
        slope(next, m, k[stage + 1]);
      }
      let error = 0;
      for (let i = 0; i < 18; i++) {
        let e = 0;
        for (let j = 0; j < 7; j++) e += E[j] * k[j][i];
        e = (dt * e) / (tolerance * (1 + Math.max(Math.abs(s[i]), Math.abs(next[i]))));
        error += e * e;
      }
      error = Math.sqrt(error / 18);
      if (!(error <= 1)) { // too rough, or not a number: try a shorter step
        h = dt * (error > 0 ? Math.max(0.2, 0.9 * error ** -0.2) : 0.2);
        if (h < 1e-13) return false;
        continue;
      }
      s.set(next);
      [k[0], k[6]] = [k[6], k[0]]; // the last slope is the first of the next step
      system.time = dt === left ? until : system.time + dt;
      system.steps++;
      const wish = dt * Math.min(5, 0.9 * Math.max(error, 1e-9) ** -0.2);
      h = dt === left ? Math.max(h, wish) : wish;
      eachStep?.(system);
    }
    return system.time >= until;
  }
  return system;
}

export function energy(s, m) {
  let e = 0;
  for (let i = 0; i < 3; i++) {
    const a = i * 3;
    e += 0.5 * m[i] * (s[a + 9] ** 2 + s[a + 10] ** 2 + s[a + 11] ** 2);
    for (let j = i + 1; j < 3; j++) e -= (m[i] * m[j]) / Math.hypot(s[a] - s[j * 3], s[a + 1] - s[j * 3 + 1], s[a + 2] - s[j * 3 + 2]);
  }
  return e;
}

/* Which body has left for good: far from the other two, moving away, and faster
   than their pull could ever stop. -1 while all three are still together. */
export function escaped(s, m, reach = 6) {
  for (let i = 0; i < 3; i++) {
    const a = ((i + 1) % 3) * 3, b = ((i + 2) % 3) * 3, c = i * 3, ma = m[a / 3], mb = m[b / 3], pair = ma + mb;
    let r2 = 0, v2 = 0, rv = 0, gap = 0;
    for (let n = 0; n < 3; n++) {
      const r = s[c + n] - (ma * s[a + n] + mb * s[b + n]) / pair;
      const v = s[c + n + 9] - (ma * s[a + n + 9] + mb * s[b + n + 9]) / pair;
      r2 += r * r; v2 += v * v; rv += r * v; gap += (s[a + n] - s[b + n]) ** 2;
    }
    const r = Math.sqrt(r2);
    if (rv > 0 && r > reach && r > 4 * Math.sqrt(gap) && v2 / 2 > (pair + m[i]) / r) return i;
  }
  return -1;
}

/* Moves the centre of mass to the middle and stops it drifting. */
export function centred(state, masses) {
  const s = Float64Array.from(state), total = masses[0] + masses[1] + masses[2];
  for (let n = 0; n < 18; n++) {
    if (n % 9 >= 3) continue;
    const mean = (s[n] * masses[0] + s[n + 3] * masses[1] + s[n + 6] * masses[2]) / total;
    for (let i = 0; i < 3; i++) s[n + i * 3] -= mean;
  }
  return s;
}

const flat = (p, v) => [...p.flatMap(([x, y, z = 0]) => [x, y, z]), ...v.flatMap(([x, y, z = 0]) => [x, y, z])];
// Orbits that start in a line with the outer two moving alike. The 2013 starting
// speeds were published to five digits; these are refined until the orbit closes.
const line = (vx, vy) => flat([[-1, 0], [1, 0], [0, 0]], [[vx, vy], [vx, vy], [-2 * vx, -2 * vy]]);
const triangle = (speed, r = 1) => {
  const at = [0, 1, 2].map((i) => (Math.PI * 2 * i) / 3 + Math.PI / 2);
  return flat(at.map((a) => [r * Math.cos(a), r * Math.sin(a)]), at.map((a) => [-speed * Math.sin(a), speed * Math.cos(a)]));
};

export const ORBITS = [
  { id: "eight", name: "Figure eight", masses: [1, 1, 1], period: 6.32591398, state: flat([[-0.97000436, 0.24308753], [0.97000436, -0.24308753], [0, 0]], [[0.466203685, 0.43236573], [0.466203685, 0.43236573], [-0.93240737, -0.86473146]]), text: "Three equal suns chase each other round one figure eight. Cris Moore found it by computer in 1993, and Alain Chenciner and Richard Montgomery proved it in 2000. It is stable, so small nudges only make it wobble." },
  { id: "chaos", name: "Pythagoras", masses: [3, 4, 5], period: 0, state: flat([[1, 3], [-2, -1], [1, -1]], [[0, 0], [0, 0], [0, 0]]), text: "Masses 3, 4 and 5 are let go from the corners of a 3‑4‑5 triangle. Carl Burrau posed it in 1913 and could not finish it by hand. In 1967 Szebehely and Peters did, by computer: after a long run of near misses the lightest is thrown out." },
  { id: "lagrange", name: "Lagrange triangle", masses: [1, 1, 1], period: 2 * Math.PI * 3 ** 0.25, state: triangle(3 ** -0.25), text: "An equal triangle that turns as one piece, found by Lagrange in 1772. With equal masses it is balanced on a knife edge: leave it alone, and rounding errors in the 16th digit are enough to break it." },
  { id: "butterfly", name: "Butterfly", masses: [1, 1, 1], period: 6.234674840991, state: line(0.306893420691, 0.125506566975), text: "One of 13 new families of repeating orbits published by Milovan Šuvakov and Veljko Dmitrašinović in 2013. Before that, only three families had been known in 300 years." },
  { id: "moth", name: "Moth", masses: [1, 1, 1], period: 14.894305175619, state: line(0.464445172816, 0.396060014656), text: "Another of the 2013 orbits. Each body beats its wings twice before the pattern closes." },
  { id: "yinyang", name: "Yin-yang", masses: [1, 1, 1], period: 17.328834021742, state: line(0.513938537491, 0.304735919343), text: "Two bodies loop round each side while the third weaves between them. Also from 2013." },
  { id: "dragonfly", name: "Dragonfly", masses: [1, 1, 1], period: 21.272337397779, state: line(0.080584225535, 0.588836089782), text: "Close passes and long glides, from the same 2013 search." },
];

/* Three bodies let go from rest. The first two stay put and the third starts
   at (x, y): one point of the map of outcomes. */
export const dropped = (x, y) => flat([[-0.5, 0], [0.5, 0], [x, y]], [[0, 0], [0, 0], [0, 0]]);

export function outcome(x, y, longest = 120, most = 18000) {
  const masses = [1, 1, 1];
  const system = createSystem({ masses, state: centred(dropped(x, y), masses), tolerance: 1e-8 });
  let who = -1;
  for (let t = 1; t <= longest && who < 0 && system.steps < most; t++) {
    if (!system.advance(t, most - system.steps)) break;
    who = escaped(system.state, masses, 4);
  }
  return [who, system.time];
}
