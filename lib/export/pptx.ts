import PptxGenJS from "pptxgenjs";

import { resolveSlide, type LayoutData } from "@/lib/schemas/slide-layouts";
import { SLIDE_THEME, pptxColor } from "@/lib/slides/theme";

/**
 * Build a PowerPoint file from a deck's slides.
 *
 * Uses the 16:9 "wide" layout: 13.333in × 7.5in. Every position below is in inches.
 * Charts are real PowerPoint charts (editable), not pictures.
 */

type ExportSlide = {
  order: number;
  title: string;
  content: string;
  imageUrl: string | null;
  layout: string;
  data: unknown;
};

type ExportDeck = {
  title: string | null;
  idea: string;
  slides: ExportSlide[];
};

const W = 13.333;
const H = 7.5;
const MARGIN = 0.7;
const CONTENT_W = W - MARGIN * 2;
const FONT = "Calibri";

const C = {
  surface: pptxColor(SLIDE_THEME.surface),
  soft: pptxColor(SLIDE_THEME.surfaceSoft),
  accentSoft: pptxColor(SLIDE_THEME.accentSoft),
  border: pptxColor(SLIDE_THEME.border),
  ink: pptxColor(SLIDE_THEME.ink),
  muted: pptxColor(SLIDE_THEME.muted),
  accent: pptxColor(SLIDE_THEME.accent),
  white: pptxColor(SLIDE_THEME.onImage),
};

/** Image box sizes (in pixels) we ask ImageKit to crop to — same aspect as the box on the slide. */
const FULL_BLEED_PX = { w: 1600, h: 900 };
const HALF_PX = { w: 960, h: 1200 };

type ImageData = { data: string; cropped: boolean };

/**
 * Download a slide image as base64 for embedding.
 * ImageKit URLs get cropped server-side to the exact box shape (and turned into
 * a smaller JPEG); anything else is embedded as-is and cropped by PowerPoint.
 */
async function fetchImage(url: string, size: { w: number; h: number }): Promise<ImageData | null> {
  let target = url;
  let cropped = false;

  try {
    const parsed = new URL(url);
    if (parsed.hostname.endsWith("imagekit.io")) {
      parsed.searchParams.set("tr", `w-${size.w},h-${size.h},f-jpg,q-85`);
      target = parsed.toString();
      cropped = true;
    }

    const response = await fetch(target, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return null;

    const type = response.headers.get("content-type")?.split(";")[0] ?? "image/png";
    const base64 = Buffer.from(await response.arrayBuffer()).toString("base64");
    return { data: `${type};base64,${base64}`, cropped };
  } catch {
    return null; // a missing picture shouldn't break the whole export
  }
}

function addImage(
  slide: PptxGenJS.Slide,
  image: ImageData,
  box: { x: number; y: number; w: number; h: number },
) {
  if (image.cropped) {
    slide.addImage({ data: image.data, ...box });
    return;
  }
  // Generated images are square — let PowerPoint crop them to fill the box
  slide.addImage({
    data: image.data,
    x: box.x,
    y: box.y,
    w: box.h,
    h: box.h,
    sizing: { type: "cover", w: box.w, h: box.h },
  });
}

function addHeading(slide: PptxGenJS.Slide, title: string, subtitle: string, width = CONTENT_W) {
  slide.addText(title, {
    x: MARGIN,
    y: 0.5,
    w: width,
    h: 0.9,
    fontFace: FONT,
    fontSize: 32,
    bold: true,
    color: C.ink,
    valign: "bottom",
    fit: "shrink",
  });

  if (subtitle) {
    slide.addText(subtitle, {
      x: MARGIN,
      y: 1.45,
      w: width,
      h: 0.7,
      fontFace: FONT,
      fontSize: 16,
      color: C.muted,
      valign: "top",
      fit: "shrink",
    });
  }
}

function bulletRuns(items: string[], fontSize: number, color: string): PptxGenJS.TextProps[] {
  return items.map((item) => ({
    text: item,
    options: { bullet: { indent: 18 }, fontSize, color, paraSpaceAfter: 10, breakLine: true },
  }));
}

/** Title + closing: photo background with a dark overlay, white text. */
function addHeroSlide(
  slide: PptxGenJS.Slide,
  title: string,
  subtitle: string,
  bullets: string[],
  image: ImageData | null,
) {
  if (image) {
    addImage(slide, image, { x: 0, y: 0, w: W, h: H });
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: W,
      h: H,
      fill: { color: "000000", transparency: 45 },
      line: { type: "none" },
    });
  } else {
    slide.background = { color: C.ink };
  }

  slide.addText(title, {
    x: 0.8,
    y: 2.2,
    w: W - 1.6,
    h: 1.5,
    fontFace: FONT,
    fontSize: 48,
    bold: true,
    color: C.white,
    valign: "bottom",
    fit: "shrink",
  });

  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.8,
      y: 3.8,
      w: W - 1.6,
      h: 0.9,
      fontFace: FONT,
      fontSize: 22,
      color: C.white,
      valign: "top",
      fit: "shrink",
    });
  }

  if (bullets.length > 0) {
    slide.addText(bulletRuns(bullets, 18, C.white), {
      x: 0.8,
      y: 4.8,
      w: W - 1.6,
      h: 1.8,
      fontFace: FONT,
      valign: "top",
    });
  }
}

function addLayoutBody(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  resolved: LayoutData,
  image: ImageData | null,
) {
  const top = 2.35;

  switch (resolved.layout) {
    case "title":
    case "closing":
      return; // handled by addHeroSlide

    case "bullets": {
      const textW = image ? 5.9 : CONTENT_W;
      slide.addText(bulletRuns(resolved.data.bullets, 18, C.ink), {
        x: MARGIN,
        y: top,
        w: textW,
        h: H - top - 0.7,
        fontFace: FONT,
        valign: "top",
        fit: "shrink",
      });
      return;
    }

    case "stats": {
      const stats = resolved.data.stats;
      const gap = 0.4;
      const cardW = (CONTENT_W - gap * (stats.length - 1)) / stats.length;
      stats.forEach((stat, index) => {
        const x = MARGIN + index * (cardW + gap);
        slide.addShape("roundRect", {
          x,
          y: top + 0.3,
          w: cardW,
          h: 3.4,
          rectRadius: 0.15,
          fill: { color: C.soft },
          line: { type: "none" },
        });
        slide.addText(stat.value, {
          x: x + 0.3,
          y: top + 0.8,
          w: cardW - 0.6,
          h: 1.4,
          fontFace: FONT,
          fontSize: 54,
          bold: true,
          color: C.accent,
          fit: "shrink",
        });
        slide.addText(stat.label, {
          x: x + 0.3,
          y: top + 2.3,
          w: cardW - 0.6,
          h: 1.2,
          fontFace: FONT,
          fontSize: 16,
          color: C.muted,
          valign: "top",
          fit: "shrink",
        });
      });
      return;
    }

    case "chart": {
      const { chart } = resolved.data;
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: chart.caption,
            labels: chart.points.map((point) => point.label),
            values: chart.points.map((point) => point.value),
          },
        ],
        {
          x: MARGIN,
          y: top,
          w: CONTENT_W,
          h: H - top - 0.5,
          barDir: "col",
          barGapWidthPct: 120,
          chartColors: [C.accent],
          showLegend: false,
          showTitle: true,
          title: chart.unit ? `${chart.caption} (${chart.unit})` : chart.caption,
          titleFontFace: FONT,
          titleFontSize: 14,
          titleColor: C.muted,
          catAxisLabelColor: C.muted,
          catAxisLabelFontFace: FONT,
          catAxisLabelFontSize: 14,
          catAxisLineShow: false,
          valAxisLabelColor: C.muted,
          valAxisLabelFontFace: FONT,
          valAxisLabelFontSize: 12,
          valAxisLineShow: false,
          valGridLine: { color: C.border, size: 1, style: "solid" },
          catGridLine: { style: "none" },
        },
      );
      return;
    }

    case "comparison": {
      const gap = 0.4;
      const cardW = (CONTENT_W - gap) / 2;
      const sides = [
        { side: resolved.data.left, fill: C.soft, x: MARGIN },
        { side: resolved.data.right, fill: C.accentSoft, x: MARGIN + cardW + gap },
      ];
      sides.forEach(({ side, fill, x }, index) => {
        slide.addShape("roundRect", {
          x,
          y: top,
          w: cardW,
          h: 4.5,
          rectRadius: 0.15,
          fill: { color: fill },
          line: index === 1 ? { color: C.accent, width: 1.5 } : { type: "none" },
        });
        slide.addText(side.heading, {
          x: x + 0.35,
          y: top + 0.3,
          w: cardW - 0.7,
          h: 0.7,
          fontFace: FONT,
          fontSize: 22,
          bold: true,
          color: C.ink,
          fit: "shrink",
        });
        slide.addText(bulletRuns(side.points, 16, C.ink), {
          x: x + 0.35,
          y: top + 1.1,
          w: cardW - 0.7,
          h: 3.2,
          fontFace: FONT,
          valign: "top",
          fit: "shrink",
        });
      });
      return;
    }

    case "timeline": {
      const steps = resolved.data.steps;
      const stepW = CONTENT_W / steps.length;
      const railY = top + 1.4;
      slide.addShape("line", {
        x: MARGIN + stepW / 2,
        y: railY,
        w: stepW * (steps.length - 1),
        h: 0,
        line: { color: C.border, width: 2 },
      });
      steps.forEach((step, index) => {
        const centerX = MARGIN + stepW * (index + 0.5);
        slide.addText(step.label, {
          x: centerX - stepW / 2 + 0.1,
          y: railY - 1.0,
          w: stepW - 0.2,
          h: 0.7,
          fontFace: FONT,
          fontSize: 16,
          bold: true,
          color: C.ink,
          align: "center",
          valign: "bottom",
          fit: "shrink",
        });
        slide.addShape("ellipse", {
          x: centerX - 0.16,
          y: railY - 0.16,
          w: 0.32,
          h: 0.32,
          fill: { color: C.accent },
          line: { color: C.surface, width: 2 },
        });
        slide.addText(step.text, {
          x: centerX - stepW / 2 + 0.1,
          y: railY + 0.4,
          w: stepW - 0.2,
          h: 2.2,
          fontFace: FONT,
          fontSize: 14,
          color: C.muted,
          align: "center",
          valign: "top",
          fit: "shrink",
        });
      });
      return;
    }
  }
}

/** Build the .pptx and return it as a Buffer. */
export async function buildDeckPptx(deck: ExportDeck): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = deck.title ?? "Pitch Deck";
  pptx.subject = deck.idea.slice(0, 200);

  const resolvedSlides = deck.slides.map((slide) => ({ slide, resolved: resolveSlide(slide) }));

  // Download all pictures in parallel, cropped to the box each layout puts them in
  const images = await Promise.all(
    resolvedSlides.map(({ slide, resolved }) => {
      if (!slide.imageUrl) return null;
      if (resolved.layout === "title" || resolved.layout === "closing") {
        return fetchImage(slide.imageUrl, FULL_BLEED_PX);
      }
      if (resolved.layout === "bullets") {
        return fetchImage(slide.imageUrl, HALF_PX);
      }
      return null;
    }),
  );

  resolvedSlides.forEach(({ slide, resolved }, index) => {
    const pptSlide = pptx.addSlide();
    pptSlide.background = { color: C.surface };
    const image = images[index];

    if (resolved.layout === "title" || resolved.layout === "closing") {
      addHeroSlide(
        pptSlide,
        slide.title,
        resolved.subtitle,
        resolved.layout === "closing" ? resolved.data.bullets : [],
        image,
      );
    } else {
      const hasSideImage = resolved.layout === "bullets" && image;
      if (hasSideImage) {
        addImage(pptSlide, image, { x: W - 6, y: 0, w: 6, h: H });
      }
      addHeading(pptSlide, slide.title, resolved.subtitle, hasSideImage ? 5.9 : CONTENT_W);
      addLayoutBody(pptx, pptSlide, resolved, image);

      pptSlide.addText(`${index + 1} / ${resolvedSlides.length}`, {
        x: MARGIN,
        y: H - 0.5,
        w: 2,
        h: 0.3,
        fontFace: FONT,
        fontSize: 10,
        color: C.muted,
      });
    }

    if (slide.content) {
      pptSlide.addNotes(slide.content);
    }
  });

  const output = await pptx.write({ outputType: "nodebuffer" });
  return output as Buffer;
}
