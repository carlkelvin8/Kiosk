// Bundles one Edge Function into a single file for pasting into the Supabase dashboard.
// Usage: pnpm --filter @hairapp/supabase build:function kiosk   ->  supabase/dist/kiosk/index.ts
// The CLI route (`supabase functions deploy kiosk`) does not need this.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const name = process.argv[2] ?? "kiosk";
const root = fileURLToPath(new URL("..", import.meta.url));
const outfile = `${root}dist/${name}/index.ts`;

await build({
  entryPoints: [`${root}functions/${name}/index.ts`],
  outfile, absWorkingDir: root, bundle: true, format: "esm", target: "es2022", charset: "utf8", legalComments: "none",
  banner: { js: "// GENERATED from the repository (supabase/scripts/build-function.mjs). Do not edit here: change the source and rebuild." },
  // Deno loads this from npm at run time, the same mapping as functions/deno.json.
  plugins: [{ name: "deno-npm", setup(b) { b.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({ path: "npm:@supabase/supabase-js@2", external: true })); } }],
});

const code = readFileSync(outfile);
console.log(`${outfile}\n${code.length} bytes, sha256 ${createHash("sha256").update(code).digest("hex")}`);
