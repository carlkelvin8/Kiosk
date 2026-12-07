import type { Dict } from "./en";
// First-pass Filipino copy; have a native speaker review before launch.
export const fil: Dict = {
  posterAlt: "Ricky Reyes",
  brand: "Hairapp AI",
  step: (n, name) => `Hakbang ${n} ng 4 · ${name}`,
  stepNames: { privacy: "Privacy", scan: "I-scan", styles: "Istilo", result: "Resulta" },
  welcome: { l1: "Subukan muna", l2: "bago gupitin.", sub: "I-scan ang mukha mo at tingnan ang mga bagong istilo at kulay sa ilang segundo.", cta: "Pindutin para magsimula" },
  privacy: {
    h1: "Mukha mo.", h2: "Data mo.",
    camera: ["Camera para sa preview lang", "Ligtas na ipapadala ang litrato mo sa AI service para gawin ang preview. Hindi ito sine-save."],
    delete: ["Buburahin sa loob ng 60 segundo", "Buburahin ang litrato mo kapag tapos ka na o walang galaw."],
    keep: ["Ikaw ang pipili ng itatabi", "Walang sine-save maliban kung pindutin mo ang Save."],
    agree: "Sumasang-ayon ako, magpatuloy", decline: "Hindi, bumalik",
  },
  scan: {
    h1: "Humarap sa", h2: "camera.", hint: "Ayusin ang buhok palayo sa mukha. Tanggalin ang cap at salamin para sa pinakamahusay na resulta.",
    face: "May mukha", light: "Maliwanag", still: "Huwag gumalaw", capture: "Pindutin para kumuha", back: "Bumalik",
    denied: "Hindi namin makita ang camera. Magtanong sa staff.", starting: "Binubuksan ang camera…", captureLabel: "Kumuha ng litrato", again: "Subukan ulit",
    coach: { light: "Humanap ng mas maliwanag na lugar", face: "Ilagay ang mukha sa loob ng oval", still: "Huwag gumalaw…", ready: "Perpekto. Pindutin para kumuha", count: "Humanda…" },
    flash: "Nakuhanan na",
    err: {
      NotAllowedError: "Naka-block ang camera. Staff: payagan ang camera para sa site na ito sa browser settings.",
      NotFoundError: "Walang nakitang camera. Staff: tingnan kung nakasaksak ang camera.",
      NotReadableError: "Busy o hindi sumasagot ang camera. Staff: isara ang ibang camera app o isaksak ulit ang camera.",
      OverconstrainedError: "Hindi kaya ng camera ang hinihinging mode. Staff: pumili ng ibang camera.",
      NoCameraApi: "Hindi magamit ng browser na ito ang camera. Staff: gumamit ng updated na Google Chrome.",
      Timeout: "Hindi sumasagot ang camera. Staff: payagan ang camera sa site na ito (lock icon), isara ang ibang camera app, o isaksak ulit.",
      noFrames: "Naka-on ang camera pero walang larawan. Staff: pumili ng ibang camera sa ibaba o isaksak ulit.",
      paused: "Huminto saglit ang camera. Hinihintay na bumalik…",
    },
    pickCamera: "Camera",
  },
  styles: {
    h1: "Piliin ang", h2: "istilo mo.", any: "Lahat", lengthLabel: "Haba ng buhok", textureLabel: "Tekstura ng buhok", short: "Maikli", medium: "Katamtaman", long: "Mahaba", straight: "Tuwid", wavy: "Alon", curly: "Kulot", coily: "Kinky", noMatch: "Walang tugma. Subukan ang \"Lahat\".",
    retake: "Ulitin", color: "Kulay ng buhok", see: (n) => `Tingnan ang ${n}`, loading: "Naglo-load ng mga istilo…", empty: "Walang available na istilo.",
  },
  result: {
    h1: "Ang", h2: "gwapo mo.", before: "Bago", after: "Pagkatapos", print: "I-print", phone: "Sa phone", save: "I-save",
    startOver: "Magsimula ulit", changeStyle: "Subukan ang ibang istilo", drag: "I-drag para ihambing", saved: "Na-save sa device na ito", deleted: "Buburahin ang litrato mo kapag isinara ang screen na ito.", deleteNow: "Burahin na ang litrato ko",
    generating: "Inilalapat ang bagong istilo…", failed: "Hindi namin nagawa ang preview mo.", retry: "Subukan ulit",
    unavailable: "Hindi available ang preview, magtanong sa staff.", compare: "Ihambing ang bago at pagkatapos",
    scanQr: "I-scan gamit ang phone mo", linkExpires: "Mag-e-expire ang link sa loob ng 15 minuto.", close: "Isara", shareFailed: "Hindi nagawa ang link para sa phone. Subukan ulit o i-print na lang.", sharing: "Gumagawa ng link…",
  },
  idle: { title: "Nandiyan ka pa ba?", body: (s) => `Buburahin ang litrato mo sa loob ng ${s} segundo.`, stay: "Nandito pa ako" },
  colors: {},
  colorGroups: { trendy: "Uso", fashion: "Fashion", coverage: "Pantakip sa puti", lifestyle: "Lifestyle", natural: "Natural", linen: "Linen", cool: "Cool", coolBrown: "Cool brown", brownRed: "Brown-red", purple: "Purple", base: "Base at balance", tool: "Ultra at toner" },
  theme: { toLight: "Lumipat sa light mode", toDark: "Lumipat sa dark mode" },
};
