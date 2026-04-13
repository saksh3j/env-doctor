import { readFileSync } from "node:fs";
import type { CodeScanResult } from "./scanCode";

export type FrameworkPreset = "nextjs";

export interface PresetIssue {
  key: string;
  file: string;
  line: number;
  message: string;
}

export interface DetectPresetIssuesOptions {
  code: CodeScanResult;
  preset: FrameworkPreset | null;
}

export function detectPresetIssues(options: DetectPresetIssuesOptions): PresetIssue[] {
  if (options.preset !== "nextjs") {
    return [];
  }

  const issues: PresetIssue[] = [];
  const useClientCache = new Map<string, boolean>();

  for (const usage of options.code.usages) {
    if (usage.key.startsWith("NEXT_PUBLIC_")) {
      continue;
    }

    const isClientFile = readUseClientDirective(usage.file, useClientCache);
    if (!isClientFile) {
      continue;
    }

    issues.push({
      key: usage.key,
      file: usage.file,
      line: usage.line,
      message: `${usage.key} is used in a Next.js client file and should be prefixed with NEXT_PUBLIC_`
    });
  }

  return issues;
}

function readUseClientDirective(filePath: string, cache: Map<string, boolean>): boolean {
  const cached = cache.get(filePath);
  if (typeof cached === "boolean") {
    return cached;
  }

  const source = readFileSync(filePath, "utf8");
  const isClient = /^\s*["']use client["'];/m.test(source);
  cache.set(filePath, isClient);
  return isClient;
}
