import React, { useEffect, useRef } from "react";

import { reducedMotion } from "../lib/gsap";

// The hidden joke. Drawn in blocks of 6 pixels on a 160 by 90 grid.
const FLAMES = ["#ffd23f", "#ff9a3d", "#ff6a3d", "#e8431b"];

export function paint(ctx, frame) {
  const box = (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * 6, y * 6, w * 6, h * 6);
  };
  box("#241a4d", 0, 0, 160, 90);
  box("#17102f", 0, 72, 160, 18);

  // The server, on fire.
  box("#0d0a1c", 18, 26, 34, 48);
  for (let i = 0; i < 5; i++) {
    box("#5a4d96", 21, 30 + i * 8, 28, 5);
    box((frame + i) % 3 ? "#ff3d0a" : "#0d0a1c", 24, 32 + i * 8, 2, 1);
    box((frame + i * 2) % 4 ? "#ffd23f" : "#0d0a1c", 28, 32 + i * 8, 2, 1);
  }
  for (let x = 12; x < 58; x++) {
    const height = 9 + 7 * Math.sin(x * 0.9 + frame * 0.8) + 5 * Math.sin(x * 2.3 - frame * 1.3);
    for (let y = 0; y < height; y++) box(FLAMES[Math.min(3, Math.floor((y / height) * 4))], x, 73 - y);
    if (x > 17 && x < 52) for (let y = 0; y < height * 0.7; y++) box(FLAMES[Math.min(3, Math.floor((y / height) * 5))], x, 26 - y);
  }

  // The desk and a screen that says all is well.
  box("#8a5a3c", 84, 56, 62, 4);
  box("#6e4630", 88, 60, 4, 16);
  box("#6e4630", 138, 60, 4, 16);
  box("#0d0a1c", 88, 34, 26, 18);
  box("#2fbf71", 90, 36, 22, 14);
  [[95, 43], [96, 44], [97, 45], [98, 44], [99, 43], [100, 42], [101, 41], [102, 40]].forEach(([x, y]) => box("#f4f0ff", x, y, 2, 2));
  box("#0d0a1c", 99, 52, 4, 4);

  // The developer, unbothered, sipping coffee every few seconds.
  const sip = frame % 24 > 16;
  box("#6b3cf0", 122, 44, 16, 14);
  box("#c98d6b", 124, 30, 12, 13);
  box("#1b1230", 123, 27, 14, 6);
  box("#1b1230", 134, 30, 3, 6);
  box("#1b1230", 126, 36, 2, frame % 17 ? 2 : 1);
  box("#1b1230", 131, 36, 2, frame % 17 ? 2 : 1);
  box("#8a4f3a", 127, 40, 4, 1);
  box("#6b3cf0", 117, sip ? 43 : 48, 8, 4);
  box("#f4f0ff", 116, sip ? 38 : 49, 6, 6);
  box("#f4f0ff", 114, sip ? 40 : 51, 2, 3);
  if (!sip) box("#b3a9d6", 118 + (frame % 2), 45 - (frame % 3), 1, 2);

  ctx.font = "900 62px 'Archivo Variable', Impact, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 12;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0d0a1c";
  ctx.fillStyle = "#ffffff";
  [["ALL TESTS PASSED", 70], ["THERE WERE NO TESTS", 520]].forEach(([line, y]) => {
    ctx.strokeText(line, 480, y);
    ctx.fillText(line, 480, y);
  });
}

export default function Meme({ className, ...props }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let frame = 0;
    let timer;
    paint(ctx, frame);
    if (reducedMotion()) return;
    const seen = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = setInterval(() => paint(ctx, ++frame), 125);
    });
    seen.observe(canvas);
    return () => {
      seen.disconnect();
      clearInterval(timer);
    };
  }, []);
  return <canvas ref={ref} width="960" height="540" className={className} {...props} />;
}
