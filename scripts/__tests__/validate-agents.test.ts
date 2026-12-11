import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { validate, validateEvals } from "../validate-agents.mjs";

const repoRoot = resolve(__dirname, "..", "..");

/** Build a throwaway repo tree from a `{ path: content }` map. */
function fixture(files: Record<string, string>, prefix = "agents-validate-") {
  const root = mkdtempSync(join(tmpdir(), prefix));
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
    expect(problems).toContain("`description` must be a non-empty string");
  });

  it.each(["[]", "true", "'   '"])("rejects skill and agent description %s", (description) => {
    const root = fixture({
      ".agents/skills/atomic-habit-a/SKILL.md": `---\nname: atomic-habit-a\ndescription: ${description}\n---\n`,
      ".github/agents/atomic-reviewer.agent.md": `---\nname: atomic-reviewer\ndescription: ${description}\n---\n`,
    });
    expect(validate(root, { budgets: {} })).toEqual([
      ".agents/skills/atomic-habit-a/SKILL.md: frontmatter `description` must be a non-empty string",
      ".github/agents/atomic-reviewer.agent.md: frontmatter `description` must be a non-empty string",
    ]);
  });

  it("still checks references when the checkout path contains 'openspec'", () => {
    const root = fixture(
      { ".agents/skills/atomic-habit-a/SKILL.md": skill("atomic-habit-a", "Use atomic-ghost-agent.") },
      "openspec-revamp-",
    );
    expect(validate(root, { budgets: {} })).toEqual([
      '.agents/skills/atomic-habit-a/SKILL.md: references unknown skill/agent "atomic-ghost-agent"',
    ]);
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

  it("checks path-scoped instructions and rejects unknown plugin namespaces", () => {
    const root = fixture({
      ".github/instructions/tests.instructions.md": "Use atomic-missing or unknown-plugin:atomic-ghost.",
    });
    const problems = validate(root, { budgets: {} }).join("\n");
    expect(problems).toContain('unknown skill/agent "atomic-missing"');
    expect(problems).toContain('unknown skill/agent "unknown-plugin:atomic-ghost"');
  });

  it("flags write tools on read-only agents", () => {
    const root = fixture({
      ".github/agents/atomic-tracker.agent.md": agent("atomic-tracker", "tools: ['read', 'edit', 'execute']\n"),
    });
    expect(validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-tracker"]) })).toEqual([
      ".github/agents/atomic-tracker.agent.md: read-only agent declares write tools: edit, execute",
    ]);
  });

  it.each([
    "tools: [edit] # file access\n",
    "tools:\n  - edit # file access\n",
    "tools:\n  - 'edit' # file access\n",
    "tools: # file access\n  - edit\n",
    "tools: 'edit' # file access\n",
    "tools: [read,\n  edit]\n",
    "tools:\n- edit\n",
    '"tools": [edit]\n',
    "tools: !!seq [edit]\n",
    "tools: [read, &w edit]\n",
    "tools: >-\n  edit\n",
  ])(
    "flags write tools declared as %j",
    (tools) => {
      const root = fixture({ ".github/agents/atomic-tracker.agent.md": agent("atomic-tracker", tools) });
      expect(validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-tracker"]) })).toEqual([
        ".github/agents/atomic-tracker.agent.md: read-only agent declares write tools: edit",
      ]);
    },
  );

  it.each(["*", "powershell", "MultiEdit", "NotebookEdit", "edit/createFile", "execute/runInTerminal"])(
    "flags write-capable tool %s on a read-only agent",
    (tool) => {
      const root = fixture({ ".github/agents/atomic-tracker.agent.md": agent("atomic-tracker", `tools: ['${tool}']\n`) });
      expect(validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-tracker"]) })).toEqual([
        `.github/agents/atomic-tracker.agent.md: read-only agent declares write tools: ${tool}`,
      ]);
    },
  );

  it.each([
    ["tools: [read, edit\n", "invalid YAML frontmatter"],
    ["tools: [read]\ntools: [edit]\n", "invalid YAML frontmatter"],
    ["tools:\n  edit: true\n", "`tools` must be a string or a list of strings"],
    ["tools: [read, [edit]]\n", "`tools` must be a string or a list of strings"],
  ])("rejects unsupported tools declaration %j instead of guessing", (tools, message) => {
    const root = fixture({ ".github/agents/atomic-tracker.agent.md": agent("atomic-tracker", tools) });
    const problems = validate(root, { budgets: {}, readOnlyAgents: new Set(["atomic-tracker"]) });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(message);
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
      ".agents/evals/routing.json": "{invalid",
    });
    const problems = validate(root, { budgets: {} }).join("\n");
    expect(problems).toContain("atomic-habit-a/evals/evals.json: invalid JSON");
    expect(problems).toContain(".github/agents/evals.json: evals[0].prompt must be a non-empty string");
    expect(problems).toContain(".agents/evals/routing.json: invalid JSON");
  });

  it("accepts a well-shaped evals object", () => {
    expect(validateEvals({ evals: [{ prompt: "Add a habit", expected_output: "load skill", should_trigger: true }] })).toEqual([]);
    expect(validateEvals({ evals: [{ prompt: "Add a habit", expected_skill: "atomic-habit-workflow" }] }, true)).toEqual([]);
    expect(validateEvals([])).toEqual(["must be an object with an `evals` array"]);
    expect(validateEvals({ evals: [{ prompt: "test", expected_output: 42, should_trigger: "false" }] })).toEqual([
      "evals[0].expected_output must be a non-empty string",
      "evals[0].should_trigger must be a boolean",
    ]);
    expect(validateEvals({ evals: [{ prompt: "test" }] })).toEqual([
      "evals[0].expected_output must be a non-empty string",
      "evals[0].should_trigger must be a boolean",
    ]);
  });
});
