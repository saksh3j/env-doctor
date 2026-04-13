import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { scanCodebase, type CodeScanResult } from "./scanCode";
import { detectPresetIssues, type FrameworkPreset, type PresetIssue } from "./presets";
import { detectSecrets, type SecretFinding } from "./secrets";
import { inferEnvValueType, scanEnvFile, type EnvScanResult, type EnvValueType } from "./scanEnv";

export interface ValidationIssue {
  key: string;
}

export interface TypeIssue {
  key: string;
  expected: EnvValueType;
  actual: EnvValueType;
  value: string;
}

export interface EnvDoctorResult {
  env: EnvScanResult | null;
  code: CodeScanResult;
  missing: ValidationIssue[];
  unused: ValidationIssue[];
  valid: ValidationIssue[];
  typeIssues: TypeIssue[];
  secretFindings: SecretFinding[];
  presetIssues: PresetIssue[];
  preset: FrameworkPreset | null;
}

export interface ValidateProjectOptions {
  preset?: FrameworkPreset;
}

export function validateProject(directory: string, options: ValidateProjectOptions = {}): EnvDoctorResult {
  const rootPath = resolve(directory);
  const envPath = resolve(rootPath, ".env");
  const env = existsSync(envPath) ? scanEnvFile(rootPath) : null;
  const code = scanCodebase(rootPath);

  const definedEntries = env?.entries ?? [];
  const definedMap = new Map(definedEntries.map((entry) => [entry.key, entry]));
  const usedKeys = uniqueSorted(code.usages.map((usage) => usage.key));
  const definedKeys = uniqueSorted(definedEntries.map((entry) => entry.key));

  const missing = usedKeys
    .filter((key) => !definedMap.has(key))
    .map((key) => ({ key }));

  const unused = definedKeys
    .filter((key) => !usedKeys.includes(key))
    .map((key) => ({ key }));

  const valid = definedKeys
    .filter((key) => usedKeys.includes(key))
    .map((key) => ({ key }));

  const typeIssues = collectTypeIssues(definedEntries, code);
  const preset = options.preset ?? null;
  const secretFindings = detectSecrets({
    env,
    code
  });
  const presetIssues = detectPresetIssues({
    code,
    preset
  });

  return {
    env,
    code,
    missing,
    unused,
    valid,
    typeIssues,
    secretFindings,
    presetIssues,
    preset
  };
}

function collectTypeIssues(
  entries: EnvScanResult["entries"],
  code: CodeScanResult
): TypeIssue[] {
  const usageGroups = new Map<string, string[]>();

  for (const filePath of code.filesScanned) {
    const source = usageGroups.get(filePath);
    if (source) {
      continue;
    }
    usageGroups.set(filePath, []);
  }

  const expectedTypes = inferExpectedTypes(code);
  const issues: TypeIssue[] = [];

  for (const entry of entries) {
    const expected = expectedTypes.get(entry.key);
    if (!expected) {
      continue;
    }

    const actual = inferEnvValueType(entry.value);
    if (expected !== actual) {
      issues.push({
        key: entry.key,
        expected,
        actual,
        value: entry.value
      });
    }
  }

  return issues.sort((left, right) => left.key.localeCompare(right.key));
}

function inferExpectedTypes(code: CodeScanResult): Map<string, EnvValueType> {
  const expectedTypes = new Map<string, EnvValueType>();

  for (const file of code.filesScanned) {
    const source = readFileSync(file, "utf8");

    const numberMatches = source.matchAll(
      /(?:Number|parseInt|parseFloat)\(\s*process\.env\.([A-Z_][A-Z0-9_]*)\s*\)/g
    );
    for (const match of numberMatches) {
      const key = match[1];
      if (key) {
        expectedTypes.set(key, "number");
      }
    }

    const booleanMatches = source.matchAll(
      /process\.env\.([A-Z_][A-Z0-9_]*)\s*(?:===|==|!==|!=)\s*(?:true|false|"true"|"false"|'true'|'false')/g
    );
    for (const match of booleanMatches) {
      const key = match[1];
      if (key && !expectedTypes.has(key)) {
        expectedTypes.set(key, "boolean");
      }
    }
  }

  return expectedTypes;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}
