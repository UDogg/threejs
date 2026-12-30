// Reads "a -> b, c", Mermaid and docker-compose files into a list of services
// and what each one needs.
const MAX = 40;

function compose(text) {
  const lines = text.split("\n").filter((l) => l.trim() && !/^\s*#/.test(l));
  const indent = (l) => l.length - l.trimStart().length;
  const key = (l) => l.trim().replace(/\s+#.*$/, "").replace(/:.*$/, "").replace(/^["']|["']$/g, "");
  const start = lines.findIndex((l) => /^services:\s*(#.*)?$/.test(l));
  const edges = [];
  const names = [];
  let level = null;
  let service = null;
  let needs = null; // indent of the open depends_on, if any
  let child = null; // indent of its entries
  for (const line of lines.slice(start + 1)) {
    const at = indent(line);
    if (at === 0) break;
    level ??= at;
    if (at === level) {
      service = key(line);
      names.push(service);
      needs = null;
    } else if (/^depends_on:/.test(line.trim())) {
      needs = at;
      child = null;
      const inline = line.match(/\[(.*)\]/);
      if (inline) inline[1].split(",").forEach((n) => n.trim() && edges.push([service, n.trim().replace(/["']/g, "")]));
    } else if (needs !== null && line.trim().startsWith("- ") && at >= needs) {
      edges.push([service, key(line.trim().slice(2))]);
    } else if (needs !== null && at > needs) {
      child ??= at;
      if (at === child) edges.push([service, key(line)]);
    } else needs = null;
  }
  return { names, edges };
}

function arrows(text) {
  const labels = {};
  const names = [];
  const edges = [];
  const name = (part) => {
    const [, id, label] = part.trim().match(/^([^[({]+?)\s*(?:[[({]+"?([^\])}"]*)"?[\])}]+)?$/) ?? [null, part.trim()];
    if (label) labels[id] = label;
    if (id) names.push(id);
    return id;
  };
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\|[^|]*\|/g, "").replace(/;\s*$/, "").trim();
    if (!line || /^(#|%%|graph\b|flowchart\b|subgraph\b|end$|classDef\b|class\b|style\b)/.test(line)) continue;
    const groups = line.split(/\s*(?:-+\.?-*>|=+>)\s*/).map((g) => g.split(/\s*[,&]\s*/).map(name).filter(Boolean));
    groups.slice(1).forEach((to, i) => groups[i].forEach((a) => to.forEach((b) => edges.push([a, b]))));
  }
  const show = (id) => labels[id] ?? id;
  return { names: names.map(show), edges: edges.map(([a, b]) => [show(a), show(b)]) };
}

export function readServices(text) {
  const { names, edges } = /^services:\s*(#.*)?$/m.test(text) ? compose(text) : arrows(text);
  const all = [...new Set([...names, ...edges.flat()])].map((n) => n.slice(0, 28)).slice(0, MAX);
  const index = new Map(all.map((n, i) => [n, i]));
  const seen = new Set();
  const pairs = edges
    .map(([a, b]) => [index.get(a.slice(0, 28)), index.get(b.slice(0, 28))])
    .filter(([a, b]) => a !== undefined && b !== undefined && a !== b && !seen.has(`${a},${b}`) && seen.add(`${a},${b}`));
  return { names: all, edges: pairs };
}

// Everything that stops when `down` stops: whatever needs it, and so on up.
export function stopped({ edges }, down) {
  const out = new Set(down);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [a, b] of edges) if (out.has(b) && !out.has(a)) grew = out.add(a) && true;
  }
  return out;
}

export const toMermaid = ({ names, edges }) =>
  ["graph TD", ...names.map((n, i) => `  s${i}["${n.replace(/"/g, "'")}"]`), ...edges.map(([a, b]) => `  s${a} --> s${b}`)].join("\n");
