import { notFound } from "next/navigation";

import { PrintToolbar } from "@/components/slides/print-toolbar";
import { SlideRenderer } from "@/components/slides/slide-renderer";
import { prisma } from "@/lib/db";

type PageProps = {
  params: Promise<{ id: string }>;
};

/**
 * PDF export: every slide on its own 16:9 page. The browser's print dialog
 * opens automatically — choose "Save as PDF". Uses the same renderer as the
 * viewer, so the PDF matches what you see in the app.
 */
export default async function PrintDeckPage({ params }: PageProps) {
  const { id } = await params;

  const deck = await prisma.deck.findUnique({
    where: { id },
    include: { slides: { orderBy: { order: "asc" } } },
  });

  if (!deck) {
    notFound();
  }

  const slides = deck.slides.map((slide) => ({
    id: slide.id,
    title: slide.title,
    content: slide.content,
    imageUrl: slide.imageUrl,
    layout: slide.layout,
    data: slide.data,
  }));

  return (
    <div className="print-deck flex flex-col items-center gap-6 bg-muted py-8 print:block print:gap-0 print:bg-white print:py-0">
      <title>{`${deck.title ?? "Pitch Deck"} — PDF`}</title>
      <PrintToolbar slideCount={slides.length} />
      {slides.map((slide, index) => (
        <section key={slide.id} className="print-slide w-full max-w-5xl shadow-sm print:max-w-none print:shadow-none">
          <SlideRenderer
            slide={slide}
            number={index + 1}
            total={slides.length}
            interactive={false}
          />
        </section>
      ))}
    </div>
  );
}
