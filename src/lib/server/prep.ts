export type VocabularyItem = {
  term: string;
  english: string;
  chinese: string;
};

export type DiscussionQuestion = {
  type: "fact" | "understanding" | "open";
  prompt: string;
};

export type SegmentPrep = {
  vocabulary: VocabularyItem[];
  phrases: string[];
  grammar: string[];
  questions: DiscussionQuestion[];
};

const SIMPLE_WORDS = new Set([
  "about",
  "after",
  "again",
  "could",
  "every",
  "first",
  "house",
  "little",
  "night",
  "right",
  "small",
  "there",
  "their",
  "these",
  "those",
  "where",
  "which",
  "would",
]);

export function createFallbackPrep(text: string): SegmentPrep {
  const candidates = Array.from(
    new Set(
      text
        .toLowerCase()
        .match(/[a-z][a-z'-]{5,}/g)
        ?.filter((word) => !SIMPLE_WORDS.has(word)) ?? [],
    ),
  ).slice(0, 3);

  return {
    vocabulary: candidates.map((term) => ({
      term,
      english: `${term} is an important word from this part of the story.`,
      chinese: `${term} 是这一段里的重点词。`,
    })),
    phrases: [],
    grammar: [],
    questions: [
      {
        type: "fact",
        prompt: "What happened in this part of the story?",
      },
      {
        type: "understanding",
        prompt: "How do you think the characters felt? Why?",
      },
      {
        type: "open",
        prompt: "What would you do if you were there?",
      },
    ],
  };
}

