import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";

import { reducedMotion } from "../lib/gsap";
import { rig } from "../lib/rig";

// Small things in space around the machine: a ship circling the computer,
// meteors, a rover driving round the planet, and two astronauts. The models
// are from Kenney's Space Kit (CC0) and load after the page has opened.
const url = (name) => `/models/space/${name}.glb`;

// The kit has flat, unlit materials. These catch the light of the scene.
const TINTS = { metalRed: "#ff5a2a", metal: "#cbbdff", metalDark: "#6d5fb0", dark: "#2b2150", rock: "#8d7fc8", rockDark: "#5a4d96" };
function Kit({ name, size, ...props }) {
  const { scene } = useGLTF(url(name));
  const copy = useMemo(() => {
    const object = scene.clone(true);
    object.traverse((part) => {
      if (!part.isMesh) return;
      const { name: kind, color } = part.material;
      part.material = new THREE.MeshStandardMaterial({ color: TINTS[kind] ?? color, metalness: 0.25, roughness: 0.5 });
    });
    const box = new THREE.Box3().setFromObject(object);
    const scale = size / box.getSize(new THREE.Vector3()).length();
    object.scale.setScalar(scale);
    object.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
    return object;
  }, [scene, size]);
  return <group {...props}><primitive object={copy} /></group>;
}

function Speech({ lines, width, ...props }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 128 * lines.length;
    const ctx = canvas.getContext("2d");
    ctx.font = "900 104px 'Archivo Variable', Impact, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 22;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0d0a1c";
    ctx.fillStyle = "#fff";
    lines.forEach((text, i) => (ctx.strokeText(text, 512, 64 + i * 128, 990), ctx.fillText(text, 512, 64 + i * 128, 990)));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [lines]);
  return (
    <mesh renderOrder={5} {...props}>
      <planeGeometry args={[width, width * 0.125 * lines.length]} />
      <meshBasicMaterial map={map} transparent depthTest={false} toneMapped={false} />
    </mesh>
  );
}

const QUESTION = ["WAIT, IT'S ALL", "LEGACY CODE?"];
const ANSWER = ["ALWAYS HAS BEEN"];
const METEORS = [[-3.6, 1.5, -2, 0.7], [3.9, 2.2, -3, 0.5], [-4.6, -1.4, -4, 1], [4.8, -0.6, -5, 0.8]];
const still = reducedMotion();

export function HeroOrbit() {
  const ship = useRef();
  const rocks = useRef();
  const root = useRef();
  useFrame(({ clock }) => {
    root.current.visible = rig.stop < 0.95 && rig.enter > 0.02 && rig.zoom < 0.5;
    if (!root.current.visible) return;
    const t = still ? 0.6 : clock.elapsedTime * 0.45;
    // A tilted ring; the ship leans into the turn.
    ship.current.position.set(Math.cos(t) * 3.7, 0.1 + Math.sin(t) * 0.55 + Math.sin(t * 2.3) * 0.12, Math.sin(t) * 3.2);
    ship.current.rotation.set(0, -t + Math.PI, 0.45, "YXZ");
    rocks.current.children.forEach((rock, i) => rock.rotation.set(t * (0.5 + i * 0.13), t * 0.7, i));
  });
  return (
    <group ref={root}>
      <group ref={ship}><Kit name="craft_speederA" size={0.95} /></group>
      <group ref={rocks}>{METEORS.map(([x, y, z, size], i) => <Kit key={i} name="meteor_detailed" size={size} position={[x, y, z]} />)}</group>
    </group>
  );
}

export function PlanetOrbit({ radius, narrow }) {
  const root = useRef();
  const drive = useRef();
  const pair = useRef();
  useFrame(({ clock }) => {
    root.current.visible = rig.stop > 3.05;
    if (!root.current.visible) return;
    const t = still ? 1 : clock.elapsedTime;
    drive.current.rotation.z = -t * 0.16;
    const near = Math.min(1, Math.max(0, (rig.stop - 3.4) / 0.6));
    pair.current.position.set(narrow ? 0 : -0.3, (narrow ? -3.1 : 0) - (1 - near) * 4 + Math.sin(t * 0.7) * 0.08, 0);
    pair.current.children.slice(0, 2).forEach((one, i) => (one.rotation.z = (i ? -0.12 : 0.1) + Math.sin(t * 0.6 + i * 2) * 0.09));
  });
  return (
    <group ref={root}>
      <group rotation={[0.5, 0.35, 0]}>
        <group ref={drive}><Kit name="rover" size={0.8} position={[0, radius + 0.16, 0]} rotation-y={Math.PI / 2} /></group>
        <Kit name="satelliteDish_detailed" size={1} position={[0, radius * 0.7, radius * 0.74]} rotation-x={0.8} />
      </group>
      <group ref={pair}>
        <group position={[0.85, 0.15, 2.9]} rotation-y={2.5}><Kit name="astronautA" size={1.25} /></group>
        <group position={[-1.25, -0.35, 3.3]} rotation-y={1.9}><Kit name="astronautB" size={1.45} /></group>
        <Speech lines={QUESTION} width={1.8} position={[0.85, 1.12, 3]} />
        <Speech lines={ANSWER} width={1.9} position={[-0.95, -1.3, 3.4]} />
      </group>
    </group>
  );
}
