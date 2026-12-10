// Preload for the [INV-06] runtime test: `node --import ./import-trace.mjs …`.
// Records every module the traced process resolves after this preload, through
// `import`, `import()` or `require`, as one JSON line `{ specifier, parent, url }`
// in the file named by INVARIANTLY_IMPORT_TRACE.
import fs from "node:fs";
import { registerHooks } from "node:module";

const traceFile = process.env.INVARIANTLY_IMPORT_TRACE;
if (!traceFile) throw new Error("import-trace.mjs needs INVARIANTLY_IMPORT_TRACE");
const traceFd = fs.openSync(traceFile, "a");

registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    fs.writeSync(traceFd, `${JSON.stringify({ specifier, parent: context.parentURL ?? null, url: result.url })}\n`);
    return result;
  },
});
