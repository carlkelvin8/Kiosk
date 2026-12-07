/** colorName describes the shade in words for the AI; colorHex is the swatch. */
export interface PreviewRequest { photo: Blob; styleId: string; colorHex: string; colorName?: string }
/** Swap implementations without touching screens. No vendor is hardcoded. */
export interface HairstylePreviewProvider { generate(req: PreviewRequest): Promise<Blob> }
