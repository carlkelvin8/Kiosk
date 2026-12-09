import type { Dict } from "./en";
// First-pass Filipino copy; have a native speaker review before launch.
export const fil: Dict = {
  posterAlt: "Ricky Reyes",
  offline: "Walang internet. Gagana ulit ang preview kapag naka-online na ang kiosk.",
  brand: "Ricky Reyes Hair App",
  step: (n, name) => `Hakbang ${n} ng 4 · ${name}`,
  audience: { h1: "Para", h2: "kanino?", all: "Ipakita lahat ng istilo" },
  stepNames: { privacy: "Privacy", audience: "Para kanino", scan: "I-scan", styles: "Istilo", result: "Resulta" },
  welcome: { l1: "Subukan muna", l2: "bago gupitin.", sub: "I-scan ang mukha mo at tingnan ang mga bagong istilo at kulay sa ilang segundo.", cta: "Pindutin para magsimula" },
  privacy: {
    h1: "Mukha mo.", h2: "Data mo.",
    camera: ["Camera para sa preview lang", "Ligtas na ipapadala ang litrato mo sa AI service para gawin ang preview. Hindi ito sine-save ng kiosk."],
    delete: ["Buburahin sa loob ng 60 segundo", "Buburahin ang litrato mo kapag tapos ka na o walang galaw."],
    keep: ["Ikaw ang pipili ng itatabi", "Walang sine-save maliban kung pindutin mo ang Save."],
    agree: "Sumasang-ayon ako, magpatuloy", decline: "Hindi, bumalik",
    notice: {
      open: "Basahin ang buong privacy notice", close: "Isara", title: "Privacy notice",
      consentLine: "Sa pagpindot ng \"Sumasang-ayon ako\", pumapayag ka sa pagproseso na nakasaad sa privacy notice.",
      sections: (p) => {
        const who = p.controller || "ang salon na nagpapatakbo ng kiosk na ito";
        const dpo = [p.dpoName, p.dpoEmail, p.dpoPhone].filter(Boolean).join(" · ");
        return [
          ["Sino kami", `Ipinapaliwanag dito kung paano pinoproseso ng ${who} (ang personal information controller) ang iyong personal na datos sa kiosk na ito, ayon sa Data Privacy Act of 2012 (Republic Act No. 10173).`],
          ["Ano ang kinukuha namin", "Isang litrato ng mukha mo mula sa camera ng kiosk, at ang istilo at kulay ng buhok na pipiliin mo. Hindi namin hinihingi ang pangalan, numero o email mo."],
          ["Bakit namin ito ginagamit", "Para lang ipakita sa iyo kung paano babagay ang istilo at kulay, at kung gusto mo, para i-print ito o ipadala sa phone mo. Hindi ito ginagamit sa marketing, pagkilala sa iyo, o profiling."],
          ["Batayan sa batas", "Ang pahintulot mo, na ibinibigay mo kapag pinindot mo ang \"Sumasang-ayon ako, magpatuloy\". Puwede kang tumanggi at kausapin pa rin ang aming staff tungkol sa buhok mo."],
          ["Sino pa ang tumatanggap nito", `Para magawa ang preview, ipinapadala ang litrato mo sa isang encrypted na koneksyon sa AI service na ${p.aiProvider}. Ibig sabihin, napoproseso ang litrato mo sa labas ng Pilipinas. Ayon sa business terms ng provider, hindi nito ginagamit ang litrato mo para i-train ang AI nito, at puwede itong itago nang hanggang 30 araw para lang bantayan ang maling paggamit.`],
          ["Gaano katagal namin itatago", `Itinatabi lang ng kiosk ang litrato at preview mo habang ginagamit mo ito. Binubura ang mga ito kapag tapos ka na, pinindot mo ang "Magsimula ulit" o "Burahin na ang litrato ko", o pagkalipas ng mga isang minutong walang galaw. Kung pipiliin mo ang "Ipadala sa phone", itatago online ang preview nang ${p.shareMinutes} minuto para gumana ang link, at pagkatapos ay buburahin. Bilang lang na walang pangalan ang itinatago namin (anong istilo at kulay ang pinili, at kung na-print), walang litrato at walang makakapagpakilala sa iyo.`],
          ["Paano namin ito pinoprotektahan", "Dumadaan lang ang litrato sa mga encrypted na koneksyon, hindi kailanman sine-save sa kiosk, at random at nag-e-expire ang mga link sa phone."],
          ["Mga karapatan mo", "May karapatan kang malaman, tumutol, makita ang datos mo, ipatama, ipabura o ipa-block ito, data portability, at humingi ng danyos. Puwede mong bawiin ang pahintulot mo anumang oras sa pagpindot ng \"Burahin na ang litrato ko\" o sa pag-alis lang. Kung wala ka pang 18, magpaalam muna sa magulang o guardian bago gamitin ang kiosk."],
          ["Makipag-ugnayan", `Data Protection Officer: ${dpo}. Puwede ka ring magreklamo sa National Privacy Commission (privacy.gov.ph).`],
        ];
      },
    },
  },
  scan: {
    h1: "Humarap sa", h2: "camera.", hint: "Ayusin ang buhok palayo sa mukha. Tanggalin ang cap at salamin para sa pinakamahusay na resulta.",
    face: "May mukha", light: "Maliwanag", still: "Huwag gumalaw", capture: "Pindutin para kumuha", back: "Bumalik",
    denied: "Hindi namin makita ang camera. Magtanong sa staff.", starting: "Binubuksan ang camera…", captureLabel: "Kumuha ng litrato", again: "Subukan ulit",
    coach: { light: "Humanap ng mas maliwanag na lugar", face: "Ilagay ang mukha sa loob ng oval", still: "Huwag gumalaw…", ready: "Perpekto. Pindutin para kumuha", count: "Humanda…", look: "Tumingin sa camera…", smile: "Ngiti!" },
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
    filters: "Filter", count: (n: number) => `${n} istilo`, swipe: "Mag-swipe pataas para sa iba pa",
    h1: "Piliin ang", h2: "istilo mo.", audienceLabel: "Istilo para sa", everyone: "Lahat", men: "Lalaki", women: "Babae", any: "Lahat", lengthLabel: "Haba ng buhok", textureLabel: "Tekstura ng buhok", short: "Maikli", medium: "Katamtaman", long: "Mahaba", straight: "Tuwid", wavy: "Alon", curly: "Kulot", coily: "Kinky", noMatch: "Walang tugma. Subukan ang \"Lahat\".",
    retake: "Ulitin", color: "Kulay ng buhok", see: (n) => `Tingnan ang ${n}`, loading: "Naglo-load ng mga istilo…", empty: "Walang available na istilo.",
  },
  print: { style: "Istilo", color: "Kulay ng buhok", show: "Ipakita ito sa stylist mo.", note: "AI preview lang. Maaaring mag-iba ang aktwal na resulta." },
  photo: { save: "I-save ang litrato", hold: "O pindutin nang matagal ang litrato para i-save.", until: (time) => `Makukuha hanggang ${time}. I-save na.`, gone: "Wala na ang litratong ito. Sandaling oras lang gumagana ang link." },
  result: {
    h1: "Ang", h2: "gwapo mo.", before: "Bago", after: "Pagkatapos", print: "I-print", phone: "Sa phone", save: "I-save",
    startOver: "Magsimula ulit", changeStyle: "Subukan ang ibang istilo", drag: "I-drag para ihambing", saved: "Na-save sa device na ito", deleted: "Buburahin ang litrato mo kapag isinara ang screen na ito.", deleteNow: "Burahin na ang litrato ko",
    confirmTitle: "Burahin ang litrato mo?", confirmBody: "Mabubura ang litrato at preview mo at hindi na maibabalik.", keep: "Huwag burahin", confirmDelete: "Oo, burahin",
    restartTitle: "Magsimula ulit?", stay: "Dito muna", confirmRestart: "Oo, magsimula ulit",
    generating: "Inaayos na ang bago mong look…", steps: ["Hinuhubog ang bagong gupit…", "Inilalagay ang kulay mo…", "Konting ayos na lang…"], wait: "Maghintay lang at huwag umalis sa screen.", failed: "Hindi namin nagawa ang preview mo.", retry: "Subukan ulit",
    unavailable: "Hindi available ang preview, magtanong sa staff.", compare: "Ihambing ang bago at pagkatapos",
    scanQr: "I-scan gamit ang phone mo", linkExpires: "Mag-e-expire ang link sa loob ng 15 minuto.", close: "Isara", shareFailed: "Hindi nagawa ang link para sa phone. Subukan ulit o i-print na lang.", sharing: "Gumagawa ng link…",
  },
  idle: { title: "Nandiyan ka pa ba?", body: (s) => `Buburahin ang litrato mo sa loob ng ${s} segundo.`, stay: "Nandito pa ako" },
  colors: {},
  colorGroups: { trendy: "Uso", fashion: "Fashion", coverage: "Pantakip sa puti", lifestyle: "Lifestyle", natural: "Natural", linen: "Linen", cool: "Cool", coolBrown: "Cool brown", brownRed: "Brown-red", purple: "Purple", base: "Base at balance", tool: "Ultra at toner" },
  theme: { toLight: "Lumipat sa light mode", toDark: "Lumipat sa dark mode" },
};
