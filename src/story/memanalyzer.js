// One heap block as the engine lays it out: 16 guard bytes, the user's bytes,
// 16 guard bytes, then a red zone (shortened here).
const GUARD = 16;
const SIZE = 8;
const CANARY = "BEBAFECAEFBEADDE".match(/../g); // 0xDEADBEEFCAFEBABE as it lies in memory
const heap = document.querySelector(".heap");
const verdict = document.querySelector(".verdict");
const buttons = Object.fromEntries([...document.querySelectorAll("[data-do]")].map((b) => [b.dataset.do, b]));

let bytes, freed, hits;
const reset = () => {
  bytes = [
    ...Array.from({ length: GUARD }, (_, i) => ({ kind: "guard", value: CANARY[i % 8] })),
    ...Array.from({ length: SIZE }, () => ({ kind: "user", value: "··" })),
    ...Array.from({ length: GUARD }, (_, i) => ({ kind: "guard", value: CANARY[i % 8] })),
    ...Array.from({ length: 6 }, () => ({ kind: "red", value: "" })),
  ];
  freed = false;
  hits = new Set();
};

function write(text, from = 0) {
  [...text].map((c) => c.charCodeAt(0)).concat(0).forEach((code, i) => {
    const at = GUARD + from + i;
    bytes[at].value = code.toString(16).toUpperCase().padStart(2, "0");
    if (freed || bytes[at].kind === "guard") hits.add(at);
  });
}

function draw(message) {
  heap.replaceChildren(...bytes.map(({ kind, value }, i) => {
    const cell = document.createElement("i");
    cell.className = hits.has(i) ? "hit" : freed && kind === "user" ? "freed" : kind;
    cell.textContent = value;
    return cell;
  }));
  heap.setAttribute("aria-label", hits.size ? `${hits.size} bytes were written where they should not be` : "All guard bytes are intact");
  verdict.innerHTML = message;
  buttons.fits.disabled = buttons.long.disabled = buttons.free.disabled = freed;
  buttons.stale.disabled = buttons.exit.disabled = !freed;
}

const actions = {
  fits: () => {
    reset();
    write("seven77");
    draw("Seven letters and the hidden zero at the end: exactly 8 bytes. All good.");
  },
  long: () => {
    reset();
    write("eight888");
    draw("Eight letters fit, but the hidden zero lands one byte past the end. The program notices nothing.");
  },
  free: () => {
    const overflow = hits.size > 0;
    freed = true;
    for (let i = GUARD; i < GUARD + SIZE; i++) bytes[i].value = "DE";
    draw(overflow
      ? "<b>OVERFLOW.</b> free() checks the guard bytes first and finds one changed. The block is then filled with DE and kept under watch."
      : "The guards are intact. The block is filled with DE and kept under watch, not handed back yet.");
    hits.clear();
  },
  stale: () => {
    write("oops");
    draw("The program writes through its old pointer. Nothing crashes, and that is what makes this bug so hard to find.");
  },
  exit: () => draw(hits.size ? "<b>USE_AFTER_FREE.</b> The block should still be all DE. Some of it is not." : "Every byte is still DE. Nobody touched the block."),
  reset: () => {
    reset();
    draw("A fresh block of 8 bytes. Copy some text into it.");
  },
};
for (const [name, button] of Object.entries(buttons)) button.addEventListener("click", actions[name]);
actions.reset();
