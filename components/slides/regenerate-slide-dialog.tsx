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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SUGGESTIONS = [
  "Make it punchier",
  "Use a chart instead",
  "Show it as big numbers",
  "Simpler language",
];

type RegenerateSlideDialogProps = {
  slideOrder: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Starts the job; resolves to an error message, or null on success. */
  onRegenerate: (instruction: string) => Promise<string | null>;
};

export function RegenerateSlideDialog({
  slideOrder,
  open,
  onOpenChange,
  onRegenerate,
}: RegenerateSlideDialogProps) {
  const [instruction, setInstruction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsStarting(true);
    setError(null);

    const problem = await onRegenerate(instruction.trim());
    setIsStarting(false);

    if (problem) {
      setError(problem);
      return;
    }

    setInstruction("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Regenerate slide {slideOrder}</DialogTitle>
            <DialogDescription>
              AI rewrites this slide (and its image) in the background. The rest of the deck
              stays as it is.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="regenerate-instruction">What should change? (optional)</Label>
            <Textarea
              id="regenerate-instruction"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              rows={3}
              maxLength={300}
              placeholder="e.g. Focus on small businesses and add a market-size number"
            />
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setInstruction(suggestion)}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isStarting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isStarting}>
              {isStarting ? "Starting…" : "Regenerate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
