import React, { useEffect, useRef, useState } from "react";

import { eggs } from "../lib/eggs";
import { reducedMotion } from "../lib/gsap";
import { BARE, bridge, cloth, dependencies, EXAMPLE, friday, HEAVIEST, LONGEST, SHOP, SPAN, steelIn, strongest, toSvg } from "../lib/scenes";
import { scrollToSection } from "../lib/scroll";
import { stopped, toMermaid } from "../lib/services";
import Glyph from "./Glyph";
import Heading from "./Heading";

const TABS = [
  { id: "bridge", name: "Bridge", glyph: "bridge", what: "Build a truss and find out what breaks it." },
  { id: "services", name: "Dependencies", glyph: "graph", what: "Paste your services and see what one failure takes down." },
  { id: "cloth", name: "Cloth", glyph: "cloth", what: "A flag worth tearing." },
  { id: "friday", name: "Friday", glyph: "person", what: "One developer, one deploy, 5:55 PM." },
];
const TOOLS = { drag: "Drag", beam: "Add beams", cut: "Cut" };
const HAS = { bridge: ["drag", "beam", "cut"], services: ["drag"], cloth: ["drag", "cut"], friday: ["drag"] };
const GRAVITY = [["Moon", 1.62], ["Mars", 3.72], ["Earth", 9.81], ["Jupiter", 24.79]];
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* A bench can be sent as a link: ?bench= holds its design. */
const encode = (data) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function shared() {
  try {
    const code = new URLSearchParams(location.search).get("bench");
    if (!code || code.length > 12000) return null;
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (typeof data.text === "string") return { text: data.text.slice(0, 6000) };
    const { joints, beams } = data.design;
    const place = (j) => Array.isArray(j) && j.length === 2 && j.every((v) => Number.isFinite(v) && Math.abs(v) < 60);
    const index = (i) => Number.isInteger(i) && i >= 0 && i < joints.length;
    const good = joints.length <= 120 && beams.length <= 320 && joints.every(place) && beams.every(([a, b]) => index(a) && index(b) && a !== b)
      && BARE.joints.every(([x, y], i) => joints[i]?.[0] === x && joints[i][1] === y);
    return good ? { design: { joints, beams: beams.map(([a, b, road]) => [a, b, road ? 1 : 0]) } } : null;
  } catch {
    return null; // not a link made here
  }
}

export default function Lab({ started }) {
  const root = useRef();
  const canvas = useRef();
  const [link] = useState(shared);
  const [tab, setTab] = useState(link?.text ? "services" : "bridge");
  const [tool, setTool] = useState("drag");
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [design, setDesign] = useState(link?.design ?? EXAMPLE);
  const [past, setPast] = useState([]);
  const [text, setText] = useState(link?.text ?? SHOP);
  const [tonnes, setTonnes] = useState(10);
  const [gravity, setGravity] = useState(9.81);
  const [round, setRound] = useState(0); // counts up to rebuild the scene
  const [, refresh] = useState(0);
  const [note, setNote] = useState("");
  const scene = useRef(null);
  const live = useRef({});
  const noteTimer = useRef();
  live.current = { tab, tool, playing, design, gravity, tonnes };

  useEffect(() => {
    if (link && started) scrollToSection("lab");
  }, [link, started]);

  // Builds the scene again whenever its design changes.
  const built = useRef("");
  const key = JSON.stringify([tab, round, tab === "bridge" && design, tab === "services" && text]);
  if (built.current !== key && typeof document !== "undefined") {
    built.current = key;
    const make = { bridge: () => bridge(design), services: () => dependencies(text), cloth, friday };
    scene.current = make[tab]();
    if (reducedMotion() && tab === "services") scene.current.settle(300);
  }
  if (tab !== "services") scene.current.world.gravity = gravity;
  if (tab === "bridge" && !scene.current.truck.test) scene.current.truck.tonnes = tonnes;

  /* The loop: runs only while the bench is on screen. */
  useEffect(() => {
    const el = canvas.current;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let last = 0;
    let owed = 0;
    let told = 0;
    const view = { scale: 1, x: 0, y: 0 };
    const pointer = { at: null, hand: null, grip: null, from: null, cut: null, joint: null };

    const draw = () => {
      const s = scene.current;
      const ratio = Math.min(2, devicePixelRatio);
      const [w, h] = [el.clientWidth, el.clientHeight];
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) (el.width = Math.round(w * ratio)), (el.height = Math.round(h * ratio));
      const [x0, y0, x1, y1] = s.view;
      view.scale = Math.min(w / (x1 - x0), h / (y1 - y0));
      view.x = w / 2 - ((x0 + x1) / 2) * view.scale;
      view.y = h / 2 - ((y0 + y1) / 2) * view.scale;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.setTransform(view.scale * ratio, 0, 0, view.scale * ratio, view.x * ratio, view.y * ratio);
      ctx.lineCap = "round";
      const { tool, tab } = live.current;
      if (tab === "bridge" && tool === "beam") {
        ctx.fillStyle = "rgb(203 189 255 / 0.35)";
        for (let x = 0; x <= SPAN; x++) for (let y = -7; y <= 5; y++) ctx.fillRect(x - 0.04, y - 0.04, 0.08, 0.08);
      }
      s.draw(ctx);
      const { hand, grip, from, at, cut } = pointer;
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = "#f4f0ff";
      ctx.beginPath();
      if (hand) ctx.moveTo(hand.x, hand.y), ctx.lineTo(grip.x, grip.y);
      if (from && at) {
        const end = beamEnd(from, at);
        ctx.lineWidth = 0.22;
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(end.x, end.y);
      }
      if (cut && at) ctx.moveTo(cut.x, cut.y), ctx.lineTo(at.x, at.y);
      ctx.stroke();
    };

    const loop = (time) => {
      frame = requestAnimationFrame(loop);
      owed = Math.min(3, owed + (Math.min(100, time - last) / 1000) * 60);
      last = time;
      const s = scene.current;
      while (owed >= 1) {
        owed--;
        if (!live.current.playing) continue;
        s.tick();
        s.world.step();
      }
      draw();
      if (time - told > 200) (told = time), refresh((n) => n + 1);
      if (s.touched?.includes("Production")) eggs.find("friday");
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (entry.isIntersecting) frame = requestAnimationFrame(loop);
    });
    seen.observe(el);

    /* Pointer */
    const locate = (e) => {
      const box = el.getBoundingClientRect();
      return { x: (e.clientX - box.left - view.x) / view.scale, y: (e.clientY - box.top - view.y) / view.scale };
    };
    const nearest = (p, reach) => {
      let best = null;
      let least = Math.max(reach, 26 / view.scale);
      for (const q of scene.current.world.points) {
        if (q.y > 40 || (q.w === 0 && live.current.tool === "drag")) continue;
        const inside = q.half && Math.abs(q.x - p.x) < q.half && Math.abs(q.y - p.y) < 0.6;
        const d = inside ? 0 : Math.hypot(q.x - p.x, q.y - p.y);
        if (d < least) (least = d), (best = q);
      }
      return best;
    };
    // Beams join joints that are near, or make one on the grid, and are never too long.
    const beamEnd = (from, at) => {
      const reach = (q) => Math.hypot(q.x - from.x, q.y - from.y) <= LONGEST;
      const joint = nearest(at, 0.7);
      if (joint && joint !== from && reach(joint)) return joint;
      const d = Math.hypot(at.x - from.x, at.y - from.y);
      const k = Math.min(1, LONGEST / (d || 1));
      const end = { x: Math.round(from.x + (at.x - from.x) * k), y: Math.round(from.y + (at.y - from.y) * k) };
      return reach(end) ? end : { x: Math.trunc(from.x + (at.x - from.x) * k), y: Math.trunc(from.y + (at.y - from.y) * k) };
    };
    const crosses = (p, q, a, b) => {
      const side = (o, m, n) => (m.x - o.x) * (n.y - o.y) - (m.y - o.y) * (n.x - o.x);
      return side(p, q, a) * side(p, q, b) < 0 && side(a, b, p) * side(a, b, q) < 0;
    };

    const down = (e) => {
      if (e.button) return;
      const s = scene.current;
      const at = locate(e);
      const { tool } = live.current;
      pointer.start = { x: e.clientX, y: e.clientY };
      if (tool === "cut") pointer.cut = at;
      else {
        const p = nearest(at, tool === "beam" ? 0.9 : 1);
        if (!p) return;
        if (tool === "beam") pointer.from = p;
        else {
          pointer.grip = p;
          pointer.hand = s.world.point(at.x, at.y, { mass: 0 });
          pointer.rope = s.world.link(pointer.hand, p, { rest: 0, compliance: s.hand, hand: true });
        }
      }
      pointer.at = at;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      if (!pointer.at) return;
      const at = locate(e);
      if (pointer.hand) Object.assign(pointer.hand, at);
      if (pointer.cut) {
        const s = scene.current;
        const hit = s.world.links.filter((l) => !l.hidden && !l.hand && crosses(pointer.cut, at, l.a, l.b));
        if (hit.length && live.current.tab === "bridge" && !live.current.playing) {
          const gone = new Set(hit.filter((l) => !l.road).map((l) => l.index));
          if (gone.size) edit({ ...live.current.design, beams: live.current.design.beams.filter((_, i) => !gone.has(i)) });
        } else hit.forEach((l) => (l.broken = true));
        pointer.cut = at;
      }
      pointer.at = at;
    };
    const up = (e) => {
      const { hand, grip, rope, from, at, start } = pointer;
      const s = scene.current;
      if (hand) {
        s.world.remove(rope);
        s.world.points = s.world.points.filter((p) => p !== hand);
        const tap = Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6;
        if (tap && e.type === "pointerup" && live.current.tab === "services") toggle(grip.i);
      }
      if (from && at && e.type === "pointerup") {
        const end = beamEnd(from, at);
        const { joints, beams } = live.current.design;
        const a = s.points.indexOf(from);
        let b = s.points.indexOf(end);
        const next = [...joints];
        if (b < 0) b = joints.findIndex(([x, y]) => x === end.x && y === end.y);
        if (b < 0) b = next.push([end.x, end.y]) - 1;
        const known = beams.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
        if (a !== b && !known && next.length <= 120 && beams.length < 320) edit({ joints: next, beams: [...beams, [a, b, 0]] });
      }
      Object.assign(pointer, { at: null, hand: null, grip: null, from: null, cut: null });
    };
    // A finger on a joint moves it; anywhere else it scrolls the page.
    const touch = (e) => {
      const box = el.getBoundingClientRect();
      const t = e.touches[0];
      const at = { x: (t.clientX - box.left - view.x) / view.scale, y: (t.clientY - box.top - view.y) / view.scale };
      if (live.current.tool !== "drag" || nearest(at, 1)) e.preventDefault();
    };
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
    for (const [type, run] of Object.entries(events)) el.addEventListener(type, run);
    el.addEventListener("touchstart", touch, { passive: false });
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      for (const [type, run] of Object.entries(events)) el.removeEventListener(type, run);
      el.removeEventListener("touchstart", touch);
    };
  }, []);

  const again = () => setRound((n) => n + 1);
  const say = (message) => {
    setNote(message);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(""), 3500);
  };
  function edit(next) {
    setPast((all) => [...all, live.current.design].slice(-60));
    setDesign(next);
  }
  const undo = () => {
    setDesign(past.at(-1));
    setPast(past.slice(0, -1));
  };
  function toggle(i) {
    const { down } = scene.current;
    if (!down.delete(i)) down.add(i);
    refresh((n) => n + 1);
  }
  const pick = (id) => {
    setTab(id);
    setTool("drag");
    setPlaying(!reducedMotion());
    setNote("");
  };
  const choose = (id) => {
    setTool(id);
    if (id === "beam") (setPlaying(false), again()); // build on the drawing, not on the wreck
  };
  const play = () => {
    if (!playing && tool === "beam") setTool("drag");
    setPlaying(!playing);
  };
  // Finds the limit by trying one crossing after another out of sight, then
  // shows the truck that is a tonne too heavy.
  const limit = () => {
    const carries = strongest(design, gravity);
    setTool("drag");
    setPlaying(true);
    scene.current = bridge(design);
    scene.current.world.gravity = gravity;
    Object.assign(scene.current.truck, { test: true, carries, tonnes: Math.min(carries + 1, HEAVIEST) });
    refresh((n) => n + 1);
    // On a phone the button is below the drawing.
    const { top } = canvas.current.getBoundingClientRect();
    if (top < 0) window.scrollBy({ top: top - 90, behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const copy = async (what, done) => {
    try {
      await navigator.clipboard.writeText(what);
      say(done);
    } catch {
      say("The browser did not allow copying.");
    }
  };
  const share = () => copy(`${location.origin}/?bench=${encode(tab === "services" ? { text } : { design })}`, "Link copied. It opens this exact bench.");
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toSvg(scene.current)], { type: "image/svg+xml" }));
    a.download = "dependencies.svg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const s = scene.current;
  const about = TABS.find((t) => t.id === tab);
  return (
    <section ref={root} id="lab" className="lab" data-opaque>
      <Heading>Test bench</Heading>
      <p className="lab-intro">
        A physics engine made for this site. It works in real units, so the bridge breaks where the numbers say it should,
        and the same springs untangle a map of your services.
      </p>
      <div className="lab-tabs" role="group" aria-label="What to test">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={t.id === tab} onClick={() => pick(t.id)}>
            <Glyph name={t.glyph} /><span><b>{t.name}</b><small>{t.what}</small></span>
          </button>
        ))}
      </div>
      <div className="lab-body">
        <div className="lab-stage rim">
          <canvas ref={canvas} data-tool={tool} role="img" aria-label={`${about.name}: ${about.what}`} />
          <div className="lab-tools">
            {HAS[tab].length > 1 && HAS[tab].map((id) => <button key={id} type="button" aria-pressed={tool === id} onClick={() => choose(id)}>{TOOLS[id]}</button>)}
            <button type="button" onClick={play}>{playing ? "Pause" : "Play"}</button>
            <button type="button" onClick={again}>{tab === "bridge" ? "Repair" : tab === "friday" ? "Deploy again" : tab === "cloth" ? "New cloth" : "Shake up"}</button>
          </div>
        </div>
        <div className="card lab-panel">
          {tab === "bridge" && <BridgePanel {...{ s, design, tonnes, setTonnes, limit, playing, tool }} />}
          {tab === "services" && <ServicesPanel {...{ s, text, setText, toggle }} />}
          {tab === "cloth" && <><h3>Torn threads: {s.torn}</h3><p>{plural(s.world.links.length, "thread")} still hold. Each one snaps when it stretches past 2.6 times its length. Pull hard, or use the cutter.</p></>}
          {tab === "friday" && <FridayPanel s={s} />}

          {tab !== "services" && (
            <fieldset className="lab-gravity">
              <legend>Gravity</legend>
              {GRAVITY.map(([name, g]) => <button key={name} type="button" aria-pressed={gravity === g} onClick={() => setGravity(g)}>{name}</button>)}
            </fieldset>
          )}
          <div className="lab-actions">
            {tab === "bridge" && <>
              <button type="button" disabled={!past.length} onClick={undo}>Undo</button>
              <button type="button" onClick={() => edit(BARE)}>Clear</button>
              <button type="button" onClick={() => edit(EXAMPLE)}>Example</button>
            </>}
            {tab === "services" && <>
              <button type="button" disabled={!s.points.length} onClick={download}>Save as SVG</button>
              <button type="button" disabled={!s.points.length} onClick={() => copy(toMermaid(s.graph), "Mermaid copied.")}>Copy as Mermaid</button>
            </>}
            {(tab === "bridge" || tab === "services") && <button type="button" onClick={share}>Copy link</button>}
          </div>
          <p className="lab-note" role="status">{note}</p>
        </div>
      </div>
    </section>
  );
}

function BridgePanel({ s, design, tonnes, setTonnes, limit, playing, tool }) {
  const { peak, failure, truck } = s;
  const steel = steelIn(design) / 1000;
  const percent = Math.round(peak.use * 100);
  return (
    <>
      <div aria-live={failure ? "polite" : "off"}>
        {failure ? (
          <><h3>It broke at {failure.tonnes} t</h3>
            <p>A {failure.length.toFixed(1)} m beam {failure.pulled ? "was pulled apart" : "buckled as it was squeezed"}. {failure.pulled ? "Share that pull with a second beam, or make the bridge taller." : "Shorter beams resist buckling much better."}</p></>
        ) : tool === "beam" ? (
          <><h3>Building</h3><p>Drag from a joint to add a beam, up to {Math.floor(LONGEST)} m long. Press Play to send the truck.</p></>
        ) : (
          <><h3>{truck.test ? `It carries ${truck.carries} t` : `Busiest beam: ${percent}%`}</h3>
            <p>{!playing ? "Paused." : truck.test ? (truck.carries === HEAVIEST ? "That is the heaviest truck there is. Well built." : `Here comes ${truck.tonnes} t.`) : percent ? `Of what it can take, ${peak.force > 0 ? "being pulled" : "being squeezed"} with ${Math.round(Math.abs(peak.force) / 1000)} kN.` : "Waiting for the truck."}</p></>
        )}
      </div>
      <div className="lab-meter" aria-hidden="true"><i style={{ transform: `scaleX(${failure ? 1 : Math.min(1, peak.use)})` }} /></div>
      <p className="lab-key"><span className="is-pulled">pulled</span> <span className="is-squeezed">squeezed</span></p>
      <label>Truck: {tonnes} t<input type="range" min="1" max="60" value={tonnes} onChange={(e) => setTonnes(Number(e.target.value))} /></label>
      <button type="button" className="button" onClick={limit}>Find the limit</button>
      <p className="quiet">{plural(design.beams.length, "beam")}, {steel.toFixed(1)} t of steel. On Earth the example carries 10 t with 3.5 t of steel. Can you beat it?</p>
    </>
  );
}

function ServicesPanel({ s, text, setText, toggle }) {
  const { graph, down } = s;
  const failed = s.failed();
  const ranked = graph.names.map((name, i) => ({ name, i, takes: stopped(graph, [i]).size - 1 })).sort((a, b) => b.takes - a.takes);
  const names = (set) => [...set].map((i) => graph.names[i]).join(", ");
  const others = [...failed].filter((i) => !down.has(i));
  return (
    <>
      <div aria-live="polite">
        {down.size ? (
          <><h3>{failed.size} of {graph.names.length} stop</h3><p>{names(down)} {down.size > 1 ? "are" : "is"} down{others.length ? `, and so are ${names(others)}` : ". Nothing else needs it"}.</p></>
        ) : (
          <><h3>{plural(graph.names.length, "service")}</h3><p>{ranked[0]?.takes ? `Watch ${ranked[0].name}: if it fails, ${plural(ranked[0].takes, "other")} fail with it.` : "Write what needs what below."} Click a service to switch it off.</p></>
        )}
      </div>
      <ul className="lab-services" aria-label="Services, most damaging first">
        {ranked.map(({ name, i, takes }) => <li key={name}><button type="button" aria-pressed={down.has(i)} onClick={() => toggle(i)}>{name} <small>{takes}</small></button></li>)}
      </ul>
      <label>Arrows, Mermaid or a docker-compose file<textarea rows="7" value={text} spellCheck="false" maxLength="6000" onChange={(e) => setText(e.target.value)} /></label>
      <p className="quiet">It stays in your browser. Nothing is sent anywhere.</p>
    </>
  );
}

function FridayPanel({ s }) {
  const shipped = s.touched.includes("Production");
  const missed = s.stages.filter((name) => name !== "Production" && !s.touched.includes(name));
  return (
    <div aria-live="polite">
      <h3>{shipped ? "It is in production." : "Deploying..."}</h3>
      <p>{shipped ? `${missed.length ? `Skipped ${missed.join(" and ").toLowerCase()}. ` : "Every check was hit on the way down. "}See you on Monday.` : "Pick the developer up if you want to stop this."}</p>
    </div>
  );
}
