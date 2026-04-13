import { readFileSync } from "node:fs";
import type { CodeScanResult } from "./scanCode";
import type { EnvScanResult } from "./scanEnv";

export interface SecretFinding {
  kind: "api-key" | "token" | "password";
  file: string;
  line?: number;
  variable?: string;
}

export interface DetectSecretsOptions {
  env: EnvScanResult | null;
  code: CodeScanResult;
}

const SECRET_RULES: Array<{ kind: SecretFinding["kind"]; pattern: RegExp }> = [
  {
    kind: "api-key",
    pattern: /\b(api[_-]?key|secret[_-]?key)\b/i
  },
  {
    kind: "token",
    pattern: /\b(token|access[_-]?token|auth[_-]?token)\b/i
  },
  {
    kind: "password",
    pattern: /\b(password|passwd|pwd)\b/i
  }
];

export function detectSecrets(options: DetectSecretsOptions): SecretFinding[] {
  const findings: SecretFinding[] = [];

  for (const entry of options.env?.entries ?? []) {
    for (const rule of SECRET_RULES) {
      if (rule.pattern.test(entry.key) && looksSensitiveValue(entry.value)) {
        findings.push({
          kind: rule.kind,
          file: options.env?.path ?? ".env",
          line: entry.line,
          variable: entry.key
        });
        break;
      }
    }
  }

  for (const filePath of options.code.filesScanned) {
    const source = readSource(filePath);
    const lines = source.split(/\r?\n/);

    lines.forEach((line, index) => {
      for (const rule of SECRET_RULES) {
        if (rule.pattern.test(line) && /["'`][A-Za-z0-9_\-/+=]{8,}["'`]/.test(line)) {
          findings.push({
            kind: rule.kind,
            file: filePath,
            line: index + 1
          });
          break;
        }
      }
    });
  }

  return dedupeFindings(findings);
}

function looksSensitiveValue(value: string): boolean {
  const trimmed = value.trim().replace(/^['"]|['"]$/g, "");
  return trimmed.length >= 8 && !/^(true|false|\d+)$/i.test(trimmed);
}

function readSource(filePath: string): string {
  return readFileSync(filePath, "utf8");
}

function dedupeFindings(findings: SecretFinding[]): SecretFinding[] {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const id = `${finding.kind}:${finding.file}:${finding.line ?? 0}:${finding.variable ?? ""}`;
    if (seen.has(id)) {
      return false;
    }
    seen.add(id);
    return true;
  });
}
