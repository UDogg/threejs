import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Decal, useTexture } from "@react-three/drei";

import { technologies } from "../constants";

const RADIUS = 1;
const balls = technologies.filter((t) => t.icon).slice(0, 24);

// A white logo would vanish on a cream ball, so those balls are dark.
function isPale({ image }) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 24, height: 24 });
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, 24, 24);
  const { data } = context.getImageData(0, 0, 24, 24);
  let light = 0;
  let weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    light += ((data[i] + data[i + 1] + data[i + 2]) / 765) * data[i + 3];
    weight += data[i + 3];
  }
  return light / weight > 0.85;
}

// The technology balls: they drop in, float together and scatter from the
// pointer. All of them share one canvas.
function Pile({ pointer }) {
  const textures = useTexture(balls.map((b) => b.icon));
  const colors = useMemo(() => textures.map((t) => (isPale(t) ? "#1b1436" : "#fff8eb")), [textures]);
  const refs = useRef([]);
  const { viewport } = useThree();
  const state = useMemo(
    () => balls.map((_, i) => ({
      at: new THREE.Vector3((i - balls.length / 2) * 0.9, 9 + (i % 5) * 2.2, (i % 3) - 1),
      velocity: new THREE.Vector3(),
    })),
    []
  );
  const push = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const step = Math.min(delta, 1 / 30);
    const scale = Math.min(1, viewport.width / 15);
    const halfWidth = viewport.width / 2 / scale - RADIUS;
    const wide = Math.max(1, halfWidth / 2);
    const px = (pointer.current.x * viewport.width) / 2 / scale;
    const py = (pointer.current.y * viewport.height) / 2 / scale;

    state.forEach((ball, i) => {
      const { at, velocity } = ball;
      // Drawn to the middle, more gently sideways so the pile spreads out.
      velocity.x -= (at.x / wide ** 2) * 5 * step;
      velocity.y -= at.y * 5 * step;
      velocity.z -= at.z * 9 * step;
      if (pointer.current.inside) {
        push.set(at.x - px, at.y - py, at.z * 0.4);
        const distance = push.length();
        if (distance < 2.6) velocity.addScaledVector(push.normalize(), (2.6 - distance) * 70 * step);
      }
      for (let j = i + 1; j < state.length; j++) {
        push.subVectors(at, state[j].at);
        const overlap = RADIUS * 2.12 - push.length();
        if (overlap <= 0) continue;
        push.normalize().multiplyScalar(overlap * 26 * step);
        velocity.add(push);
        state[j].velocity.sub(push);
      }
      velocity.multiplyScalar(1 - 1.5 * step);
      at.addScaledVector(velocity, step);
      if (Math.abs(at.x) > halfWidth) {
        at.x = Math.sign(at.x) * halfWidth;
        velocity.x *= -0.6;
      }
      const mesh = refs.current[i];
      mesh.position.copy(at).multiplyScalar(scale);
      mesh.scale.setScalar(RADIUS * scale);
      const t = clock.elapsedTime * 0.9 + i * 1.7;
      mesh.rotation.set(velocity.y * -0.07 + Math.sin(t) * 0.16, velocity.x * 0.07 + Math.cos(t * 0.8) * 0.22, Math.sin(t * 0.6) * 0.1);
    });
  });

  return balls.map((ball, i) => (
    <mesh key={ball.name} ref={(el) => (refs.current[i] = el)}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial color={colors[i]} flatShading roughness={0.55} />
      <Decal position={[0, 0, 1]} rotation={[0, 0, 0]} scale={1.05} map={textures[i]} polygonOffsetFactor={-5} />
    </mesh>
  ));
}

export default function Balls() {
  const root = useRef();
  const pointer = useRef({ x: 0, y: 0, inside: false });
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100%" });
    const show = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    load.observe(root.current);
    show.observe(root.current);
    return () => (load.disconnect(), show.disconnect());
  }, []);

  const move = (e) => {
    const box = root.current.getBoundingClientRect();
    pointer.current = {
      x: ((e.clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((e.clientY - box.top) / box.height) * 2,
      inside: true,
    };
  };
  const leave = () => (pointer.current.inside = false);

  return (
    <div ref={root} className="balls" aria-hidden="true" onPointerMove={move} onPointerDown={move} onPointerLeave={leave} onPointerCancel={leave}>
      {near && (
        <Canvas dpr={[1, 1.5]} frameloop={visible ? "always" : "never"} camera={{ position: [0, 0, 20], fov: 21 }}>
          <ambientLight intensity={0.9} />
          <directionalLight position={[-5, 8, 10]} intensity={2} />
          <directionalLight position={[8, -6, 4]} intensity={1.6} color="#7c4dff" />
          <Suspense fallback={null}><Pile pointer={pointer} /></Suspense>
        </Canvas>
      )}
    </div>
  );
}
