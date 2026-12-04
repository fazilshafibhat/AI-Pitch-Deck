import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { parseLayoutData } from "@/lib/schemas/slide-layouts";

type RouteParams = {
  params: Promise<{ id: string }>;
};

const updateSlideSchema = z.object({
  title: z.string().trim().min(1, "Title can't be empty").max(80),
  content: z.string().trim().max(220),
  imagePrompt: z.string().trim().min(10, "Image prompt is too short").max(300),
  /** Layout-specific fields — validated against the slide's layout below */
  data: z.unknown(),
});

/** Save manual edits to a slide (title, text, layout fields, image prompt). */
export async function PATCH(request: Request, { params }: RouteParams) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateSlideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 },
    );
  }

  const slide = await prisma.slide.findUnique({ where: { id } });
  if (!slide) {
    return NextResponse.json({ error: "Slide not found" }, { status: 404 });
  }

  if (slide.isRegenerating) {
    return NextResponse.json(
      { error: "This slide is being regenerated — wait for it to finish." },
      { status: 409 },
    );
  }

  // Older slides have no layout data yet; editing them saves them as a proper bullets slide
  const layoutData = parseLayoutData(slide.data ? slide.layout : "bullets", parsed.data.data);
  if (!layoutData) {
    return NextResponse.json(
      { error: "Some slide fields are missing or too long." },
      { status: 400 },
    );
  }

  const updated = await prisma.slide.update({
    where: { id },
    data: {
      title: parsed.data.title,
      content: parsed.data.content,
      imagePrompt: parsed.data.imagePrompt,
      layout: layoutData.layout,
      data: layoutData.data,
      regenerateError: null,
    },
  });

  return NextResponse.json(updated);
}
