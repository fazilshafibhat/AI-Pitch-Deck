import { Inngest } from "inngest";

export type InngestEvents = {
  "deck/generate": {
    data: {
      deckId: string;
    };
  };
  "slide/regenerate": {
    data: {
      slideId: string;
      /** "content" = rewrite the slide (and its image); "image" = new image only */
      mode: "content" | "image";
      instruction?: string;
    };
  };
};

export const inngest = new Inngest({
  id: "ai-pitch-deck",
});
