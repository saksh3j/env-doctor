import boxen, { type Options as BoxenOptions } from "boxen";
import chalk from "chalk";
import type { EnvDoctorResult } from "./validate";

export interface ReportOptions {
  fix?: boolean;
  ci?: boolean;
}

export function formatReport(result: EnvDoctorResult, options: ReportOptions = {}): string {
  if (options.ci) {
    return formatCiReport(result);
  }

  const summary = [
    chalk.bold("🩺 Env Doctor Report"),
    chalk.dim("────────────────────"),
    `${chalk.green("✔")} Valid: ${result.valid.length}`,
    `${chalk.red("✖")} Missing: ${result.missing.length}`,
    `${chalk.yellow("⚠")} Unused: ${result.unused.length}`
  ];

  if (result.typeIssues.length > 0) {
    summary.push(`${chalk.yellow("⚠")} Type issues: ${result.typeIssues.length}`);
  }

  if (result.secretFindings.length > 0) {
    summary.push(`${chalk.magenta("⚠")} Secret warnings: ${result.secretFindings.length}`);
  }

  if (result.presetIssues.length > 0) {
    summary.push(`${chalk.blue("ℹ")} Preset notices: ${result.presetIssues.length}`);
  }

  const sections: string[] = [boxen(summary.join("\n"), getBoxOptions())];
  const envErrors = result.env?.errors ?? [];

  if (!result.env) {
    sections.push(chalk.yellow("No .env file found."));
  }

  if (envErrors.length > 0) {
    sections.push(
      renderList(
        "Malformed .env",
        envErrors.map((error) => `line ${error.line}: ${error.reason}`),
        "red"
      )
    );
  }

  sections.push(renderList("Missing", result.missing.map((item) => item.key), "red"));
  sections.push(renderList("Unused", result.unused.map((item) => item.key), "yellow"));
  sections.push(renderList("Valid", result.valid.map((item) => item.key), "green"));

  if (result.typeIssues.length > 0) {
    sections.push(
      renderList(
        "Type Issues",
        result.typeIssues.map(
          (issue) => `${issue.key}: expected ${issue.expected}, got ${issue.actual} (${issue.value})`
        ),
        "yellow"
      )
    );
  }

  if (result.secretFindings.length > 0) {
    sections.push(
      renderList(
        "Secret Warnings",
        result.secretFindings.map(
          (finding) =>
            `Possible secret detected in ${finding.file}${finding.line ? `:${finding.line}` : ""} (${finding.kind})`
        ),
        "magenta"
      )
    );
  }

  if (result.presetIssues.length > 0) {
    sections.push(
      renderList(
        "Preset Notices",
        result.presetIssues.map((issue) => issue.message),
        "blue"
      )
    );
  }

  if (options.fix) {
    sections.push(formatSuggestions(result));
  }

  return sections.join("\n\n").trimEnd();
}

function formatCiReport(result: EnvDoctorResult): string {
  const metrics = [
    `missing=${result.missing.length}`,
    `unused=${result.unused.length}`,
    `valid=${result.valid.length}`,
    `typeIssues=${result.typeIssues.length}`,
    `secrets=${result.secretFindings.length}`
  ];

  if (result.missing.length === 0) {
    return `env-doctor ci ok ${metrics.join(" ")}`;
  }

  return `env-doctor ci fail missing=${result.missing.map((item) => item.key).join(",")} ${metrics.join(" ")}`;
}

function renderList(
  title: string,
  values: string[],
  tone: "red" | "yellow" | "green" | "magenta" | "blue"
): string {
  const color = chalk[tone];
  const body = values.length === 0 ? ["- none"] : values.map((value) => `- ${value}`);
  return `${color.bold(title)}\n${body.join("\n")}`;
}

function formatSuggestions(result: EnvDoctorResult): string {
  const lines = [chalk.cyan.bold("Suggestions")];

  if (result.missing.length === 0 && result.unused.length === 0 && result.secretFindings.length === 0) {
    lines.push("- No changes suggested.");
    return lines.join("\n");
  }

  for (const item of result.missing) {
    lines.push(`- Add ${item.key}=<value> to your .env file`);
  }

  for (const item of result.unused) {
    lines.push(`- Remove ${item.key} from .env if it is no longer needed`);
  }

  for (const finding of result.secretFindings) {
    lines.push(`- Review ${finding.file}${finding.line ? `:${finding.line}` : ""} for exposed ${finding.kind}`);
  }

  return lines.join("\n");
}

function getBoxOptions(): BoxenOptions {
  return {
    padding: 1,
    borderColor: "cyan",
    borderStyle: "round"
  };
}
