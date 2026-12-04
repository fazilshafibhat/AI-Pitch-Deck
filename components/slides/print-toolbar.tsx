"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

/** Wait for every slide image to load (or fail) so none print blank. */
function imagesReady(): Promise<void> {
  const pending = Array.from(document.images)
    .filter((image) => !image.complete)
    .map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        }),
    );
  return Promise.all(pending).then(() => undefined);
}

/** Screen-only bar on the print page; opens the print dialog once images are loaded. */
export function PrintToolbar({ slideCount }: { slideCount: number }) {
  useEffect(() => {
    let cancelled = false;
    imagesReady().then(() => {
      // Give charts one frame to measure their size before printing
      requestAnimationFrame(() => {
        if (!cancelled) window.print();
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex w-full max-w-5xl items-center justify-between gap-4 rounded-xl bg-background px-4 py-3 text-sm ring-1 ring-foreground/10 print:hidden">
      <p className="text-muted-foreground">
        {slideCount} slides · In the print dialog choose <strong>Save as PDF</strong>, and
        turn on <strong>Background graphics</strong> if colours are missing.
      </p>
      <Button size="sm" onClick={() => window.print()}>
        Print / Save as PDF
      </Button>
    </div>
  );
}
