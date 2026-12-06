export interface ShareResult { url: string; dispose?: () => void }
/** Phase 3 replaces this with POST /api/share (signed URL, 15 min expiry). */
export interface ShareService { share(preview: Blob): Promise<ShareResult> }
export const mockShare: ShareService = {
  share: async (blob) => { const url = URL.createObjectURL(blob); return { url, dispose: () => URL.revokeObjectURL(url) }; },
};

/** Hook for a native/ESC-POS printer service later. Default: print the on-screen print sheet. */
export interface Printer { print(): Promise<void> }
export const browserPrinter: Printer = { print: async () => { window.print(); } };
