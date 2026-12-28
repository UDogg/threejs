// Describes src/content/portfolio.json. The portal builds its forms from this,
// and the API validates every save against it, so a new field only needs to be
// added here (and used in a component).

const text = (key, label, opts = {}) => ({ key, label, type: "text", required: true, max: 300, ...opts });
const long = (key, label, opts = {}) => text(key, label, { type: "textarea", max: 3000, ...opts });
const optional = { required: false };

export const sections = [
  {
    key: "hero",
    label: "Hero",
    fields: [text("name", "First name"), text("tagline", "Tagline")],
  },
  { key: "about", label: "About", fields: [long("text", "Introduction")] },
  {
    key: "typing",
    label: "Typing line",
    help: 'One per line. Each is typed out after "I am a".',
    type: "lines",
    minItems: 1,
  },
  {
    key: "services",
    label: "Services",
    itemTitle: "title",
    list: true,
    fields: [text("title", "Title"), { key: "icon", label: "Icon", type: "image" }],
  },
  {
    key: "experiences",
    label: "Experience",
    itemTitle: "title",
    itemSubtitle: "company_name",
    list: true,
    fields: [
      text("title", "Job title"),
      text("company_name", "Company"),
      text("date", "Dates"),
      { key: "points", label: "Bullet points (one per line)", type: "lines" },
      { key: "icon", label: "Logo (initials are shown if empty)", type: "image" },
      { key: "iconBg", label: "Logo background", type: "color" },
    ],
  },
  {
    key: "education",
    label: "Education",
    itemTitle: "school",
    list: true,
    fields: [
      text("school", "School"),
      text("degree", "Degree"),
      text("location", "Location", optional),
      text("date", "Dates"),
      long("note", "Note", optional),
    ],
  },
  {
    key: "places",
    label: "Places",
    itemTitle: "name",
    help: "Pins on the globe.",
    list: true,
    minItems: 1,
    fields: [
      text("name", "Name"),
      { key: "coordinates", label: "Latitude, longitude (for example 19.06, 72.90)", type: "coordinates", required: true },
      text("text", "One line"),
      { key: "points", label: "Points (one per line)", type: "lines" },
    ],
  },
  {
    key: "projects",
    label: "Projects",
    itemTitle: "name",
    list: true,
    fields: [
      text("name", "Name"),
      long("description", "Description"),
      { key: "tags", label: "Tags (comma separated)", type: "csv" },
      { key: "source_code_link", label: "Link", type: "url" },
      { key: "image", label: "Image (a coloured cover is shown if empty)", type: "image" },
      { key: "video", label: "Clip (puts the project in the big reel)", type: "video" },
    ],
  },
  {
    key: "research",
    label: "Research",
    itemTitle: "title",
    list: true,
    fields: [
      text("title", "Title"),
      long("description", "Description"),
      { key: "link", label: "Link", type: "url" },
      { key: "image", label: "Picture shown before the clip plays", type: "image" },
      { key: "video", label: "Clip", type: "video" },
    ],
  },
  {
    key: "skills",
    label: "Skills",
    itemTitle: "name",
    list: true,
    fields: [text("name", "Group"), { key: "items", label: "Skills (comma separated)", type: "csv" }],
  },
  {
    key: "technologies",
    label: "Tech belts",
    itemTitle: "name",
    list: true,
    fields: [text("name", "Name"), { key: "icon", label: "Icon", type: "image", required: true }],
  },
  {
    key: "testimonials",
    label: "Testimonials",
    itemTitle: "name",
    list: true,
    fields: [
      text("name", "Name"),
      text("designation", "Role"),
      text("company", "Organisation"),
      long("testimonial", "Quote"),
      { key: "image", label: "Photo", type: "image" },
    ],
  },
  {
    key: "funFacts",
    label: "Fun facts",
    itemTitle: "text",
    list: true,
    fields: [text("text", "Fact"), text("icon", "Emoji", { max: 16, ...optional })],
  },
  {
    key: "contact",
    label: "Contact & footer",
    fields: [
      text("fullName", "Full name"),
      text("email", "Email"),
      text("phone", "Phone", optional),
      text("location", "Location", optional),
      { key: "github", label: "GitHub", type: "url" },
      { key: "linkedin", label: "LinkedIn", type: "url" },
      { key: "website", label: "Website", type: "url" },
      text("note", "Line above the contact form", optional),
    ],
  },
];

const isWebUrl = (value) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};
const isCoordinates = (value) => {
  const parts = value.split(",");
  const [lat, lng] = parts.map((part) => (/^\s*-?\d+(\.\d+)?\s*$/.test(part) ? Number(part) : NaN));
  return parts.length === 2 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
};
const isImageRef = (value) => /^[\w-]+$/.test(value) || /^\/(uploads|media)\/[\w-]+\.(png|jpg|webp)$/.test(value);
const isVideoRef = (value) => /^\/(uploads|media)\/[\w-]+\.mp4$/.test(value);

/**
 * Checks content against the schema and drops unknown keys.
 * Returns { content, errors }; content is only safe to use if errors is empty.
 */
export function validateContent(input) {
  const errors = [];

  const readField = (field, value, where) => {
    if (field.type === "lines" || field.type === "csv") {
      if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
        errors.push(`${where}: expected a list of text`);
        return [];
      }
      const items = value.map((v) => v.trim()).filter(Boolean);
      if (items.length > 100 || items.some((v) => v.length > 1000)) errors.push(`${where}: too long`);
      if (items.length < (field.minItems ?? 0)) errors.push(`${where}: add at least ${field.minItems}`);
      return items;
    }
    if (value != null && typeof value !== "string") {
      errors.push(`${where}: expected text`);
      return "";
    }
    const str = (value ?? "").trim();
    if (!str) {
      if (field.required) errors.push(`${where}: required`);
      return "";
    }
    if (str.length > (field.max ?? 1000)) errors.push(`${where}: too long`);
    if (field.type === "url" && !isWebUrl(str)) errors.push(`${where}: must start with http:// or https://`);
    if (field.type === "image" && !isImageRef(str)) errors.push(`${where}: not a valid image`);
    if (field.type === "video" && !isVideoRef(str)) errors.push(`${where}: not a valid clip`);
    if (field.type === "coordinates" && !isCoordinates(str)) errors.push(`${where}: write it like 19.06, 72.90`);
    if (field.type === "color" && !/^#[0-9a-f]{6}$/i.test(str)) errors.push(`${where}: must look like #1d1836`);
    return str;
  };

  const readObject = (fields, value, where) => {
    const source = value && typeof value === "object" ? value : {};
    return Object.fromEntries(
      fields.map((f) => [f.key, readField(f, source[f.key], `${where} > ${f.label}`)])
    );
  };

  const content = {};
  for (const section of sections) {
    const value = input?.[section.key];
    if (section.list) {
      if (!Array.isArray(value)) {
        errors.push(`${section.label}: expected a list`);
        continue;
      }
      if (value.length < (section.minItems ?? 0)) errors.push(`${section.label}: add at least ${section.minItems}`);
      const max = section.maxItems ?? 60;
      if (value.length > max) errors.push(`${section.label}: ${max} at most`);
      content[section.key] = value.map((item, i) =>
        readObject(section.fields, item, `${section.label} #${i + 1}`)
      );
    } else if (section.fields) {
      content[section.key] = readObject(section.fields, value, section.label);
    } else {
      content[section.key] = readField(section, value, section.label);
    }
  }
  return { content, errors };
}
