/**
 * The model doesn't know today's date — without this, roadmaps start in the past.
 * Agents call it from an `instructions` function so it's fresh on every run.
 */
export function currentDateNote(): string {
  const today = new Date().toISOString().slice(0, 10);
  return `Today's date is ${today}. Roadmap and timeline dates must start from now, never in the past.`;
}

/**
 * Slide-writing rules shared by the full-deck agent and the single-slide agent,
 * so a regenerated slide looks like it belongs in the same deck.
 */
export const SLIDE_FIELD_RULES = `Every slide has a "layout". Fill ONLY the fields for that layout; leave the others empty ([] for lists, null for chart and comparison).

Layouts:
- "title": opening slide. content = a one-line tagline. No other fields.
- "bullets": bullets = 3–5 short points (max ~15 words each, no leading "•"). content = one-sentence takeaway.
- "stats": stats = 2–3 big numbers, each { value, label }. value is short ("$4.2B", "68%", "3x", "12 hrs"); label explains it in a few words. content = one-sentence takeaway.
- "chart": chart = { caption, unit, points }. 3–6 points showing growth over time or a size comparison (e.g. market size by year). value is a plain number; unit is "$B", "$M", "%", "users" or "" — never put the unit inside value. caption names what is measured. content = one-sentence takeaway.
- "comparison": comparison = { left, right }, each { heading, points (2–4 short points) }. Use it for "Today vs With us", "Competitors vs Us", "Before vs After". The right side is always our side. content = one-sentence takeaway.
- "timeline": timeline = 3–5 steps, each { label, text }. label is short ("Q1 2026", "Month 1–3", "Phase 1"). Use it for roadmaps and use of funds. content = one-sentence takeaway.

Field rules:
- title: short slide heading (2–6 words)
- imagePrompt: always required — a short description for a professional illustration (no text in the image, clean and modern style)
- Numbers are illustrative estimates: keep them realistic and add "est." to a label or caption when it is a projection
- Keep language clear, confident and investor-friendly
- Never use placeholder filler like "TBD", "lorem ipsum" or "[insert]"`;
