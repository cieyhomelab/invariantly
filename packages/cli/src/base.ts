import { dirname, relative, resolve, sep } from "node:path";
import { parse } from "yaml";
import {
  isJsTestPath,
  isJsxPath,
  isPythonTestCandidate,
  isTestDiscoveryDirectory,
  readRootPytestConfig,
  scanPytest,
  scanTests,
  selectPythonFiles,
  type PytestConfig,
} from "./check.js";
import { diffTrees, GitError, listTreePaths, mergeBase, openRepo, readBlob, readCommit, resolveRef, type Repo } from "./git.js";
import { validateText } from "./validate.js";

// `invariantly check --base <ref>` compares the merge base of <ref> and HEAD with HEAD
// and reports whether the change touches a promise. It reads git objects through the
// read-only reader in git.ts: it starts no process, writes nothing and fetches nothing
// (INV-05, INV-06). The result is advisory and never changes the exit code (OD-01).

/** One reason why a change is a contract change. `kind` is an open enum. */
export interface ContractReason {
  kind: "contract-path" | "registry" | "marker-removed" | "skip-added";
  /** Relative to the repository root, with `/` separators. */
  path: string;
  /** Present only when the reason concerns one rule. */
  ruleId?: string;
}

export interface ContractChange {
  changed: boolean;
  reasons: ContractReason[];
}

/** The full comparison, with what the human output needs beyond the JSON shape. */
export interface BaseComparison {
  ref: string;
  mergeBase: string;
  contractChange: ContractChange;
  /** For each `contract-path` reason, the glob it matched (human output only; not in JSON). */
  globs: Map<string, string>;
}

/** The base ref cannot be resolved, or has no merge base with HEAD: exit 2 with a fetch hint. */
export class BaseRefError extends Error {}

const KIND_ORDER: ContractReason["kind"][] = ["contract-path", "registry", "marker-removed", "skip-added"];

interface Registry {
  /** `undefined` when the file is absent; `null` when it is not valid YAML. */
  doc: { rules?: unknown; contract_paths?: unknown } | null | undefined;
  valid: boolean;
}

/**
 * Compares the merge base of `ref` and HEAD with HEAD for the registry at `file`.
 * Throws BaseRefError for an unknown ref or a missing merge base and GitError for a
 * repository the reader cannot handle; the CLI turns both into exit 2.
 */
export async function compareWithBase(file: string, schema: object, ref: string): Promise<BaseComparison> {
  if (ref.startsWith("-")) throw new BaseRefError(`invalid base ref: ${ref}`);
  const registryDir = dirname(resolve(file));
  const repo = await openRepo(registryDir);
  const head = await resolveRef(repo, "HEAD");
  let base: string;
  try {
    base = await mergeBase(repo, await resolveRef(repo, ref), head);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    if (/^invalid ref name/.test(error.message)) {
      throw new BaseRefError(`invalid base ref: ${ref} (use a branch, tag or remote ref name, or a full 40-character commit id)`);
    }
    // Only a ref or history that is not there locally gets the fetch hint; a corrupt or
    // unsupported repository keeps its own message.
    if (/^(ref not found|merge base not found|object not found)/.test(error.message)) {
      throw new BaseRefError(missingRefMessage(ref, error.message));
    }
    throw error;
  }
  const baseTree = (await readCommit(repo, base)).tree;
  const headTree = (await readCommit(repo, head)).tree;
  const changed = base === head ? [] : await diffTrees(repo, baseTree, headTree);

  // Paths relative to the registry's directory, for globs and test discovery.
  const prefix = toPosix(relative(repo.root, registryDir));
  const local = (path: string): string | undefined =>
    prefix === "" ? path : path.startsWith(`${prefix}/`) ? path.slice(prefix.length + 1) : undefined;
  const regRel = toPosix(relative(repo.root, resolve(file)));

  const read = async (tree: string, path: string): Promise<string | undefined> => (await readBlob(repo, tree, path))?.toString("utf8");
  const baseReg = loadRegistry(await read(baseTree, regRel), schema, regRel);
  const headReg = loadRegistry(await read(headTree, regRel), schema, regRel);

  const reasons: ContractReason[] = [];
  const globs = new Map<string, string>();

  // 1. Contract paths: the union of the globs of every registry side that parses as YAML.
  const patterns = [...new Set([...contractPaths(baseReg), ...contractPaths(headReg)])];
  for (const path of changed) {
    const rel = local(path);
    if (rel === undefined) continue;
    const glob = patterns.find((p) => matchContractPath(p, rel));
    if (glob !== undefined) {
      reasons.push({ kind: "contract-path", path });
      globs.set(path, glob);
    }
  }

  // 2 and 3 run only when the HEAD registry is valid (OD-03).
  if (headReg.valid) {
    reasons.push(...registryReasons(baseReg, headReg, regRel));
    const ids = new Set([...ruleIds(baseReg), ...ruleIds(headReg)]);
    reasons.push(...(await markerReasons(repo, registryDir, prefix, changed, local, ids, baseTree, headTree)));
  }

  const sorted = dedupe(reasons).sort(compareReasons);
  return { ref, mergeBase: base, contractChange: { changed: sorted.length > 0, reasons: sorted }, globs };
}

/** PA-11: name the ref and suggest a fetch, with any `origin/` prefix removed. */
function missingRefMessage(ref: string, detail: string): string {
  const name = ref.replace(/^(refs\/remotes\/)?origin\//, "");
  return `base ref not found: ${ref} (${detail}); fetch it first, e.g. git fetch origin ${name}`;
}

function loadRegistry(text: string | undefined, schema: object, file: string): Registry {
  if (text === undefined) return { doc: undefined, valid: false };
  let doc: Registry["doc"];
  try {
    const parsed: unknown = parse(text);
    doc = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Registry["doc"]) : null;
  } catch {
    doc = null;
  }
  return { doc, valid: doc !== null && validateText(text, schema, file).ok };
}

function contractPaths(reg: Registry): string[] {
  const list = reg.doc?.contract_paths;
  return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string") : [];
}

type Rule = { id: string; statement?: unknown; status?: unknown };

function rules(reg: Registry): Rule[] {
  const list = reg.doc?.rules;
  if (!Array.isArray(list)) return [];
  return list.filter((r): r is Rule => r !== null && typeof r === "object" && typeof (r as Rule).id === "string");
}

function ruleIds(reg: Registry): string[] {
  return rules(reg).map((r) => r.id);
}

function registryReasons(base: Registry, head: Registry, path: string): ContractReason[] {
  // A missing, unparsable or invalid base registry: one reason for the whole registry.
  if (!base.valid) return [{ kind: "registry", path }];
  const reasons: ContractReason[] = [];
  const before = new Map(rules(base).map((r) => [r.id, r]));
  const after = new Map(rules(head).map((r) => [r.id, r]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(id);
    const b = after.get(id);
    if (!a || !b || a.statement !== b.statement || a.status !== b.status) reasons.push({ kind: "registry", path, ruleId: id });
  }
  if (JSON.stringify(contractPaths(base)) !== JSON.stringify(contractPaths(head))) reasons.push({ kind: "registry", path });
  return reasons;
}

type Counts = Map<string, { markers: number; active: number }>;

async function markerReasons(
  repo: Repo,
  registryDir: string,
  prefix: string,
  changed: string[],
  local: (path: string) => string | undefined,
  ids: Set<string>,
  baseTree: string,
  headTree: string,
): Promise<ContractReason[]> {
  // Which changed files are tests: today's discovery rules (as coverage applies them).
  let config: PytestConfig | undefined;
  try {
    config = await readRootPytestConfig(registryDir);
  } catch {
    config = undefined;
  }
  const candidates = changed.flatMap((path) => {
    const rel = local(path);
    return rel === undefined ? [] : [{ path, rel }];
  });
  const js = candidates.filter((c) => isJsTestPath(c.rel));
  const pythonCandidates = candidates.map(({ rel }) => rel).filter(isPythonTestCandidate);
  const selectChangedPythonPaths = async (tree: string): Promise<Set<string>> => {
    if (!config || pythonCandidates.length === 0) return new Set();
    const seen = config.testpaths.length > 0
      ? await listTreePaths(repo, tree, prefix, isTestDiscoveryDirectory)
      : new Set<string>();
    return new Set(selectPythonFiles({ py: pythonCandidates, seen }, config));
  };

  // A file with a lexical fault on either side is left out of both sides: no reason is
  // invented from the fault (the fault itself is reported as a coverage warning).
  const faulted = new Set<string>();
  const count = async (tree: string): Promise<Map<string, Counts>> => {
    const perFile = new Map<string, Counts>();
    const pythonPaths = await selectChangedPythonPaths(tree);
    const python = candidates.filter(({ rel }) => pythonPaths.has(rel));
    for (const { path } of [...js, ...python]) {
      const text = (await readBlob(repo, tree, path))?.toString("utf8");
      const counts: Counts = new Map();
      perFile.set(path, counts);
      if (text === undefined) continue;
      const add = (id: string, active: boolean) => {
        if (!ids.has(id)) return;
        const c = counts.get(id) ?? { markers: 0, active: 0 };
        c.markers += 1;
        if (active) c.active += 1;
        counts.set(id, c);
      };
      if (js.some((c) => c.path === path)) {
        const scan = scanTests(text, { jsx: isJsxPath(path) });
        if (scan.fault) {
          faulted.add(path);
          continue;
        }
        for (const t of scan.tests) if (t.kind === "test") for (const id of t.markers) add(id, t.active);
      } else {
        const scan = scanPytest(text);
        if (scan.fault) {
          faulted.add(path);
          continue;
        }
        for (const t of scan.tests) {
          if (t.kind !== "test" || t.markers.length === 0) continue;
          if (config?.deselect !== undefined && t.marks.includes(config.deselect)) continue;
          for (const id of t.markers) add(id, t.active);
        }
      }
    }
    return perFile;
  };
  const before = await count(baseTree);
  const after = await count(headTree);
  for (const path of faulted) {
    before.delete(path);
    after.delete(path);
  }

  const paths = new Set([...before.keys(), ...after.keys()]);
  const reasons: ContractReason[] = [];
  const get = (m: Map<string, Counts>, path: string, id: string) => m.get(path)?.get(id) ?? { markers: 0, active: 0 };
  for (const id of ids) {
    let dm = 0;
    let da = 0;
    for (const path of paths) {
      dm += get(before, path, id).markers - get(after, path, id).markers;
      da += get(before, path, id).active - get(after, path, id).active;
    }
    // Summing over every changed file first: a test moved between files gives no reason.
    if (dm > 0) {
      for (const path of paths) {
        if (get(after, path, id).markers < get(before, path, id).markers) reasons.push({ kind: "marker-removed", path, ruleId: id });
      }
    }
    // Active tests fell by more than markers did: some guarding test was newly skipped.
    // It is reported on every file whose own count of inactive markers rose, which also
    // covers a test that was moved (or renamed) and skipped in the same change.
    if (da > Math.max(dm, 0)) {
      for (const path of paths) {
        const b = get(before, path, id);
        const a = get(after, path, id);
        if (a.markers - a.active > b.markers - b.active) reasons.push({ kind: "skip-added", path, ruleId: id });
      }
    }
  }
  return reasons;
}

/**
 * Matches a `contract_paths` glob against a path relative to the registry's directory.
 * `*` and `?` match within one segment, `**` matches any number of segments, and a
 * pattern without a glob character matches that exact path.
 */
export function matchContractPath(pattern: string, path: string): boolean {
  const pat = pattern.replace(/^\.\//, "").split("/").filter((s) => s !== "");
  const parts = path.split("/");
  // Memoized over (pattern segment, path segment): at most pat.length × parts.length states.
  const memo = new Map<number, boolean>();
  const match = (p: number, s: number): boolean => {
    if (p === pat.length) return s === parts.length;
    const key = p * (parts.length + 1) + s;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let result: boolean;
    if (pat[p] === "**") {
      result = false;
      for (let k = s; k <= parts.length && !result; k++) result = match(p + 1, k);
    } else {
      result = s < parts.length && wildcard(pat[p]!, parts[s]!) && match(p + 1, s + 1);
    }
    memo.set(key, result);
    return result;
  };
  return match(0, 0);
}

/** `*` and `?` within one segment, matched greedily with one backtrack point (linear time). */
function wildcard(glob: string, name: string): boolean {
  let g = 0;
  let n = 0;
  let star = -1;
  let mark = 0;
  while (n < name.length) {
    if (g < glob.length && (glob[g] === "?" || glob[g] === name[n])) {
      g++;
      n++;
    } else if (g < glob.length && glob[g] === "*") {
      star = g++;
      mark = n;
    } else if (star >= 0) {
      g = star + 1;
      n = ++mark;
    } else return false;
  }
  while (g < glob.length && glob[g] === "*") g++;
  return g === glob.length;
}

function dedupe(reasons: ContractReason[]): ContractReason[] {
  const seen = new Map<string, ContractReason>();
  for (const r of reasons) seen.set(`${r.kind}\0${r.path}\0${r.ruleId ?? ""}`, r);
  return [...seen.values()];
}

function compareReasons(a: ContractReason, b: ContractReason): number {
  const kind = KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
  if (kind !== 0) return kind;
  if (a.path !== b.path) return a.path < b.path ? -1 : 1;
  const x = a.ruleId ?? "";
  const y = b.ruleId ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}
