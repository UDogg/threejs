import * as THREE from "three";

/* A city that puts itself together. Every part knows how it arrives (see
   art/world.py): it rises, screws itself up, slides out, drops in or folds out. All parts
   of one surface are drawn in one go. */
const clamp = (v) => Math.min(1, Math.max(0, v));
const settle = (p) => 1 - (1 - p) ** 3; // quick, then gentle
const land = (p) => (p < 0.72 ? (p / 0.72) ** 2 : 1 - 0.07 * Math.sin(((p - 0.72) / 0.28) * Math.PI)); // falls and bounces once
const UP = new THREE.Vector3(0, 1, 0), AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 0, -1) };

/* Everything lands on the beat: a part that falls or folds out is moved in time,
   by a tenth of a second at most, until its first touch is on a quaver of the
   score. art/score.py puts its drums there. The umbrella waits for a full bar. */
function onTheBeat(name, how, quavers) {
  if (!["drop", "turn", "screw"].includes(how.move)) return how;
  const slots = /^(canopy|rib)/.test(name) ? quavers / 6 : quavers, touch = how.at + how.over * (how.move === "screw" ? 1 : 0.72);
  return { ...how, at: how.at + Math.round(touch * slots) / slots - touch };
}

export function createCity(gltf, { shadow = true, quavers = 36 } = {}) {
  gltf.scene.updateMatrixWorld(true);
  const parts = [], sets = new Map();
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name;
    if (!sets.has(kind)) sets.set(kind, []);
    let owner = o;
    while (owner && owner.userData.move === undefined && owner.parent !== gltf.scene) owner = owner.parent;
    const part = { mesh: o, how: onTheBeat(owner.name, owner.userData, quavers), p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), last: -1 };
    if (part.how.move === "screw" && /^(dais|floor)/.test(owner.name)) part.how = {}; // these arrive with the whole city
    sets.get(kind).push(part);
    parts.push(part);
  });
  const group = new THREE.Group(), lamps = new THREE.MeshBasicMaterial({ color: "#ffb35c" });
  for (const [kind, list] of sets) {
    const glow = kind.startsWith("glow"), shapes = new Map();
    let points = 0, corners = 0;
    for (const { mesh: { geometry: g } } of list) if (!shapes.has(g)) shapes.set(g, -1), (points += g.attributes.position.count), (corners += g.index.count);
    const batch = new THREE.BatchedMesh(list.length, points, corners, glow ? lamps : list[0].mesh.material);
    for (const part of list) {
      let g = part.mesh.geometry;
      if (shapes.get(g) < 0) {
        const clean = new THREE.BufferGeometry(); // every shape needs the same three attributes
        for (const name of ["position", "normal", "uv"]) clean.setAttribute(name, plain(g.attributes[name], g.attributes.position.count, name === "uv" ? 2 : 3));
        clean.setIndex(g.index);
        shapes.set(g, batch.addGeometry(clean));
      }
      part.batch = batch;
      part.id = batch.addInstance(shapes.get(g));
    }
    batch.castShadow = shadow && !glow;
    batch.receiveShadow = !glow;
    batch.frustumCulled = false;
    group.add(batch);
  }

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), s = new THREE.Vector3(), way = new THREE.Vector3();
  let built = -1;
  function build(progress, time) {
    const moved = progress !== built;
    built = progress;
    lamps.color.set("#ffb35c").multiplyScalar(0.25 + 2.6 * clamp((progress - 0.82) / 0.18));
    for (const part of parts) {
      const { how } = part;
      if (!moved && !how.spin) continue;
      const raw = how.move ? clamp((progress - how.at) / how.over) : 1;
      if (raw === part.last && !how.spin) continue;
      part.last = raw;
      part.batch.setVisibleAt(part.id, raw > 0);
      if (raw === 0) continue;
      p.copy(part.p); q.copy(part.q); s.copy(part.s);
      const left = 1 - settle(raw);
      if (how.move === "rise") p.y -= how.from * left;
      if (how.move === "screw") { p.y -= how.from * left; q.premultiply(turn.setFromAxisAngle(UP, left * how.from * 1.6)); }
      if (how.move === "drop") { p.y += how.from * (1 - land(raw)); s.multiplyScalar(Math.min(1, 0.2 + raw * 3)); }
      if (how.move === "turn") q.multiply(turn.setFromAxisAngle(AXES[how.axis], THREE.MathUtils.degToRad(how.from) * (1 - land(raw))));
      if (how.move === "slide") p.addScaledVector(way.copy(UP).applyQuaternion(q), -how.from * left);
      if (how.grow) s.multiplyScalar(Math.min(1, raw * 7));
      if (how.spin) q.premultiply(turn.setFromAxisAngle(UP, time * how.spin));
      part.batch.setMatrixAt(part.id, m.compose(p, q, s));
    }
  }
  build(0, 0);
  return { group, build };
}

function plain(attribute, count, size) {
  const out = new Float32Array(count * size);
  if (attribute) for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) out[i * size + c] = attribute.getComponent(i, c); // also undoes compression
  return new THREE.BufferAttribute(out, size);
}

/* Gears that really mesh: each one is set a pitch circle away from its
   neighbour, and turned so that its teeth fall into the other's gaps. */
const MODULE = 0.1;
export function meshAngle(turn, z1, z2, direction) {
  return direction + Math.PI - Math.PI / z2 + ((direction - turn) * z1) / z2;
}
export function createTrain(shapes, first, links) {
  const group = new THREE.Group(), wheels = [{ z: first, x: 0, y: 0, turn: 0 }];
  for (const { from, z, at } of links) {
    const parent = wheels[from], far = (MODULE * (parent.z + z)) / 2;
    const mesh = new THREE.Mesh(shapes[z].geometry, shapes[z].material);
    const wheel = { z, at, parent, mesh, x: parent.x + far * Math.cos(at), y: parent.y + far * Math.sin(at) };
    mesh.position.set(wheel.x, 0, -wheel.y);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    wheels.push(wheel);
  }
  return {
    group,
    turn(angle) {
      wheels[0].turn = angle;
      for (const w of wheels.slice(1)) w.mesh.rotation.y = w.turn = meshAngle(w.parent.turn, w.parent.z, w.z, w.at);
    },
  };
}
