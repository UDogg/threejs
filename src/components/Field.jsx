import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

import { rig, VIEW_HEIGHT } from "../lib/rig";

const HEIGHT = 16;

const vertexShader = /* glsl */ `
  uniform float uTime, uTurn, uFlow, uSpeed, uSize, uCalm;
  attribute vec4 aSeed; // angle, radius, height, kind
  varying vec3 vColor;
  varying float vStretch, vAlpha;
  void main() {
    float drop = step(0.93, aSeed.w);
    float angle = aSeed.x + uTurn * (1.4 / aSeed.y) * (1.0 - drop);
    float y = aSeed.z + uFlow * mix(0.5 + 1.5 / aSeed.y, 1.0, drop) - uTime * drop * 1.6;
    y = mod(y + ${HEIGHT / 2}.0, ${HEIGHT}.0) - ${HEIGHT / 2}.0;
    vec3 at = vec3(cos(angle) * aSeed.y, y + sin(angle * 2.0) * 0.4 * (1.0 - drop), sin(angle) * aSeed.y);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vStretch = min(1.0, abs(uSpeed) * 0.35) + drop * 0.12;
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + aSeed.w * 90.0);
    vAlpha = mix(twinkle, 0.5, drop) * uCalm * smoothstep(4.0, 9.0, -view.z) * smoothstep(${HEIGHT / 2}.0, ${HEIGHT / 2 - 2}.0, abs(y));
    vColor = mix(mix(vec3(0.55, 0.4, 1.0), vec3(1.0, 0.45, 0.25), step(0.72, aSeed.w)), vec3(0.68, 0.85, 0.95), drop);
    gl_PointSize = uSize * (0.6 + aSeed.w * 0.9 + drop * 1.2) * (1.0 + vStretch * 7.0) / -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vStretch, vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    p.x *= 1.0 + vStretch * 9.0;
    float alpha = smoothstep(0.5, 0.05, length(p)) * vAlpha;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

// The stars and the falling droplets of the first site, now one swirl around
// the machine. Scrolling fast draws them out into streaks.
export default function Field({ count }) {
  const material = useRef();
  const { size, viewport } = useThree();
  const seeds = useMemo(() => {
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      data[i * 4] = Math.random() * Math.PI * 2;
      data[i * 4 + 1] = 1.2 + Math.random() ** 0.7 * 9;
      data[i * 4 + 2] = (Math.random() - 0.5) * HEIGHT;
      data[i * 4 + 3] = Math.random();
    }
    return data;
  }, [count]);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uTurn: { value: 0 }, uFlow: { value: 0 }, uSpeed: { value: 0 }, uSize: { value: 1 }, uCalm: { value: 1 } }),
    []
  );
  useFrame(({ clock }) => {
    const u = material.current.uniforms;
    u.uTime.value = clock.elapsedTime;
    u.uTurn.value = rig.turn * 0.6 + (1 - rig.enter) * 6;
    u.uFlow.value = rig.stop * 9;
    u.uSpeed.value = rig.spin;
    // Bright on the opening screen, faint behind the sections with text.
    const still = 1 - 0.8 * Math.min(1, rig.stop * 2);
    u.uCalm.value = still + (1 - still) * 0.5 * Math.min(1, Math.abs(rig.spin) / 3);
    u.uSize.value = (size.height / VIEW_HEIGHT) * viewport.dpr * 0.95;
  });
  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[new Float32Array(count * 3), 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 4]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
        transparent depthWrite={false} blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
