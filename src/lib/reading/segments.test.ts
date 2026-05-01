import { describe, expect, it } from "vitest";
import { createReadingSegments, splitIntoSentences } from "./segments";

describe("splitIntoSentences", () => {
  it("splits English prose into trimmed sentences", () => {
    const sentences = splitIntoSentences(
      "Jack opened the book. Annie pointed at a picture! Where did the wind come from?",
    );

    expect(sentences).toEqual([
      "Jack opened the book.",
      "Annie pointed at a picture!",
      "Where did the wind come from?",
    ]);
  });

  it("keeps quoted punctuation with the sentence", () => {
    const sentences = splitIntoSentences(
      '"Look!" Annie said. Jack whispered, "Be quiet." Then the tree house spun.',
    );

    expect(sentences).toEqual([
      '"Look!" Annie said.',
      'Jack whispered, "Be quiet."',
      "Then the tree house spun.",
    ]);
  });
});

describe("createReadingSegments", () => {
  it("groups sentences into reading units while avoiding tiny final segments", () => {
    const text = [
      "Sentence one.",
      "Sentence two.",
      "Sentence three.",
      "Sentence four.",
      "Sentence five.",
      "Sentence six.",
      "Sentence seven.",
    ].join(" ");

    const segments = createReadingSegments(text, {
      minSentences: 3,
      maxSentences: 5,
    });

    expect(segments).toEqual([
      {
        index: 0,
        sentences: [
          "Sentence one.",
          "Sentence two.",
          "Sentence three.",
          "Sentence four.",
        ],
        text: "Sentence one. Sentence two. Sentence three. Sentence four.",
      },
      {
        index: 1,
        sentences: ["Sentence five.", "Sentence six.", "Sentence seven."],
        text: "Sentence five. Sentence six. Sentence seven.",
      },
    ]);
  });

  it("returns one segment for short chapter text", () => {
    const segments = createReadingSegments("A little frog jumped. It made Ivy laugh.");

    expect(segments).toEqual([
      {
        index: 0,
        sentences: ["A little frog jumped.", "It made Ivy laugh."],
        text: "A little frog jumped. It made Ivy laugh.",
      },
    ]);
  });
});
