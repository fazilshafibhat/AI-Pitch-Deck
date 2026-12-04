"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  LAYOUT_LABELS,
  layoutUsesImage,
  parseLayoutData,
  resolveSlide,
  type LayoutData,
} from "@/lib/schemas/slide-layouts";
import type { Slide } from "@/lib/types/deck";

/**
 * The editor shows list-like fields as plain text, one item per line,
 * with " | " between the parts of an item (e.g. "$4.2B | Global market").
 */
type FormState = {
  title: string;
  content: string;
  imagePrompt: string;
  lines: string; // bullets / stats / chart points / timeline steps
  chartCaption: string;
  chartUnit: string;
  leftHeading: string;
  leftPoints: string;
  rightHeading: string;
  rightPoints: string;
};

const SEPARATOR = " | ";

function toFormState(slide: Slide): { layout: LayoutData["layout"]; form: FormState } {
  const resolved = resolveSlide(slide);
  const form: FormState = {
    title: slide.title,
    content: resolved.subtitle,
    imagePrompt: slide.imagePrompt,
    lines: "",
    chartCaption: "",
    chartUnit: "",
    leftHeading: "",
    leftPoints: "",
    rightHeading: "",
    rightPoints: "",
  };

  switch (resolved.layout) {
    case "bullets":
    case "closing":
      form.lines = resolved.data.bullets.join("\n");
      break;
    case "stats":
      form.lines = resolved.data.stats.map((s) => `${s.value}${SEPARATOR}${s.label}`).join("\n");
      break;
    case "chart":
      form.chartCaption = resolved.data.chart.caption;
      form.chartUnit = resolved.data.chart.unit;
      form.lines = resolved.data.chart.points
        .map((p) => `${p.label}${SEPARATOR}${p.value}`)
        .join("\n");
      break;
    case "comparison":
      form.leftHeading = resolved.data.left.heading;
      form.leftPoints = resolved.data.left.points.join("\n");
      form.rightHeading = resolved.data.right.heading;
      form.rightPoints = resolved.data.right.points.join("\n");
      break;
    case "timeline":
      form.lines = resolved.data.steps.map((s) => `${s.label}${SEPARATOR}${s.text}`).join("\n");
      break;
  }

  return { layout: resolved.layout, form };
}

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** "a | b" → ["a", "b"] (only the first "|" splits, so labels may contain more) */
function splitPair(line: string): [string, string] {
  const index = line.indexOf("|");
  if (index === -1) return [line.trim(), ""];
  return [line.slice(0, index).trim(), line.slice(index + 1).trim()];
}

/** Turn the form back into the layout's `data` JSON. */
function toLayoutData(layout: LayoutData["layout"], form: FormState): unknown {
  switch (layout) {
    case "title":
      return {};
    case "bullets":
    case "closing":
      return { bullets: splitLines(form.lines) };
    case "stats":
      return {
        stats: splitLines(form.lines).map((line) => {
          const [value, label] = splitPair(line);
          return { value, label };
        }),
      };
    case "chart":
      return {
        chart: {
          caption: form.chartCaption.trim(),
          unit: form.chartUnit.trim(),
          points: splitLines(form.lines).map((line) => {
            const [label, value] = splitPair(line);
            return { label, value: Number(value.replace(/[^0-9.\-]/g, "")) };
          }),
        },
      };
    case "comparison":
      return {
        left: { heading: form.leftHeading.trim(), points: splitLines(form.leftPoints) },
        right: { heading: form.rightHeading.trim(), points: splitLines(form.rightPoints) },
      };
    case "timeline":
      return {
        steps: splitLines(form.lines).map((line) => {
          const [label, text] = splitPair(line);
          return { label, text };
        }),
      };
  }
}

/** Helpful hint shown under the list field when validation fails. */
const LIST_HINTS: Partial<Record<LayoutData["layout"], { label: string; help: string }>> = {
  bullets: { label: "Bullet points", help: "One per line, 1–5 points." },
  closing: { label: "Lines", help: "One per line, up to 4." },
  stats: { label: "Numbers", help: "One per line as  value | label  — 1–3 lines, e.g.  $4.2B | Global market" },
  chart: { label: "Chart values", help: "One per line as  label | number  — 2–6 lines, e.g.  2026 | 4.2" },
  timeline: { label: "Steps", help: "One per line as  label | text  — 2–5 lines, e.g.  Q1 2026 | Launch beta" },
};

function Field({ id, label, children, help }: { id: string; label: string; children: React.ReactNode; help?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
    </div>
  );
}

type SlideEditorDialogProps = {
  slide: Slide;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
};

export function SlideEditorDialog({ slide, open, onOpenChange, onSaved }: SlideEditorDialogProps) {
  // The dialog is re-mounted per slide (keyed by the parent), so initial state is enough
  const [{ layout, form: initialForm }] = useState(() => toFormState(slide));
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const set = (key: keyof FormState) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const listHint = LIST_HINTS[layout];

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const data = toLayoutData(layout, form);
    if (!parseLayoutData(layout, data)) {
      setError(
        listHint
          ? `Check the ${listHint.label.toLowerCase()} — ${listHint.help}`
          : "Some fields are missing or too long.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`/api/slides/${slide.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          content: form.content,
          imagePrompt: form.imagePrompt,
          data,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error ?? "Could not save the slide.");
        return;
      }

      onSaved();
      onOpenChange(false);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={handleSave} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Edit slide {slide.order}</DialogTitle>
            <DialogDescription>Layout: {LAYOUT_LABELS[layout]}</DialogDescription>
          </DialogHeader>

          <Field id="slide-title" label="Title">
            <Input id="slide-title" value={form.title} onChange={set("title")} maxLength={80} required />
          </Field>

          <Field
            id="slide-content"
            label={layout === "title" || layout === "closing" ? "Tagline" : "Subtitle"}
          >
            <Textarea id="slide-content" value={form.content} onChange={set("content")} rows={2} maxLength={220} />
          </Field>

          {layout === "chart" ? (
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field id="chart-caption" label="Chart caption">
                <Input id="chart-caption" value={form.chartCaption} onChange={set("chartCaption")} maxLength={100} />
              </Field>
              <Field id="chart-unit" label="Unit">
                <Input id="chart-unit" value={form.chartUnit} onChange={set("chartUnit")} maxLength={12} placeholder="$B, %, …" />
              </Field>
            </div>
          ) : null}

          {listHint ? (
            <Field id="slide-lines" label={listHint.label} help={listHint.help}>
              <Textarea id="slide-lines" value={form.lines} onChange={set("lines")} rows={5} />
            </Field>
          ) : null}

          {layout === "comparison" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {(["left", "right"] as const).map((side) => (
                <div key={side} className="flex flex-col gap-3">
                  <Field id={`${side}-heading`} label={side === "left" ? "Left heading" : "Right heading (your side)"}>
                    <Input
                      id={`${side}-heading`}
                      value={side === "left" ? form.leftHeading : form.rightHeading}
                      onChange={set(side === "left" ? "leftHeading" : "rightHeading")}
                      maxLength={40}
                    />
                  </Field>
                  <Field id={`${side}-points`} label="Points" help="One per line, 1–4.">
                    <Textarea
                      id={`${side}-points`}
                      value={side === "left" ? form.leftPoints : form.rightPoints}
                      onChange={set(side === "left" ? "leftPoints" : "rightPoints")}
                      rows={4}
                    />
                  </Field>
                </div>
              ))}
            </div>
          ) : null}

          {layoutUsesImage(layout) ? (
            <Field
              id="slide-image-prompt"
              label="Image prompt"
              help="Used the next time you click “New image”."
            >
              <Textarea id="slide-image-prompt" value={form.imagePrompt} onChange={set("imagePrompt")} rows={2} maxLength={300} />
            </Field>
          ) : null}

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
