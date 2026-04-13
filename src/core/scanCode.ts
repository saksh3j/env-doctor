import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

export interface EnvUsage {
  key: string;
  file: string;
  line: number;
}

export interface CodeScanResult {
  rootPath: string;
  filesScanned: string[];
  usages: EnvUsage[];
}

const INCLUDED_EXTENSIONS = new Set([".ts", ".js", ".mts", ".cts", ".mjs", ".cjs"]);
const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  ".turbo",
  "coverage",
  "dist",
  "node_modules"
]);
const ENV_USAGE_PATTERN = /process\.env\.([A-Z_][A-Z0-9_]*)/g;

export function scanCodebase(directory: string): CodeScanResult {
  const rootPath = resolve(directory);
  const filesScanned: string[] = [];
  const usages: EnvUsage[] = [];

  visitDirectory(rootPath, filesScanned, usages);

  return {
    rootPath,
    filesScanned,
    usages
  };
}

function visitDirectory(directory: string, filesScanned: string[], usages: EnvUsage[]): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRECTORIES.has(entry.name)) {
        visitDirectory(join(directory, entry.name), filesScanned, usages);
      }
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const filePath = join(directory, entry.name);
    if (!INCLUDED_EXTENSIONS.has(extname(entry.name))) {
      continue;
    }

    const stats = statSync(filePath);
    if (stats.size > 1024 * 1024) {
      continue;
    }

    filesScanned.push(filePath);
    const source = readFileSync(filePath, "utf8");
    const matches = source.matchAll(ENV_USAGE_PATTERN);

    for (const match of matches) {
      const key = match[1];
      if (!key) {
        continue;
      }

      const line = getLineNumber(source, match.index ?? 0);
      usages.push({
        key,
        file: filePath,
        line
      });
    }
  }
}

function getLineNumber(source: string, index: number): number {
  let line = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (source[cursor] === "\n") {
      line += 1;
    }
  }
  return line;
}
