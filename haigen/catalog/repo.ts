// Reads the catalog's sources and the enforcing files from the repo.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog, type Catalog, type LawFile } from "./build.ts";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const CATALOG_SRC = "jarvis-app/STYLING_CATALOG_V3.md";
export const RULEBOOK_SRC = "qa/findings/RULEBOOK.md";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** What enforces the catalog: every test in the app, the app's laws folder, the visual audit, and HAiGEN's own laws. */
export function enforcingFiles(): LawFile[] {
  const app = walk(join(REPO, "jarvis-app/src")).filter((p) => /\.test\.tsx?$/.test(p) || /\/laws\/[^/]+\.ts$/.test(p));
  const tools = [join(REPO, "jarvis-app/tools/visual-audit.mjs")];
  // HAiGEN's own laws, but not the catalog's: it names rules to test the catalog, which is not enforcing them.
  const haigen = walk(join(REPO, "haigen")).filter((p) => /\.law\.test\.ts$/.test(p) && !p.includes("/haigen/catalog/"));
  return [...app, ...tools, ...haigen]
    .map((p) => ({ path: relative(REPO, p), text: readFileSync(p, "utf8") }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export function repoCatalog(): Catalog {
  const read = (p: string) => readFileSync(join(REPO, p), "utf8");
  return buildCatalog(CATALOG_SRC, read(CATALOG_SRC), RULEBOOK_SRC, read(RULEBOOK_SRC), enforcingFiles());
}
