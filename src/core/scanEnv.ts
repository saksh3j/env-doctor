import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type EnvValueType = "string" | "number" | "boolean";

export interface EnvEntry {
  key: string;
  value: string;
  inferredType: EnvValueType;
  line: number;
}

export interface EnvParseError {
  line: number;
  content: string;
  reason: string;
}

export interface EnvScanResult {
  path: string;
  entries: EnvEntry[];
  errors: EnvParseError[];
}

const COMMENT_PREFIX = "#";
const EXPORT_PREFIX = "export ";
const VALID_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function inferEnvValueType(value: string): EnvValueType {
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "false") {
    return "boolean";
  }

  if (/^-?\d+(?:\.\d+)?$/.test(value.trim())) {
    return "number";
  }

  return "string";
}

export function scanEnvFile(directory: string, fileName = ".env"): EnvScanResult {
  const envPath = resolve(directory, fileName);
  const source = readFileSync(envPath, "utf8");
  const lines = source.split(/\r?\n/);
  const entries: EnvEntry[] = [];
  const errors: EnvParseError[] = [];

  lines.forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();

    if (!trimmed || trimmed.startsWith(COMMENT_PREFIX)) {
      return;
    }

    const withoutExport = trimmed.startsWith(EXPORT_PREFIX)
      ? trimmed.slice(EXPORT_PREFIX.length).trim()
      : trimmed;

    const equalsIndex = withoutExport.indexOf("=");
    if (equalsIndex === -1) {
      errors.push({
        line: lineNumber,
        content: rawLine,
        reason: "Missing '=' separator"
      });
      return;
    }

    const key = withoutExport.slice(0, equalsIndex).trim();
    if (!VALID_KEY_PATTERN.test(key)) {
      errors.push({
        line: lineNumber,
        content: rawLine,
        reason: "Invalid variable name"
      });
      return;
    }

    const rawValue = withoutExport.slice(equalsIndex + 1).trim();
    const value = stripInlineComment(rawValue);

    entries.push({
      key,
      value,
      inferredType: inferEnvValueType(unquote(value)),
      line: lineNumber
    });
  });

  return {
    path: envPath,
    entries,
    errors
  };
}

function stripInlineComment(value: string): string {
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    const previous = index > 0 ? value[index - 1] : "";

    if (character === "'" && previous !== "\\" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    } else if (character === "\"" && previous !== "\\" && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    } else if (
      character === "#" &&
      !inSingleQuote &&
      !inDoubleQuote &&
      (index === 0 || /\s/.test(value[index - 1]))
    ) {
      return value.slice(0, index).trim();
    }
  }

  return value.trim();
}

function unquote(value: string): string {
  if (
    (value.startsWith("\"") && value.endsWith("\"")) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}
