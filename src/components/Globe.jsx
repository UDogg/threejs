import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";

import land from "../content/land.json";

const RAD = Math.PI / 180;
const point = ([lat, lng], radius = 1) =>
  new THREE.Vector3(Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lng * RAD)).multiplyScalar(radius);

function Land() {
  const [geometry, map] = useMemo(() => {
    const spots = new Float32Array((land.length / 2) * 3);
    for (let i = 0; i < land.length; i += 2) point([land[i], land[i + 1]], 1.004).toArray(spots, (i / 2) * 3);
    const dot = document.createElement("canvas");
    dot.width = dot.height = 32;
    const ctx = dot.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
    return [new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(spots, 3)), new THREE.CanvasTexture(dot)];
  }, []);
  return <points geometry={geometry}><pointsMaterial map={map} alphaTest={0.5} size={0.03} color="#a78bff" /></points>;
}

function Pin({ at, active, onPick }) {
  const pulse = useRef();
  const place = useMemo(() => {
    const position = point(at, 1.01);
    return { position, quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize()) };
  }, [at]);
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * 0.6) % 1;
    pulse.current.scale.setScalar(active ? 1 + t * 2.2 : 1);
    pulse.current.material.opacity = active ? 1 - t : 0.5;
  });
  return (
    <group {...place}>
      <mesh><circleGeometry args={[0.03, 24]} /><meshBasicMaterial color={active ? "#ff6a3d" : "#f4f0ff"} /></mesh>
      <mesh ref={pulse}><ringGeometry args={[0.042, 0.052, 32]} /><meshBasicMaterial color="#ff6a3d" transparent /></mesh>
      <mesh onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onPick(); }}><sphereGeometry args={[0.12, 8, 8]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
    </group>
  );
}

// The way from one place to the next, with something always travelling it.
function Route({ from, to }) {
  const traveller = useRef();
  const [curve, geometry] = useMemo(() => {
    const a = point(from);
    const b = point(to);
    const angle = a.angleTo(b);
    const points = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return a.clone().multiplyScalar(Math.sin((1 - t) * angle)).addScaledVector(b, Math.sin(t * angle))
        .normalize().multiplyScalar(1.01 + Math.sin(t * Math.PI) * angle * 0.13);
    });
    const line = new THREE.CatmullRomCurve3(points);
    return [line, new THREE.TubeGeometry(line, 80, 0.005, 6)];
  }, [from, to]);
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * 0.14) % 2;
    curve.getPointAt(t < 1 ? t : 2 - t, traveller.current.position);
  });
  return (
    <>
      <mesh geometry={geometry}><meshBasicMaterial color="#ff6a3d" /></mesh>
      <mesh ref={traveller}><sphereGeometry args={[0.02, 12, 12]} /><meshBasicMaterial color="#ffffff" /></mesh>
    </>
  );
}

function Ball({ turn, places, active, onPick }) {
  const ref = useRef();
  useFrame(() => ref.current.rotation.set(turn.pitch, turn.yaw, 0));
  return (
    <group ref={ref}>
      <mesh><sphereGeometry args={[1, 64, 48]} /><meshStandardMaterial color="#1c1440" roughness={0.75} metalness={0.2} /></mesh>
      <Land />
      {places.slice(1).map((place, i) => <Route key={place.name} from={places[i].at} to={place.at} />)}
      {places.map((place, i) => <Pin key={place.name} at={place.at} active={i === active} onPick={() => onPick(i)} />)}
    </group>
  );
}

export default function Globe({ running, ...props }) {
  return (
    <Canvas frameloop={running ? "always" : "never"} dpr={[1, 2]} camera={{ position: [0, 0, 4.1], fov: 34 }} gl={{ alpha: true }}>
      <ambientLight intensity={1.6} />
      <directionalLight position={[-3, 4, 5]} intensity={3} color="#cbbdff" />
      <Ball {...props} />
    </Canvas>
  );
}
