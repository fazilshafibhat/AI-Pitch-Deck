import {
  run,
  InputGuardrailTripwireTriggered,
  OutputGuardrailTripwireTriggered,
} from "@openai/agents";

import { pitchDeckAgent } from "@/lib/agents/pitch-deck-agent";
import {
  PitchDeckSchema,
  toSlideDraft,
  type GeneratedDeck,
} from "@/lib/schemas/pitch-deck";
import type { SlideDraft } from "@/lib/schemas/slide-layouts";

/**
 * A friendly error when a guardrail blocks generation.
 * Inngest catches this and saves the message on the Deck (or Slide) record.
 */
export class PitchDeckGenerationError extends Error {
  readonly reason?: string;

  constructor(message: string, reason?: string) {
    super(message);
    this.name = "PitchDeckGenerationError";
    this.reason = reason;
  }
}

/** Did a guardrail block the agent? (input or output) */
export function isGuardrailError(error: unknown): boolean {
  return (
    error instanceof InputGuardrailTripwireTriggered ||
    error instanceof OutputGuardrailTripwireTriggered
  );
}

/** Read the reason string from a guardrail error, if the guardrail provided one. */
export function getGuardrailReason(error: unknown): string {
  if (
    error instanceof InputGuardrailTripwireTriggered ||
    error instanceof OutputGuardrailTripwireTriggered
  ) {
    const info = error.result.output.outputInfo as { reason?: string } | undefined;
    return info?.reason ?? "Pitch deck generation was blocked by a guardrail.";
  }

  return "Pitch deck generation was blocked by a guardrail.";
}

/** Matches slide titles like "Thank You", "Thanks!", "Thank you & Q&A". */
const THANK_YOU_TITLE = /^\s*thank(s| you)\b/i;

/** The closing slide every deck ends with. */
function createThankYouSlide(deckTitle: string): SlideDraft {
  return {
    layout: "closing",
    title: "Thank You",
    content: `${deckTitle} — let's build this together`,
    data: {
      bullets: [
        "Thank you for your time and consideration",
        "Questions? We'd love to hear from you",
      ],
    },
    imagePrompt:
      "A warm, professional closing scene: a team celebrating success in a bright modern office, clean minimal style, no text",
  };
}

/**
 * Generate a pitch deck from a project idea.
 *
 * What happens inside (you don't call these yourself — the agent does):
 *   1. Input guardrail  → rejects ideas that are too short
 *   2. Agent            → writes slide JSON matching PitchDeckSchema
 *   3. Output guardrail → quality-checks the generated deck
 *   4. Each slide is normalised to its layout (bad layout data → bullets)
 *   5. A closing "Thank You" slide is always added at the end
 *
 * @param idea - The user's startup / project description
 * @returns A validated pitch deck with title + slides
 * @throws PitchDeckGenerationError when a guardrail blocks the run
 */
export async function generatePitchDeck(idea: string): Promise<GeneratedDeck> {
  const trimmedIdea = idea.trim();

  try {
    // Step 1: run the agent (guardrails fire automatically)
    const agentResult = await run(pitchDeckAgent, trimmedIdea);

    // Step 2: validate the JSON shape with Zod
    const deck = PitchDeckSchema.parse(agentResult.finalOutput);

    // Step 3: keep each slide's layout fields; drop any thank-you slide the agent wrote
    const slides = deck.slides
      .filter((slide) => !THANK_YOU_TITLE.test(slide.title))
      .map(toSlideDraft);

    // Step 4: always close with our Thank You slide
    return {
      deckTitle: deck.deckTitle,
      slides: [...slides, createThankYouSlide(deck.deckTitle)],
    };
  } catch (error) {
    // Guardrail blocked us — throw a readable error
    if (isGuardrailError(error)) {
      const reason = getGuardrailReason(error);
      throw new PitchDeckGenerationError(reason, reason);
    }

    // Something else went wrong (API error, network, etc.) — let it bubble up
    throw error;
  }
}
