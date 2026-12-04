"use client";

import { useCallback, useEffect, useState } from "react";

import { DeckStatusBadge } from "@/components/deck-status-badge";
import { RegenerateSlideDialog } from "@/components/slides/regenerate-slide-dialog";
import { SlideEditorDialog } from "@/components/slides/slide-editor-dialog";
import { SlideRenderer } from "@/components/slides/slide-renderer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { layoutUsesImage } from "@/lib/schemas/slide-layouts";
import type { DeckDetail } from "@/lib/types/deck";
import { cn } from "@/lib/utils";

const POLL_INTERVAL_MS = 3000;

function isGenerating(status: DeckDetail["status"]) {
  return status === "PENDING" || status === "GENERATING";
}

/** Keep polling while the deck is being built or any slide is being regenerated. */
function needsPolling(deck: DeckDetail) {
  return isGenerating(deck.status) || deck.slides.some((slide) => slide.isRegenerating);
}

export function DeckViewer({ deckId }: { deckId: string }) {
  const [deck, setDeck] = useState<DeckDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchDeck = useCallback(async () => {
    const response = await fetch(`/api/decks/${deckId}`, { cache: "no-store" });

    if (!response.ok) {
      throw new Error("Deck not found");
    }

    return response.json() as Promise<DeckDetail>;
  }, [deckId]);

  const refresh = useCallback(() => {
    fetchDeck()
      .then(setDeck)
      .catch(() => setLoadError("Could not refresh the deck."));
  }, [fetchDeck]);

  // Initial load
  useEffect(() => {
    fetchDeck()
      .then(setDeck)
      .catch(() => setLoadError("Could not load this deck."));
  }, [fetchDeck]);

  // Poll while generating / regenerating
  const shouldPoll = deck ? needsPolling(deck) : false;
  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [shouldPoll, refresh]);

  // Track carousel slide number
  useEffect(() => {
    if (!carouselApi) {
      return;
    }

    const onSelect = () => {
      setCurrentSlide(carouselApi.selectedScrollSnap());
      setActionError(null);
    };

    onSelect();
    carouselApi.on("select", onSelect);

    return () => {
      carouselApi.off("select", onSelect);
    };
  }, [carouselApi]);

  /** Start a regenerate job. Returns an error message, or null when it started. */
  const startRegenerate = useCallback(
    async (slideId: string, mode: "content" | "image", instruction?: string) => {
      try {
        const response = await fetch(`/api/slides/${slideId}/regenerate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, instruction }),
        });

        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          return (result.error as string | undefined) ?? "Could not start regeneration.";
        }

        refresh();
        return null;
      } catch {
        return "Could not reach the server.";
      }
    },
    [refresh],
  );

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{loadError}</AlertDescription>
      </Alert>
    );
  }

  if (!deck) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <Spinner className="size-5" />
        <span>Loading deck…</span>
      </div>
    );
  }

  const displayTitle = deck.title ?? "Untitled Pitch Deck";
  const isComplete = deck.status === "COMPLETE" && deck.slides.length > 0;
  const slide = isComplete ? deck.slides[Math.min(currentSlide, deck.slides.length - 1)] : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {displayTitle}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{deck.idea}</p>
        </div>
        <div className="flex items-center gap-2">
          <DeckStatusBadge status={deck.status} />
          {isComplete ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
                Export
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem render={<a href={`/api/decks/${deck.id}/export`} download />}>
                  PowerPoint (.pptx)
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<a href={`/decks/${deck.id}/print`} target="_blank" rel="noopener" />}
                >
                  PDF (print / save as PDF)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {isGenerating(deck.status) ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed p-12 text-center">
          <Spinner className="size-8" />
          <div className="space-y-1">
            <p className="font-medium">Generating your pitch deck…</p>
            <p className="text-sm text-muted-foreground">
              This runs in the background via Inngest. The page refreshes every few
              seconds.
            </p>
            {deck.slides.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                {deck.slides.length} slide{deck.slides.length === 1 ? "" : "s"} ready
                so far
              </p>
            ) : null}
          </div>
          <Progress value={null} className="w-full max-w-md">
            <ProgressLabel className="sr-only">Generating</ProgressLabel>
            <ProgressValue />
          </Progress>
        </div>
      ) : null}

      {deck.status === "FAILED" ? (
        <Alert variant="destructive">
          <AlertTitle>Generation failed</AlertTitle>
          <AlertDescription>
            {deck.errorMessage ?? "Something went wrong while generating this deck."}
          </AlertDescription>
        </Alert>
      ) : null}

      {isComplete && slide ? (
        <div className="space-y-4">
          <Carousel setApi={setCarouselApi} className="mx-auto w-full max-w-3xl px-12">
            <CarouselContent>
              {deck.slides.map((item, index) => (
                <CarouselItem key={item.id}>
                  <div className="relative overflow-hidden rounded-2xl ring-1 ring-foreground/10">
                    <SlideRenderer slide={item} number={index + 1} total={deck.slides.length} />
                    {item.isRegenerating ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/70 backdrop-blur-sm">
                        <Spinner className="size-6" />
                        <p className="text-sm font-medium">Regenerating…</p>
                      </div>
                    ) : null}
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious />
            <CarouselNext />
          </Carousel>

          {/* Actions for the slide on screen */}
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-12">
            <p className="text-sm text-muted-foreground tabular-nums">
              Slide {currentSlide + 1} of {deck.slides.length}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={slide.isRegenerating}
                onClick={() => setEditorOpen(true)}
              >
                Edit
              </Button>
              {slide.layout !== "closing" ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={slide.isRegenerating}
                  onClick={() => setRegenerateOpen(true)}
                >
                  Regenerate slide
                </Button>
              ) : null}
              {layoutUsesImage(slide.layout) ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={slide.isRegenerating}
                  onClick={async () => {
                    setActionError(await startRegenerate(slide.id, "image"));
                  }}
                >
                  New image
                </Button>
              ) : null}
            </div>
          </div>

          {actionError || slide.regenerateError ? (
            <Alert variant="destructive" className="mx-auto max-w-3xl">
              <AlertTitle>Couldn&apos;t regenerate this slide</AlertTitle>
              <AlertDescription>{actionError ?? slide.regenerateError}</AlertDescription>
            </Alert>
          ) : null}

          {/* Thumbnails — click to jump */}
          <div className="mx-auto grid w-full max-w-3xl grid-cols-4 gap-3 px-12 sm:grid-cols-5">
            {deck.slides.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => carouselApi?.scrollTo(index)}
                aria-label={`Go to slide ${index + 1}: ${item.title}`}
                aria-current={index === currentSlide}
                className={cn(
                  "overflow-hidden rounded-lg ring-1 ring-foreground/10 transition-opacity hover:opacity-100",
                  index === currentSlide ? "opacity-100 ring-2 ring-primary" : "opacity-60",
                )}
              >
                <SlideRenderer slide={item} interactive={false} className="pointer-events-none" />
              </button>
            ))}
          </div>

          {editorOpen ? (
            <SlideEditorDialog
              key={slide.id}
              slide={slide}
              open={editorOpen}
              onOpenChange={setEditorOpen}
              onSaved={refresh}
            />
          ) : null}

          <RegenerateSlideDialog
            key={`regen-${slide.id}`}
            slideOrder={currentSlide + 1}
            open={regenerateOpen}
            onOpenChange={setRegenerateOpen}
            onRegenerate={(instruction) =>
              startRegenerate(slide.id, "content", instruction || undefined)
            }
          />
        </div>
      ) : null}
    </div>
  );
}
