# AI Pitch Deck

**Describe a startup idea in one sentence and get an investor-ready pitch deck: real slide layouts, charts, AI images, and PowerPoint/PDF export.**

You type an idea, for example *"A B2B SaaS that uses AI to automate invoice reconciliation for mid-size companies"*. An AI agent checks that it is a real idea, then writes a full deck: title, problem, solution, market, product, business model, roadmap and the ask. Each slide gets the layout that fits it best: big numbers, a bar chart, a before/after comparison, a timeline or bullet points with an image. Generation runs in the background, and the page updates as it goes.

When the deck is ready you can edit any slide, have the AI rewrite a single slide ("make it punchier", "show it as big numbers"), get a new image, and download the deck as an editable PowerPoint file or a PDF.

It is a full-stack TypeScript app built with Next.js. It uses the OpenAI Agents SDK with guardrails and structured output, Inngest for background jobs, ImageKit as the image CDN, and Prisma with PostgreSQL.

---

## Key features

| Feature | What it does |
| --- | --- |
| **One-sentence input** | Describe an idea; the agent writes a 7–8 slide deck in a standard investor order, and the app always adds a Thank You slide at the end. |
| **Two-layer idea check** | A free rule-based check (length, word count, repeated characters) runs first, then an AI guardrail rejects gibberish before any slides are written. |
| **Quality guardrail** | A second agent reviews the generated deck (or a regenerated slide) and blocks placeholder text, filler or inappropriate content. |
| **Slide layouts** | `title`, `bullets`, `stats`, `chart`, `comparison`, `timeline` and `closing`. The agent picks one per slide and fills only that layout's fields, validated with Zod. |
| **Real charts** | Market-size slides are drawn as bar charts (Recharts) in the app and as native, editable charts in PowerPoint. |
| **AI images** | Slides that show a picture get one from OpenAI's image model, stored on ImageKit. Chart, stats, comparison and timeline slides skip the image to save cost. |
| **Background generation** | Deck generation runs as an Inngest job split into retryable steps. The viewer polls and shows live status. |
| **Edit any slide** | A form tailored to each layout: title, subtitle, bullet points, numbers, chart values, comparison sides, timeline steps and the image prompt. |
| **Regenerate one slide** | The AI rewrites a single slide in the background, optionally following your instruction, without touching the rest of the deck. |
| **New image** | Generate a fresh picture for a slide from its (editable) image prompt. |
| **PowerPoint export** | Download a 16:9 `.pptx` with the same layouts and colours, native charts and speaker notes. |
| **PDF export** | A print page with one 16:9 slide per page; choose *Save as PDF* in the print dialog. |
| **Dev shortcut** | `USE_PLACEHOLDER_IMAGES=true` uses free stock photos instead of the paid image API. |

---

## Tech stack

**App:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Base UI), Embla Carousel, Recharts

**Backend:** Next.js route handlers, Prisma ORM 7 (with the `pg` adapter), Zod 4

**Data and AI:**
- **PostgreSQL** (e.g. Neon): decks and slides
- **OpenAI Agents SDK**: the deck writer, single-slide writer, idea checker and quality checker agents (`gpt-4.1-mini`), using guardrails and structured output
- **OpenAI Images**: `gpt-image-2.6-flare` at `low` quality for slide illustrations (configurable)
- **ImageKit**: image storage and CDN, including on-the-fly cropping for export
- **Inngest**: background jobs with steps, retries, concurrency limits and failure handlers
- **PptxGenJS**: PowerPoint generation

---

## Architecture

```mermaid
flowchart LR
    U[User] --> C[Next.js pages<br/>create · list · viewer · print]
    C -- "/api/*" --> A[Next.js API routes]

    A --> PG[(PostgreSQL<br/>Prisma)]
    A -- events --> IN[Inngest<br/>background jobs]
    IN -- "/api/inngest" --> A

    IN --> AG[OpenAI Agents<br/>guardrails + structured output]
    IN --> IMG[OpenAI Images]
    IN --> IK[ImageKit CDN]

    A -- "PPTX export" --> PX[PptxGenJS]
    PX --> IK
```

### 1. Generating a deck

```
POST /api/decks  ->  rule-based idea check  ->  Deck row saved (PENDING)  ->  "deck/generate" event
                                                                                  |
                     Inngest job "generate-deck"
                     1. load the deck, mark GENERATING
                     2. run the agent:
                          input guardrail  → rules + AI check that the idea is real
                          agent            → JSON matching PitchDeckSchema (one layout per slide)
                          output guardrail → AI quality review of the whole deck
                     3. normalise each slide to its layout (bad layout data falls back to bullets)
                        and append the Thank You slide
                     4. for each slide: generate an image if its layout shows one
                        → upload to ImageKit → save the slide
                     5. mark COMPLETE  (or FAILED, with the reason saved)
```

The viewer polls `GET /api/decks/:id` every 3 seconds while the deck is generating.

### 2. Slide layouts

OpenAI's strict structured output needs every field present, so the agent returns one flat object per slide with a `layout` plus all layout fields, leaving the unused ones empty. `toSlideDraft` keeps only the fields for the chosen layout and stores them in `Slide.data` (JSON):

| Layout | `data` | Image |
| --- | --- | --- |
| `title` | none (`content` is the tagline) | full-bleed |
| `bullets` | `bullets[]` (1–5) | right half |
| `stats` | `stats[]` of `{ value, label }` (1–3) | none |
| `chart` | `chart: { caption, unit, points[] of { label, value } }` (2–6 points) | none |
| `comparison` | `left` / `right`, each `{ heading, points[] }` | none |
| `timeline` | `steps[]` of `{ label, text }` (2–5) | none |
| `closing` | `bullets[]`, only for the app's Thank You slide | full-bleed |

One Zod schema per layout (`lib/schemas/slide-layouts.ts`) validates agent output, user edits and rendering. Older decks without layout data render as bullet slides.

### 3. Editing and regenerating a slide

- **Edit:** `PATCH /api/slides/:id` validates the fields against the slide's layout schema and saves them.
- **Regenerate:** `POST /api/slides/:id/regenerate` with `mode: "content" | "image"` atomically marks the slide `isRegenerating` (so double clicks can't start two jobs) and sends a `slide/regenerate` event.

```
Inngest job "regenerate-slide" (2 retries, 1 run at a time per slide)
1. load the slide, its deck idea and the other slide titles
2. content mode: the slide-writer agent rewrites it (following the optional instruction),
   checked by the quality guardrail
3. if the layout shows an image: generate a new one and upload it with a unique file name
4. save the slide and clear isRegenerating
on failure: clear isRegenerating and save the reason in regenerateError
```

### 4. Export

- **PowerPoint:** `GET /api/decks/:id/export` builds a 16:9 deck with PptxGenJS. Images are fetched from ImageKit already cropped to each box (`tr=w-…,h-…`), charts are native PowerPoint charts, and each slide's subtitle goes into the speaker notes.
- **PDF:** `/decks/:id/print` renders every slide with the same component as the viewer, one per page (`@page` 13.333 × 7.5 in), and opens the browser's print dialog.

---

## Project structure

```
AI-Pitch-Deck/
├── app/
│   ├── page.tsx                       # Create a deck from an idea
│   ├── decks/
│   │   ├── page.tsx                   # List of decks
│   │   └── [id]/
│   │       ├── page.tsx               # Deck viewer
│   │       └── print/page.tsx         # PDF export (print page)
│   └── api/
│       ├── decks/                     # List / create decks, get one, PPTX export
│       ├── slides/[id]/               # Edit a slide, start regeneration
│       └── inngest/                   # Inngest endpoint
├── components/
│   ├── deck-viewer.tsx                # Carousel, thumbnails, slide actions, export menu
│   ├── create-deck-form.tsx
│   ├── slides/                        # Slide renderer, chart, edit + regenerate dialogs, print bar
│   └── ui/                            # shadcn/ui components
├── lib/
│   ├── agents/                        # Agents, guardrails, shared slide-writing rules
│   ├── inngest/                       # Client + background jobs (generate-deck, regenerate-slide)
│   ├── schemas/                       # Zod: agent output and per-layout slide data
│   ├── export/pptx.ts                 # PowerPoint builder
│   ├── slides/theme.ts                # Slide colours shared by the web view and the PPTX
│   ├── validation/                    # Rule-based idea check
│   ├── openai.ts                      # Image generation (or placeholder photos)
│   ├── imagekit.ts                    # Image upload
│   └── db.ts                          # Prisma client
├── prisma/                            # Schema and migrations
├── scripts/test-agent.ts              # Run the agent on its own, without the app
└── docs/CHAPTERS.md                   # Step-by-step build guide
```

---

## API overview

| Area | Endpoints |
| --- | --- |
| Decks | `GET /api/decks` (list), `POST /api/decks` (create and start generation), `GET /api/decks/:id` (deck with slides) |
| Export | `GET /api/decks/:id/export` (`.pptx` download); PDF via the page `/decks/:id/print` |
| Slides | `PATCH /api/slides/:id` (save edits), `POST /api/slides/:id/regenerate` (`{ mode: "content" \| "image", instruction? }`) |
| Background jobs | `/api/inngest` (Inngest endpoint) |

| Inngest event | Job | Sent by |
| --- | --- | --- |
| `deck/generate` | `generate-deck` | `POST /api/decks` |
| `slide/regenerate` | `regenerate-slide` | `POST /api/slides/:id/regenerate` |

---

## Running it locally

### Prerequisites

- Node.js 20 or later and pnpm
- A PostgreSQL database (a free [Neon](https://neon.tech) database works)
- API keys for OpenAI and ImageKit

### 1. Install and configure

```bash
pnpm install
cp .env.example .env        # then add your keys (see the table below)
```

### 2. Create the database tables

```bash
pnpm db:migrate             # apply migrations
pnpm db:generate            # generate the Prisma client
```

### 3. Start the app and the background jobs

Run these in **two terminals**. Without the second one, decks stay on *Pending*.

```bash
# Terminal 1: the app, http://localhost:3000
pnpm dev

# Terminal 2: Inngest dev server, dashboard at http://localhost:8288
pnpm inngest:dev
```

Open [http://localhost:3000](http://localhost:3000), describe an idea and click **Generate Pitch Deck**.

### Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm inngest:dev` | Inngest dev server and dashboard (localhost:8288) |
| `pnpm db:migrate` | Create and apply Prisma migrations |
| `pnpm db:generate` | Generate the Prisma client |
| `pnpm db:studio` | Browse the database in Prisma Studio |
| `pnpm test:agent "your idea"` | Run the deck agent on its own and print the JSON |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint |

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `OPENAI_API_KEY` | yes | Agents (text) and image generation |
| `IMAGEKIT_PRIVATE_KEY` | yes | Upload slide images to ImageKit |
| `IMAGEKIT_PUBLIC_KEY` / `IMAGEKIT_URL_ENDPOINT` | no | Listed in `.env.example`; not needed by the current code |
| `INNGEST_DEV` | dev only | `1` to use the local Inngest dev server |
| `INNGEST_EVENT_KEY` / `INNGEST_SIGNING_KEY` | production | Connect to Inngest Cloud |
| `USE_PLACEHOLDER_IMAGES` | no | `true` to use free stock photos instead of the paid image API |
| `OPENAI_IMAGE_MODEL` | no | Image model (default `gpt-image-2.6-flare`) |
| `OPENAI_IMAGE_QUALITY` | no | `low` (default), `medium` or `high` |

---

## Deploying

- **Database:** a hosted PostgreSQL database; run `npx prisma migrate deploy` against it.
- **App:** any Node.js host for Next.js (e.g. Vercel). The PPTX export runs on the Node.js runtime.
- **Background jobs:** Inngest Cloud. Set `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`, remove `INNGEST_DEV`, and sync the app's `/api/inngest` URL.

---

## Engineering highlights

- **Guardrails in layers:** free rule-based checks first, then an AI input guardrail that runs *before* the main agent (so junk never costs a full generation), then an AI output guardrail on every deck and regenerated slide.
- **Typed structured output, end to end:** the agent's JSON must match a Zod schema; per-layout schemas then validate agent output, user edits and rendering, with a safe fallback when the model leaves a layout incomplete.
- **Reliable background work:** Inngest jobs split into retryable steps, guardrail failures marked non-retryable, per-slide concurrency limits, and failure handlers that always clear the "regenerating" state.
- **One renderer everywhere:** slides are sized in container-query units, so the same component draws the viewer, the thumbnails and the PDF pages.
- **Exports that stay editable:** PowerPoint files use native charts and text boxes rather than screenshots, with images cropped by the CDN to fit each slide.
- **Cost-aware:** images only for layouts that show them, a placeholder-image mode for development, and `gpt-4.1-mini` / `gpt-image-2.6-flare` (low quality) by default.

---

## Build guide

The app was built step by step; each chapter lists the packages, files and how the parts connect: **[docs/CHAPTERS.md](./docs/CHAPTERS.md)**

---

## Author

**Fazil Shafi Bhat**: [github.com/fazilshafibhat](https://github.com/fazilshafibhat)
