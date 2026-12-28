import { gsap, MOTION } from "./gsap";

// Cards lean towards the pointer in 3D. Call inside useGSAP.
export function tiltCards(targets, max = 9) {
  gsap.matchMedia().add(`${MOTION} and (hover: hover)`, () => {
    const undo = gsap.utils.toArray(targets).map((el) => {
      gsap.set(el, { transformPerspective: 1000 });
      const x = gsap.quickTo(el, "rotationX", { duration: 0.6 });
      const y = gsap.quickTo(el, "rotationY", { duration: 0.6 });
      const move = (e) => {
        const box = el.getBoundingClientRect();
        y(((e.clientX - box.left) / box.width - 0.5) * max * 2);
        x((0.5 - (e.clientY - box.top) / box.height) * max * 2);
      };
      const leave = () => (x(0), y(0));
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerleave", leave);
      return () => (el.removeEventListener("pointermove", move), el.removeEventListener("pointerleave", leave));
    });
    return () => undo.forEach((off) => off());
  });
}
