// Copies the portal's secrets from GitHub Actions to this repository's Vercel
// project and redeploys it. Run by .github/workflows/sync-portal-secrets.yml.
const { PORTAL_PASSWORD = "", PORTAL_GITHUB_TOKEN = "", VERCEL_TOKEN = "", VERCEL_PROJECT = "", RESEND_API_KEY = "", GITHUB_REPOSITORY } = process.env;

const fail = (message) => {
  console.error(`::error::${message}`);
  process.exit(1);
};

const missing = Object.entries({ PORTAL_PASSWORD, PORTAL_GITHUB_TOKEN, VERCEL_TOKEN })
  .filter(([, value]) => !value)
  .map(([name]) => name);
if (missing.length) fail(`Add these repository secrets first: ${missing.join(", ")}`);
if (PORTAL_PASSWORD.length < 12) fail("PORTAL_PASSWORD must be at least 12 characters.");

async function vercel(path, { teamId, method = "GET", body } = {}) {
  const url = new URL(path, "https://api.vercel.com");
  if (teamId) url.searchParams.set("teamId", teamId);
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${VERCEL_TOKEN}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) fail(`Vercel ${method} ${url.pathname}: ${response.status} ${data.error?.message ?? ""}`);
  return data;
}

// Find the project linked to this repository, in the account or its teams.
const { teams = [] } = await vercel("/v2/teams?limit=100");
const found = new Map();
for (const teamId of [undefined, ...teams.map((t) => t.id)]) {
  const repoUrl = encodeURIComponent(`https://github.com/${GITHUB_REPOSITORY}`);
  const { projects } = await vercel(`/v9/projects?limit=100&repoUrl=${repoUrl}`, { teamId });
  for (const project of projects) found.set(project.id, { project, teamId: teamId ?? found.get(project.id)?.teamId });
}
const matches = [...found.values()].filter(({ project }) => !VERCEL_PROJECT || project.name === VERCEL_PROJECT);
if (matches.length !== 1) {
  const names = [...found.values()].map(({ project }) => project.name).join(", ") || "none";
  fail(`Expected one Vercel project for this repository. Found: ${names}. Run again with the project's name.`);
}
const [{ project, teamId }] = matches;

// Production only, so preview deployments cannot publish.
for (const [key, value] of Object.entries({ PORTAL_PASSWORD, PORTAL_GITHUB_TOKEN, RESEND_API_KEY })) {
  if (!value) continue; // RESEND_API_KEY is optional.
  await vercel(`/v10/projects/${project.id}/env?upsert=true`, {
    teamId,
    method: "POST",
    body: { key, value, type: "sensitive", target: ["production"] },
  });
  console.log(`Set ${key} on ${project.name}`);
}

// Variables only reach new deployments.
const { deployments } = await vercel(`/v6/deployments?projectId=${project.id}&target=production&state=READY&limit=1`, { teamId });
if (!deployments.length) fail("Secrets are set, but there is no production deployment to redeploy. Deploy once from Vercel.");
await vercel("/v13/deployments?forceNew=1", {
  teamId,
  method: "POST",
  body: { name: project.name, project: project.id, deploymentId: deployments[0].uid, target: "production" },
});
console.log("Redeploying. The portal is ready once that finishes.");
