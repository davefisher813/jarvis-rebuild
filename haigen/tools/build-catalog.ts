// Writes catalog/catalog.json and catalog/pages.json from the repo.
// Run: node --experimental-strip-types --no-warnings tools/build-catalog.ts
// The coverage law rebuilds both in memory and fails when they differ, so run
// this after the catalog, the rulebook, a check or a page changes.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { repoCatalog, REPO } from "../catalog/repo.ts";
import { codePages } from "../catalog/pages.ts";

const asJson = (v: unknown) => JSON.stringify(v, null, 2).replace(/\u2014/g, "\\u2014") + "\n";
const dir = join(REPO, "haigen/catalog");
const catalog = repoCatalog();
const pages = codePages(REPO);
writeFileSync(join(dir, "catalog.json"), asJson(catalog));
writeFileSync(join(dir, "pages.json"), asJson(pages));
const uncited = catalog.rules.filter((r) => !r.citedBy.length).map((r) => r.key);
console.log(`${catalog.rules.length} rules (${uncited.length} cited by no check), ${pages.length} pages`);
