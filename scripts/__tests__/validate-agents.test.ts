import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { validate, validateEvals } from "../validate-agents.mjs";

const repoRoot = resolve(__dirname, "..", "..");

/** Build a throwaway repo tree from a `{ path: content }` map. */
function fixture(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "agents-validate-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const skill = (name: string, body = "") => `---\nname: ${name}\ndescription: Use when testing.\n---\n${body}`;
const agent = (name: string, extra = "") => `---\nname: ${name}\ndescription: Does one job.\n${extra}---\nBody\n`;

describe("agents:validate", () => {
  it("passes on the real repository", () => {
    expect(validate(repoRoot)).toEqual([]);
  });

  it("passes on a well-formed fixture", () => {
    const root = fixture({
      ".agents/skills/atomic-habit-good/SKILL.md": skill("atomic-habit-good", "See atomic-reviewer."),
      ".github/agents/atomic-reviewer.agent.md": agent("atomic-reviewer", "tools: [read, search]\n"),
    });
    expect(validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-reviewer"]) })).toEqual([]);
  });

  it("flags bad frontmatter and name/folder mismatches", () => {
    const root = fixture({
      ".agents/skills/atomic-habit-a/SKILL.md": "# no frontmatter",
      ".agents/skills/atomic-habit-b/SKILL.md": skill("atomic-habit-other"),
      ".agents/skills/atomic-habit-c/SKILL.md": "---\nname: atomic-habit-c\n---\n",
    });
    const problems = validate(root, { budgets: {} }).join("\n");
    expect(problems).toContain("atomic-habit-a/SKILL.md: missing YAML frontmatter");
    expect(problems).toContain('name "atomic-habit-other" does not match folder');
    expect(problems).toContain("missing `description`");
  });

  it("flags dangling references but allows external plugin names", () => {
    const root = fixture({
      ".agents/skills/atomic-habit-a/SKILL.md": skill(
        "atomic-habit-a",
        "Use atomic-ghost-agent. Or web-all-in-one-ai:ui-verifier and best-practices-agents:best-practices-reviewer.",
      ),
    });
    expect(validate(root, { budgets: {} })).toEqual([
      '.agents/skills/atomic-habit-a/SKILL.md: references unknown skill/agent "atomic-ghost-agent"',
    ]);
  });

  it("flags write tools on read-only agents", () => {
    const root = fixture({
      ".github/agents/atomic-tracker.agent.md": agent("atomic-tracker", "tools: ['read', 'edit', 'execute']\n"),
    });
    expect(validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-tracker"]) })).toEqual([
      ".github/agents/atomic-tracker.agent.md: read-only agent declares write tools: edit, execute",
    ]);
  });

  it("flags oversize always-on files", () => {
    const root = fixture({ "AGENTS.md": "x".repeat(50) });
    expect(validate(root, { budgets: { "AGENTS.md": 10 } })).toEqual([
      "AGENTS.md: 50 bytes exceeds always-on budget of 10",
    ]);
  });

  it("flags invalid evals files", () => {
    const root = fixture({
      ".agents/skills/atomic-habit-a/SKILL.md": skill("atomic-habit-a"),
      ".agents/skills/atomic-habit-a/evals/evals.json": "{not json",
      ".github/agents/evals.json": JSON.stringify({ evals: [{ prompt: "" }] }),
    });
    const problems = validate(root, { budgets: {} }).join("\n");
    expect(problems).toContain("atomic-habit-a/evals/evals.json: invalid JSON");
    expect(problems).toContain(".github/agents/evals.json: evals[0].prompt must be a non-empty string");
  });

  it("accepts a well-shaped evals object", () => {
    expect(validateEvals({ evals: [{ prompt: "Add a habit", must: ["load skill"], must_not: [] }] })).toEqual([]);
    expect(validateEvals([])).toEqual(["must be an object with an `evals` array"]);
  });
});
