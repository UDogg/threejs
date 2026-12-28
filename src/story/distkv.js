// 24 shards, three copies each, on five servers. Turn servers off and see which
// shards still have two of their three copies.
const SERVERS = 5;
const TRIOS = [];
for (let a = 0; a < SERVERS; a++) for (let b = a + 1; b < SERVERS; b++) for (let c = b + 1; c < SERVERS; c++) TRIOS.push([a, b, c]);

const load = Array(SERVERS).fill(0);
const shards = Array.from({ length: 24 }, (_, i) => {
  const copies = TRIOS[(i * 3) % TRIOS.length];
  const leader = [...copies].sort((a, b) => load[a] - load[b])[0];
  load[leader]++;
  return { copies, leader };
});

const root = document.querySelector(".shards");
const verdict = document.querySelector(".verdict");
const down = new Set();

function draw() {
  let moved = 0;
  let lost = 0;
  const now = shards.map(({ copies, leader }) => {
    const up = copies.filter((s) => !down.has(s));
    if (up.length < 2) return lost++, { copies, leader: null };
    if (up.includes(leader)) return { copies, leader };
    moved++;
    return { copies, leader: up[0] };
  });
  [...root.children].forEach((button, s) => {
    button.setAttribute("aria-pressed", down.has(s));
    button.querySelector("small").textContent = down.has(s) ? "off, press to start" : "press to turn off";
    button.querySelector("span").replaceChildren(...now.flatMap(({ copies, leader }, i) => {
      if (!copies.includes(s)) return [];
      const tile = document.createElement("i");
      tile.textContent = i + 1;
      tile.className = leader === null ? "lost" : leader === s ? "lead" : "";
      return tile;
    }));
  });
  verdict.innerHTML = !down.size
    ? "All 24 shards are served. Every shard has a leader and two followers."
    : lost
      ? `<b>${lost} of 24 shards refuse requests</b>, because fewer than two of their copies are left. The other ${24 - lost} carry on.`
      : `<b>All 24 shards still answer.</b> ${moved} of them elected a new leader.`;
}

for (let s = 0; s < SERVERS; s++) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "server";
  button.innerHTML = `<strong>Server ${s + 1}</strong><small></small><span aria-hidden="true"></span>`;
  button.addEventListener("click", () => {
    if (!down.delete(s)) down.add(s);
    draw();
  });
  root.append(button);
}
draw();
