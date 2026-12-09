import type { PrivacyInfo } from "../config/consent";
export const en = {
  brand: "Ricky Reyes Hair App",
  posterAlt: "Ricky Reyes",
  offline: "No internet. Previews will work again once the kiosk is back online.",
  step: (n: number, name: string) => `Step ${n} of 4 · ${name}`,
  audience: { h1: "Who is it", h2: "for?", all: "Show all styles" },
  stepNames: { privacy: "Privacy", audience: "Styles for", scan: "Scan", styles: "Styles", result: "Result" },
  welcome: { l1: "Try it before", l2: "you cut it.", sub: "Scan your face and preview new styles and colors in seconds.", cta: "Touch to start" },
  privacy: {
    h1: "Your face.", h2: "Your data.",
    camera: ["Camera for preview only", "Your photo is sent securely to an AI service to create the preview. The kiosk does not save it."],
    delete: ["Deleted after 60 seconds", "Your photo is erased when you finish or go idle."],
    keep: ["You choose what to keep", "Nothing is saved unless you tap Save."],
    agree: "I agree, continue", decline: "No thanks, go back",
    notice: {
      open: "Read the full privacy notice", close: "Close", title: "Privacy notice",
      consentLine: "By tapping \"I agree\", you consent to the processing described in the privacy notice.",
      sections: (p: PrivacyInfo): Array<[string, string]> => {
        const who = p.controller || "the salon operating this kiosk";
        const dpo = [p.dpoName, p.dpoEmail, p.dpoPhone].filter(Boolean).join(" · ");
        return [
          ["Who we are", `This notice explains how ${who} (the personal information controller) processes your personal data at this kiosk, as required by the Data Privacy Act of 2012 (Republic Act No. 10173).`],
          ["What we collect", "A photo of your face taken by the kiosk camera, and the hairstyle and hair color you choose. We do not ask for your name, phone number or email."],
          ["Why we use it", "Only to show you a preview of how a hairstyle and color could look on you and, if you ask, to print it or send it to your phone. We do not use it for marketing, identification or profiling."],
          ["Legal basis", "Your consent, given when you tap \"I agree, continue\". You may say no and still talk to our staff about your hair."],
          ["Who else receives it", `To create the preview, your photo is sent over an encrypted connection to an AI service, ${p.aiProvider}. This means your photo is processed outside the Philippines. Under the provider's business terms, it does not use your photo to train its AI and may keep it for up to 30 days only to detect misuse.`],
          ["How long we keep it", `The kiosk keeps your photo and preview only while you use it. They are erased when you finish, tap "Start over" or "Delete my photo now", or after about a minute without activity. If you choose "Send to phone", the preview is kept online for ${p.shareMinutes} minutes so the link works, then deleted. We keep only anonymous counts (which style and color were picked, and whether it was printed), with no photo and nothing that identifies you.`],
          ["How we protect it", "Photos travel only over encrypted connections, are never saved on the kiosk, and phone links are random and expire."],
          ["Your rights", "You have the right to be informed, to object, to access your data, to have it corrected, erased or blocked, to data portability, and to claim damages. You may withdraw your consent at any time by tapping \"Delete my photo now\" or simply walking away. If you are under 18, please ask a parent or guardian before using the kiosk."],
          ["Contact us", `Data Protection Officer: ${dpo}. You may also file a complaint with the National Privacy Commission (privacy.gov.ph).`],
        ];
      },
    },
  },
  scan: {
    h1: "Face the", h2: "camera.", hint: "Move hair off your face. Remove cap and glasses for the best match.",
    face: "Face found", light: "Good light", still: "Hold still", capture: "Tap to capture", back: "Back",
    denied: "We can't see the camera. Please ask staff for help.", starting: "Starting camera…", captureLabel: "Capture photo", again: "Try again",
    coach: { light: "Find a brighter spot", face: "Put your face inside the oval", still: "Hold still…", ready: "Perfect. Tap to capture", count: "Get ready…", look: "Look at the camera…", smile: "Smile!" },
    flash: "Photo taken",
    err: {
      NotAllowedError: "Camera access is blocked. Staff: allow the camera for this site in the browser settings.",
      NotFoundError: "No camera found. Staff: check that the camera is plugged in.",
      NotReadableError: "The camera is busy or not responding. Staff: close other camera apps or replug the camera.",
      OverconstrainedError: "This camera does not support the requested mode. Staff: pick another camera.",
      NoCameraApi: "This browser cannot use the camera. Staff: use an up-to-date Google Chrome.",
      Timeout: "The camera did not answer. Staff: allow the camera for this site (lock icon), close other camera apps, or replug the camera.",
      noFrames: "The camera is on but sends no picture. Staff: pick another camera below or replug it.",
      paused: "The camera paused. Waiting for it to come back…",
    },
    pickCamera: "Camera",
  },
  styles: {
    h1: "Choose your", h2: "look.", audienceLabel: "Styles for", everyone: "All", men: "Men", women: "Women", any: "Any", lengthLabel: "Hair length", textureLabel: "Hair texture", short: "Short", medium: "Medium", long: "Long", straight: "Straight", wavy: "Wavy", curly: "Curly", coily: "Coily", noMatch: "No styles match. Try \"Any\".",
    retake: "Retake", filters: "Filters", count: (n: number) => `${n} ${n === 1 ? "style" : "styles"}`, swipe: "Swipe up for more", color: "Hair color", see: (n: string) => `See ${n}`, loading: "Loading styles…", empty: "No styles available.",
  },
  print: { style: "Hairstyle", color: "Hair color", show: "Show this to your stylist.", note: "AI preview only. Actual results may vary." },
  photo: { save: "Save photo", hold: "Or press and hold the photo to save it.", until: (time: string) => `Available until ${time}. Save it now.`, gone: "This photo is no longer available. Links work for a short time only." },
  result: {
    h1: "Looking", h2: "sharp.", before: "Before", after: "After", print: "Print", phone: "To phone", save: "Save",
    startOver: "Start over", changeStyle: "Try another style", drag: "Drag to compare", saved: "Saved to this device", deleted: "Your photo is deleted when this screen closes.", deleteNow: "Delete my photo now",
    confirmTitle: "Delete your photo?", confirmBody: "Your photo and preview will be erased and cannot be brought back.", keep: "Keep my photo", confirmDelete: "Yes, delete it",
    restartTitle: "Start over?", stay: "Stay here", confirmRestart: "Yes, start over",
    generating: "Fitting your new look…", steps: ["Shaping your new cut…", "Blending in your color…", "Adding the finishing touches…"], wait: "Please wait and stay on this screen.", failed: "We couldn't make your preview.", retry: "Try again",
    unavailable: "Preview unavailable, please ask staff.", compare: "Compare before and after",
    scanQr: "Scan with your phone", linkExpires: "Link expires in 15 minutes.", close: "Close", sharing: "Creating link…", shareFailed: "We couldn't create the phone link. Please try again, or print instead.",
  },
  idle: { title: "Still there?", body: (s: number) => `Your photo will be deleted in ${s} seconds.`, stay: "I'm still here" },
  /** Optional per-language names by color id; the palette name is used otherwise. */
  colors: {} as Record<string, string>,
  colorGroups: { trendy: "Trendy", fashion: "Fashion", coverage: "Grey coverage", lifestyle: "Lifestyle", natural: "Natural", linen: "Linen", cool: "Cool", coolBrown: "Cool brown", brownRed: "Brown-red", purple: "Purple", base: "Base & balance", tool: "Ultra & toners" } as Record<string, string>,
  theme: { toLight: "Switch to light mode", toDark: "Switch to dark mode" },
};
export type Dict = typeof en;
