import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { buildDeckPptx } from "@/lib/export/pptx";
import { DeckStatus } from "@/lib/generated/prisma/client";

// PptxGenJS needs Node APIs (Buffer, zip) — not the Edge runtime
export const runtime = "nodejs";

type RouteParams = {
  params: Promise<{ id: string }>;
};

/** "AI Invoice Reconciler!" → "ai-invoice-reconciler" */
function toFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "pitch-deck";
}

/** Download the deck as a PowerPoint file. (PDF export is the /decks/[id]/print page.) */
export async function GET(_request: Request, { params }: RouteParams) {
  const { id } = await params;

  const deck = await prisma.deck.findUnique({
    where: { id },
    include: { slides: { orderBy: { order: "asc" } } },
  });

  if (!deck) {
    return NextResponse.json({ error: "Deck not found" }, { status: 404 });
  }

  if (deck.status !== DeckStatus.COMPLETE) {
    return NextResponse.json(
      { error: "The deck is not finished generating yet." },
      { status: 409 },
    );
  }

  const file = await buildDeckPptx(deck);
  const fileName = `${toFileName(deck.title ?? "pitch-deck")}.pptx`;

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
