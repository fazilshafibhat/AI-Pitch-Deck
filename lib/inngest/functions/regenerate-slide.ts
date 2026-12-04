import { NonRetriableError } from "inngest";

import { PitchDeckGenerationError } from "@/lib/agents/generate-pitch-deck";
import { regenerateSlideContent } from "@/lib/agents/regenerate-slide";
import { prisma } from "@/lib/db";
import { uploadSlideImage } from "@/lib/imagekit";
import { inngest } from "@/lib/inngest/client";
import { generateSlideImage } from "@/lib/openai";
import {
  layoutUsesImage,
  resolveSlide,
  type SlideDraft,
} from "@/lib/schemas/slide-layouts";

export type RegenerateMode = "content" | "image";

type RegenerateEventData = {
  slideId: string;
  /** "content" = rewrite the slide (and its image); "image" = new image only */
  mode: RegenerateMode;
  instruction?: string;
};

/**
 * Background job: rewrite one slide and/or give it a new image.
 *
 * Triggered by "slide/regenerate" (sent from POST /api/slides/[id]/regenerate,
 * which also sets slide.isRegenerating = true so the UI shows a spinner).
 */
export const regenerateSlide = inngest.createFunction(
  {
    id: "regenerate-slide",
    triggers: [{ event: "slide/regenerate" }],
    retries: 2,
    // Never run two regenerations of the same slide at once
    concurrency: { key: "event.data.slideId", limit: 1 },
    // Ran out of retries (or a guardrail blocked it): clear the spinner and show why
    onFailure: async ({ event, error }: { event: { data: { event: { data: RegenerateEventData } } }; error: Error }) => {
      await prisma.slide.updateMany({
        where: { id: event.data.event.data.slideId },
        data: {
          isRegenerating: false,
          regenerateError: error.message || "Regeneration failed. Please try again.",
        },
      });
    },
  },
  async ({ event, step }) => {
    const { slideId, mode, instruction } = event.data as RegenerateEventData;

    // Step 1 — load the slide plus what the agent needs to know about its deck
    const slide = await step.run("load-slide", async () => {
      const record = await prisma.slide.findUnique({
        where: { id: slideId },
        include: {
          deck: {
            select: {
              idea: true,
              title: true,
              slides: { select: { title: true }, orderBy: { order: "asc" } },
            },
          },
        },
      });

      if (!record) {
        throw new NonRetriableError(`Slide not found: ${slideId}`);
      }

      return record;
    });

    // Step 2 — rewrite the slide (content mode only)
    let draft: SlideDraft = {
      ...resolveSlide(slide),
      title: slide.title,
      content: slide.content,
      imagePrompt: slide.imagePrompt,
    };

    if (mode === "content") {
      draft = await step.run("rewrite-slide", async () => {
        try {
          return await regenerateSlideContent({
            idea: slide.deck.idea,
            deckTitle: slide.deck.title ?? "Pitch deck",
            slideTitles: slide.deck.slides.map((s) => s.title),
            order: slide.order,
            current: draft,
            instruction,
          });
        } catch (error) {
          // A guardrail block won't succeed on retry
          if (error instanceof PitchDeckGenerationError) {
            throw new NonRetriableError(error.message);
          }
          throw error;
        }
      });
    }

    // Step 3 — new image if this layout shows one
    let imageUrl = slide.imageUrl;
    if (layoutUsesImage(draft.layout)) {
      imageUrl = await step.run("new-image", async () => {
        const imageBuffer = await generateSlideImage(draft.imagePrompt);
        // Unique name so the browser/CDN never shows the old cached image
        const fileName = `deck-${slide.deckId}-slide-${slide.order}-${Date.now()}.png`;
        return uploadSlideImage(imageBuffer, fileName);
      });
    }

    // Step 4 — save and clear the "regenerating" flag
    await step.run("save-slide", async () => {
      await prisma.slide.update({
        where: { id: slideId },
        data: {
          layout: draft.layout,
          data: draft.data,
          title: draft.title,
          content: draft.content,
          imagePrompt: draft.imagePrompt,
          imageUrl,
          isRegenerating: false,
          regenerateError: null,
        },
      });
    });

    return { slideId, mode, layout: draft.layout };
  },
);
