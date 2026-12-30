// All site text lives in ../content/portfolio.json, which the /admin portal edits.
import content from "../content/portfolio.json";
import { resolveImage } from "../content/images";

export const navLinks = [
  { id: "about", title: "About" },
  { id: "work", title: "Work" },
  { id: "projects", title: "Projects" },
  { id: "lab", title: "Bench" },
  { id: "contact", title: "Contact" },
  { id: "resume", title: "Resume" },
  { id: "diploma", title: "Diploma" },
];

export const RESUME_URL = "/resume.pdf";

const withImage = (key) => (item) => ({ ...item, [key]: resolveImage(item[key]) });

export const { hero, about, typing, education, skills, funFacts, contact, places, lastUpdated } = content;
export const services = content.services.map(withImage("icon"));
export const technologies = content.technologies.map(withImage("icon"));
export const experiences = content.experiences.map(withImage("icon"));
export const testimonials = content.testimonials.map(withImage("image"));
export const projects = content.projects.map(withImage("image"));
export const research = content.research.map(withImage("image"));
