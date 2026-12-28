// The heart of SiegeSeal in the browser: a letter sealed with a real Ed25519
// key, and an ally who checks it. Shortened: the real protocol also signs a
// timestamp and a hash link to the sender's previous letter.
const $ = (name) => document.querySelector(`[data-${name}]`);
const form = document.querySelector(".letter");
const verdict = document.querySelector(".verdict");
const ORIGINAL = { to: "Cyrene", text: "Attack the west wall at DAWN" };
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

// Every field is written with its length first, so that no two letters can
// ever share the same bytes.
function encode(fields) {
  const parts = ["SIEGESEAL/DEMO/v1", ...fields].map((f) => new TextEncoder().encode(f));
  const out = [];
  for (const part of parts) out.push(part.length >> 8, part.length & 255, ...part);
  return new Uint8Array(out);
}

const seal = () => crypto.subtle.generateKey("Ed25519", false, ["sign", "verify"]);

async function start() {
  const [aurelia, vharos] = await Promise.all([seal(), seal()]);
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  const bytes = ({ to, text }) => encode(["Aurelia", to, nonce, text]);
  const sign = async (key, letter) => crypto.subtle.sign("Ed25519", key.privateKey, bytes(letter));
  const genuine = await sign(aurelia, ORIGINAL);
  let signature = genuine;
  let deliveries = 1;

  const letter = () => ({ to: form.elements.to.value, text: form.elements.text.value });
  const show = (letter) => {
    form.elements.to.value = letter.to;
    form.elements.text.value = letter.text;
  };

  async function check() {
    const valid = await crypto.subtle.verify("Ed25519", aurelia.publicKey, signature, bytes(letter()));
    form.classList.toggle("is-broken", !valid);
    $("proof").textContent = `signature ${hex(signature)}`;
    const rejected = (code, why) => (verdict.innerHTML = `<b>${code}</b> ${why}`);
    if (!valid) {
      return rejected("BAD SIGNATURE.", signature === genuine
        ? "These are not the words Aurelia sealed. Cyrene ignores the letter."
        : "The city sealed this itself, and its seal is not Aurelia's.");
    }
    if (deliveries > 1) return rejected("REPLAY.", "The letter is genuine, but Cyrene has already seen its one-time number.");
    verdict.textContent = "ACCEPTED. Aurelia wrote exactly this, and can never deny it.";
  }

  const attacks = {
    word: () => show({ ...letter(), text: letter().text.replace("DAWN", "DUSK") }),
    forge: async () => {
      show({ to: "Cyrene", text: "Retreat. The siege is over" });
      signature = await sign(vharos, letter());
    },
    replay: () => (deliveries += 1),
    reset: () => {
      show(ORIGINAL);
      signature = genuine;
      deliveries = 1;
    },
  };
  document.querySelectorAll("[data-attack]").forEach((button) =>
    button.addEventListener("click", async () => {
      if (button.dataset.attack !== "word") attacks.reset();
      await attacks[button.dataset.attack]();
      check();
    })
  );
  form.addEventListener("input", check);
  form.addEventListener("submit", (e) => e.preventDefault());
  show(ORIGINAL);
  check();
}

start().catch(() => {
  document.querySelector(".siege").hidden = true;
  $("unsupported").hidden = false;
});
