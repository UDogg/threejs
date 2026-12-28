import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor, useGLTF } from "@react-three/drei";
import { Bloom, ChromaticAberration, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";

import { gsap, reducedMotion, ScrollTrigger } from "../lib/gsap";
import { rig } from "../lib/rig";
import Field from "./Field";

const GAP = 9; // distance between the parts of the machine
const VIOLET = "#6b3cf0";
const HOT = "#ff6a3d";

// 0 when a part is in view, 1 when it is a stop away. Parts fly together as
// they arrive and come apart as they leave.
const away = (stop) => {
  const distance = Math.min(1, Math.abs(rig.stop - stop));
  return distance * distance * (3 - 2 * distance);
};

const metal = new THREE.MeshStandardMaterial({ color: "#9a8fd0", metalness: 0.85, roughness: 0.34 });
const dark = new THREE.MeshStandardMaterial({ color: "#5a4d96", metalness: 0.75, roughness: 0.45 });
const violet = new THREE.MeshStandardMaterial({ color: "#5b2be0", metalness: 0.5, roughness: 0.35, emissive: "#4a1fd6", emissiveIntensity: 0.4 });
const hot = new THREE.MeshStandardMaterial({ color: "#ff4a17", metalness: 0.3, roughness: 0.4, emissive: "#ff3d0a", emissiveIntensity: 0.55 });

// Fits a model into a box of the given width, centred on the origin.
// Each model is measured once: the loader hands back the same object after a
// remount, by then already scaled.
const measured = new WeakMap();
function Model({ url, width, ...props }) {
  const { scene } = useGLTF(url, false, true);
  const { scale, offset } = useMemo(() => {
    if (!measured.has(scene)) measured.set(scene, new THREE.Box3().setFromObject(scene));
    const box = measured.get(scene);
    const size = box.getSize(new THREE.Vector3());
    const fit = width / Math.max(size.x, size.z);
    return { scale: fit, offset: box.getCenter(new THREE.Vector3()).multiplyScalar(-fit) };
  }, [scene, width]);
  return (
    <group {...props}>
      <primitive object={scene} scale={scale} position={offset} />
    </group>
  );
}

function gearGeometry(teeth, radius, depth, hole) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const at = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
  shape.moveTo(...at(0, radius));
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    shape.lineTo(...at(a + step * 0.12, radius * 1.14));
    shape.lineTo(...at(a + step * 0.38, radius * 1.14));
    shape.lineTo(...at(a + step * 0.5, radius));
    shape.lineTo(...at(a + step, radius));
  }
  const add = (x, y, r) => shape.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
  add(0, 0, hole);
  for (let i = 0; i < 6; i++) add(...at((i * Math.PI) / 3, radius * 0.62), radius * 0.17);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20,
  });
  return geometry.rotateX(Math.PI / 2).center();
}

function Gears() {
  const root = useRef();
  const refs = useRef([]);
  const gears = useMemo(
    () => [
      { teeth: 24, radius: 1.7, y: 0.9, x: 0, material: metal },
      { teeth: 12, radius: 0.85, y: 0.9, x: 2.68, material: hot },
      { teeth: 16, radius: 1.15, y: -0.1, x: 0, material: violet },
      { teeth: 20, radius: 1.42, y: -0.1, x: -2.7, material: metal },
      { teeth: 28, radius: 2, y: -1.1, x: 0, material: dark },
    ].map((g) => ({ ...g, geometry: gearGeometry(g.teeth, g.radius, 0.34, 0.2) })),
    []
  );
  useFrame(() => {
    const apart = away(1);
    root.current.visible = apart < 0.99;
    // Turning at a rate set by the teeth keeps meshing pairs in step.
    refs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const { teeth, x, y } = gears[i];
      mesh.rotation.set(apart * (i - 2) * 0.9, (rig.turn * 14 * (x ? -1 : 1)) / teeth, apart * (i % 2 ? 1.2 : -1.2));
      mesh.position.set(x * (1 + apart * 1.6), y * (1 + apart * 3), apart * (i % 2 ? 3 : -3));
    });
  });
  return (
    <group ref={root} rotation-x={0.45}>
      {gears.map((g, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={g.geometry} material={g.material} position={[g.x, g.y, 0]} />
      ))}
    </group>
  );
}

// Five servers agreeing with each other, as in DistKV: the leader sends, the
// followers light up.
function Raft() {
  const pulses = useRef([]);
  const root = useRef();
  const nodes = useMemo(
    () => Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
      return new THREE.Vector3(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0);
    }),
    []
  );
  const links = useMemo(() => {
    const list = [];
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => list.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.018, 6))));
    return list;
  }, [nodes]);
  useFrame(({ clock }) => {
    const apart = away(2);
    root.current.visible = apart < 0.99;
    root.current.scale.setScalar(1 + apart * 1.1);
    root.current.rotation.set(apart * 1.4, -0.35, apart * 2.2);
    pulses.current.forEach((mesh, i) => {
      const t = (clock.elapsedTime * 0.7 + i * 0.05) % 1;
      mesh?.position.lerpVectors(nodes[0], nodes[i + 1], t);
    });
  });
  return (
    <group ref={root}>
      <mesh material={dark}><torusGeometry args={[2.1, 0.05, 12, 90]} /></mesh>
      {links.map((geometry, i) => <mesh key={i} geometry={geometry} material={metal} />)}
      {nodes.map((position, i) => (
        <group key={i} position={position}>
          <mesh material={i ? violet : hot}><icosahedronGeometry args={[i ? 0.36 : 0.5, 1]} /></mesh>
          <mesh material={metal} rotation-x={Math.PI / 2}><torusGeometry args={[i ? 0.56 : 0.76, 0.03, 8, 40]} /></mesh>
        </group>
      ))}
      {nodes.slice(1).map((_, i) => (
        <mesh key={i} ref={(el) => (pulses.current[i] = el)} material={hot}><sphereGeometry args={[0.09, 12, 12]} /></mesh>
      ))}
    </group>
  );
}

// Storage platters with a ring of heap blocks around them.
function Storage() {
  const root = useRef();
  const blocks = useRef();
  const platters = useRef([]);
  const count = 72;
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 2.75, (Math.floor(i / 24) - 1) * 0.62, Math.sin(a) * 2.75);
      dummy.rotation.y = -a;
      dummy.scale.set(0.2, 0.42, 0.5);
      dummy.updateMatrix();
      blocks.current.setMatrixAt(i, dummy.matrix);
      blocks.current.setColorAt(i, color.set(i % 11 === 3 ? HOT : i % 5 === 0 ? VIOLET : "#3a3360"));
    }
    blocks.current.instanceMatrix.needsUpdate = true;
    blocks.current.instanceColor.needsUpdate = true;
    blocks.current.material.needsUpdate = true; // recompile with per-block colours
  }, []);
  useFrame(() => {
    const apart = away(3);
    root.current.visible = apart < 0.99;
    blocks.current.rotation.y = -rig.turn * 0.8 + apart * 3;
    blocks.current.scale.set(1 + apart * 1.8, 1 + apart * 2.5, 1 + apart * 1.8);
    platters.current.forEach((disk, i) => {
      if (!disk) return;
      disk.position.set(apart * (i % 2 ? 1.4 : -1.4), (i - 2) * (0.45 + apart * 0.9), 0);
      disk.rotation.z = apart * (i % 2 ? 0.8 : -0.8);
    });
  });
  return (
    <group ref={root} rotation-x={0.5}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} ref={(el) => (platters.current[i] = el)} material={i === 2 ? violet : metal}><cylinderGeometry args={[1.9, 1.9, 0.08, 72]} /></mesh>
      ))}
      <instancedMesh ref={blocks} args={[null, null, count]}>
        <boxGeometry />
        <meshStandardMaterial metalness={0.5} roughness={0.4} />
      </instancedMesh>
    </group>
  );
}

function Shaft() {
  const length = GAP * 4;
  const helix = useMemo(() => {
    const points = Array.from({ length: 400 }, (_, i) => {
      const t = i / 399;
      return new THREE.Vector3(Math.cos(t * 95) * 0.42, -t * length, Math.sin(t * 95) * 0.42);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 900, 0.045, 6);
  }, [length]);
  return (
    <group position-y={-1.6}>
      <mesh material={metal} position-y={-length / 2 + 1.5}><cylinderGeometry args={[0.13, 0.13, length - 3, 20]} /></mesh>
      <mesh geometry={helix} material={violet} scale-y={0.92} />
    </group>
  );
}

function Rig({ onReady }) {
  const travel = useRef();
  const spin = useRef();
  const pc = useRef();
  const planet = useRef();
  const { viewport, gl } = useThree();
  const still = useMemo(reducedMotion, []);

  useEffect(() => void onReady(), [onReady]);

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    if (!still) rig.turn += step * (0.12 + rig.spin);
    const narrow = viewport.width < 6;
    const size = Math.min(1, viewport.width / (narrow ? 6.4 : 9));
    travel.current.position.set(
      narrow ? 0 : rig.x * viewport.width * 0.5,
      rig.stop * GAP * size - (1 - rig.enter) * 7,
      0
    );
    travel.current.scale.setScalar(size);
    travel.current.rotation.set(rig.py * 0.08, rig.px * 0.14, 0);
    spin.current.rotation.y = rig.turn;
    // The screen stays readable: it only leaves the front once scrolling starts.
    pc.current.position.y = narrow ? -0.55 : -1.3;
    pc.current.rotation.set(rig.pc.pitch, -Math.PI / 2 + 0.3 + rig.stop * 2.4 + (1 - rig.enter) * 3 + rig.pc.yaw, 0);
    planet.current.rotation.set(rig.planet.pitch, rig.turn * 1.3 + away(4) * 4 + rig.planet.yaw, 0);
    planet.current.scale.setScalar(1 - away(4) * 0.6);
    gl.domElement.style.opacity = rig.dim;
  });

  return (
    <group ref={travel}>
      <group ref={pc}><Model url="/models/pc.glb" width={5.6} /></group>
      <group ref={spin}><Shaft /></group>
      <group position-y={-GAP}><Gears /></group>
      <group position-y={-GAP * 2}><Raft /></group>
      <group position-y={-GAP * 3}><Storage /></group>
      <group ref={planet} position-y={-GAP * 4}><Model url="/models/planet.glb" width={5.2} /></group>
    </group>
  );
}

const offset = new THREE.Vector2();
function Effects() {
  const aberration = useRef();
  useFrame(() => {
    const amount = Math.min(0.006, Math.abs(rig.spin) * 0.0012) + (1 - rig.enter) * 0.004;
    aberration.current?.offset.set(amount, amount * 0.4);
  });
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.85} luminanceSmoothing={0.25} radius={0.7} />
      <ChromaticAberration ref={aberration} offset={offset} />
      <Vignette offset={0.25} darkness={0.55} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

export default function Machine({ onReady }) {
  // Phones, and computers that cannot keep up, do without the glow.
  const [narrow] = useState(() => window.innerWidth < 900);
  const [effects, setEffects] = useState(!narrow);
  const [covered, setCovered] = useState(false);

  // Stop drawing while an opaque section fills the screen.
  useEffect(() => {
    const triggers = gsap.utils.toArray("[data-opaque]").map((el) =>
      ScrollTrigger.create({ trigger: el, start: "top top", end: "bottom bottom", onToggle: (self) => setCovered(self.isActive) })
    );
    const move = (e) => {
      gsap.to(rig, { px: (e.clientX / innerWidth) * 2 - 1, py: (e.clientY / innerHeight) * 2 - 1, duration: 1.2, overwrite: "auto" });
    };
    if (!reducedMotion()) window.addEventListener("pointermove", move);
    return () => {
      triggers.forEach((t) => t.kill());
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <Canvas
      frameloop={covered ? "never" : "always"}
      dpr={effects || narrow ? [1, 1.5] : 1}
      camera={{ position: [0, 0, 13], fov: 34 }}
      gl={{ powerPreference: "high-performance" }}
    >
      <color attach="background" args={["#0d0a1c"]} />
      <PerformanceMonitor onDecline={() => setEffects(false)} />
      <Field count={narrow ? 900 : 2600} />
      {effects && <Effects />}
      <ambientLight intensity={0.8} />
      <directionalLight position={[4, 6, 8]} intensity={3.4} />
      <pointLight position={[-6, 2, 4]} intensity={60} color={VIOLET} />
      <Suspense fallback={null}>
        <Environment resolution={128} frames={1}>
          <Lightformer intensity={7} position={[0, 4, 4]} scale={[8, 2, 1]} />
          <Lightformer intensity={8} color="#a78bff" position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
          <Lightformer intensity={6} color="#ff8a5c" position={[5, -1, 2]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} />
        </Environment>
        <Rig onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
