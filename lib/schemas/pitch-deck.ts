import { z } from "zod";

import {
  AGENT_LAYOUTS,
  BulletSchema,
  ChartSchema,
  ComparisonSideSchema,
  StatSchema,
  TimelineStepSchema,
  bulletsFromText,
  parseLayoutData,
  type LayoutData,
  type SlideDraft,
} from "@/lib/schemas/slide-layouts";

/**
 * What the AI returns for ONE slide.
 *
 * OpenAI structured output (strict mode) wants a flat object where every key is
 * present, so every layout's fields are here: the agent fills the ones for its
 * chosen layout and leaves the rest empty ([] or null). `toSlideDraft` then keeps
 * only the fields that belong to the layout.
 */
export const AgentSlideSchema = z.object({
  layout: z.enum(AGENT_LAYOUTS),
  title: z.string().min(3).max(80),
  content: z.string().min(3).max(220),
  imagePrompt: z.string().min(10).max(300),
  bullets: z.array(BulletSchema).max(5),
  stats: z.array(StatSchema).max(3),
  chart: ChartSchema.nullable(),
  comparison: z
    .object({ left: ComparisonSideSchema, right: ComparisonSideSchema })
    .nullable(),
  timeline: z.array(TimelineStepSchema).max(5),
});

export const PitchDeckSchema = z.object({
  deckTitle: z.string().min(3).max(100),
  slides: z.array(AgentSlideSchema).min(5).max(8),
});

export type AgentSlide = z.infer<typeof AgentSlideSchema>;
export type PitchDeck = z.infer<typeof PitchDeckSchema>;

/** A generated deck after each slide has been normalised to its layout. */
export type GeneratedDeck = {
  deckTitle: string;
  slides: SlideDraft[];
};

/** Pick the layout-specific fields out of the agent's flat slide. */
function layoutDataFromAgent(slide: AgentSlide): LayoutData | null {
  switch (slide.layout) {
    case "title":
      return { layout: "title", data: {} };
    case "bullets":
      return parseLayoutData("bullets", { bullets: slide.bullets });
    case "stats":
      return parseLayoutData("stats", { stats: slide.stats });
    case "chart":
      return parseLayoutData("chart", { chart: slide.chart });
    case "comparison":
      return parseLayoutData("comparison", slide.comparison);
    case "timeline":
      return parseLayoutData("timeline", { steps: slide.timeline });
  }
}

/**
 * Convert an agent slide into what we store.
 * If the agent picked a layout but left its fields empty, fall back to bullets
 * so the slide still renders instead of failing the whole deck.
 */
export function toSlideDraft(slide: AgentSlide): SlideDraft {
  const base = {
    title: slide.title,
    content: slide.content,
    imagePrompt: slide.imagePrompt,
  };

  const layoutData = layoutDataFromAgent(slide);
  if (layoutData) {
    return { ...base, ...layoutData };
  }

  const bullets = slide.bullets.length > 0 ? slide.bullets : bulletsFromText(slide.content);
  return {
    ...base,
    layout: "bullets",
    data: { bullets: bullets.length > 0 ? bullets : [slide.content.slice(0, 140)] },
  };
}
