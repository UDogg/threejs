import MapWorker from "./map.worker.js?worker";

/* A picture of every way to let go of the third body: one colour for each body
   that can be thrown out, brighter the sooner it happens. The whole map is a
   picture made in advance; closer looks are worked out here, coarse first. */
export const COLOURS = [[255, 122, 69], [150, 110, 255], [255, 214, 70]];
const HOME = { x: 0, y: 0, w: 3.2, h: 2 };
const W = 192, H = 120;

export function shade(who, time) {
  if (who < 0) return [10, 7, 20];
  const light = 0.16 + 0.84 * Math.exp(-time / 16);
  return COLOURS[who].map((c) => c * light);
}

export function createMap(canvas, { onStatus }) {
  const ctx = canvas.getContext("2d"), small = document.createElement("canvas");
  Object.assign(small, { width: W, height: H });
  const sctx = small.getContext("2d");
  const home = new Image();
  let view = { ...HOME }, spot = { x: 0.62, y: 0.37 }, job = 0, workers = [], done = 0, total = 1;
  home.onload = draw;
  home.src = "/media/three-body-map.png";

  function draw() {
    const { width: w, height: h } = canvas;
    ctx.imageSmoothingEnabled = view.w === HOME.w;
    ctx.fillStyle = "#0a0714";
    ctx.fillRect(0, 0, w, h);
    if (home.naturalWidth) { // the ready-made picture, also as a backdrop while zooming in
      const s = home.naturalWidth / HOME.w;
      ctx.drawImage(home, (view.x - view.w / 2 + HOME.w / 2) * s, (HOME.h / 2 - view.y - view.h / 2) * s, view.w * s, view.h * s, 0, 0, w, h);
    }
    if (view.w !== HOME.w) ctx.drawImage(small, 0, 0, w, h);
    const px = (x, y) => [((x - view.x) / view.w + 0.5) * w, (0.5 - (y - view.y) / view.h) * h];
    const u = w / 900;
    ctx.lineWidth = 2 * u;
    for (const x of [-0.5, 0.5]) { // where the two others start
      const [a, b] = px(x, 0);
      ctx.fillStyle = `rgb(${COLOURS[x < 0 ? 0 : 1]})`;
      ctx.strokeStyle = "#0a0714";
      ctx.beginPath(); ctx.arc(a, b, 9 * u, 0, 7); ctx.fill(); ctx.stroke();
    }
    const [a, b] = px(spot.x, spot.y);
    for (const [colour, width] of [["#0a0714", 6 * u], ["#fff", 2.5 * u]]) {
      ctx.strokeStyle = colour; ctx.lineWidth = width;
      ctx.beginPath(); ctx.arc(a, b, 13 * u, 0, 7);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(a + dx * 13 * u, b + dy * 13 * u); ctx.lineTo(a + dx * 24 * u, b + dy * 24 * u); }
      ctx.stroke();
    }
  }

  function stop() { workers.forEach((w) => w.terminate()); workers = []; job++; }

  function compute() {
    stop();
    sctx.clearRect(0, 0, W, H);
    draw();
    if (view.w === HOME.w) return onStatus("");
    const queue = [];
    for (let step = 8; step >= 1; step /= 2) {
      let batch = [];
      for (let j = 0; j < H; j += step) for (let i = 0; i < W; i += step) {
        if (step < 8 && i % (step * 2) === 0 && j % (step * 2) === 0) continue; // already done
        batch.push([i, j, step]);
        if (batch.length === 60) { queue.push(batch); batch = []; }
      }
      if (batch.length) queue.push(batch);
    }
    done = 0; total = queue.length;
    onStatus("Working this out: 0%");
    const mine = job, v = { ...view };
    const next = (worker) => {
      const batch = queue.shift();
      if (!batch) return worker.terminate();
      worker.batch = batch;
      worker.postMessage({ job: mine, points: Float64Array.from(batch.flatMap(([i, j, s]) => [v.x + ((i + s / 2) / W - 0.5) * v.w, v.y - ((j + s / 2) / H - 0.5) * v.h])) });
    };
    workers = Array.from({ length: Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)) }, () => {
      const worker = new MapWorker();
      worker.onmessage = ({ data }) => {
        if (data.job !== job) return;
        worker.batch.forEach(([i, j, s], n) => { sctx.fillStyle = `rgb(${shade(data.out[n * 2], data.out[n * 2 + 1]).map(Math.round)})`; sctx.fillRect(i, j, s, s); });
        done++;
        onStatus(done === total ? "" : `Working this out: ${Math.floor((done / total) * 100)}%`);
        draw();
        next(worker);
      };
      next(worker);
      return worker;
    });
  }

  return {
    get spot() { return spot; },
    get zoom() { return Math.round(HOME.w / view.w); },
    draw,
    pick(u, v) { spot = { x: view.x + (u - 0.5) * view.w, y: view.y + (0.5 - v) * view.h }; draw(); },
    nudge(dx, dy) {
      const inside = (value, middle, size) => Math.max(middle - size / 2, Math.min(middle + size / 2, value));
      spot = { x: inside(spot.x + dx * view.w, view.x, view.w), y: inside(spot.y + dy * view.h, view.y, view.h) };
      draw();
    },
    closer() { view = { x: spot.x, y: spot.y, w: view.w / 5, h: view.h / 5 }; compute(); },
    whole() { view = { ...HOME }; compute(); },
  };
}
