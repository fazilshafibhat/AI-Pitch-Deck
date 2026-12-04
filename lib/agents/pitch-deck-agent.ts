import { Agent } from "@openai/agents";

import { PitchDeckSchema } from "@/lib/schemas/pitch-deck";
import {
  pitchDeckQualityGuardrail,
  validProjectIdeaGuardrail,
} from "@/lib/agents/guardrails";
import { SLIDE_FIELD_RULES, currentDateNote } from "@/lib/agents/slide-rules";

/** Instructions tell the agent exactly what slide structure to produce. */
const PITCH_DECK_INSTRUCTIONS = `You write startup pitch decks for investors.

Given a project idea, create 7–8 slides in this order, using the suggested layout:
1. Title — layout "title": catchy deck title + one-line tagline
2. Problem — layout "stats" (2–3 numbers that show the size of the pain) or "bullets"
3. Solution — layout "comparison" (today vs with our product) or "bullets"
4. Market — layout "chart" (market size growing over 3–5 years) or "stats" (TAM / SAM / SOM)
5. Product — layout "bullets": 3–5 key features
6. Business Model — layout "stats" (pricing, margins, unit economics) or "bullets"
7. Roadmap — layout "timeline": 3–5 milestones
8. The Ask — layout "stats" (the funding amount + 1–2 key numbers) or "timeline" (use of funds)

Use at least 4 different layouts across the deck. Do not use "chart" more than twice.

${SLIDE_FIELD_RULES}

Do not add a "Thank You" or closing slide — the app adds one automatically.`;

/**
 * Main agent that turns a project idea into a typed pitch deck.
 *
 * - outputType: forces JSON to match PitchDeckSchema (structured output)
 * - inputGuardrails: validate the user's idea before generating
 * - outputGuardrails: validate the deck content before returning
 */
export const pitchDeckAgent = new Agent({
  name: "PitchDeckGenerator",
  model: "gpt-4.1-mini",
  instructions: () => `${PITCH_DECK_INSTRUCTIONS}\n\n${currentDateNote()}`,
  // Zod v4 types differ slightly from the SDK — runtime structured output works fine.
  outputType: PitchDeckSchema as any,
  inputGuardrails: [validProjectIdeaGuardrail],
  outputGuardrails: [pitchDeckQualityGuardrail],
});
