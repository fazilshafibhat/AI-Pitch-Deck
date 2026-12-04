import { Agent, run, type InputGuardrail, type OutputGuardrail } from "@openai/agents";
import { z } from "zod";

import { getProjectIdeaProblem } from "@/lib/validation/project-idea";

// ---------------------------------------------------------------------------
// INPUT GUARDRAIL — runs BEFORE the agent, blocks bad user input early
// ---------------------------------------------------------------------------

/** Turn agent input (string or message list) into plain text we can check. */
function getInputText(input: string | unknown[]): string {
  if (typeof input === "string") {
    return input;
  }
  return JSON.stringify(input);
}

/** What the idea-checker agent returns (structured output). */
const IdeaCheckSchema = z.object({
  isValid: z.boolean(),
  reason: z.string().optional(),
});

/** A small helper agent that decides whether the input is a real project idea. */
const ideaCheckerAgent = new Agent({
  name: "ProjectIdeaChecker",
  model: "gpt-4.1-mini",
  instructions: `You decide whether a user's text is a real startup or project idea that a pitch deck could be written about.

Return isValid: false if ANY of these are true:
- Gibberish, keyboard mashing, or random letters (e.g. "asdf qwer zxcv", "uuuuuu")
- Repeated words or filler with no meaning
- Not describing a product, business, or project at all (e.g. a greeting, a question, a random sentence)

Return isValid: true for any understandable idea, even a short, vague, or unusual one.
If invalid, give a short, friendly reason addressed to the user.`,
  outputType: IdeaCheckSchema as any,
});

/**
 * Rejects ideas that are not real project ideas, in two layers:
 *   1. Rule-based check (instant, free) — too short, too few words, repeated characters
 *   2. AI check — catches gibberish that looks like words
 *
 * runInParallel: false → the main agent only starts once the idea passes,
 * so junk input never costs a full deck generation.
 */
export const validProjectIdeaGuardrail: InputGuardrail = {
  name: "valid_project_idea",
  runInParallel: false,
  execute: async ({ input }) => {
    const text = getInputText(input).trim();

    const ruleProblem = getProjectIdeaProblem(text);
    if (ruleProblem) {
      return { tripwireTriggered: true, outputInfo: { reason: ruleProblem } };
    }

    const checkResult = await run(ideaCheckerAgent, text);
    const check = IdeaCheckSchema.parse(checkResult.finalOutput as unknown);

    return {
      tripwireTriggered: !check.isValid,
      outputInfo: check.isValid
        ? undefined
        : {
            reason:
              check.reason ??
              "That doesn't look like a real project idea. Describe what you want to build.",
          },
    };
  },
};

// ---------------------------------------------------------------------------
// OUTPUT GUARDRAIL — runs AFTER the agent, checks the generated deck
// ---------------------------------------------------------------------------

/** What the quality-checker agent returns (also uses structured output). */
const QualityCheckSchema = z.object({
  isValid: z.boolean(),
  reason: z.string().optional(),
});

/**
 * A small helper agent that reviews the pitch deck content.
 * We use a separate agent here to show LLM-based output guardrails.
 */
const qualityCheckerAgent = new Agent({
  name: "PitchDeckQualityChecker",
  model: "gpt-4.1-mini",
  instructions: `You review pitch deck JSON for a beginner learning app.

Return isValid: false if ANY of these are true:
- Profanity, hate speech, or violent content
- Placeholder text like "TBD", "lorem ipsum", "[insert here]", "coming soon"
- Slides with empty or meaningless filler content
- Content that is clearly not a business pitch deck

Otherwise return isValid: true.
If invalid, explain why in the reason field.`,
  outputType: QualityCheckSchema as any,
});

/** Run the checker agent on some generated JSON and turn its verdict into a guardrail result. */
async function checkQuality(json: string, failureReason: string) {
  const checkResult = await run(qualityCheckerAgent, json);
  const check = QualityCheckSchema.parse(checkResult.finalOutput as unknown);

  return {
    tripwireTriggered: !check.isValid,
    outputInfo: check.isValid ? undefined : { reason: check.reason ?? failureReason },
  };
}

/**
 * Sends the generated deck to the checker agent before we save it.
 * If quality fails, the whole run is blocked.
 */
export const pitchDeckQualityGuardrail: OutputGuardrail = {
  name: "pitch_deck_quality",
  execute: async ({ agentOutput }) =>
    checkQuality(JSON.stringify(agentOutput, null, 2), "Deck failed quality checks."),
};

/**
 * Same check for a single regenerated slide. The note tells the checker that
 * one slide on its own is expected, so it doesn't flag "not a full deck".
 */
export const slideQualityGuardrail: OutputGuardrail = {
  name: "slide_quality",
  execute: async ({ agentOutput }) =>
    checkQuality(
      `This is ONE slide from a larger pitch deck (a single slide on its own is expected):\n${JSON.stringify(agentOutput, null, 2)}`,
      "The regenerated slide failed quality checks.",
    ),
};
