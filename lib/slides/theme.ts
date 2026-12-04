/**
 * Slide colours — shared by the web slide renderer and the PPTX export so a
 * downloaded deck looks like the one in the app.
 *
 * Accent #4F46E5 passed the dataviz palette validator on the white slide
 * surface (lightness band, chroma, ≥ 3:1 contrast) — it's the chart bar colour.
 */
export const SLIDE_THEME = {
  surface: "#FFFFFF",
  surfaceSoft: "#F5F5F4", // cards
  accentSoft: "#EEF2FF", // "our side" of a comparison
  border: "#E7E5E4", // gridlines, timeline rail
  ink: "#1C1917", // headings and body text
  muted: "#78716C", // subtitles, labels, axis text
  accent: "#4F46E5", // chart bars, stat values, timeline dots
  onImage: "#FFFFFF", // text over a darkened photo
} as const;

/** PptxGenJS wants colours without the leading "#". */
export function pptxColor(hex: string): string {
  return hex.replace("#", "");
}
