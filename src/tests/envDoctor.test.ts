import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../cli";
import {
  formatJsonReport,
  formatReport,
  generateExampleFile,
  scanCodebase,
  scanEnvFile,
  validateProject
} from "../index";

const fixturesRoot = join(process.cwd(), "tmp-tests");

afterEach(() => {
  rmSync(fixturesRoot, { recursive: true, force: true });
});

describe("env-doctor", () => {
  it("validates a healthy project", () => {
    const projectPath = createProject({
      ".env": "PORT=3000\nDEBUG=true\n",
      "src/index.ts": "console.log(Number(process.env.PORT), process.env.DEBUG === 'true');\n"
    });

    const result = validateProject(projectPath);

    expect(result.missing).toEqual([]);
    expect(result.unused).toEqual([]);
    expect(result.valid.map((item) => item.key)).toEqual(["DEBUG", "PORT"]);
    expect(result.typeIssues).toEqual([]);
    expect(result.secretFindings).toEqual([]);
    expect(result.presetIssues).toEqual([]);
  });

  it("detects missing variables", () => {
    const projectPath = createProject({
      ".env": "PORT=3000\n",
      "src/index.ts": "console.log(process.env.PORT, process.env.API_KEY);\n"
    });

    const result = validateProject(projectPath);

    expect(result.missing).toEqual([{ key: "API_KEY" }]);
    expect(result.unused).toEqual([]);
  });

  it("detects unused variables", () => {
    const projectPath = createProject({
      ".env": "PORT=3000\nLEGACY_TOKEN=abc\n",
      "src/index.ts": "console.log(process.env.PORT);\n"
    });

    const result = validateProject(projectPath);

    expect(result.unused).toEqual([{ key: "LEGACY_TOKEN" }]);
    expect(result.valid).toEqual([{ key: "PORT" }]);
  });

  it("reports malformed env lines", () => {
    const projectPath = createProject({
      ".env": "VALID=ok\nBROKEN LINE\n1INVALID=value\n",
      "src/index.ts": "console.log(process.env.VALID);\n"
    });

    const result = validateProject(projectPath);

    expect(result.env?.errors).toEqual([
      {
        line: 2,
        content: "BROKEN LINE",
        reason: "Missing '=' separator"
      },
      {
        line: 3,
        content: "1INVALID=value",
        reason: "Invalid variable name"
      }
    ]);
  });

  it("handles comments, empty lines, and fix suggestions", () => {
    const projectPath = createProject({
      ".env": "\n# comment\nexport PORT=3000 # app port\nFEATURE_FLAG=false\n",
      "src/index.js": "console.log(process.env.PORT, process.env.MISSING_FLAG);\n"
    });

    const env = scanEnvFile(projectPath);
    const code = scanCodebase(projectPath);
    const result = validateProject(projectPath);
    const report = formatReport(result, { fix: true });

    expect(env.entries.map((entry) => entry.key)).toEqual(["PORT", "FEATURE_FLAG"]);
    expect(code.usages.map((usage) => usage.key)).toEqual(["PORT", "MISSING_FLAG"]);
    expect(report).toContain("Suggestions");
    expect(report).toContain("Add MISSING_FLAG=<value> to your .env file");
    expect(report).toContain("Remove FEATURE_FLAG from .env if it is no longer needed");
  });

  it("flags type mismatches based on simple usage inference", () => {
    const projectPath = createProject({
      ".env": "PORT=abc\nDEBUG=enabled\n",
      "src/index.ts": "Number(process.env.PORT);\nprocess.env.DEBUG === true;\n"
    });

    const result = validateProject(projectPath);

    expect(result.typeIssues).toEqual([
      {
        key: "DEBUG",
        expected: "boolean",
        actual: "string",
        value: "enabled"
      },
      {
        key: "PORT",
        expected: "number",
        actual: "string",
        value: "abc"
      }
    ]);
  });

  it("detects possible secrets in env and source code", () => {
    const projectPath = createProject({
      ".env": "API_KEY=sk_live_123456789\n",
      "src/index.ts": "const password = 'supersecret123';\nconsole.log(process.env.API_KEY);\n"
    });

    const result = validateProject(projectPath);

    expect(result.secretFindings).toHaveLength(2);
    expect(result.secretFindings.map((item) => item.kind).sort()).toEqual(["api-key", "password"]);
  });

  it("formats JSON output without colors", () => {
    const projectPath = createProject({
      ".env": "PORT=3000\n",
      "src/index.ts": "console.log(process.env.PORT, process.env.API_KEY);\n"
    });

    const result = validateProject(projectPath);
    const json = formatJsonReport(result);

    expect(json).toEqual({
      missing: ["API_KEY"],
      unused: [],
      valid: ["PORT"],
      typeIssues: [],
      secrets: [],
      presetIssues: []
    });
  });

  it("generates a .env.example file from detected usage order", async () => {
    const projectPath = createProject({
      ".env": "PORT=3000\nNEXT_PUBLIC_APP_NAME=env-doctor\n",
      "src/index.ts": "console.log(process.env.NEXT_PUBLIC_APP_NAME, process.env.PORT, process.env.PORT);\n"
    });

    const code = await runCli(["--path", projectPath, "--generate-example", "--ci"]);
    const example = readFileSync(join(projectPath, ".env.example"), "utf8");

    expect(code).toBe(0);
    expect(example).toContain("NEXT_PUBLIC_APP_NAME=");
    expect(example).toContain("PORT=");
    expect(example.indexOf("NEXT_PUBLIC_APP_NAME=")).toBeLessThan(example.indexOf("PORT="));
  });

  it("returns CI exit code 1 only when missing variables exist", async () => {
    const failingProject = createProject({
      ".env": "PORT=3000\n",
      "src/index.ts": "console.log(process.env.PORT, process.env.MISSING_KEY);\n"
    });

    const healthyProject = createProject({
      ".env": "PORT=3000\n",
      "src/index.ts": "console.log(process.env.PORT);\n"
    });

    const failCode = await runCli(["--path", failingProject, "--ci"], createMemoryIo());
    const successCode = await runCli(["--path", healthyProject, "--ci"], createMemoryIo());

    expect(failCode).toBe(1);
    expect(successCode).toBe(0);
  });

  it("supports JSON mode from the CLI", async () => {
    const projectPath = createProject({
      ".env": "PORT=3000\n",
      "src/index.ts": "console.log(process.env.PORT, process.env.API_KEY);\n"
    });

    const io = createMemoryIo();
    const code = await runCli(["--path", projectPath, "--json"], io);
    const parsed = JSON.parse(io.stdout.output);

    expect(code).toBe(1);
    expect(parsed.missing).toEqual(["API_KEY"]);
    expect(io.stdout.output).not.toMatch(/\u001b\[/);
  });

  it("applies the nextjs preset to client components", () => {
    const projectPath = createProject({
      ".env": "API_URL=https://example.com\nNEXT_PUBLIC_SITE_NAME=EnvDoctor\n",
      "src/app/page.ts": "\"use client\";\nconsole.log(process.env.API_URL, process.env.NEXT_PUBLIC_SITE_NAME);\n"
    });

    const result = validateProject(projectPath, { preset: "nextjs" });
    const example = generateExampleFile(result);

    expect(result.presetIssues).toHaveLength(1);
    expect(result.presetIssues[0]?.message).toContain("NEXT_PUBLIC_");
    expect(example).toContain("NEXT_PUBLIC_SITE_NAME=");
  });
});

function createProject(files: Record<string, string>): string {
  mkdirSync(fixturesRoot, { recursive: true });
  const projectPath = join(fixturesRoot, String(Date.now() + Math.random()));
  mkdirSync(projectPath, { recursive: true });

  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = join(projectPath, relativePath);
    mkdirSync(join(fullPath, ".."), { recursive: true });
    writeFileSync(fullPath, content);
  }

  return projectPath;
}

function createMemoryIo(): {
  stdout: { output: string; write: (chunk: string) => boolean };
  stderr: { output: string; write: (chunk: string) => boolean };
} {
  const stdout = {
    output: "",
    write(chunk: string): boolean {
      stdout.output += chunk;
      return true;
    }
  };
  const stderr = {
    output: "",
    write(chunk: string): boolean {
      stderr.output += chunk;
      return true;
    }
  };

  return { stdout, stderr };
}
