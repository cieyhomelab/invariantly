import { describe, expect, it } from "vitest";
import { CANDIDATES_SCHEMA, isAgentOutput, toJsonReport, type Candidate } from "../src/candidates.js";
import { exitCodeFor, FAILURE_KINDS, type FailureKind } from "../src/runner.js";

// INV-16: the E03 `--json` shape and the exit-code mapping that analyze (#68) and
// propose (#70) share.

const CANDIDATE_KEYS = ["statement", "source", "sourceKind", "evidence", "rationale", "lens"];
const valid = (): Candidate => ({
  statement: "Orders are never deleted",
  source: "docs/orders.md",
  sourceKind: "documented",
  evidence: ["docs/orders.md:3 orders are kept"],
  rationale: "Audits need every order.",
  lens: "data",
});

describe("candidates schema", () => {
  it("[INV-16] accepts a valid candidate list, including an empty one", () => {
    expect(isAgentOutput({ candidates: [valid(), { ...valid(), sourceKind: "code-only" }] })).toBe(true);
    expect(isAgentOutput({ candidates: [] })).toBe(true);
  });

  it.each(CANDIDATE_KEYS)("[INV-16] rejects a candidate missing %s", (key) => {
    const c: Record<string, unknown> = valid();
    delete c[key];
    expect(isAgentOutput({ candidates: [c] })).toBe(false);
  });

  it.each(["statement", "source", "rationale", "lens"])("[INV-16] rejects an empty %s", (key) => {
    expect(isAgentOutput({ candidates: [{ ...valid(), [key]: "" }] })).toBe(false);
  });

  it("[INV-16] rejects an extra field, a bad sourceKind and bad evidence", () => {
    expect(isAgentOutput({ candidates: [{ ...valid(), extra: "x" }] })).toBe(false);
    expect(isAgentOutput({ candidates: [valid()], extra: 1 })).toBe(false);
    expect(isAgentOutput({ candidates: [{ ...valid(), sourceKind: "guessed" }] })).toBe(false);
    expect(isAgentOutput({ candidates: [{ ...valid(), evidence: [] }] })).toBe(false);
    expect(isAgentOutput({ candidates: [{ ...valid(), evidence: [""] }] })).toBe(false);
    expect(isAgentOutput({ candidates: [{ ...valid(), evidence: Array(11).fill("a.ts:1 x") }] })).toBe(false);
    expect(isAgentOutput({ candidates: [{ ...valid(), evidence: "a.ts:1" }] })).toBe(false);
  });

  it("[INV-16] rejects anything that is not the candidates object", () => {
    for (const value of [null, "hello", [], 1, {}, { candidates: "x" }]) expect(isAgentOutput(value)).toBe(false);
  });

  it("[INV-16] the schema passed to the CLI is plain JSON", () => {
    expect(JSON.parse(JSON.stringify(CANDIDATES_SCHEMA))).toEqual(CANDIDATES_SCHEMA);
  });
});

describe("--json report", () => {
  it("[INV-16] has exactly schemaVersion, promptVersion, candidates and warnings, and round-trips", () => {
    const withExtra = { ...valid(), injected: "dropped" } as Candidate;
    const report = toJsonReport({ promptVersion: "analyze-1", candidates: [withExtra, valid()], warnings: [] });
    expect(Object.keys(report)).toEqual(["schemaVersion", "promptVersion", "candidates", "warnings"]);
    expect(report.schemaVersion).toBe(1);
    expect(report.promptVersion).toBe("analyze-1");
    for (const c of report.candidates) expect(Object.keys(c)).toEqual(CANDIDATE_KEYS);
    expect(report.warnings).toEqual([]);
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });
});

describe("exit codes", () => {
  const expected: Record<FailureKind, 1 | 2> = {
    "invalid-output": 1,
    empty: 1,
    "denied-tool": 1,
    ci: 2,
    "unsupported-platform": 2,
    missing: 2,
    unusable: 2,
    "not-signed-in": 2,
    "agent-error": 2,
    timeout: 2,
    "bad-options": 2,
  };

  it("[INV-16] maps success to 0 and every failure kind to its code", () => {
    expect(exitCodeFor({ ok: true, candidates: [valid()], warnings: [] })).toBe(0);
    expect(new Set(FAILURE_KINDS)).toEqual(new Set(Object.keys(expected)));
    for (const kind of FAILURE_KINDS) {
      expect(exitCodeFor({ kind }), kind).toBe(expected[kind]);
      expect(exitCodeFor({ ok: false, failure: { kind } }), kind).toBe(expected[kind]);
    }
  });
});
