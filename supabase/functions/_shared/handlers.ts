import { HEX, HttpError, UUID, bool, corsHeaders, fileBytes, json, readForm, readJson, sniffImage, str } from "./http.ts";
import { RateLimiter, authenticate, newSecret, sha256Hex } from "./security.ts";
import type { Ctx, Heartbeat, SessionInput } from "./types.ts";

const CODE = /^[A-HJKMNP-Z2-9]{8}$/;
const num = (s: string | undefined, d: number) => { const n = Number(s); return Number.isFinite(n) && n > 0 ? n : d; };

const limiters = new WeakMap<Ctx, RateLimiter>();
const limiter = (ctx: Ctx) => { let l = limiters.get(ctx); if (!l) { l = new RateLimiter(ctx.now); limiters.set(ctx, l); } return l; };

/** One router for the whole kiosk API. Paths are relative to /functions/v1/kiosk. */
export async function handleKiosk(req: Request, ctx: Ctx): Promise<Response> {
  const cors = corsHeaders(req, ctx.env);
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const path = "/" + new URL(req.url).pathname.split("/kiosk").slice(1).join("/kiosk").replace(/^\/+|\/+$/g, "");
    const route = `${req.method} ${path}`;
    // The platform proxy appends the real client address last; earlier entries are client-supplied and spoofable.
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown";
    if (path !== "/pair" && path !== "/enroll") limiter(ctx).check(`ip:${ip}`, 600); // one site may share an address across many kiosks
    let res: Response;
    switch (route) {
      case "POST /pair": limiter(ctx).check(`pair:${ip}`, 10); res = await pair(req, ctx); break;
      case "POST /enroll": limiter(ctx).check(`enroll:${ip}`, 3); res = await enroll(ctx); break;
      case "GET /catalog": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await catalog(k.id, ctx); break; }
      case "POST /heartbeat": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await heartbeat(req, k.id, ctx); break; }
      case "POST /sessions": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await session(req, k.id, ctx); break; }
      case "GET /commands": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = json({ commands: await ctx.store.takeCommands(k.id, ctx.now()) }); break; }
      case "POST /share": { const k = await auth(req, ctx, ip); limiter(ctx).check(`share:${k.id}`, 20); res = await share(req, k.id, ctx); break; }
      case "POST /preview": { const k = await auth(req, ctx, ip); limiter(ctx).check(`prev:${k.id}`, 30); res = await preview(req, k.id, ctx); break; }
      default: throw new HttpError(404, "not_found");
    }
    for (const [h, v] of Object.entries(cors)) res.headers.set(h, v);
    return res;
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, "server_error");
    if (!(e instanceof HttpError)) console.error("kiosk api error", (e as Error)?.message); // never log bodies or images
    return json({ error: err.code }, err.status, cors);
  }
}

/** Failed credentials are counted per address so a secret cannot be guessed at full speed. */
async function auth(req: Request, ctx: Ctx, ip: string) {
  try { return await authenticate(req, ctx); }
  catch (e) { if (e instanceof HttpError && e.status === 401) limiter(ctx).check(`fail:${ip}`, 30); throw e; }
}

async function pair(req: Request, ctx: Ctx) {
  const body = await readJson(req);
  const code = str(body.code, 32).toUpperCase().replace(/[\s-]/g, "");
  if (!CODE.test(code)) throw new HttpError(404, "invalid_code");
  const secret = newSecret();
  // Atomic: only one caller can consume a pairing code.
  const k = await ctx.store.pairByCode(code, await sha256Hex(secret));
  if (!k) throw new HttpError(404, "invalid_code");
  return json({ kioskId: k.id, name: k.name, secret });
}

/** Open enrollment: a new device registers itself with no code. Off unless OPEN_ENROLL=true; 3 a minute per address. */
async function enroll(ctx: Ctx) {
  if (!ctx.env.openEnroll) throw new HttpError(403, "enroll_disabled");
  const secret = newSecret();
  const k = await ctx.store.enroll(`Kiosk ${newSecret().replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase()}`, await sha256Hex(secret));
  return json({ kioskId: k.id, name: k.name, secret }, 201);
}

async function catalog(kioskId: string, ctx: Ctx) {
  const [styles, s] = await Promise.all([ctx.store.catalog(kioskId), ctx.store.settings()]);
  return json({
    styles,
    settings: {
      idleTimeoutS: num(s.idle_timeout_s, 60), photoRetentionMin: num(s.photo_retention_min, 15),
      defaultLanguage: s.default_language === "fil" ? "fil" : "en", defaultTheme: s.default_theme === "light" ? "light" : "dark",
    },
  });
}

async function heartbeat(req: Request, kioskId: string, ctx: Ctx) {
  const b = await readJson(req);
  const status = b.status;
  if (status !== "online" && status !== "updating") throw new HttpError(400, "invalid_input");
  const uptime = b.uptime;
  if (typeof uptime !== "number" || !Number.isInteger(uptime) || uptime < 0 || uptime > 3e8) throw new HttpError(400, "invalid_input");
  const hb: Heartbeat = { version: str(b.version, 40), status, uptimeS: uptime, printerOk: bool(b.printerOk, true), paperLow: bool(b.paperLow) };
  const ack = Array.isArray(b.ack) ? b.ack.slice(0, 20) : [];
  if (!ack.every((x) => typeof x === "string" && UUID.test(x))) throw new HttpError(400, "invalid_input");
  const now = ctx.now();
  await ctx.store.heartbeat(kioskId, hb, now);
  await ctx.store.ackCommands(kioskId, ack as string[], now);
  sweep(ctx); // opportunistic cleanup, so expired customer images go even if the scheduler is not set up
  // Commands ride on the heartbeat reply: one request per tick instead of two.
  return json({ ok: true, commands: await ctx.store.takeCommands(kioskId, now) });
}

function isoDate(v: unknown, field: string): string {
  const s = str(v, 40);
  const t = Date.parse(s);
  if (!Number.isFinite(t) || !/^\d{4}-\d\d-\d\dT/.test(s)) throw new HttpError(400, `invalid_${field}`);
  return new Date(t).toISOString();
}

async function session(req: Request, kioskId: string, ctx: Ctx) {
  const b = await readJson(req);
  const startedAt = isoDate(b.startedAt, "startedAt");
  const endedAt = b.endedAt == null ? null : isoDate(b.endedAt, "endedAt");
  const now = ctx.now().getTime();
  if (Date.parse(startedAt) > now + 5 * 60_000) throw new HttpError(400, "invalid_startedAt");
  if (endedAt && (Date.parse(endedAt) < Date.parse(startedAt) || Date.parse(endedAt) - Date.parse(startedAt) > 6 * 3600_000)) throw new HttpError(400, "invalid_endedAt");
  const styleId = b.styleId == null ? null : str(b.styleId, 36);
  if (styleId && !UUID.test(styleId)) throw new HttpError(400, "invalid_styleId");
  const colorHex = b.colorHex == null ? null : str(b.colorHex, 7);
  if (colorHex && !HEX.test(colorHex)) throw new HttpError(400, "invalid_colorHex");
  // Only these fields are accepted. There is nowhere to put an image or personal data.
  const id = b.id == null ? undefined : str(b.id, 36);
  if (id && !UUID.test(id)) throw new HttpError(400, "invalid_id");
  const ev: SessionInput = { ...(id ? { id } : {}), startedAt, endedAt, styleId, colorHex, printed: bool(b.printed), sentToPhone: bool(b.sentToPhone) };
  await ctx.store.addSession(kioskId, ev);
  return json({ ok: true }, 201);
}

async function share(req: Request, kioskId: string, ctx: Ctx) {
  const form = await readForm(req);
  const bytes = await fileBytes(form, "preview");
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(415, "unsupported_type");
  const settings = await ctx.store.settings();
  const minutes = Math.min(num(settings.photo_retention_min, 15), 60);
  const token = newSecret().slice(0, 24);
  const objectKey = `${kioskId}/${token}.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
  const expiresAt = new Date(ctx.now().getTime() + minutes * 60_000);
  await ctx.blobs.put(objectKey, bytes, type);
  try { await ctx.store.addShare({ kioskId, token, objectKey, expiresAt: expiresAt.toISOString() }); }
  catch (e) { await ctx.blobs.remove([objectKey]).catch(() => {}); throw e; } // never leave an untracked customer image behind
  const url = await ctx.blobs.signedUrl(objectKey, minutes * 60);
  return json({ url, expiresAt: expiresAt.toISOString() }, 201);
}

const COLOR_NAMES: Record<string, string> = {
  "#1B1512": "natural black", "#4A2F20": "dark brown", "#8A4B2A": "chestnut brown",
  "#C9B28A": "ash blonde", "#8E2A4D": "burgundy", "#B8BCC8": "silver grey",
};
/** What each catalog style looks like. A name alone ("Two block", "Hime cut") leaves the model to guess. Styles an admin adds are described by name only. */
const STYLE_DETAILS: Record<string, string> = {
  "textured crop": "short sides with a low-to-mid fade, 4-6 cm choppy textured hair on top pushed forward into a short rough fringe",
  "side part": "short tapered sides, longer top combed neatly to one side with a clear defined parting line",
  "taper fade": "very short sides and back that fade gradually from skin at the neckline and sideburns, with short neat hair on top",
  "pompadour": "short sides, long front hair swept up and back into a tall rounded smooth volume above the forehead",
  "buzz cut": "the whole head clipped to a very short even length of about 3-6 mm, with no fringe and no styling",
  "undercut": "sides and back shaved very short with a sharp disconnected line, long top slicked or swept back and to the side",
  "crew cut": "short tapered sides, short top about 1-3 cm that is slightly longer at the front and brushed up a little",
  "french crop": "faded or tapered short sides, short top brushed forward ending in a straight blunt short fringe high on the forehead",
  "quiff": "short sides, medium-long front hair blow-dried upward and slightly back into a loose textured lift, less slick than a pompadour",
  "faux hawk": "short faded sides with the hair along the center of the head pushed up into a ridge toward the middle, without shaving the sides bare",
  "comb over": "faded sides with a hard side part, longer top combed smoothly across from the parting to the other side",
  "two block": "Korean two block: sides and back clipped short underneath, with much longer top layers falling over them down to about eye level",
  "middle part": "medium length hair parted exactly in the center, falling in two curtains down both sides of the face to around the cheekbones",
  "curly fringe": "short faded sides with dense defined curls on top that fall forward over the forehead as a curly fringe",
  "man bun": "long hair pulled back tightly and tied into a small bun at the back of the crown, with the face fully clear",
  "layered bob": "bob ending between the chin and shoulders with soft visible layers and slight inward movement",
  "curtain bangs": "shoulder-length or longer hair with long bangs parted in the middle that sweep outward to both sides of the face at cheekbone level",
  "long layers": "long hair well below the shoulders cut in soft flowing layers",
  "pixie cut": "very short women's cut: cropped close around the ears and nape with slightly longer soft hair and wispy fringe on top",
  "shag": "medium length with many choppy layers, volume at the crown, textured ends and a piecey fringe",
  "wolf cut": "shaggy heavy short layers around the crown and face with longer thinner lengths at the back, tousled with curtain-style fringe",
  "butterfly cut": "long hair with short face-framing layers around the chin that flick outward like wings over longer lengths below the shoulders",
  "long bob": "straight sleek bob ending at the collarbone, longer than a classic bob, with even ends",
  "beach waves": "long hair with loose, undone S-shaped waves from mid-length to the ends",
  "hime cut": "long straight hair with a straight blunt fringe and cheek-length blunt side sections cut sharply, the rest left long",
  "blunt bob": "straight chin-length bob with one-length sharp blunt ends and no layers",
  "wispy bangs": "medium length hair with a thin, see-through airy fringe that shows the forehead between the strands",
  "face-framing layers": "long hair with graduated layers starting around the chin that frame the face, the back kept long",
  "c-curl": "shoulder-length smooth hair whose ends curve inward in a soft C shape toward the neck",
  "curly shag": "medium length natural curls cut in many layers with volume on top and a curly fringe",
  "mullet": "short on top front and sides with the back left clearly long down the neck",
  "curly top": "short faded sides with a full rounded mass of defined curls on top",
  "bowl cut": "rounded even cut shaped like a bowl, a straight full fringe and the same line continuing around above the ears",
  "slick back": "all hair combed straight back from the forehead, flat and smooth with a glossy finish, no parting",
  "messy waves": "medium length tousled wavy hair with natural uneven texture and no neat parting",
  "shaved sides": "both sides shaved very close to the skin with noticeably longer textured hair left on top",
  "mid fade": "sides and back faded from skin starting midway up the head, about level with the temples, with short neat hair left on top",
  "caesar cut": "short even hair of 2-3 cm brushed forward all over with a short straight horizontal fringe",
  "high and tight": "sides and back shaved to the skin very high up the head, leaving only a short clipped patch on the very top",
  "spiky hair": "short sides, top hair styled upward into distinct separated spikes",
  "long flow": "men's hair grown to between the jaw and shoulders, swept back from the face in loose natural waves",
  "dreadlocks": "the whole head in separate rope-like locs hanging to about shoulder length",
  "french bob": "short bob ending at lip to jaw level with a straight fringe just at the eyebrows",
  "box braids": "many long individual three-strand braids with square partings at the scalp, falling past the shoulders",
  "high ponytail": "all hair pulled up smoothly and tied high on the crown into a long ponytail, face fully clear",
  "messy bun": "hair gathered loosely into a relaxed bun on top or high at the back, with a few loose strands around the face",
  "long curls": "long hair well below the shoulders in full defined spiral curls",
  "sleek straight": "very long pin-straight glossy hair with a clean center parting and no layers or fringe",
  "low fade": "sides faded from skin only low around the ears and neckline, fuller sides above, short neat textured top",
  "high fade": "sides faded to skin up high near the temples, clear contrast with a short top",
  "skin fade": "sides and back shaved down to bare skin and blended smoothly upward into a short top",
  "drop fade": "a fade that curves down behind the ears toward the nape, short textured top",
  "burst fade": "a semicircular fade radiating around each ear, hair left longer at the back and on top",
  "temple fade": "only the temples and sideburns faded, the rest kept at an even short length",
  "ivy league": "a longer crew cut, short tapered sides, top long enough to part and comb neatly to one side",
  "flat top": "very short sides, hair on top standing upright and cut perfectly flat and level",
  "butch cut": "the whole head clipped evenly to about 1 cm, slightly longer than a buzz cut",
  "induction cut": "the whole head clipped to about 1 mm, only a dark stubble shadow remaining",
  "shaved head": "completely shaved bald, smooth scalp with no hair on the head",
  "hard part": "short faded sides, top combed to one side with a sharp shaved line as the parting",
  "side swept fringe": "tapered sides, longer front hair swept diagonally across the forehead",
  "textured fringe": "faded sides, choppy textured top brushed forward into a broken fringe over the forehead",
  "messy fringe": "medium tousled hair falling loosely and unevenly over the forehead",
  "brush up": "short sides, front and top brushed straight up and slightly back with matte texture",
  "slick back undercut": "sides shaved very short, long top combed straight back flat and glossy",
  "disconnected undercut": "sides clipped very short with no blend, much longer top falling to one side",
  "modern mullet": "short textured top and sides with noticeably longer hair at the nape",
  "fade mullet": "sides faded to skin, textured top, long hair kept only at the back",
  "mohawk": "sides shaved close, a raised strip of long hair from forehead to nape",
  "burst fade mohawk": "curved fades around the ears leaving a wide strip of curls down the middle to the nape",
  "edgar cut": "high fade on the sides with a blunt straight fringe cut horizontally across the forehead",
  "curtain hair": "medium hair parted in the middle with the front falling in two curtains to the cheekbones",
  "korean comma hair": "soft medium hair with the front section curved inward over the forehead like a comma",
  "korean perm": "soft loose permed waves with a full rounded fringe over the forehead",
  "down perm fringe": "sides pressed flat to the head, soft straight fringe lying forward",
  "wavy fringe": "tapered sides, medium wavy top falling forward onto the forehead",
  "wavy side part": "medium wavy hair with a side parting, swept to one side with volume",
  "curly fade": "faded sides with a dense mop of defined curls on top",
  "curly undercut": "sides shaved short and disconnected, long loose curls on top",
  "afro": "a full rounded halo of tightly coiled hair, even in all directions",
  "short afro": "a short even rounded afro of about 3 cm",
  "afro taper": "rounded afro on top with the temples and neckline tapered short",
  "twists": "many short two-strand twists covering the top, sides shorter",
  "cornrows": "hair braided flat to the scalp in neat parallel rows running front to back",
  "360 waves": "very short brushed hair showing continuous ripple wave patterns all around the head",
  "sponge coils": "small defined coils all over the top with faded sides",
  "short dreads": "short locs a few centimetres long sticking out on top, shorter sides",
  "top knot": "sides shaved short, long top tied into a small knot on the crown",
  "man ponytail": "long hair pulled back smoothly and tied at the nape",
  "half-up bun": "long hair worn down with only the top half tied into a small bun at the back",
  "long straight": "straight hair past the shoulders, parted in the middle",
  "long wavy": "loose waves past the shoulders with natural volume",
  "shoulder length": "hair cut evenly to just touch the shoulders, tucked back from the face",
  "surfer hair": "tousled sun-kissed chin to shoulder length waves with a loose middle part",
  "gentleman's cut": "classic scissor cut with tapered sides and a neat combed side parting, no skin fade",
  "executive contour": "short tapered sides with a side part and the front swept up and over in a smooth contour",
  "short bob": "a straight bob ending around the middle of the ears to the jaw, tidy rounded shape",
  "a-line bob": "a bob shorter at the back, gradually longer toward the front",
  "inverted bob": "stacked short layers at the back of the head with longer front pieces to the chin",
  "asymmetrical bob": "a bob noticeably longer on one side than the other",
  "wavy bob": "chin to jaw length bob with soft tousled waves",
  "curly bob": "chin length rounded bob of defined curls",
  "bob with bangs": "a straight jaw length bob with a full fringe to the eyebrows",
  "italian bob": "a voluminous blunt bob just below the jaw, bouncy ends, often side-flipped",
  "wavy lob": "long bob to the collarbone with loose waves",
  "bixie cut": "between a pixie and a bob, short choppy layers around the ears with longer wispy pieces",
  "long pixie": "pixie cut with a longer side-swept top and fringe, short nape",
  "curly pixie": "short cropped sides and back with soft curls on top",
  "undercut pixie": "one or both sides shaved short with a long swept pixie top",
  "cropped buzz": "very short even clipped hair all over",
  "straight bangs": "long hair with a full blunt fringe straight across at the eyebrows",
  "side bangs": "long hair with a long fringe swept to one side across the forehead",
  "birkin bangs": "long eyelash-grazing wispy fringe with long soft hair",
  "micro bangs": "a very short blunt fringe high above the eyebrows",
  "see-through bangs": "a thin airy fringe that shows the forehead through it, soft medium hair",
  "v-cut layers": "long hair with layers meeting in a V point at the back, worn over the shoulders",
  "u-cut": "long hair with the ends cut in a soft rounded U shape",
  "one-length cut": "all hair cut to one blunt length at the shoulders with no layers",
  "feathered layers": "soft layers flicked back away from the face like feathers",
  "octopus cut": "rounded voluminous short top layers with thin long strands at the bottom",
  "jellyfish cut": "a blunt short bob-length top layer over very long thin hair underneath",
  "s-wave perm": "long hair with soft even S-shaped permed waves",
  "body wave": "long hair with large loose bouncy waves",
  "crimped hair": "hair with tight uniform zigzag crimps from roots to ends",
  "hollywood waves": "glossy deep sculpted waves swept to one side, vintage glamour",
  "spiral curls": "long springy corkscrew curls",
  "perm curls": "dense small permed curls to the shoulders with lots of volume",
  "natural afro": "a full rounded natural afro",
  "knotless braids": "long thin individual braids starting flat at the root without knots",
  "cornrow braids": "hair braided flat to the scalp in rows continuing into hanging braids",
  "french braid": "one braid woven from the crown down the back, gathering hair along the way",
  "dutch braids": "two raised inside-out braids close to the head, one on each side",
  "fishtail braid": "a braid with a fine herringbone fishtail pattern",
  "side braid": "a loose braid brought over one shoulder",
  "crown braid": "braids wrapped around the head like a crown",
  "low ponytail": "sleek hair tied in a ponytail at the nape",
  "side ponytail": "hair gathered into a ponytail to one side",
  "pigtails": "hair divided into two tails, one on each side of the head",
  "space buns": "two small buns high on either side of the top of the head",
  "ballerina bun": "hair pulled tight and smooth into a neat round bun high on the crown",
  "low chignon": "an elegant soft knot at the nape of the neck",
  "half-up half-down": "the top section tied back while the rest falls loose",
  "faux locs": "long rope-like locs created with extensions",
  "waterfall braid": "a braid across the back of the head letting strands cascade through it over loose hair",
  "shaggy wolf cut": "choppy shaggy layers with volume on top, a loose textured fringe, and longer wispy layers at the nape and around the ears, with no fade",
  "low taper flow": "medium-length hair swept back and to the side with natural movement, partly covering the tops of the ears, with a soft low taper only at the sideburns and neckline",
  "bouncy blowout": "long glossy hair past the shoulders with volume at the roots, big smooth bouncy ends and face-framing pieces swept away from the face",
  "rounded bob": "a chin-length bob with a soft rounded silhouette, full volume, and ends curving inward toward the jaw",
  "feathered cut": "a 1970s feathered cut: hair flicked back and away from the face in soft winged layers on both sides",
  "disconnected cut": "a bold disconnected cut: sharply longer top section sitting above very short sides and nape, with a visible contrast between the two lengths",
  "punk hawk": "a mohawk with the centre strip of hair styled up into tall pointed spikes, and the sides shaved close",
  "mushroom cut": "a rounded mushroom-shaped cut: full short hair with a straight rounded fringe and the sides curving under at ear level",
  "mop top": "a thick, full, rounded mop of hair with a heavy fringe falling over the forehead and the sides covering the tops of the ears",
  "bed head": "messy, tousled, just-woke-up hair with random uneven pieces sticking out in different directions",
  "wet look slick": "hair slicked straight back with shiny wet-look gel, every strand combed back and glossy",
  "finger waves": "sleek, glossy 1920s sculpted S-shaped waves molded flat against the head, close to the scalp",
  "low bun": "all the hair pulled back smoothly into a neat low bun at the nape of the neck, clean hairline",
  "choppy layers": "uneven, razor-cut choppy layers with visible separated pieces and textured ends around the face and shoulders",
  "fluffy layers": "airy, voluminous soft layers that look fluffy and light, hair curving around the face at chin length",
  "rocker cut": "an edgy rock-star cut: shaggy messy layers, long face-framing pieces and a choppy ragged fringe",
  "shullet": "a shaggy mullet hybrid: lots of choppy layers on top, short at the front, longer at the back and sides",
  "pageboy": "a smooth jaw-length cut with the ends turned slightly under all the way round and a straight fringe across the forehead",
  "pixie mullet": "a short pixie-length top with spiky textured layers and a slightly longer tail at the nape",
  "soft bob": "a soft rounded chin-length bob with gentle waves and no hard edges, side-parted",
  "chin length bob": "a straight bob cut exactly at chin level, one even length all around, centre-parted",
  "edgy fringe": "short hair with a long, sharp, diagonal fringe swept across one side of the forehead covering one eyebrow",
  "long fringe": "hair with a long fringe that falls to the eyes and parts at the centre, framing both sides of the face",
  "tousled crop": "a short cropped cut with the top tousled and texturised into loose messy pieces",
  "cloud curls": "soft, airy, round and fluffy curls forming a big cloud-like volume of curls all around the head",
  "teddy curls": "short, dense, springy teddy-bear curls forming a compact round shape close to the head",
  "twist out": "defined stretched twist-out curls, spiral-like, springy and full from root to ends",
  "bantu knots": "many small coiled knots sitting in rows across the whole head, with neat parting lines between them",
  "flat twists": "neat two-strand twists lying flat against the scalp in clean rows, ending in loose twisted ends",
  "fade with curls": "faded short sides with a bouncy, defined curly top of tight curls",
  "dutch bun": "a raised bun tied at the top of the head, with the hair braided into a Dutch braid running up the back of the head into the bun",
  "samurai bun": "hair tied high into a topknot bun, with the sides and underlayer pulled back tight",
  "center part long": "very long, sleek straight hair parted perfectly in the middle and falling flat past the shoulders on both sides",
  "warrior cut": "very short faded sides with a short textured fringe cut in a straight blunt line high on the forehead and a hard line-up",
  "blowout taper": "voluminous hair on top blown upward and back with lots of height, with a short taper at the sideburns and neckline",
  "mod cut": "a 1960s mod style: full smooth hair with a heavy straight fringe down to the eyebrows and sides partly covering the ears",
  "line design fade": "a high skin fade with two clearly visible shaved lines drawn into the side of the head, with a short textured top",
  "korean leaf cut": "medium-length hair with a centre-side parting, the front sweeping outward and back like two leaves over the temples",
  "wavy mullet": "short wavy sides, textured wavy top and noticeably longer waves down the back of the neck that show beside the neck",
  "braided top fade": "thick braids on top running from the front to the back, with clean skin-faded sides",
  "v-shape fade": "a high fade whose front hairline and temples are shaped into a sharp V design, with a textured top brushed up",
  "curly perm taper": "tight springy spiral perm curls, full and piled high on top with curly pieces falling onto the forehead, and a clean low taper fade around the ears and at the neckline",
  "morgan spike": "short tapered sides, a short choppy textured top, and the front fringe lifted up and forward into sharp separated spiky points above the forehead",
  "piecey texture cut": "a full Korean-style textured cut with lots of volume, the hair twisted into defined separated piecey clumps with a light wave, a messy textured fringe reaching the eyebrows, and the sides covering the tops of the ears",
  "leslie cut": "a fluffy layered retro Hong Kong cut with thick tousled wavy layers, big volume on the crown, a long messy fringe falling over the eyebrows, and hair covering the ears and reaching the nape",
  "hush cut": "a soft Korean cut with airy wispy layers, light see-through bangs and feathery ends just past the shoulders",
  "mermaid waves": "extremely long flowing deep waves reaching far past the chest with a centre part",
  "bubble ponytail": "a long high ponytail tied with several elastics into a row of round bubble sections, brought forward over one shoulder",
  "claw clip updo": "hair twisted up at the back and held with a large claw clip, the ends fanning above the head, with loose face-framing strands",
  "wolf bob": "a chin-length bob with choppy shaggy wolf-cut layers, volume at the crown and a soft fringe",
  "braided ponytail": "a high ponytail braided into one very long thick braid brought over one shoulder",
  "half-up space buns": "two small round buns high on the head with the rest of the very long hair worn loose",
  "butterfly bob": "a shoulder-grazing bob with short bouncy face-framing layers that flick outward like butterfly wings",
};
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-image";

/** Kiosk-sent shade description ("rich red-copper, level 6 (salon dye 6-45)"): plain words only, so it cannot steer the prompt. */
export function cleanColorName(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").replace(/[^A-Za-z0-9 .,()'&/+-]/g, "").replace(/ +/g, " ").trim().slice(0, 120);
  return t || undefined;
}

export function hairPrompt(styleName: string, colorHex: string, colorName?: string): string {
  const color = colorName ? `${colorName} (swatch ${colorHex})` : COLOR_NAMES[colorHex.toUpperCase()] ?? `the color ${colorHex}`;
  const detail = STYLE_DETAILS[styleName.trim().toLowerCase()];
  return [
    `Edit this photo of a person. Change ONLY their hairstyle to a "${styleName}" and their hair color to ${color}.`,
    detail ? `Hairstyle to produce: ${detail}.` : "",
    "Follow the hairstyle exactly, even when it is very different from their current hair: cut, lengthen, restyle or reshape the hair as needed. Do not just recolor the existing hairstyle, and do not swap in a similar style.",
    `Hair color: dye all of the hair on the head, evenly from roots to ends, so that it clearly reads as ${color}. Match the hue and depth of ${colorHex} under the photo's lighting, keeping natural strands and highlights. None of the original hair color should remain. Do not recolor the eyebrows, facial hair, skin or clothing.`,
    "Keep the face, facial features, face shape, skin tone, expression, head pose, clothing, background and lighting exactly the same. Do not beautify, slim, age or change the gender of the person.",
    "The result must look like a natural, realistic photograph of the same person. Do not add text, watermarks or accessories.",
  ].filter(Boolean).join(" ");
}

function toBase64(bytes: Uint8Array): string {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(b64: string): Uint8Array { const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

/**
 * Turns a provider's error reply into our error, and logs the provider's error code (never the key or the photo)
 * so "no credits" and "bad key" can be told apart from a real rate limit in the function logs.
 */
async function providerError(name: string, upstream: Response): Promise<HttpError> {
  let code = "", detail = "";
  try {
    const e = (await upstream.json())?.error;
    code = String(e?.code ?? e?.status ?? e?.type ?? "").slice(0, 60);
    // A 400's message names the bad parameter; other messages can echo part of the key, so they are not logged.
    if (upstream.status === 400) detail = String(e?.param ?? "").slice(0, 40) + " " + String(e?.message ?? "").slice(0, 200);
  } catch { /* not JSON */ }
  console.error("preview provider error", name, upstream.status, code, detail);
  if (upstream.status === 401 || upstream.status === 403 || /invalid_api_key|PERMISSION_DENIED|UNAUTHENTICATED/.test(code)) return new HttpError(502, "provider_auth");
  if (/insufficient_quota|billing|credit_balance/.test(code)) return new HttpError(402, "provider_no_credit");
  if (upstream.status === 429) return new HttpError(503, "provider_busy");
  if (upstream.status === 400 && /moderation|safety|content_policy/.test(code)) return new HttpError(502, "no_image"); // the safety system refused the photo
  return new HttpError(502, "provider_failed");
}

/** Calls Gemini's image-editing model. The key stays server-side; nothing is stored or logged. */
async function gemini(ctx: Ctx, bytes: Uint8Array, mime: string, styleName: string, colorHex: string, colorName?: string): Promise<Response> {
  const model = ctx.env.previewModel || DEFAULT_GEMINI_MODEL;
  let upstream: Response;
  try {
    upstream = await ctx.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(45_000),
      headers: { "content-type": "application/json", "x-goog-api-key": ctx.env.previewKey! },
      body: JSON.stringify({
        contents: [{ parts: [{ text: hairPrompt(styleName, colorHex, colorName) }, { inline_data: { mime_type: mime, data: toBase64(bytes) } }] }],
        generationConfig: { responseModalities: ["IMAGE"] },
      }),
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  if (!upstream.ok) throw await providerError("gemini", upstream);
  let data: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } }> } }> };
  try { data = await upstream.json(); } catch { throw new HttpError(502, "provider_failed"); }
  for (const p of data.candidates?.[0]?.content?.parts ?? []) {
    const d = p.inlineData?.data ?? p.inline_data?.data;
    const t = p.inlineData?.mimeType ?? p.inline_data?.mime_type ?? "image/png";
    if (d && t.startsWith("image/")) return new Response(fromBase64(d) as unknown as BodyInit, { status: 200, headers: { "content-type": t, "cache-control": "no-store" } });
  }
  throw new HttpError(502, "no_image"); // blocked by safety filters, or no face found
}

const DEFAULT_OPENAI_MODEL = "gpt-image-2.5-sunburst"; // gpt-image-1 was shut down on 23 Oct 2026

/** OpenAI image edit. The key stays server-side; nothing is stored or logged. A PREVIEW_MODEL meant for Gemini is ignored here. */
async function openai(ctx: Ctx, bytes: Uint8Array, mime: string, styleName: string, colorHex: string, colorName?: string): Promise<Response> {
  const m = ctx.env.previewModel;
  const model = m && /^gpt-image/.test(m) ? m : DEFAULT_OPENAI_MODEL;
  const out = new FormData();
  out.set("model", model);
  out.set("prompt", hairPrompt(styleName, colorHex, colorName));
  out.set("image", new Blob([bytes as unknown as BlobPart], { type: mime }), `photo.${mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg"}`);
  out.set("size", "1024x1024"); out.set("quality", "low");
  // Only gpt-image-1/1.5 accept high input fidelity; newer models keep the face on their own and reject the parameter.
  if (/^gpt-image-1(\.5)?(-\d|$)/.test(model)) out.set("input_fidelity", "high");
  let upstream: Response;
  try {
    upstream = await ctx.fetch("https://api.openai.com/v1/images/edits", {
      method: "POST", body: out, signal: AbortSignal.timeout(90_000), headers: { Authorization: `Bearer ${ctx.env.previewKey!}` },
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  if (!upstream.ok) throw await providerError("openai", upstream);
  let data: { data?: Array<{ b64_json?: string }> };
  try { data = await upstream.json(); } catch { throw new HttpError(502, "provider_failed"); }
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new HttpError(502, "no_image");
  return new Response(fromBase64(b64) as unknown as BodyInit, { status: 200, headers: { "content-type": "image/png", "cache-control": "no-store" } });
}

/** Preview proxy: Gemini by default when only a key is set, or any compatible HTTP service. Stores nothing. */
async function preview(req: Request, kioskId: string, ctx: Ctx) {
  const provider = ctx.env.previewProvider ?? (ctx.env.previewUrl ? "http" : ctx.env.previewKey ? "gemini" : undefined);
  if (!provider || (provider === "http" && !ctx.env.previewUrl) || ((provider === "gemini" || provider === "openai") && !ctx.env.previewKey)) throw new HttpError(501, "preview_not_configured");
  const form = await readForm(req);
  const bytes = await fileBytes(form, "photo");
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(415, "unsupported_type");
  const styleId = str(form.get("styleId"), 36);
  if (!UUID.test(styleId)) throw new HttpError(400, "invalid_styleId");
  const colorHex = str(form.get("colorHex"), 7);
  if (!HEX.test(colorHex)) throw new HttpError(400, "invalid_colorHex");
  const colorName = cleanColorName(form.get("colorName"));
  const styleName = await ctx.store.styleName(styleId);
  if (!styleName) throw new HttpError(404, "unknown_style");
  // Hard daily ceiling per kiosk: the in-memory limiter above is per instance, this one is shared and bounds the bill.
  const outcome = (code: string) => ctx.store.recordPreview(kioskId, code).catch((e) => console.error("outcome not recorded", (e as Error).message));
  // Monthly allowance per branch and daily cap per kiosk, checked and counted in one step: once the month is used up,
  // nothing more is paid for until the developer approves a reload.
  let use: "ok" | "monthly_limit" | "daily_limit";
  try { use = await ctx.store.usePreview(kioskId, num((await ctx.store.settings()).preview_daily_cap, 300)); }
  catch (e) { await outcome("server_error"); throw e; }
  if (use === "monthly_limit") { await outcome("monthly_limit"); throw new HttpError(402, "monthly_limit"); }
  if (use !== "ok") { await outcome("daily_limit"); throw new HttpError(429, "daily_limit"); }
  try {
    const res = await generate(ctx, provider, { bytes, type, styleName, styleId, colorHex, colorName });
    await outcome("ok");
    return res;
  } catch (e) {
    // No image was made, so the branch gets that image back (the daily cap still counts the attempt).
    await ctx.store.refundPreview(kioskId).catch((err) => console.error("refund failed", (err as Error).message));
    await outcome(e instanceof HttpError && /^[a-z_]{1,40}$/.test(e.message) ? e.message : "server_error");
    throw e;
  }
}

async function generate(ctx: Ctx, provider: "gemini" | "openai" | "http", p: { bytes: Uint8Array; type: string; styleName: string; styleId: string; colorHex: string; colorName?: string }): Promise<Response> {
  const { bytes, type, styleName, styleId, colorHex, colorName } = p;
  if (provider === "gemini") return gemini(ctx, bytes, type, styleName, colorHex, colorName);
  if (provider === "openai") return openai(ctx, bytes, type, styleName, colorHex, colorName);

  const out = new FormData();
  out.set("photo", new Blob([bytes as unknown as BlobPart], { type }), "photo");
  out.set("style", styleName); out.set("styleId", styleId); out.set("colorHex", colorHex); if (colorName) out.set("colorName", colorName);
  let upstream: Response;
  try {
    upstream = await ctx.fetch(ctx.env.previewUrl!, {
      method: "POST", body: out, signal: AbortSignal.timeout(25_000),
      headers: ctx.env.previewKey ? { Authorization: `Bearer ${ctx.env.previewKey}` } : {},
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  const ct = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !ct.startsWith("image/")) throw new HttpError(502, "provider_failed");
  return new Response(await upstream.arrayBuffer(), { status: 200, headers: { "content-type": ct, "cache-control": "no-store" } });
}

const sweepAt = new WeakMap<Ctx, number>();
/** Deletes expired phone-link files and rows, then old heartbeats. Files first: if storage fails the rows survive and the next run retries. */
async function runCleanup(ctx: Ctx): Promise<number> {
  const keys = await ctx.store.expiredShareKeys();
  if (keys.length) { await ctx.blobs.remove(keys); await ctx.store.forgetShares(keys); }
  await ctx.store.purgeOldHeartbeats();
  return keys.length;
}
/** Best effort, at most once a minute per instance. Never throws and never delays the caller. */
function sweep(ctx: Ctx) {
  const t = ctx.now().getTime();
  if (t - (sweepAt.get(ctx) ?? 0) < 60_000) return;
  sweepAt.set(ctx, t);
  runCleanup(ctx).catch((e) => console.error("sweep error", (e as Error).message));
}

/** Called every minute (pg_cron or a scheduler) with the service-role key. Deletes expired rows and their files. */
export async function handleCleanup(req: Request, ctx: Ctx): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const key = ctx.env.serviceRoleKey;
  if (!key || req.method !== "POST" || !(await timingSafe(auth, `Bearer ${key}`))) return json({ error: "unauthorized" }, 401);
  try {
    return json({ removed: await runCleanup(ctx) });
  } catch (e) {
    console.error("cleanup error", (e as Error).message);
    return json({ error: "server_error" }, 500);
  }
}
async function timingSafe(a: string, b: string) { return (await sha256Hex(a)) === (await sha256Hex(b)); }
