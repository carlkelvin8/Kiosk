export interface PreviewRequest { photo: Blob; styleId: string; colorHex: string }
/** Swap implementations without touching screens. No vendor is hardcoded. */
export interface HairstylePreviewProvider { generate(req: PreviewRequest): Promise<Blob> }
