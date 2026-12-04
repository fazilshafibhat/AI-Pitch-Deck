import { z } from "zod";

/**
 * Slide layouts — each one has its own shape of `data` stored in Slide.data (JSON).
 *
 * This file is shared by the server (agent, Inngest, API, PPTX export) and the
 * browser (viewer, editor), so it must not import anything server-only.
 */
export const SLIDE_LAYOUTS = [
  "title",
  "bullets",
  "stats",
  "chart",
  "comparison",
  "timeline",
  "closing",
] as const;

export type SlideLayout = (typeof SLIDE_LAYOUTS)[number];

/** Layouts the AI may choose. "closing" is reserved for the app's own Thank You slide. */
export const AGENT_LAYOUTS = [
  "title",
  "bullets",
  "stats",
  "chart",
  "comparison",
  "timeline",
] as const;

/** Only these layouts show a picture, so only these get one generated (saves image costs). */
const IMAGE_LAYOUTS: readonly SlideLayout[] = ["title", "bullets", "closing"];

export function layoutUsesImage(layout: string): boolean {
  return IMAGE_LAYOUTS.includes(layout as SlideLayout);
}

export const LAYOUT_LABELS: Record<SlideLayout, string> = {
  title: "Title",
  bullets: "Bullets",
  stats: "Big numbers",
  chart: "Chart",
  comparison: "Comparison",
  timeline: "Timeline",
  closing: "Closing",
};

// ---------------------------------------------------------------------------
// Building blocks (also reused by the agent's output schema)
// ---------------------------------------------------------------------------

const text = (max: number) => z.string().trim().min(1).max(max);

export const BulletSchema = text(140);

export const StatSchema = z.object({
  value: text(16), // e.g. "$4.2B", "68%", "3x"
  label: text(80),
});

export const ChartPointSchema = z.object({
  label: text(24), // e.g. "2025"
  value: z.number().min(0),
});

export const ChartSchema = z.object({
  caption: text(100), // what the bars measure, e.g. "Global market size"
  unit: z.string().trim().max(12), // e.g. "$B", "%", "" for plain numbers
  points: z.array(ChartPointSchema).min(2).max(6),
});

export const ComparisonSideSchema = z.object({
  heading: text(40),
  points: z.array(BulletSchema).min(1).max(4),
});

export const TimelineStepSchema = z.object({
  label: text(24), // e.g. "Q1 2026"
  text: text(120),
});

// ---------------------------------------------------------------------------
// The `data` JSON for each layout
// ---------------------------------------------------------------------------

export const SlideDataSchemas = {
  title: z.object({}),
  bullets: z.object({ bullets: z.array(BulletSchema).min(1).max(5) }),
  stats: z.object({ stats: z.array(StatSchema).min(1).max(3) }),
  chart: z.object({ chart: ChartSchema }),
  comparison: z.object({ left: ComparisonSideSchema, right: ComparisonSideSchema }),
  timeline: z.object({ steps: z.array(TimelineStepSchema).min(2).max(5) }),
  closing: z.object({ bullets: z.array(BulletSchema).max(4) }),
} satisfies Record<SlideLayout, z.ZodType>;

export type SlideDataMap = {
  [K in SlideLayout]: z.infer<(typeof SlideDataSchemas)[K]>;
};

/** A slide's layout + data, typed together so `data` always matches `layout`. */
export type LayoutData = {
  [K in SlideLayout]: { layout: K; data: SlideDataMap[K] };
}[SlideLayout];

/** Everything we store for a slide (minus DB ids). Produced by the agent or the editor. */
export type SlideDraft = LayoutData & {
  title: string;
  /** Title slide: tagline. Other slides: one-sentence takeaway shown under the title. */
  content: string;
  imagePrompt: string;
};

export function isSlideLayout(value: string): value is SlideLayout {
  return (SLIDE_LAYOUTS as readonly string[]).includes(value);
}

/** Validate `data` for a layout. Returns null if it doesn't match. */
export function parseLayoutData(layout: string, data: unknown): LayoutData | null {
  if (!isSlideLayout(layout)) {
    return null;
  }

  const parsed = SlideDataSchemas[layout].safeParse(data);
  return parsed.success ? ({ layout, data: parsed.data } as LayoutData) : null;
}

/** Turn "• one\n• two" text (how older decks stored slides) into a bullet list. */
export function bulletsFromText(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.replace(/^\s*[•\-*]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => line.slice(0, 140))
    .slice(0, 5);
}

/**
 * Resolve any stored slide into a renderable one.
 *
 * Decks created before layouts existed have layout "bullets", data = null and
 * their bullet points inside `content` — those render as a bullets slide.
 */
export function resolveSlide(slide: {
  layout: string;
  data: unknown;
  content: string;
}): LayoutData & { subtitle: string } {
  const resolved = parseLayoutData(slide.layout, slide.data);

  if (resolved) {
    return { ...resolved, subtitle: slide.content };
  }

  const bullets = bulletsFromText(slide.content);
  return {
    layout: "bullets",
    data: { bullets: bullets.length > 0 ? bullets : [slide.content.slice(0, 140)] },
    subtitle: "",
  };
}

/** Compact number for chart labels: 1,284 / 12.9K / 4.2M. */
export function formatChartValue(value: number, unit: string): string {
  const compact = new Intl.NumberFormat("en-US", {
    notation: Math.abs(value) >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);

  if (!unit) return compact;
  if (unit.startsWith("$")) return `$${compact}${unit.slice(1)}`;
  if (unit === "%") return `${compact}%`;
  return `${compact} ${unit}`;
}
