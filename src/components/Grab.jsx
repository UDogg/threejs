import React, { useRef } from "react";

import { gsap, useGSAP } from "../lib/gsap";
import { rig } from "../lib/rig";

// An invisible handle over a 3D object. Dragging it turns the object, which
// keeps some momentum when let go. `part` names its entry in rig. A press
// without a drag calls onPress.
export default function Grab({ part, className, onPress, label = "Drag" }) {
  const ref = useRef();
  const press = useRef();
  press.current = onPress;
  useGSAP(() => {
    const el = ref.current;
    const pose = rig[part];
    let id = null;
    let last;
    let speed = 0;
    let moved = 0;

    const down = (e) => {
      if (id !== null || e.button) return;
      id = e.pointerId;
      last = { x: e.clientX, y: e.clientY, time: e.timeStamp };
      speed = 0;
      moved = 0;
      el.setPointerCapture(id);
      gsap.killTweensOf(pose);
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      const turn = (e.clientX - last.x) * 0.009;
      moved += Math.abs(e.clientX - last.x) + Math.abs(e.clientY - last.y);
      pose.yaw += turn;
      pose.pitch = gsap.utils.clamp(-0.5, 0.7, pose.pitch + (e.clientY - last.y) * 0.006);
      const time = Math.max(1, e.timeStamp - last.time) / 1000;
      speed = speed * 0.6 + (turn / time) * 0.4;
      last = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (e.type === "pointerup" && moved < 6) press.current?.();
      const moving = e.timeStamp - last.time < 80 ? gsap.utils.clamp(-14, 14, speed) : 0;
      gsap.to(pose, { yaw: pose.yaw + moving * 0.5, duration: 1.6, ease: "power3.out" });
      gsap.to(pose, { pitch: 0, duration: 1.4, ease: "elastic.out(1, 0.6)" });
    };
    const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
    for (const [type, run] of Object.entries(events)) el.addEventListener(type, run);
    return () => {
      for (const [type, run] of Object.entries(events)) el.removeEventListener(type, run);
    };
  });
  return <div ref={ref} className={`grab ${className}`} aria-hidden="true" data-cursor={label} />;
}
