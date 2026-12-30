import React from "react";

// Line drawings on a 48 by 48 grid. Every shape has pathLength 1, so CSS can
// draw each of them in the same way.
const SHAPES = {
  server: ["M8 8h32v13H8zM8 27h32v13H8z", "M14 14.5h.1M14 33.5h.1M22 14.5h12M22 33.5h12"],
  stack: ["M24 6 42 15 24 24 6 15z", "M6 24l18 9 18-9", "M6 33l18 9 18-9"],
  chip: ["M13 13h22v22H13z", "M20 20h8v8h-8z", "M18 13V6M30 13V6M18 42v-7M30 42v-7M13 18H6M13 30H6M42 18h-7M42 30h-7"],
  speech: ["M6 9h36v24H22l-9 8v-8H6z", "M14 18h20M14 25h12"],
  cap: ["M24 10 45 20 24 30 3 20z", "M12 25v9c7 5 17 5 24 0v-9", "M45 20v12"],
  type: ["M8 40 20 8h4l12 32", "M13 28h18", "M40 8v32"],
  engine: ["M24 5 41 14.5v19L24 43 7 33.5v-19z", "M7 14.5 24 24l17-9.5M24 24v19"],
  computer: ["M5 8h38v25H5z", "M17 42h14M24 33v9", "M12 16l5 4-5 4M21 25h8"],
  planet: ["M24 11a13 13 0 1 0 0 26 13 13 0 0 0 0-26z", "M12 30C5 35 2 39 4 41c3 3 15-4 25-14S46 7 44 5c-2-2-6 0-10 4"],
  scene: ["M6 38h36", "M12 38V22l12-12 12 12v16", "M20 38V27h8v11"],
  bridge: ["M3 33h42", "M9 33 16.5 19 24 33l7.5-14L39 33", "M16.5 19h15"],
  graph: ["M24 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 33a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM37 33a5 5 0 1 0 0 10 5 5 0 0 0 0-10z", "M21.5 14.5 13.5 33.5M26.5 14.5l8 19"],
  cloth: ["M6 8h36", "M9 8c-2 12 4 18 0 31 6-4 9 3 15-1s9 4 15 0c-4-13 2-19 0-31", "M19 8c-1 10 2 18 0 29M29 8c1 10-2 18 0 30"],
  person: ["M24 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z", "M24 15v15M24 19l-12-6M24 19l13 5M24 30l-9 13M24 30l11 11"],
};

export default function Glyph({ name, ...props }) {
  return (
    <svg className="glyph" viewBox="0 0 48 48" aria-hidden="true" {...props}>
      {(SHAPES[name] ?? SHAPES.chip).map((d, i) => <path key={name + i} d={d} pathLength="1" style={{ "--i": i }} />)}
    </svg>
  );
}
