import { gsap, ScrollSmoother, reducedMotion } from "./gsap";

export function scrollToSection(id) {
  const target = document.getElementById(id);
  if (!target) return;
  // Keyboard users carry on from the section, not from the menu.
  const focus = () => {
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  };
  const smoother = ScrollSmoother.get();
  if (!smoother) {
    target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
    return focus();
  }
  // Focus only on arrival: ScrollSmoother jumps to anything focused off screen.
  const travel = gsap.to(smoother, {
    scrollTop: smoother.offset(target, "top top"), duration: 1.4, ease: "machine", overwrite: true, onComplete: focus,
  });
  for (const type of ["wheel", "touchstart"]) {
    window.addEventListener(type, () => travel.kill(), { once: true, passive: true });
  }
}

export const lockScroll = (locked) => {
  ScrollSmoother.get()?.paused(locked);
  document.documentElement.classList.toggle("locked", locked);
};
