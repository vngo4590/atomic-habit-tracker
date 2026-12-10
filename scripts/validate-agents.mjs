#!/usr/bin/env node
// Deterministic guardrails for the repo's AI harness (skills, agents, always-on
// instructions, evals). Dependency-free on purpose. Run: `npm run agents:validate`.
// Exits non-zero and prints one line per problem when anything is wrong.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SKILL_ROOTS = [".agents/skills", ".github/skills"];
export const AGENT_DIR = ".github/agents";

// Always-on files and their byte ceilings. These start at the current baseline
// and get tightened when the instructions are slimmed down.
export const ALWAYS_ON_BUDGETS = {
  "AGENTS.md": 17_500,
  ".github/copilot-instructions.md": 7_500,
  "CLAUDE.md": 200,
};

// Agents that must only read/search: they may not declare edit/execute tools.
export const READ_ONLY_AGENTS = new Set(["atomic-openspec-tracker", "atomic-openspec-planner"]);
const WRITE_TOOLS = new Set(["edit", "execute", "write", "shell", "bash"]);

// Names owned by installed plugins rather than this repo.
const EXTERNAL_PREFIXES = ["web-all-in-one-ai:", "best-practices-agents:"];

// Repo-local component names look like `atomic-...`, `openspec-...` or `skill-improvement-loop`.
const REF_PATTERN = /\b((?:[a-z0-9-]+:)?(?:atomic-[a-z0-9-]+|openspec-[a-z0-9-]+|skill-improvement-loop))\b/g;
// `atomic-habit-tracker` is the repo name, not a component.
// `atomic-habit` is the bare skill prefix (as in `atomic-habit-*`). The two openspec
// names are workflows provided by the OpenSpec CLI, not files in this repo.
const IGNORED_REFS = new Set(["atomic-habit-tracker", "atomic-habit", "openspec-continue-change", "openspec-sync-specs"]);

/** Parse a minimal YAML frontmatter block: top-level `key: value` and `key: |` blocks. */
export function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return null;
  const data = {};
  let blockKey = null;
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) {
      const [, key, raw] = kv;
      if (raw === "|" || raw === ">" || raw === "|-" || raw === ">-") {
        data[key] = "";
        blockKey = key;
      } else {
        data[key] = raw.replace(/^["']|["']$/g, "");
        blockKey = raw === "" ? key : null;
      }
    } else if (blockKey && /^\s+/.test(line)) {
      const item = /^\s+-\s*(.*)$/.exec(line);
      if (item && (data[blockKey] === "" || Array.isArray(data[blockKey]))) {
        data[blockKey] = [...(Array.isArray(data[blockKey]) ? data[blockKey] : []), item[1].replace(/^["']|["']$/g, "")];
      } else if (!Array.isArray(data[blockKey])) {
        data[blockKey] = `${data[blockKey]} ${line.trim()}`.trim();
      }
    }
  }
  return data;
}

/** `tools:` may be `[a, b]`, `a, b`, or a YAML list. */
export function parseTools(value) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value;
  return value.replace(/^\[|\]$/g, "").split(",").map((t) => t.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

function listDirs(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory()) : [];
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function validateEvals(json) {
  const errors = [];
  if (!json || typeof json !== "object" || !Array.isArray(json.evals)) return ["must be an object with an `evals` array"];
  json.evals.forEach((e, i) => {
    if (!e || typeof e.prompt !== "string" || !e.prompt.trim()) errors.push(`evals[${i}].prompt must be a non-empty string`);
    for (const key of ["must", "must_not"]) {
      if (e && e[key] !== undefined && !(Array.isArray(e[key]) && e[key].every((s) => typeof s === "string"))) {
        errors.push(`evals[${i}].${key} must be an array of strings`);
      }
    }
  });
  return errors;
}

/** Validate the harness rooted at `root`. Returns a list of human-readable problems. */
export function validate(root, options = {}) {
  const budgets = options.budgets ?? ALWAYS_ON_BUDGETS;
  const readOnly = options.readOnlyAgents ?? READ_ONLY_AGENTS;
  const problems = [];
  const rel = (p) => relative(root, p).replaceAll("\\", "/");
  const known = new Set();
  const scanned = [];

  // 1. Skills: frontmatter with name + description, name matches folder.
  for (const skillRoot of SKILL_ROOTS) {
    for (const dir of listDirs(join(root, skillRoot))) {
      const file = join(root, skillRoot, dir, "SKILL.md");
      if (!existsSync(file)) {
        problems.push(`${rel(file)}: missing SKILL.md`);
        continue;
      }
      const fm = parseFrontmatter(readFileSync(file, "utf8"));
      if (!fm) problems.push(`${rel(file)}: missing YAML frontmatter`);
      else {
        if (!fm.name) problems.push(`${rel(file)}: frontmatter missing \`name\``);
        if (!fm.description) problems.push(`${rel(file)}: frontmatter missing \`description\``);
        if (fm.name && fm.name !== dir) problems.push(`${rel(file)}: name "${fm.name}" does not match folder "${dir}"`);
      }
      known.add(dir);
      scanned.push(...walk(join(root, skillRoot, dir)).filter((f) => f.endsWith(".md")));
    }
  }

  // 3. Agents: name + description; read-only agents get no write tools.
  const agentDir = join(root, AGENT_DIR);
  if (existsSync(agentDir)) {
    for (const f of readdirSync(agentDir).filter((n) => n.endsWith(".agent.md"))) {
      const file = join(agentDir, f);
      const fm = parseFrontmatter(readFileSync(file, "utf8"));
      const stem = basename(f, ".agent.md");
      known.add(stem);
      scanned.push(file);
      if (!fm) {
        problems.push(`${rel(file)}: missing YAML frontmatter`);
        continue;
      }
      if (!fm.name) problems.push(`${rel(file)}: frontmatter missing \`name\``);
      if (!fm.description) problems.push(`${rel(file)}: frontmatter missing \`description\``);
      if (fm.name && fm.name !== stem) problems.push(`${rel(file)}: name "${fm.name}" does not match file name`);
      const tools = parseTools(fm.tools);
      if (readOnly.has(stem) && tools) {
        const bad = tools.filter((t) => WRITE_TOOLS.has(t.toLowerCase()));
        if (bad.length) problems.push(`${rel(file)}: read-only agent declares write tools: ${bad.join(", ")}`);
      }
    }
  }

  // 4. Always-on budgets.
  for (const [file, max] of Object.entries(budgets)) {
    const full = join(root, file);
    if (!existsSync(full)) continue;
    const size = statSync(full).size;
    if (size > max) problems.push(`${file}: ${size} bytes exceeds always-on budget of ${max}`);
    scanned.push(full);
  }

  // 2. Dangling references to skills/agents.
  for (const file of new Set(scanned)) {
    const text = readFileSync(file, "utf8");
    for (const [, ref] of text.matchAll(REF_PATTERN)) {
      if (EXTERNAL_PREFIXES.some((p) => ref.startsWith(p)) || ref.includes(":")) continue;
      if (IGNORED_REFS.has(ref) || known.has(ref)) continue;
      problems.push(`${rel(file)}: references unknown skill/agent "${ref}"`);
    }
  }

  // 5. evals/evals.json shape.
  for (const file of [...SKILL_ROOTS, AGENT_DIR].flatMap((d) => walk(join(root, d))).filter((f) => f.endsWith("evals.json"))) {
    let json;
    try {
      json = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      problems.push(`${rel(file)}: invalid JSON (${error.message})`);
      continue;
    }
    for (const e of validateEvals(json)) problems.push(`${rel(file)}: ${e}`);
  }

  return [...new Set(problems)];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(import.meta.url), "..", "..");
  const problems = validate(root);
  if (problems.length) {
    process.stderr.write(`agents:validate found ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write("agents:validate OK\n");
}
