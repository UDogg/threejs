import { outcome } from "../lib/threebody";

// Works out one batch of starting points and sends back who left, and when.
onmessage = ({ data: { job, points } }) => {
  const out = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 2) {
    const [who, time] = outcome(points[i], points[i + 1]);
    out[i] = who;
    out[i + 1] = time;
  }
  postMessage({ job, out }, [out.buffer]);
};
