import { Ajv2020 } from "ajv/dist/2020.js";

// The shape of the candidate rules an agent returns, and the E03 `--json` report
// built from them. Not exported from the package. The shape becomes a protected
// surface (BACKWARD_COMPATIBILITY.md §3) once a command prints it (#68).

export const REPORT_SCHEMA_VERSION = 1;
export const MAX_EVIDENCE = 10;

export type SourceKind = "documented" | "code-only";

export interface Candidate {
  statement: string;
  source: string;
  sourceKind: SourceKind;
  /** A path, optionally `:line`, and a short quote; 1–10 per candidate. */
  evidence: string[];
  rationale: string;
  lens: string;
}

/** What the agent returns as `structured_output`. */
export interface AgentOutput {
  candidates: Candidate[];
}

export interface JsonReport {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  promptVersion: string;
  candidates: Candidate[];
  warnings: string[];
}

const text = { type: "string", minLength: 1 } as const;

/** JSON Schema of `structured_output`; also passed to the CLI as `--json-schema`. */
export const CANDIDATES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["candidates"],
  properties: {
    candidates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["statement", "source", "sourceKind", "evidence", "rationale", "lens"],
        properties: {
          statement: text,
          source: text,
          sourceKind: { type: "string", enum: ["documented", "code-only"] },
          evidence: { type: "array", minItems: 1, maxItems: MAX_EVIDENCE, items: text },
          rationale: text,
          lens: text,
        },
      },
    },
  },
} as const;

const ajv = new Ajv2020({ allErrors: true, strict: true });
const check = ajv.compile<AgentOutput>(CANDIDATES_SCHEMA);

/** True when `value` is a valid `structured_output`. The agent's own schema check is not trusted. */
export function isAgentOutput(value: unknown): value is AgentOutput {
  return check(value);
}

/** One test link an agent proposes for `invariantly link` (#108); invariantly verifies every field itself. */
export interface ProposedLink {
  /** The rule id, as the agent wrote it. */
  id: string;
  /** The test identifier, `<file>::<name>`, as the agent wrote it. */
  test: string;
  /** One sentence: which assertion checks which part of the promise. */
  reason: string;
}

/** What the agent returns as `structured_output` for a link job. */
export interface LinksOutput {
  links: ProposedLink[];
}

/** JSON Schema of a link job's `structured_output`; also passed to the CLI as `--json-schema` (RUN_ARGS_LINKS). */
export const LINKS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["links"],
  properties: {
    links: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "test", "reason"],
        properties: { id: text, test: text, reason: text },
      },
    },
  },
} as const;

const checkLinks = ajv.compile<LinksOutput>(LINKS_SCHEMA);

/** True when `value` is a valid link `structured_output`. An empty `links` list is valid. The agent's own schema check is not trusted. */
export function isLinksOutput(value: unknown): value is LinksOutput {
  return checkLinks(value);
}

/** The E03 `--json` document: exactly these keys, candidates copied field by field. */
export function toJsonReport(input: { promptVersion: string; candidates: Candidate[]; warnings: string[] }): JsonReport {
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    promptVersion: input.promptVersion,
    candidates: input.candidates.map((c) => ({
      statement: c.statement,
      source: c.source,
      sourceKind: c.sourceKind,
      evidence: [...c.evidence],
      rationale: c.rationale,
      lens: c.lens,
    })),
    warnings: [...input.warnings],
  };
}
