// Preload for the [INV-06] runtime test: `node --import ./import-trace.mjs …`.
// Records every module the traced process resolves after this preload, through
// `import`, `import()` or `require`, as one JSON line `{ specifier, parent, url }`
// in the file named by INVARIANTLY_IMPORT_TRACE.
import fs from "node:fs";
import * as nodeModule from "node:module";

const traceFile = process.env.INVARIANTLY_IMPORT_TRACE;
if (!traceFile) throw new Error("import-trace.mjs needs INVARIANTLY_IMPORT_TRACE");
const traceFd = fs.openSync(traceFile, "a");

// module.registerHooks exists from Node 22.15; on an older 22.x fail loudly, never silently.
const { registerHooks } = nodeModule;
if (typeof registerHooks !== "function") throw new Error(`import-trace.mjs needs Node >= 22.15 (module.registerHooks); running ${process.version}`);
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    fs.writeSync(traceFd, `${JSON.stringify({ specifier, parent: context.parentURL ?? null, url: result.url })}\n`);
    return result;
  },
});
