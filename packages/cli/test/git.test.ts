// Fixture repositories are built with the real `git` (tests may spawn it; src/git.ts never does)
// and every reader result is cross-checked against git itself.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import { isAbsolute, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { diffTrees, GitError, mergeBase, openRepo, readBlob, readCommit, resolveRef, type Repo } from "../src/git.js";

const SLOW = 120_000;

let clock = 1_700_000_000;
const env = () => {
  clock += 60;
  const date = `${clock} +0000`;
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.invalid",
    GIT_COMMITTER_NAME: "Fixture",
    GIT_COMMITTER_EMAIL: "fixture@example.invalid",
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
    GIT_CONFIG_COUNT: "2",
    GIT_CONFIG_KEY_0: "gc.auto",
    GIT_CONFIG_VALUE_0: "0",
    GIT_CONFIG_KEY_1: "maintenance.auto",
    GIT_CONFIG_VALUE_1: "false",
  };
};

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, env: env(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

const tmp = (prefix = "invariantly-git-") => mkdtempSync(join(tmpdir(), prefix));

const write = (root: string, path: string, text: string) => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), text);
};

const init = () => {
  const root = tmp();
  git(root, "init", "-q", "-b", "main");
  return root;
};

const commit = (root: string, message: string) => {
  git(root, "add", "-A");
  git(root, "commit", "-q", "--allow-empty", "-m", message);
  return git(root, "rev-parse", "HEAD");
};

/** A small history: main with two commits, a feature branch, tags of both kinds. */
const basic = () => {
  const root = init();
  write(root, "a.txt", "one\n");
  write(root, "dir/b.txt", "two\n");
  const c1 = commit(root, "first");
  git(root, "tag", "light");
  git(root, "tag", "-a", "annotated", "-m", "an annotated tag");
  git(root, "checkout", "-q", "-b", "feature");
  write(root, "dir/c.txt", "three\n");
  const c2 = commit(root, "feature work");
  git(root, "checkout", "-q", "main");
  write(root, "a.txt", "one changed\n");
  const c3 = commit(root, "main work");
  return { root, c1, c2, c3 };
};

const fails = async (p: Promise<unknown>, pattern: RegExp) => {
  const err = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(GitError);
  expect((err as Error).message).toMatch(pattern);
};

/** Seeded PRNG (mulberry32) so randomized histories are reproducible. */
const prng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const DIRS = ["", "a/", "a/b/", "a/b/c/", "d/", "d/e/"];
const NAMES = ["f1", "f2", "a", "b", "e"];

/** file<->dir: removes anything in the way of `path`, whichever way round. */
const makeRoom = (root: string, path: string) => {
  const parts = path.split("/");
  for (let k = 1; k < parts.length; k++) {
    const prefix = join(root, ...parts.slice(0, k));
    if (existsSync(prefix) && !lstatSync(prefix).isDirectory()) rmSync(prefix, { force: true });
  }
  rmSync(join(root, path), { recursive: true, force: true });
};

/** Builds a randomized history: branches, merges, add/delete/modify, file<->dir, modes, symlinks. */
const randomHistory = (seed: number, steps: number) => {
  const rnd = prng(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
  const root = init();
  write(root, "README", "seed\n");
  write(root, "a/b/c/deep.txt", "deep\n");
  write(root, "big.txt", Array.from({ length: 400 }, (_, i) => `line ${i} of a file that deltas well\n`).join(""));
  commit(root, "root");
  const branches = ["main"];
  const files = (dir = root, rel = ""): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.name === ".git" ? [] : e.isDirectory() ? files(join(dir, e.name), `${rel}${e.name}/`) : [`${rel}${e.name}`],
    );
  for (let step = 0; step < steps; step++) {
    const r = rnd();
    if (r < 0.15) {
      const name = `b${step}`;
      git(root, "checkout", "-q", "-b", name);
      branches.push(name);
      continue;
    }
    if (r < 0.3) {
      git(root, "checkout", "-q", pick(branches));
      continue;
    }
    if (r < 0.42 && branches.length > 1) {
      const current = git(root, "rev-parse", "--abbrev-ref", "HEAD");
      const other = pick(branches.filter((b) => b !== current));
      git(root, "merge", "-q", "-s", "ours", "--no-edit", "-m", `merge ${other}`, other);
      continue;
    }
    const changes = 1 + Math.floor(rnd() * 4);
    for (let i = 0; i < changes; i++) {
      const op = rnd();
      const existing = files();
      if (op < 0.2 && existing.length > 0) {
        const victim = pick(existing);
        // big.txt stays, so the packs get long delta chains.
        if (victim !== "big.txt") rmSync(join(root, victim), { force: true });
      } else if (op < 0.3 && existing.length > 0) {
        const f = join(root, pick(existing));
        if (!lstatSync(f).isSymbolicLink()) chmodSync(f, statSync(f).mode & 0o100 ? 0o644 : 0o755);
      } else if (op < 0.35) {
        const path = `${pick(DIRS)}link${Math.floor(rnd() * 2)}`;
        const abs = join(root, path);
        makeRoom(root, path);
        mkdirSync(join(abs, ".."), { recursive: true });
        symlinkSync(`target-${step}`, abs);
      } else if (op < 0.45) {
        writeFileSync(join(root, "big.txt"), readFileSync(join(root, "big.txt"), "utf8").replace(/line \d+/, `edit ${step}`));
      } else {
        const path = `${pick(DIRS)}${pick(NAMES)}`;
        makeRoom(root, path);
        write(root, path, `${seed}-${step}-${i}\n`);
      }
    }
    commit(root, `step ${step}`);
  }
  git(root, "checkout", "-q", "main");
  return root;
};

/** Every commit reachable from any ref, with its raw parents (`git log` hides shallow ones). */
const allCommits = (root: string) =>
  git(root, "log", "--all", "--format=%H %T")
    .split("\n")
    .map((line) => {
      const [id, tree] = line.trim().split(" ") as [string, string];
      const parents = [...git(root, "cat-file", "commit", id).matchAll(/^parent ([0-9a-f]{40})$/gm)].map((m) => m[1]!);
      return { id, tree, parents };
    });

/** Cross-checks every API against git on a repository. */
const crossCheck = async (root: string, opts: { pairs?: number; seed?: number } = {}) => {
  const repo = await openRepo(root);
  const commits = allCommits(root);
  for (const c of commits) expect(await readCommit(repo, c.id)).toEqual({ tree: c.tree, parents: c.parents });
  for (const line of git(root, "for-each-ref", "--format=%(refname)").split("\n").filter((l) => l !== "")) {
    expect(await resolveRef(repo, line), line).toBe(git(root, "rev-parse", `${line}^{commit}`));
  }
  const head = await readCommit(repo, await resolveRef(repo, "HEAD"));
  for (const entry of git(root, "ls-tree", "-r", "-z", "HEAD").split("\0").filter((l) => l !== "")) {
    const [meta, path] = entry.split("\t") as [string, string];
    const [mode, , id] = meta.split(" ") as [string, string, string];
    if (mode === "160000") continue;
    const expected = execFileSync("git", ["cat-file", "blob", id], { cwd: root, env: env() });
    expect((await readBlob(repo, head.tree, path))?.equals(expected), path).toBe(true);
  }
  const rnd = prng(opts.seed ?? 1);
  for (let i = 0; i < (opts.pairs ?? 20) && commits.length > 0; i++) {
    const a = commits[Math.floor(rnd() * commits.length)]!;
    const b = commits[Math.floor(rnd() * commits.length)]!;
    const bases = git(root, "merge-base", "--all", a.id, b.id).split("\n");
    expect(bases).toContain(await mergeBase(repo, a.id, b.id));
    const expected = git(root, "-c", "core.quotePath=false", "diff", "--name-only", "--no-renames", "-z", a.id, b.id)
      .split("\0")
      .filter((p) => p !== "")
      .sort();
    expect(await diffTrees(repo, a.tree, b.tree), `${a.id}..${b.id}`).toEqual(expected);
  }
  return repo;
};

describe("openRepo", () => {
  it("finds the repository from a nested directory", async () => {
    const { root } = basic();
    const repo = await openRepo(join(root, "dir"));
    expect(repo).toEqual({ gitDir: join(root, ".git"), commonDir: join(root, ".git"), root });
  });

  it("follows a .git file (separate git dir)", async () => {
    const root = tmp();
    const sep = tmp();
    git(root, "init", "-q", "-b", "main", `--separate-git-dir=${join(sep, "store.git")}`);
    write(root, "x.txt", "x\n");
    const id = commit(root, "c");
    const repo = await openRepo(root);
    expect(repo).toEqual({ gitDir: join(sep, "store.git"), commonDir: join(sep, "store.git"), root });
    expect(await resolveRef(repo, "HEAD")).toBe(id);
  });

  it("follows commondir in a linked worktree", async () => {
    const { root, c2, c3 } = basic();
    const wt = join(tmp(), "wt");
    git(root, "worktree", "add", "-q", wt, "feature");
    const repo = await openRepo(wt);
    expect(repo.root).toBe(wt);
    expect(repo.commonDir).toBe(join(root, ".git"));
    expect(repo.gitDir).toBe(join(root, ".git", "worktrees", "wt"));
    expect(await resolveRef(repo, "HEAD")).toBe(c2);
    expect(await resolveRef(repo, "main")).toBe(c3);
    expect((await openRepo(root)).gitDir).toBe(join(root, ".git"));
    expect(await resolveRef(await openRepo(root), "HEAD")).toBe(c3);
  });

  it("fails without a repository", async () => {
    await fails(openRepo(tmp("invariantly-norepo-")), /no git repository/);
  });
});

describe("resolveRef", () => {
  it("resolves loose refs, tags, full ids and HEAD in git's order", async () => {
    const { root, c1, c2, c3 } = basic();
    const repo = await openRepo(root);
    expect(await resolveRef(repo, "HEAD")).toBe(c3);
    expect(await resolveRef(repo, "main")).toBe(c3);
    expect(await resolveRef(repo, "feature")).toBe(c2);
    expect(await resolveRef(repo, "heads/feature")).toBe(c2);
    expect(await resolveRef(repo, "refs/heads/feature")).toBe(c2);
    expect(await resolveRef(repo, "light")).toBe(c1);
    expect(await resolveRef(repo, "annotated")).toBe(c1);
    expect(await resolveRef(repo, "tags/annotated")).toBe(c1);
    expect(await resolveRef(repo, c2)).toBe(c2);
    // An annotated tag's own id peels to the commit.
    expect(await resolveRef(repo, git(root, "rev-parse", "annotated"))).toBe(c1);
    // A tag wins over a branch of the same name (refs/tags before refs/heads).
    git(root, "branch", "light", c3);
    expect(await resolveRef(repo, "light")).toBe(git(root, "rev-parse", "light"));
    await fails(resolveRef(repo, "nope"), /ref not found: nope/);
    await fails(resolveRef(repo, "../config"), /invalid ref name/);
    await fails(resolveRef(repo, "-x"), /invalid ref name/);
  });

  it("resolves packed refs and peels packed annotated tags", async () => {
    const { root, c1, c2, c3 } = basic();
    git(root, "pack-refs", "--all");
    expect(existsSync(join(root, ".git", "refs", "heads", "feature"))).toBe(false);
    const repo = await openRepo(root);
    expect(await resolveRef(repo, "feature")).toBe(c2);
    expect(await resolveRef(repo, "main")).toBe(c3);
    expect(await resolveRef(repo, "annotated")).toBe(c1);
    expect(await resolveRef(repo, "light")).toBe(c1);
    // A loose ref wins over a stale packed one.
    git(root, "update-ref", "refs/heads/feature", c1);
    expect(await resolveRef(await openRepo(root), "feature")).toBe(c1);
  });

  it("resolves remote-tracking refs and refs/remotes/<r>/HEAD", async () => {
    const { root, c3 } = basic();
    const clone = join(tmp(), "clone");
    git(tmpdir(), "clone", "-q", root, clone);
    const repo = await openRepo(clone);
    expect(await resolveRef(repo, "origin/main")).toBe(c3);
    expect(await resolveRef(repo, "origin")).toBe(c3);
    expect(await resolveRef(repo, "remotes/origin/feature")).toBe(git(root, "rev-parse", "feature"));
    git(clone, "pack-refs", "--all");
    expect(await resolveRef(await openRepo(clone), "origin")).toBe(c3);
  });

  it("resolves a detached HEAD and rejects an unborn one", async () => {
    const { root, c1 } = basic();
    git(root, "checkout", "-q", "--detach", c1);
    expect(await resolveRef(await openRepo(root), "HEAD")).toBe(c1);
    const empty = init();
    await fails(resolveRef(await openRepo(empty), "HEAD"), /HEAD is unborn/);
  });

  it("rejects a ref that does not name a commit", async () => {
    const { root } = basic();
    git(root, "tag", "treetag", git(root, "rev-parse", "HEAD^{tree}"));
    await fails(resolveRef(await openRepo(root), "treetag"), /not a commit/);
  });
});

/** Counts pack entry types (1-4 objects, 6 OFS_DELTA, 7 REF_DELTA) so the fixtures prove what they cover. */
const packTypes = (root: string) => {
  const counts: Record<number, number> = {};
  const packDir = join(root, ".git", "objects", "pack");
  for (const name of readdirSync(packDir).filter((n) => n.endsWith(".pack"))) {
    const pack = readFileSync(join(packDir, name));
    const idx = execFileSync("git", ["show-index"], { input: readFileSync(join(packDir, name.replace(/\.pack$/, ".idx"))), env: env() });
    for (const line of idx.toString().trim().split("\n")) {
      const type = (pack[Number(line.split(" ")[0])]! >> 4) & 7;
      counts[type] = (counts[type] ?? 0) + 1;
    }
  }
  return counts;
};

describe("objects", () => {
  it(
    "reads loose objects, packs after gc, deep OFS_DELTA chains and REF_DELTA packs",
    async () => {
      const root = randomHistory(7, 40);
      await crossCheck(root, { seed: 7 });
      git(root, "gc", "-q", "--prune=now");
      expect(readdirSync(join(root, ".git", "objects", "pack")).some((n) => n.endsWith(".idx"))).toBe(true);
      await crossCheck(root, { seed: 8 });
      git(root, "repack", "-q", "-adf", "--depth=50");
      expect(packTypes(root)[6]).toBeGreaterThan(5);
      await crossCheck(root, { seed: 9 });
      git(root, "-c", "repack.useDeltaBaseOffset=false", "repack", "-q", "-adf");
      expect(packTypes(root)[7]).toBeGreaterThan(5);
      expect(packTypes(root)[6]).toBeUndefined();
      await crossCheck(root, { seed: 10 });
      // A mix: some objects packed, newer ones loose; a delta base in another pack.
      write(root, "big.txt", `${readFileSync(join(root, "big.txt"), "utf8")}tail\n`);
      commit(root, "loose after pack");
      git(root, "repack", "-q", "-d");
      write(root, "big.txt", `${readFileSync(join(root, "big.txt"), "utf8")}tail 2\n`);
      commit(root, "loose again");
      await crossCheck(root, { seed: 11 });
    },
    SLOW,
  );

  it(
    "reads objects through alternates (git clone --shared), absolute and relative",
    async () => {
      const src = randomHistory(3, 15);
      git(src, "gc", "-q");
      const clone = join(tmp(), "shared");
      git(tmpdir(), "clone", "-q", "--shared", src, clone);
      const alternates = join(clone, ".git", "objects", "info", "alternates");
      expect(readFileSync(alternates, "utf8")).toContain(src);
      await crossCheck(clone, { seed: 3 });
      const relativeTarget = relative(join(clone, ".git", "objects"), join(src, ".git", "objects"));
      expect(isAbsolute(relativeTarget)).toBe(false);
      writeFileSync(alternates, `# relative to the objects dir\n${relativeTarget}\n`);
      await crossCheck(clone, { seed: 4 });
    },
    SLOW,
  );
});

describe("history and diffs", () => {
  it(
    "matches git merge-base and git diff --name-only over randomized histories",
    async () => {
      for (const seed of [11, 42, 1234]) await crossCheck(randomHistory(seed, 45), { seed, pairs: 40 });
    },
    SLOW,
  );

  it("reads blobs by path and reports file<->dir changes", async () => {
    const root = init();
    write(root, "x", "file\n");
    write(root, "keep/same.txt", "same\n");
    const c1 = commit(root, "x is a file");
    rmSync(join(root, "x"));
    write(root, "x/inner/y.txt", "y\n");
    write(root, "x/z.txt", "z\n");
    const c2 = commit(root, "x is a directory");
    const repo = await openRepo(root);
    const t1 = (await readCommit(repo, c1)).tree;
    const t2 = (await readCommit(repo, c2)).tree;
    expect(await diffTrees(repo, t1, t2)).toEqual(["x", "x/inner/y.txt", "x/z.txt"]);
    expect(await diffTrees(repo, t2, t1)).toEqual(["x", "x/inner/y.txt", "x/z.txt"]);
    expect(await diffTrees(repo, t1, t1)).toEqual([]);
    expect((await readBlob(repo, t1, "x"))?.toString()).toBe("file\n");
    expect(await readBlob(repo, t2, "x")).toBeUndefined();
    expect((await readBlob(repo, t2, "x/inner/y.txt"))?.toString()).toBe("y\n");
    expect(await readBlob(repo, t1, "x/inner/y.txt")).toBeUndefined();
    expect(await readBlob(repo, t1, "missing")).toBeUndefined();
    await fails(readBlob(repo, t1, "../x"), /invalid path/);
    await fails(diffTrees(repo, c1, t2), /not a tree/);
  });

  it("finds no merge base in a shallow clone", async () => {
    const { root, c2, c3 } = basic();
    const clone = join(tmp(), "shallow");
    git(tmpdir(), "clone", "-q", "--depth", "1", "--no-single-branch", `file://${root}`, clone);
    const repo = await openRepo(clone);
    expect(existsSync(join(clone, ".git", "shallow"))).toBe(true);
    expect(await resolveRef(repo, "origin/main")).toBe(c3);
    expect(await resolveRef(repo, "origin/feature")).toBe(c2);
    expect(() => git(clone, "merge-base", c3, c2)).toThrow();
    await fails(mergeBase(repo, c3, c2), /merge base not found/);
    expect(await mergeBase(repo, c3, c3)).toBe(c3);
  });
});

describe("fails closed", () => {
  const extension = (key: string, value: string) => {
    const { root } = basic();
    const config = join(root, ".git", "config");
    const text = readFileSync(config, "utf8").replace(/repositoryformatversion = 0/, "repositoryformatversion = 1");
    writeFileSync(config, `${text}[extensions]\n\t${key} = ${value}\n`);
    return root;
  };

  it("rejects a reftable repository", async () => {
    await fails(openRepo(extension("refStorage", "reftable")), /refStorage = reftable/);
  });

  it("rejects a SHA-256 repository", async () => {
    await fails(openRepo(extension("objectFormat", "sha256")), /objectFormat = sha256/);
  });

  it("rejects a missing object and never fetches it", async () => {
    const { root } = basic();
    const blob = git(root, "rev-parse", "HEAD:a.txt");
    rmSync(join(root, ".git", "objects", blob.slice(0, 2), blob.slice(2)), { force: true });
    const repo = await openRepo(root);
    const tree = (await readCommit(repo, await resolveRef(repo, "HEAD"))).tree;
    await fails(readBlob(repo, tree, "a.txt"), new RegExp(`object not found: ${blob}`));
  });

  it("rejects pack index v1", async () => {
    const { root } = basic();
    git(root, "-c", "pack.indexVersion=1", "repack", "-q", "-adf");
    const repo = await openRepo(root);
    await fails(resolveRef(repo, "HEAD"), /pack index v1/);
  });

  it("rejects a REF_DELTA cycle instead of recursing without bound", async () => {
    const { root } = basic();
    // Two REF_DELTA entries whose bases name each other: A -> B -> A.
    const a = Buffer.alloc(20, 0xaa);
    const b = Buffer.alloc(20, 0xbb);
    const entry = (base: Buffer) => Buffer.concat([Buffer.from([0x74]), base, deflateSync(Buffer.from([4, 4, 0, 0]))]);
    const header = Buffer.from("PACK\0\0\0\x02\0\0\0\x02", "latin1");
    const ea = entry(b);
    const pack = Buffer.concat([header, ea, entry(a), Buffer.alloc(20)]);
    const fanout = Buffer.alloc(256 * 4);
    for (let i = 0; i < 256; i++) fanout.writeUInt32BE((i >= 0xaa ? 1 : 0) + (i >= 0xbb ? 1 : 0), i * 4);
    const offsets = Buffer.alloc(8);
    offsets.writeUInt32BE(12, 0);
    offsets.writeUInt32BE(12 + ea.length, 4);
    const idx = Buffer.concat([Buffer.from([0xff, 0x74, 0x4f, 0x63, 0, 0, 0, 2]), fanout, a, b, Buffer.alloc(8), offsets, Buffer.alloc(40)]);
    const packDir = join(root, ".git", "objects", "pack");
    mkdirSync(packDir, { recursive: true });
    writeFileSync(join(packDir, "pack-cycle.pack"), pack);
    writeFileSync(join(packDir, "pack-cycle.idx"), idx);
    await fails(readCommit(await openRepo(root), "aa".repeat(20)), /delta cycle/);
  });

  it("rejects a multi-pack-index without .idx files", async () => {
    const { root } = basic();
    git(root, "repack", "-q", "-adf");
    git(root, "multi-pack-index", "write");
    const packDir = join(root, ".git", "objects", "pack");
    for (const name of readdirSync(packDir).filter((n) => n.endsWith(".idx"))) rmSync(join(packDir, name));
    await fails(resolveRef(await openRepo(root), "HEAD"), /multi-pack-index/);
  });
});

/** Every path (files, dirs, symlinks) under a directory with a hash of its content and its mode. */
const snapshot = (dir: string): Map<string, string> => {
  const out = new Map<string, string>();
  const visit = (abs: string, rel: string) => {
    const st = lstatSync(abs);
    if (st.isSymbolicLink()) out.set(rel, `link ${st.mode}`);
    else if (st.isDirectory()) {
      out.set(rel, `dir ${st.mode}`);
      for (const name of readdirSync(abs).sort()) visit(join(abs, name), rel === "" ? name : `${rel}/${name}`);
    } else
      out.set(rel, `file ${st.mode} ${st.mtimeMs} ${createHash("sha256").update(readFileSync(abs)).digest("hex")}`);
  };
  visit(dir, "");
  return out;
};

describe("read-only", () => {
  it(
    "[INV-05] the git reader never writes: .git and the work tree stay byte-identical",
    async () => {
      const root = randomHistory(99, 25);
      git(root, "gc", "-q");
      write(root, "big.txt", "loose change\n");
      commit(root, "a loose commit on top of the pack");
      git(root, "pack-refs", "--all");
      write(root, "dirty.txt", "uncommitted\n");
      const wt = join(tmp(), "wt");
      git(root, "worktree", "add", "-q", wt, "-b", "side");
      const shallow = join(tmp(), "shallow");
      git(tmpdir(), "clone", "-q", "--depth", "1", `file://${root}`, shallow);

      const fixtures = [root, wt, shallow];
      const before = fixtures.map(snapshot);
      for (const dir of fixtures) {
        const repo: Repo = await crossCheck(dir, { seed: 5, pairs: 10 });
        const head = await resolveRef(repo, "HEAD");
        const { tree } = await readCommit(repo, head);
        await diffTrees(repo, tree, tree);
        await readBlob(repo, tree, "README");
        await mergeBase(repo, head, head);
        await resolveRef(repo, "nope").catch(() => undefined);
        await readBlob(repo, tree, "no/such/path");
      }
      const empty = init();
      const emptyBefore = snapshot(empty);
      await resolveRef(await openRepo(empty), "HEAD").catch(() => undefined);
      expect(snapshot(empty)).toEqual(emptyBefore);
      fixtures.forEach((dir, i) => expect(snapshot(dir), dir).toEqual(before[i]));
    },
    SLOW,
  );
});
