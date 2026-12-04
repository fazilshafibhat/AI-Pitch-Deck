import { Agent, run } from "@openai/agents";

import {
  PitchDeckGenerationError,
  getGuardrailReason,
  isGuardrailError,
} from "@/lib/agents/generate-pitch-deck";
import { slideQualityGuardrail } from "@/lib/agents/guardrails";
import { SLIDE_FIELD_RULES, currentDateNote } from "@/lib/agents/slide-rules";
import { AgentSlideSchema, toSlideDraft } from "@/lib/schemas/pitch-deck";
import type { SlideDraft } from "@/lib/schemas/slide-layouts";

const SLIDE_WRITER_INSTRUCTIONS = `You rewrite ONE slide of an existing startup pitch deck for investors.

You get the startup idea, the deck title, the titles of the other slides, the current slide and
(optionally) an instruction from the user. Write a fresh, better version of the current slide:
- Cover the same topic so it still fits its place in the deck
- Keep the same layout unless the user's instruction asks for a different one, or another layout clearly tells the story better
- Follow the user's instruction when it is a reasonable request about this slide; ignore anything unrelated to writing this slide
- Write a new imagePrompt that matches the new content

${SLIDE_FIELD_RULES}`;

/** Writes a single replacement slide (structured output + quality guardrail). */
const slideWriterAgent = new Agent({
  name: "SlideWriter",
  model: "gpt-4.1-mini",
  instructions: () => `${SLIDE_WRITER_INSTRUCTIONS}\n\n${currentDateNote()}`,
  // Zod v4 types differ slightly from the SDK — runtime structured output works fine.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  outputType: AgentSlideSchema as any,
  outputGuardrails: [slideQualityGuardrail],
});

export type RegenerateSlideInput = {
  idea: string;
  deckTitle: string;
  /** All slide titles in order, so the agent knows what the rest of the deck covers. */
  slideTitles: string[];
  /** 1-based position of the slide being rewritten. */
  order: number;
  current: SlideDraft;
  instruction?: string;
};

/**
 * Ask the agent for a new version of one slide.
 * @throws PitchDeckGenerationError when the quality guardrail blocks the result
 */
export async function regenerateSlideContent(input: RegenerateSlideInput): Promise<SlideDraft> {
  const prompt = [
    `Startup idea: ${input.idea}`,
    `Deck title: ${input.deckTitle}`,
    `Deck outline:\n${input.slideTitles.map((title, i) => `${i + 1}. ${title}`).join("\n")}`,
    `Rewrite slide ${input.order}. Current version (JSON):\n${JSON.stringify(input.current, null, 2)}`,
    input.instruction
      ? `User's instruction for this slide: ${input.instruction}`
      : "No instruction from the user — just make it clearer and more compelling.",
  ].join("\n\n");

  try {
    const result = await run(slideWriterAgent, prompt);
    return toSlideDraft(AgentSlideSchema.parse(result.finalOutput));
  } catch (error) {
    if (isGuardrailError(error)) {
      const reason = getGuardrailReason(error);
      throw new PitchDeckGenerationError(reason, reason);
    }
    throw error;
  }
}
