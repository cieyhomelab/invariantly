// Files whose source of truth lives at the repo root; the package ships copies.
import { copyFileSync, mkdirSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const pkg = new URL("../", import.meta.url);

mkdirSync(new URL("schema/", pkg), { recursive: true });
copyFileSync(new URL("schema/invariants.v0.schema.json", root), new URL("schema/invariants.v0.schema.json", pkg));
for (const file of ["README.md", "LICENSE", "NOTICE"]) {
  copyFileSync(new URL(file, root), new URL(file, pkg));
}
