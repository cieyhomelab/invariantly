// Preload for the [INV-11] tests: `node --import ./fs-trace.mjs …`.
// Wraps the public `fs` and `fs/promises` calls that open, read, copy, stat, access
// or list a path, or write, move or delete one (kind "write"), and appends one JSON
// line `{ kind, call, path, dest?, flags? }` per call to the file named by INVARIANTLY_FS_TRACE.
// `flags` is the second argument of `open` / `openSync` (fs and fs/promises) when it is a
// string or a number; no other entry carries it.
// It also records every child process the traced process starts, as
// `{ kind: "spawn", call, path, args }`.
// It sees the traced process only: not native code, not Node's internal module
// loader, not child processes.
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const traceFile = process.env.INVARIANTLY_FS_TRACE;
if (!traceFile) throw new Error("fs-trace.mjs needs INVARIANTLY_FS_TRACE");
// Opened before wrapping and written with writeSync (never wrapped), so tracing
// never traces itself.
const traceFd = fs.openSync(traceFile, "a");

const toPath = (target) => {
  if (target instanceof URL) return target.protocol === "file:" ? fileURLToPath(target) : String(target);
  if (typeof target === "string") return resolve(target);
  if (Buffer.isBuffer(target)) return resolve(target.toString());
  return null; // a file descriptor or a handle: the open that produced it was traced
};

const record = (kind, call, target, dest, flags) => {
  const path = toPath(target);
  if (path === null) return;
  const entry = { kind, call, path };
  if (dest !== undefined) entry.dest = toPath(dest);
  if (typeof flags === "string" || typeof flags === "number") entry.flags = flags;
  fs.writeSync(traceFd, `${JSON.stringify(entry)}\n`);
};

const CALLS = {
  open: ["open", "openSync", "openAsBlob", "createReadStream", "createWriteStream"],
  read: ["readFile", "readFileSync", "readdir", "readdirSync", "opendir", "opendirSync", "readlink", "readlinkSync", "watch", "watchFile"],
  copy: ["copyFile", "copyFileSync", "cp", "cpSync"],
  stat: ["stat", "statSync", "lstat", "lstatSync", "statfs", "statfsSync", "exists", "existsSync"],
  access: ["access", "accessSync"],
  write: ["writeFile", "writeFileSync", "appendFile", "appendFileSync", "mkdir", "mkdirSync", "mkdtemp", "mkdtempSync", "rm", "rmSync", "rmdir", "rmdirSync", "rename", "renameSync", "unlink", "unlinkSync", "symlink", "symlinkSync", "link", "linkSync", "truncate", "truncateSync", "chmod", "chmodSync", "utimes", "utimesSync"],
};
const PROMISE_CALLS = {
  open: ["open"],
  read: ["readFile", "readdir", "opendir", "readlink", "watch"],
  copy: ["copyFile", "cp"],
  stat: ["stat", "lstat", "statfs"],
  access: ["access"],
  write: ["writeFile", "appendFile", "mkdir", "mkdtemp", "rm", "rmdir", "rename", "unlink", "symlink", "link", "truncate", "chmod", "utimes"],
};

const wrap = (target, calls) => {
  for (const [kind, names] of Object.entries(calls)) {
    for (const name of names) {
      const original = target[name];
      if (typeof original !== "function") continue;
      target[name] = function traced(...args) {
        record(kind, name, args[0], kind === "copy" ? args[1] : undefined, name === "open" || name === "openSync" ? args[1] : undefined);
        return original.apply(this, args);
      };
    }
  }
};

for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
  const original = childProcess[name];
  childProcess[name] = function traced(...args) {
    const entry = { kind: "spawn", call: name, path: String(args[0]), args: Array.isArray(args[1]) ? args[1].map(String) : [] };
    fs.writeSync(traceFd, `${JSON.stringify(entry)}\n`);
    return original.apply(this, args);
  };
}

wrap(fs, CALLS);
wrap(fs.promises, PROMISE_CALLS);
syncBuiltinESMExports();
