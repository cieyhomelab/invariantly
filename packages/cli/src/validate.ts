import { readFile } from "node:fs/promises";
import { Ajv2020, type ErrorObject } from "ajv/dist/2020.js";
import { parseDocument } from "yaml";

export interface Problem {
  /** JSON-pointer-like location inside the registry, e.g. "/rules/2/id". Empty for the whole file. */
  path: string;
  message: string;
}

export interface Result {
  file: string;
  ok: boolean;
  ruleCount: number;
  problems: Problem[];
}

/** Validates registry text. Never touches the file system: callers pass the text in. */
export function validateText(text: string, schema: object, file = "invariants.yaml"): Result {
  const doc = parseDocument(text, { uniqueKeys: true });
  if (doc.errors.length > 0) {
    return {
      file,
      ok: false,
      ruleCount: 0,
      problems: doc.errors.map((e) => ({ path: "", message: `YAML: ${firstLine(e.message)}` })),
    };
  }

  const data: unknown = doc.toJS();
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const check = ajv.compile(schema);
  const problems: Problem[] = [];

  if (!check(data)) {
    problems.push(...(check.errors ?? []).map(describe));
  }

  const rules = isRecord(data) && Array.isArray(data.rules) ? data.rules : [];
  const firstSeen = new Map<string, number>();
  rules.forEach((rule, index) => {
    if (!isRecord(rule) || typeof rule.id !== "string") return;
    const earlier = firstSeen.get(rule.id);
    if (earlier === undefined) {
      firstSeen.set(rule.id, index);
    } else {
      problems.push({
        path: `/rules/${index}/id`,
        message: `duplicate id ${rule.id} (first used at /rules/${earlier}/id)`,
      });
    }
  });

  return { file, ok: problems.length === 0, ruleCount: rules.length, problems };
}

/** Reads a registry file and validates it. Opens the file read-only. */
export async function validateFile(file: string, schema: object): Promise<Result> {
  const text = await readFile(file, "utf8");
  return validateText(text, schema, file);
}

function describe(error: ErrorObject): Problem {
  const path = error.instancePath;
  switch (error.keyword) {
    case "required":
      return { path, message: `missing required field "${String(error.params.missingProperty)}"` };
    case "additionalProperties":
      return { path, message: `unknown field "${String(error.params.additionalProperty)}"` };
    case "enum":
      return { path, message: `must be one of: ${(error.params.allowedValues as unknown[]).join(", ")}` };
    case "const":
      return { path, message: `must be ${JSON.stringify(error.params.allowedValue)}` };
    case "pattern":
      if (/^\/rules\/\d+\/tests\/\d+$/.test(path)) {
        return {
          path,
          message: "must be <file>::<test name>, with the file relative to the registry's directory using / (no leading /, no empty, . or .. segment, no backslash or drive letter)",
        };
      }
      return { path, message: "must look like INV-01" };
    case "uniqueItems":
      return { path, message: `must not repeat an entry (items ${String(error.params.i)} and ${String(error.params.j)} are the same)` };
    default:
      return { path, message: error.message ?? "is invalid" };
  }
}

/** yaml's messages append a multi-line code excerpt; keep the summary line only. */
function firstLine(message: string): string {
  return (message.split("\n")[0] ?? message).replace(/:\s*$/, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
