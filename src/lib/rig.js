// Shared between the scroll timelines (which write it) and the 3D machine
// (which reads it every frame), so scrolling never re-renders React.
export const rig = {
  stop: 0, // which part of the machine is in view; fractions are in between
  x: 0, // -1 to 1, left to right across the screen
  dim: 1, // opacity of the whole canvas
  turn: 0, // total rotation, in radians
  spin: 0, // extra speed from fast scrolling
  px: 0, // pointer, -1 to 1
  py: 0,
  pc: { yaw: 0, pitch: 0 }, // how far each has been dragged, see Grab.jsx
  planet: { yaw: 0, pitch: 0 },
  zoom: 0, // 0 to 1 as the camera flies into the computer's screen
  enter: 0, // 0 to 1 while the machine arrives
};

// How much of the scene the camera sees from its usual place, 13 back with a
// 34 degree lens. three-fiber's own viewport is measured from wherever the
// camera is, which changes during the flight into the computer.
export const VIEW_HEIGHT = 2 * 13 * Math.tan((17 * Math.PI) / 180);
