export type DeckStatus = "PENDING" | "GENERATING" | "COMPLETE" | "FAILED";

export type Slide = {
  id: string;
  order: number;
  title: string;
  content: string;
  imagePrompt: string;
  imageUrl: string | null;
  /** See lib/schemas/slide-layouts.ts — render with resolveSlide() */
  layout: string;
  data: unknown;
  isRegenerating: boolean;
  regenerateError: string | null;
};

export type DeckDetail = {
  id: string;
  idea: string;
  title: string | null;
  status: DeckStatus;
  errorMessage: string | null;
  slides: Slide[];
  createdAt: string;
  updatedAt: string;
};

export type DeckListItem = {
  id: string;
  idea: string;
  title: string | null;
  status: DeckStatus;
  errorMessage: string | null;
  slideCount: number;
  createdAt: string;
  updatedAt: string;
};
