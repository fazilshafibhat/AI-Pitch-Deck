import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { DeckStatus } from "@/lib/generated/prisma/client";
import { inngest } from "@/lib/inngest/client";
import { layoutUsesImage } from "@/lib/schemas/slide-layouts";

type RouteParams = {
  params: Promise<{ id: string }>;
};

const regenerateSchema = z.object({
  mode: z.enum(["content", "image"]),
  instruction: z.string().trim().max(300, "Keep the instruction under 300 characters").optional(),
});

/** Start a background job that rewrites one slide or gives it a new image. */
export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = regenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }

  const { mode, instruction } = parsed.data;

  const slide = await prisma.slide.findUnique({
    where: { id },
    include: { deck: { select: { status: true } } },
  });

  if (!slide) {
    return NextResponse.json({ error: "Slide not found" }, { status: 404 });
  }

  if (slide.deck.status !== DeckStatus.COMPLETE) {
    return NextResponse.json(
      { error: "Wait for the deck to finish generating first." },
      { status: 409 },
    );
  }

  if (mode === "content" && slide.layout === "closing") {
    return NextResponse.json(
      { error: "The closing slide can't be regenerated — edit it instead." },
      { status: 400 },
    );
  }

  if (mode === "image" && !layoutUsesImage(slide.layout)) {
    return NextResponse.json(
      { error: "This slide layout doesn't show an image." },
      { status: 400 },
    );
  }

  // Claim the slide atomically, so two quick clicks can't start two jobs
  const claimed = await prisma.slide.updateMany({
    where: { id, isRegenerating: false },
    data: { isRegenerating: true, regenerateError: null },
  });

  if (claimed.count === 0) {
    return NextResponse.json(
      { error: "This slide is already being regenerated." },
      { status: 409 },
    );
  }

  try {
    await inngest.send({
      name: "slide/regenerate",
      data: { slideId: id, mode, instruction: instruction || undefined },
    });
  } catch (error) {
    await prisma.slide.update({
      where: { id },
      data: { isRegenerating: false },
    });
    console.error("Failed to send slide/regenerate event", error);
    return NextResponse.json(
      { error: "Could not start regeneration. Is `pnpm inngest:dev` running?" },
      { status: 500 },
    );
  }

  return NextResponse.json({ id, isRegenerating: true }, { status: 202 });
}
