"use client";

import { cn } from "@/lib/utils";
import { resolveSlide, type LayoutData } from "@/lib/schemas/slide-layouts";
import { SLIDE_THEME } from "@/lib/slides/theme";
import { SlideChart } from "@/components/slides/slide-chart";

type RenderableSlide = {
  title: string;
  content: string;
  imageUrl: string | null;
  layout: string;
  data: unknown;
};

type SlideRendererProps = {
  slide: RenderableSlide;
  /** 1-based position, shown in the corner */
  number?: number;
  total?: number;
  /** Hover tooltips on charts (off for printing) */
  interactive?: boolean;
  className?: string;
};

/**
 * Draws one slide on a 16:9 canvas.
 *
 * All sizes use `cqw` (1% of the slide's width) so the slide scales like a real
 * presentation: the same component is used in the viewer, thumbnails and the
 * print/PDF page.
 */
export function SlideRenderer({
  slide,
  number,
  total,
  interactive = true,
  className,
}: SlideRendererProps) {
  const resolved = resolveSlide(slide);

  return (
    <div
      className={cn(
        "@container relative aspect-video w-full overflow-hidden bg-white font-sans",
        className,
      )}
      style={{ color: SLIDE_THEME.ink }}
    >
      {resolved.layout === "title" || resolved.layout === "closing" ? (
        <HeroSlide
          title={slide.title}
          subtitle={resolved.subtitle}
          bullets={resolved.layout === "closing" ? resolved.data.bullets : []}
          imageUrl={slide.imageUrl}
        />
      ) : (
        <StandardSlide
          title={slide.title}
          subtitle={resolved.subtitle}
          resolved={resolved}
          imageUrl={slide.imageUrl}
          interactive={interactive}
        />
      )}

      {number && total && resolved.layout !== "title" && resolved.layout !== "closing" ? (
        <span
          className="absolute bottom-[2.2cqw] left-[5cqw] text-[1.1cqw] tabular-nums"
          style={{ color: SLIDE_THEME.muted }}
        >
          {number} / {total}
        </span>
      ) : null}
    </div>
  );
}

/** Title and closing slides: full-bleed photo, dark overlay, big white text. */
function HeroSlide({
  title,
  subtitle,
  bullets,
  imageUrl,
}: {
  title: string;
  subtitle: string;
  bullets: string[];
  imageUrl: string | null;
}) {
  return (
    <div className="absolute inset-0" style={{ backgroundColor: SLIDE_THEME.ink }}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : null}
      <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/45 to-black/20" />
      <div className="absolute inset-x-[6cqw] bottom-[7cqw] text-white">
        <h2 className="font-heading text-[5.2cqw] leading-[1.1] font-bold text-balance">
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-[1.5cqw] max-w-[80%] text-[2.1cqw] leading-snug text-white/90">
            {subtitle}
          </p>
        ) : null}
        {bullets.length > 0 ? (
          <ul className="mt-[2cqw] space-y-[0.6cqw] text-[1.6cqw] text-white/85">
            {bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function StandardSlide({
  title,
  subtitle,
  resolved,
  imageUrl,
  interactive,
}: {
  title: string;
  subtitle: string;
  resolved: LayoutData;
  imageUrl: string | null;
  interactive: boolean;
}) {
  const sideImage = resolved.layout === "bullets" && imageUrl ? imageUrl : null;

  return (
    <>
      {sideImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={sideImage}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[45%] object-cover"
        />
      ) : null}

      <div
        className={cn(
          "absolute inset-y-0 left-0 flex flex-col px-[5cqw] pt-[4.5cqw] pb-[5cqw]",
          sideImage ? "w-[55%]" : "w-full",
        )}
      >
        <header className="shrink-0">
          <h2 className="font-heading text-[3.3cqw] leading-tight font-semibold text-balance">
            {title}
          </h2>
          {subtitle ? (
            <p
              className="mt-[0.8cqw] max-w-[90%] text-[1.6cqw] leading-snug"
              style={{ color: SLIDE_THEME.muted }}
            >
              {subtitle}
            </p>
          ) : null}
        </header>

        <div className="mt-[3cqw] min-h-0 flex-1">
          <LayoutBody resolved={resolved} interactive={interactive} />
        </div>
      </div>
    </>
  );
}

function LayoutBody({ resolved, interactive }: { resolved: LayoutData; interactive: boolean }) {
  switch (resolved.layout) {
    case "title":
    case "closing":
      return null;

    case "bullets":
      return (
        <ul className="space-y-[1.4cqw] text-[1.9cqw] leading-snug">
          {resolved.data.bullets.map((bullet, index) => (
            <li key={index} className="flex gap-[1.2cqw]">
              <span
                aria-hidden
                className="mt-[0.75cqw] size-[0.8cqw] shrink-0 rounded-full"
                style={{ backgroundColor: SLIDE_THEME.accent }}
              />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      );

    case "stats": {
      // Long values ("12 months") get a smaller size so they never get cut off
      const longest = Math.max(...resolved.data.stats.map((stat) => stat.value.length));
      const valueSize =
        longest > 9 ? "text-[3.2cqw]" : longest > 6 ? "text-[4cqw]" : "text-[5.2cqw]";

      return (
        <div className="flex h-full items-center">
          <div className="flex w-full items-stretch gap-[2.5cqw]">
          {resolved.data.stats.map((stat, index) => (
            <div
              key={index}
              className="flex min-w-0 flex-1 flex-col justify-center rounded-[1.5cqw] px-[2.5cqw] py-[3cqw]"
              style={{ backgroundColor: SLIDE_THEME.surfaceSoft }}
            >
              <span
                className={cn("leading-none font-semibold wrap-break-word", valueSize)}
                style={{ color: SLIDE_THEME.accent }}
              >
                {stat.value}
              </span>
              <span
                className="mt-[1.5cqw] text-[1.6cqw] leading-snug"
                style={{ color: SLIDE_THEME.muted }}
              >
                {stat.label}
              </span>
            </div>
          ))}
          </div>
        </div>
      );
    }

    case "chart":
      return (
        <figure className="flex h-full flex-col">
          <figcaption
            className="shrink-0 text-[1.4cqw] font-medium"
            style={{ color: SLIDE_THEME.muted }}
          >
            {resolved.data.chart.caption}
            {resolved.data.chart.unit ? ` (${resolved.data.chart.unit})` : ""}
          </figcaption>
          <div className="min-h-0 flex-1">
            <SlideChart chart={resolved.data.chart} interactive={interactive} />
          </div>
        </figure>
      );

    case "comparison":
      return (
        <div className="grid grid-cols-2 gap-[2.5cqw]">
          {[resolved.data.left, resolved.data.right].map((side, index) => (
            <div
              key={index}
              className="rounded-[1.5cqw] px-[2.5cqw] py-[2.2cqw]"
              style={{
                backgroundColor: index === 1 ? SLIDE_THEME.accentSoft : SLIDE_THEME.surfaceSoft,
                boxShadow: index === 1 ? `inset 0 0 0 2px ${SLIDE_THEME.accent}` : undefined,
              }}
            >
              <h3 className="font-heading text-[2.2cqw] font-semibold">{side.heading}</h3>
              <ul className="mt-[1.4cqw] space-y-[1cqw] text-[1.6cqw] leading-snug">
                {side.points.map((point, pointIndex) => (
                  <li key={pointIndex} className="flex gap-[1cqw]">
                    <span aria-hidden style={{ color: SLIDE_THEME.muted }}>
                      {index === 1 ? "✓" : "–"}
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      );

    case "timeline": {
      const steps = resolved.data.steps;
      return (
        <div className="relative flex h-full items-center">
          <div
            aria-hidden
            className="absolute top-1/2 h-[2px] -translate-y-1/2"
            style={{
              backgroundColor: SLIDE_THEME.border,
              left: `${50 / steps.length}%`,
              right: `${50 / steps.length}%`,
            }}
          />
          <ol
            className="relative grid w-full"
            style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
          >
            {steps.map((step, index) => (
              <li key={index} className="flex flex-col items-center px-[1cqw] text-center">
                <span className="flex h-[6cqw] items-end pb-[1.2cqw] text-[1.7cqw] leading-tight font-semibold">
                  {step.label}
                </span>
                <span
                  aria-hidden
                  className="size-[1.8cqw] rounded-full"
                  style={{
                    backgroundColor: SLIDE_THEME.accent,
                    boxShadow: `0 0 0 3px ${SLIDE_THEME.surface}`,
                  }}
                />
                <span
                  className="h-[9cqw] pt-[1.2cqw] text-[1.4cqw] leading-snug"
                  style={{ color: SLIDE_THEME.muted }}
                >
                  {step.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      );
    }
  }
}
