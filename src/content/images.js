// Built-in images. Content refers to them by key; images uploaded through the
// portal are referred to by path instead (e.g. "/uploads/photo.png").
import * as assets from "../assets";
import gene from "../assets/gene.jpeg";
import sharon from "../assets/o.jpeg";
import sunthar from "../assets/sunthar.jpeg";

export const images = {
  web: assets.web,
  mobile: assets.mobile,
  backend: assets.backend,
  creator: assets.creator,
  html: assets.html,
  css: assets.css,
  javascript: assets.javascript,
  typescript: assets.typescript,
  reactjs: assets.reactjs,
  redux: assets.redux,
  nodejs: assets.nodejs,
  tailwind: assets.tailwind,
  java: assets.java,
  python: assets.python,
  mongodb: assets.mongodb,
  threejs: assets.threejs,
  git: assets.git,
  docker: assets.docker,
  kube: assets.Kube,
  figma: assets.figma,
  psu: assets.PSU,
  "psu-berks": assets.starbucks,
  iocl: assets.IOCL,
  iitb: assets.meta,
  "code-1": assets.carrent,
  "code-2": assets.jobit,
  "code-3": assets.tripguide,
  "code-4": assets.apis,
  kubernetes: assets.kubernetes,
  prisma: assets.ts,
  zig: assets.zig,
  gene,
  sharon,
  sunthar,
};

// Returns "" when there is no image, so components can draw a fallback.
export const resolveImage = (ref) =>
  ref?.startsWith("/") ? ref : images[ref] ?? "";
