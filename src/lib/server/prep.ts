export type VocabularyItem = {
  term: string;
  english: string;
  chinese: string;
  partOfSpeech?: string;
  note?: string;
  collocations?: string[];
  example?: string;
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

const WORD_CARDS: Record<
  string,
  Pick<
    Required<VocabularyItem>,
    "english" | "chinese" | "partOfSpeech" | "note" | "collocations"
  >
> = {
  across: {
    english: "across means from one side to the other side.",
    chinese: "across 表示从一边到另一边，或在对面。",
    partOfSpeech: "preposition",
    note: "Across shows movement from one side to the other side.",
    collocations: ["go across", "run across", "look across"],
  },
  bright: {
    english: "bright means full of light or easy to see.",
    chinese: "bright 表示明亮的，也可以表示开心、有精神的。",
    partOfSpeech: "adjective",
    note: "Bright describes something with a lot of light or a happy feeling.",
    collocations: ["bright light", "bright room", "bright smile"],
  },
  children: {
    english: "children means more than one child.",
    chinese: "children 是 child 的复数，意思是孩子们。",
    partOfSpeech: "noun",
    note: "Singular: child. Plural: children.",
    collocations: ["children play", "children read"],
  },
  laughed: {
    english: "laughed means made a happy sound with your voice.",
    chinese: "laughed 是 laugh 的过去式，意思是笑了。",
    partOfSpeech: "verb",
    note: "Past tense of laugh. The -ed ending tells us it already happened.",
    collocations: ["laugh at something", "laugh with someone"],
  },
  smiled: {
    english: "smiled means made a happy face.",
    chinese: "smiled 是 smile 的过去式，意思是微笑了。",
    partOfSpeech: "verb",
    note: "Past tense of smile. Smile ends with e, so we add -d: smile -> smiled.",
    collocations: ["smile at someone", "smile back"],
  },
};

export function createFallbackPrep(text: string): SegmentPrep {
  const candidates = Array.from(
    new Set(
      text
        .toLowerCase()
        .match(/[a-z][a-z'-]{5,}/g)
        ?.filter((word) => !SIMPLE_WORDS.has(word)) ?? [],
    ),
  ).slice(0, 4);

  return {
    vocabulary: candidates.map((term) => createVocabularyCard(term, text)),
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

export function normalizeSegmentPrep(prep: SegmentPrep, segmentText: string): SegmentPrep {
  return {
    ...prep,
    vocabulary: prep.vocabulary.map((item) => {
      const fallback = createVocabularyCard(item.term, segmentText);

      return {
        ...fallback,
        ...item,
        partOfSpeech: item.partOfSpeech ?? fallback.partOfSpeech,
        note: item.note ?? fallback.note,
        collocations: item.collocations ?? fallback.collocations,
        example: item.example ?? fallback.example,
        english: isPlaceholderEnglish(item) ? fallback.english : item.english,
        chinese: isPlaceholderChinese(item) ? fallback.chinese : item.chinese,
      };
    }),
  };
}

function createVocabularyCard(term: string, text: string): VocabularyItem {
  const lower = term.toLowerCase();
  const known = WORD_CARDS[lower] ?? inferVocabularyCard(lower);

  return {
    term: lower,
    english: known.english,
    chinese: known.chinese,
    partOfSpeech: known.partOfSpeech,
    note: known.note,
    collocations: known.collocations,
    example: findExampleSentence(lower, text),
  };
}

function inferVocabularyCard(
  term: string,
): Pick<
  Required<VocabularyItem>,
  "english" | "chinese" | "partOfSpeech" | "note" | "collocations"
> {
  if (term.endsWith("ly")) {
    return {
      english: `${term} tells us how something happens.`,
      chinese: `${term} 常常表示动作发生的方式。`,
      partOfSpeech: "adverb",
      note: "Many words ending in -ly describe how an action happens.",
      collocations: [`move ${term}`, `speak ${term}`],
    };
  }

  if (term.endsWith("ed")) {
    const base = term.replace(/ied$/, "y").replace(/ed$/, "");
    return {
      english: `${term} is a past action word from this part of the story.`,
      chinese: `${term} 是过去发生的动作。`,
      partOfSpeech: "verb",
      note: `Past tense verb. Base form: ${base || term}.`,
      collocations: [`${base || term} today`, `${term} yesterday`],
    };
  }

  if (term.endsWith("ing")) {
    const base = term.replace(/ing$/, "");
    return {
      english: `${term} shows an action happening now or around that time.`,
      chinese: `${term} 表示正在发生或持续的动作。`,
      partOfSpeech: "verb",
      note: `The -ing ending can show an action in progress. Base form: ${base || term}.`,
      collocations: [`is ${term}`, `was ${term}`],
    };
  }

  return {
    english: `${term} is useful for understanding this part of the story.`,
    chinese: `${term} 是理解这一段时可以注意的词。`,
    partOfSpeech: "word",
    note: "Look at how this word works inside the story sentence.",
    collocations: [`${term} in the story`],
  };
}

function findExampleSentence(term: string, text: string) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sentence =
    text
      .match(/[^.!?]+[.!?]+(?:["'”’])?|[^.!?]+$/g)
      ?.map((item) => item.trim())
      .find((item) => new RegExp(`\\b${escaped}\\b`, "i").test(item)) ?? "";

  return sentence;
}

function isPlaceholderEnglish(item: VocabularyItem) {
  return item.english === `${item.term} is an important word from this part of the story.`;
}

function isPlaceholderChinese(item: VocabularyItem) {
  return item.chinese === `${item.term} 是这一段里的重点词。`;
}
