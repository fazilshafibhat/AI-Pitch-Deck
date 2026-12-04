import { serve } from "inngest/next";

import { inngest } from "@/lib/inngest/client";
import { generateDeck, regenerateSlide } from "@/lib/inngest/functions";

// Inngest calls this route to run background functions.
// Run `pnpm inngest:dev` alongside `pnpm dev` for local development.
export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [generateDeck, regenerateSlide],
});
