import type { EnvDoctorResult } from "./validate";

export interface JsonReport {
  missing: string[];
  unused: string[];
  valid: string[];
  typeIssues: Array<{
    key: string;
    expected: string;
    actual: string;
    value: string;
  }>;
  secrets: Array<{
    kind: string;
    file: string;
    line?: number;
  }>;
  presetIssues: string[];
}

export function formatJsonReport(result: EnvDoctorResult): JsonReport {
  return {
    missing: result.missing.map((item) => item.key),
    unused: result.unused.map((item) => item.key),
    valid: result.valid.map((item) => item.key),
    typeIssues: result.typeIssues.map((issue) => ({
      key: issue.key,
      expected: issue.expected,
      actual: issue.actual,
      value: issue.value
    })),
    secrets: result.secretFindings.map((finding) => ({
      kind: finding.kind,
      file: finding.file,
      line: finding.line
    })),
    presetIssues: result.presetIssues.map((issue) => issue.message)
  };
}
