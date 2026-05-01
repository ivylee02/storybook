export type ReadingSegment = {
  index: number;
  sentences: string[];
  text: string;
};

export type SegmentOptions = {
  minSentences?: number;
  maxSentences?: number;
};

const ATTRIBUTION_PATTERN =
  /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+(said|asked|whispered|shouted|cried|called|answered|replied)\b/i;

export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return [];
  }

  const rawSentences =
    normalized.match(/[^.!?]+[.!?]+(?:["'”’])?|[^.!?]+$/g) ?? [];
  const sentences: string[] = [];

  for (const rawSentence of rawSentences) {
    const sentence = rawSentence.trim();
    const previous = sentences.at(-1);

    if (
      previous &&
      /^["'“‘].+[.!?]["'”’]$/.test(previous) &&
      ATTRIBUTION_PATTERN.test(sentence)
    ) {
      sentences[sentences.length - 1] = `${previous} ${sentence}`;
    } else if (sentence) {
      sentences.push(sentence);
    }
  }

  return sentences;
}

export function createReadingSegments(
  text: string,
  options: SegmentOptions = {},
): ReadingSegment[] {
  const minSentences = options.minSentences ?? 3;
  const maxSentences = options.maxSentences ?? 5;
  const sentences = splitIntoSentences(text);

  if (sentences.length === 0) {
    return [];
  }

  if (sentences.length <= maxSentences) {
    return [
      {
        index: 0,
        sentences,
        text: sentences.join(" "),
      },
    ];
  }

  const segments: ReadingSegment[] = [];
  let cursor = 0;

  while (cursor < sentences.length) {
    const remaining = sentences.length - cursor;
    let size = Math.min(maxSentences, remaining);
    const remainder = remaining - size;

    if (remainder > 0 && remainder < minSentences) {
      size = remaining - minSentences;
    }

    const segmentSentences = sentences.slice(cursor, cursor + size);
    segments.push({
      index: segments.length,
      sentences: segmentSentences,
      text: segmentSentences.join(" "),
    });
    cursor += size;
  }

  return segments;
}

