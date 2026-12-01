export const MIN_IDEA_LENGTH = 20;
const MIN_WORDS = 3;
const MIN_DISTINCT_LETTERS = 6;
const MAX_REPEATED_CHAR_RUN = 4;

/**
 * Cheap, rule-based check that a project idea looks like real text.
 * Catches obvious junk ("uuuuuuuu…", "aaaa bbbb cccc") instantly — no AI call.
 *
 * Returns a user-facing reason when the idea is rejected, or null when it passes.
 * Ideas that pass may still be gibberish ("asdf qwer zxcv"); the agent's
 * input guardrail runs an AI check for those.
 */
export function getProjectIdeaProblem(idea: string): string | null {
  const text = idea.trim();

  if (text.length < MIN_IDEA_LENGTH) {
    return `Project idea must be at least ${MIN_IDEA_LENGTH} characters.`;
  }

  const words = text.match(/\p{L}+/gu) ?? [];
  if (words.length < MIN_WORDS) {
    return `Describe your idea in at least ${MIN_WORDS} words.`;
  }

  const distinctLetters = new Set(words.join("").toLowerCase());
  if (distinctLetters.size < MIN_DISTINCT_LETTERS) {
    return "That doesn't look like a real project idea. Describe what you want to build.";
  }

  const repeatedRun = new RegExp(`(.)\\1{${MAX_REPEATED_CHAR_RUN},}`, "u");
  if (repeatedRun.test(text)) {
    return "That doesn't look like a real project idea. Please avoid repeated characters.";
  }

  return null;
}
