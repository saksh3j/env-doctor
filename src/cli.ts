#!/usr/bin/env node

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Command } from "commander";
import ora from "ora";
import { generateExampleFile } from "./core/generateExample";
import type { FrameworkPreset } from "./core/presets";
import { formatReport } from "./core/report";
import { formatJsonReport } from "./core/reportJson";
import { validateProject } from "./core/validate";

export interface CliOptions {
  path: string;
  fix: boolean;
  ci: boolean;
  json: boolean;
  generateExample: boolean;
  preset?: FrameworkPreset;
}

export interface CliIo {
  stdout: Pick<NodeJS.WriteStream, "write">;
  stderr: Pick<NodeJS.WriteStream, "write">;
}

export async function runCli(
  argv: string[],
  io: CliIo = { stdout: process.stdout, stderr: process.stderr }
): Promise<number> {
  const program = new Command();
  let exitCode = 0;

  program
    .name("env-doctor")
    .description("Validate environment variables used in your project")
    .option("--path <dir>", "Path to the project directory", process.cwd())
    .option("--fix", "Show suggestions for fixing issues", false)
    .option("--ci", "Enable CI-friendly output and exit codes", false)
    .option("--json", "Output structured JSON", false)
    .option("--generate-example", "Generate a .env.example file", false)
    .option("--preset <name>", "Apply a framework preset", parsePreset)
    .exitOverride()
    .action((options: CliOptions) => {
      const spinner = ora({
        text: "Scanning environment usage",
        isEnabled: !options.json && !options.ci && process.stderr.isTTY
      }).start();

      const result = validateProject(options.path, { preset: options.preset });

      if (options.generateExample) {
        const example = generateExampleFile(result);
        writeFileSync(resolve(options.path, ".env.example"), example, "utf8");
      }

      if (options.json) {
        spinner.stop();
        io.stdout.write(`${JSON.stringify(formatJsonReport(result), null, 2)}\n`);
      } else {
        spinner.succeed("Scan complete");
        io.stdout.write(`${formatReport(result, { fix: options.fix, ci: options.ci })}\n`);

        if (options.generateExample && !options.ci) {
          io.stdout.write(`Generated ${resolve(options.path, ".env.example")}\n`);
        }
      }

      exitCode = options.ci
        ? result.missing.length > 0
          ? 1
          : 0
        : (result.env?.errors.length ?? 0) > 0 ||
            result.missing.length > 0 ||
            result.typeIssues.length > 0
          ? 1
          : 0;
    });

  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown CLI error";
    io.stderr.write(`${message}\n`);
    return 1;
  }

  return exitCode;
}

function parsePreset(value: string): FrameworkPreset {
  if (value === "nextjs") {
    return value;
  }

  throw new Error(`Unsupported preset: ${value}`);
}

if (isCliEntrypoint(process.argv[1])) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Unknown CLI error";
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    });
}

function isCliEntrypoint(argv1: string | undefined): boolean {
  return typeof argv1 === "string" && /[/\\]cli\.(?:js|cjs|mjs|ts)$/.test(argv1);
}
