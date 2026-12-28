import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { CustomEase } from "gsap/CustomEase";
import { Draggable } from "gsap/Draggable";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { Physics2DPlugin } from "gsap/Physics2DPlugin";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(
  useGSAP, CustomEase, Draggable, DrawSVGPlugin, InertiaPlugin, Physics2DPlugin,
  ScrambleTextPlugin, ScrollSmoother, ScrollTrigger, SplitText
);
CustomEase.create("machine", "0.76, 0, 0.18, 1");
gsap.defaults({ ease: "power3.out", duration: 0.9 });

// Everything that moves is set up inside gsap.matchMedia with one of these, so
// people who ask for reduced motion get the finished layout straight away.
export const MOTION = "(prefers-reduced-motion: no-preference)";
export const DESKTOP = `${MOTION} and (min-width: 900px)`;
export const reducedMotion = () => !window.matchMedia(MOTION).matches;

export { gsap, useGSAP, Draggable, ScrollSmoother, ScrollTrigger, SplitText };
