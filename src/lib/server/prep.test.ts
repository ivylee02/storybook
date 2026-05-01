import { describe, expect, it } from "vitest";
import { createFallbackPrep, normalizeSegmentPrep } from "./prep";

describe("createFallbackPrep", () => {
  it("creates practical vocabulary cards with part of speech, notes, collocations, and examples", () => {
    const prep = createFallbackPrep(
      "The children laughed across the bright room. They laughed with Mom.",
    );

    expect(prep.vocabulary[0]).toEqual(
      expect.objectContaining({
        term: "children",
        partOfSpeech: "noun",
        english: "children means more than one child.",
        chinese: "children 是 child 的复数，意思是孩子们。",
        note: "Singular: child. Plural: children.",
        collocations: ["children play", "children read"],
        example: "The children laughed across the bright room.",
      }),
    );
    expect(prep.vocabulary).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          term: "laughed",
          partOfSpeech: "verb",
          note: "Past tense of laugh. The -ed ending tells us it already happened.",
          collocations: ["laugh at something", "laugh with someone"],
          example: "The children laughed across the bright room.",
        }),
        expect.objectContaining({
          term: "across",
          partOfSpeech: "preposition",
          note: "Across shows movement from one side to the other side.",
          collocations: ["go across", "run across", "look across"],
        }),
        expect.objectContaining({
          term: "bright",
          partOfSpeech: "adjective",
          note: "Bright describes something with a lot of light or a happy feeling.",
          collocations: ["bright light", "bright room", "bright smile"],
        }),
      ]),
    );
  });
});

describe("normalizeSegmentPrep", () => {
  it("fills new vocabulary fields for older stored prep records", () => {
    const normalized = normalizeSegmentPrep(
      {
        vocabulary: [
          {
            term: "laughed",
            english: "laughed is an important word from this part of the story.",
            chinese: "laughed 是这一段里的重点词。",
          },
        ],
        phrases: [],
        grammar: [],
        questions: [],
      },
      "They laughed with Mom.",
    );

    expect(normalized.vocabulary[0]).toEqual(
      expect.objectContaining({
        term: "laughed",
        partOfSpeech: "verb",
        note: "Past tense of laugh. The -ed ending tells us it already happened.",
        collocations: ["laugh at something", "laugh with someone"],
        example: "They laughed with Mom.",
      }),
    );
  });
});
