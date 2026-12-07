export const en = {
  brand: "Hairapp AI",
  step: (n: number, name: string) => `Step ${n} of 4 · ${name}`,
  stepNames: { privacy: "Privacy", scan: "Scan", styles: "Styles", result: "Result" },
  welcome: { l1: "Try it before", l2: "you cut it.", sub: "Scan your face and preview new styles and colors in seconds.", cta: "Touch to start" },
  privacy: {
    h1: "Your face.", h2: "Your data.",
    camera: ["Camera for preview only", "Your photo is sent securely to an AI service to create the preview. It is not stored."],
    delete: ["Deleted after 60 seconds", "Your photo is erased when you finish or go idle."],
    keep: ["You choose what to keep", "Nothing is saved unless you tap Save."],
    agree: "I agree, continue", decline: "No thanks, go back",
  },
  scan: {
    h1: "Face the", h2: "camera.", hint: "Move hair off your face. Remove cap and glasses for the best match.",
    face: "Face found", light: "Good light", still: "Hold still", capture: "Tap to capture", back: "Back",
    denied: "We can't see the camera. Please ask staff for help.", starting: "Starting camera…", captureLabel: "Capture photo", again: "Try again",
    coach: { light: "Find a brighter spot", face: "Put your face inside the oval", still: "Hold still…", ready: "Perfect. Tap to capture", count: "Get ready…" },
    flash: "Photo taken",
  },
  styles: {
    h1: "Choose your", h2: "look.", any: "Any", lengthLabel: "Hair length", textureLabel: "Hair texture", short: "Short", medium: "Medium", long: "Long", straight: "Straight", wavy: "Wavy", curly: "Curly", coily: "Coily", noMatch: "No styles match. Try \"Any\".",
    retake: "Retake", color: "Hair color", see: (n: string) => `See ${n}`, loading: "Loading styles…", empty: "No styles available.",
  },
  result: {
    h1: "Looking", h2: "sharp.", before: "Before", after: "After", print: "Print", phone: "To phone", save: "Save",
    startOver: "Start over", changeStyle: "Try another style", drag: "Drag to compare", saved: "Saved to this device", deleted: "Your photo is deleted when this screen closes.", deleteNow: "Delete my photo now",
    generating: "Fitting your new look…", failed: "We couldn't make your preview.", retry: "Try again",
    unavailable: "Preview unavailable, please ask staff.", compare: "Compare before and after",
    scanQr: "Scan with your phone", linkExpires: "Link expires in 15 minutes.", close: "Close", sharing: "Creating link…", shareFailed: "We couldn't create the phone link. Please try again, or print instead.",
  },
  idle: { title: "Still there?", body: (s: number) => `Your photo will be deleted in ${s} seconds.`, stay: "I'm still here" },
  colors: { "natural-black": "Natural black", "dark-brown": "Dark brown", chestnut: "Chestnut", "ash-blonde": "Ash blonde", burgundy: "Burgundy", silver: "Silver" } as Record<string, string>,
  theme: { toLight: "Switch to light mode", toDark: "Switch to dark mode" },
};
export type Dict = typeof en;
