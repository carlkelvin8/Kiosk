#!/usr/bin/env node
// Makes the hairstyle thumbnails with one consistent AI model per gender: same face, pose, shirt and background.
// Run it yourself (it costs money on your OpenAI account):
//   node scripts/generate-style-photos.mjs --test   # the two models plus 4 styles
//   node scripts/generate-style-photos.mjs          # everything that is still missing
// The API key is asked for without echo, kept in memory only and sent only to api.openai.com.
// Results go to generated-styles/ for review; nothing in the apps is changed.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "generated-styles");
const raw = join(out, "raw");
const MODEL = "gpt-image-2.5-sunburst"; // the model the kiosk preview uses
const args = new Set(process.argv.slice(2));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const catalog = readFileSync(join(root, "apps/kiosk/src/catalog.ts"), "utf8");
const styles = [...catalog.matchAll(/mk\("(MEN|WOMEN|UNISEX)", (\[\[.*?\]\])\)/g)].flatMap(([, category, rows]) =>
  JSON.parse(rows).map(([name, length, texture]) => ({ name, category, length, texture, slug: slug(name) })));
if (styles.length < 100) throw new Error(`Only found ${styles.length} styles in catalog.ts`);

const handlers = readFileSync(join(root, "supabase/functions/_shared/handlers.ts"), "utf8");
const block = handlers.slice(handlers.indexOf("const STYLE_DETAILS"), handlers.indexOf("const DEFAULT_GEMINI_MODEL"));
const details = Object.fromEntries([...block.matchAll(/^\s*"([^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));

const FEMALE_UNISEX = new Set(["bowl-cut", "messy-waves"]);
const modelFor = (s) => (s.category === "WOMEN" || FEMALE_UNISEX.has(s.slug) ? "female" : "male");

const SHOT = "Studio salon catalog photo, vertical, head and upper chest. The body and head are turned slightly to one side (a gentle three-quarter view, about 20 degrees) with both eyes visible and looking toward the camera. " +
  "Plain black crew-neck t-shirt, plain light grey seamless background, soft even front lighting that shows the hair texture clearly. Leave clear space above the hair. No hands, no glasses, no hats, no jewelry, no text, no watermark.";
const BASE = {
  female: `A photorealistic portrait of an invented Filipino woman in her mid twenties, natural makeup, neutral friendly expression, dark hair pulled back. ${SHOT}`,
  male: `A photorealistic portrait of an invented Filipino man in his mid twenties, clean shaven, neutral friendly expression, short dark hair. ${SHOT}`,
};
const stylePrompt = (s) =>
  `Keep exactly the same person: same face, skin tone, expression, pose, head angle, framing, black t-shirt, grey background and lighting. Change ONLY the hair to a "${s.name}" hairstyle` +
  `${details[s.name.toLowerCase()] ? `: ${details[s.name.toLowerCase()]}` : ""}. ${s.length} length, ${s.texture} texture, natural dark brown-black color. ` +
  "The haircut must be clearly visible and recognisable. Leave clear space above the hair.";

let jobs = styles.map((s) => ({ ...s, model: modelFor(s) }));
if (args.has("--test")) {
  const pick = new Set(["textured-crop", "low-fade", "layered-bob", "wolf-cut"]);
  jobs = jobs.filter((j) => pick.has(j.slug));
}
const todo = jobs.filter((j) => !existsSync(join(out, `${j.slug}.jpg`)));
const bases = [...new Set(todo.map((j) => j.model))].filter((m) => !existsSync(join(raw, `_model-${m}.jpg`)));

console.log(`${styles.length} styles in the catalog. To make now: ${todo.length} styles and ${bases.length} model photos.`);
if (args.has("--prompts")) {
  // For making the photos by hand in a chat app instead: one prompt per style, with the file name to save it as.
  mkdirSync(out, { recursive: true });
  const section = (m, label) => `## ${label}\n\n**Step 1, the model** (save as \`_model-${m}.jpg\`):\n\n\`\`\`text\n${BASE[m]}\n\`\`\`\n\n` +
    `**Step 2:** attach that model photo to every prompt below.\n\n` +
    jobs.filter((j) => j.model === m).map((j) => `### ${j.slug}.jpg\n\n\`\`\`text\n${stylePrompt(j)}\n\`\`\`\n`).join("\n");
  writeFileSync(join(out, "chatgpt-prompts.md"), `${section("male", "Men")}\n${section("female", "Women")}`);
  console.log(`Prompts written to ${join(out, "chatgpt-prompts.md")}`);
  process.exit(0);
}
if (args.has("--dry-run")) {
  for (const j of todo) console.log(`  ${j.model.padEnd(6)} ${j.slug}`);
  process.exit(0);
}
if (!todo.length) process.exit(0);

async function askKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim();
  let hide = false;
  const quiet = new Writable({ write(chunk, _e, done) { if (!hide) process.stdout.write(chunk); done(); } });
  const rl = createInterface({ input: process.stdin, output: quiet, terminal: true });
  const answer = new Promise((resolve) => rl.question("Paste your OpenAI API key (it will not show), then press Enter: ", resolve));
  hide = true;
  const key = await answer;
  rl.close();
  process.stdout.write("\n");
  return key.trim();
}
const key = await askKey();
if (!key) throw new Error("No key given.");

const used = { input: 0, output: 0 };
async function call(path, init, attempt = 1) {
  const res = await fetch(`https://api.openai.com/v1/images/${path}`, {
    ...init, headers: { ...init.headers, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(180_000),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.data?.[0]?.b64_json) {
    used.input += data.usage?.input_tokens ?? 0;
    used.output += data.usage?.output_tokens ?? 0;
    return Buffer.from(data.data[0].b64_json, "base64");
  }
  const code = data.error?.code ?? "";
  const retry = (res.status === 429 && code !== "insufficient_quota") || res.status >= 500;
  if (retry && attempt < 5) {
    await new Promise((r) => setTimeout(r, attempt * 15_000));
    return call(path, init, attempt + 1);
  }
  const err = new Error(`OpenAI ${res.status} ${code}: ${data.error?.message ?? "no image returned"}`.replace(/sk-[\w-]+/g, "sk-…"));
  err.fatal = res.status === 401 || res.status === 403 || /quota|billing/.test(code);
  throw err;
}
const settings = { model: MODEL, size: "1024x1536", quality: "medium", output_format: "jpeg" };
const generate = (prompt) => call("generations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...settings, prompt }) });
function edit(image, prompt) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...settings, prompt })) form.set(k, v);
  form.set("image", new Blob([image], { type: "image/jpeg" }), "model.jpg");
  return call("edits", { method: "POST", headers: {}, body: form });
}

mkdirSync(raw, { recursive: true });
for (const m of bases) {
  console.log(`Model photo: ${m}`);
  writeFileSync(join(raw, `_model-${m}.jpg`), await generate(BASE[m]));
}

const failed = [];
let n = 0;
for (const j of todo) {
  process.stdout.write(`[${++n}/${todo.length}] ${j.slug} … `);
  try {
    const full = join(raw, `${j.slug}.jpg`);
    writeFileSync(full, await edit(readFileSync(join(raw, `_model-${j.model}.jpg`)), stylePrompt(j)));
    const thumb = join(out, `${j.slug}.jpg`);
    // 2:3 down to the apps' 4:5 thumbnail (macOS "sips"): crop the middle, then shrink to 640x800.
    execFileSync("sips", ["-c", "1280", "1024", full, "--out", thumb], { stdio: "ignore" });
    execFileSync("sips", ["-z", "800", "640", "-s", "formatOptions", "80", thumb], { stdio: "ignore" });
    console.log("done");
  } catch (e) {
    console.log(e.message);
    failed.push(j.slug);
    if (e.fatal) break;
  }
}

const made = readdirSync(out).filter((f) => f.endsWith(".jpg")).sort();
writeFileSync(join(out, "index.html"), `<!doctype html><meta charset="utf-8"><title>Generated styles</title><body style="font:12px sans-serif;display:grid;grid-template-columns:repeat(auto-fill,160px);gap:8px">` +
  made.map((f) => `<figure style="margin:0"><img src="${f}" width="160" height="200"><figcaption>${f.slice(0, -4)}</figcaption></figure>`).join(""));
console.log(`\nTokens used this run: ${used.input} in, ${used.output} out. Check the cost on your OpenAI usage page.`);
if (failed.length) console.log(`Not made: ${failed.join(", ")}. Run the same command again to retry them.`);
console.log(`Review: ${join(out, "index.html")}`);
