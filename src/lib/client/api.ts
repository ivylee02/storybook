export type BookSummary = {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  prepStatus: string;
  chapterCount: number;
  segmentCount: number;
  progressLabel: string;
  replacedCount?: number;
};

export type DiscussionQuestion = {
  type: "fact" | "understanding" | "open";
  prompt: string;
};

export type BookImage = {
  id: number;
  chapterIndex: number;
  imageIndex: number;
  fileName: string;
  mediaType: string;
  alt: string | null;
  url: string;
};

export type SegmentDetail = {
  id: number;
  chapterIndex: number;
  segmentIndex: number;
  text: string;
  sentences: string[];
  images: BookImage[];
  prep: {
    vocabulary: Array<{
      term: string;
      english: string;
      chinese: string;
      partOfSpeech?: string;
      note?: string;
      collocations?: string[];
      example?: string;
    }>;
    phrases: string[];
    grammar: string[];
    questions: DiscussionQuestion[];
  };
};

export type BookDetail = BookSummary & {
  chapters: Array<{
    index: number;
    title: string;
    href: string;
    text: string;
    images: BookImage[];
  }>;
  segments: SegmentDetail[];
  progress: {
    bookId: string;
    userId: string;
    chapterIndex: number;
    segmentIndex: number;
    sentenceIndex: number;
  } | null;
};

export type UserId = "sister" | "brother";

export async function fetchBooks(userId: UserId): Promise<BookSummary[]> {
  const response = await fetch(`/api/books?userId=${userId}&t=${Date.now()}`, {
    cache: "no-store",
    headers: {
      "cache-control": "no-cache",
    },
  });

  if (!response.ok) {
    throw new Error("Failed to load books");
  }

  return (await response.json()).books;
}

export async function deleteBook(bookId: string): Promise<void> {
  const response = await fetch(`/api/books/${bookId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "删除失败");
  }
}

export async function fetchBookDetail(
  bookId: string,
  userId: UserId,
): Promise<BookDetail> {
  const response = await fetch(`/api/books/${bookId}?userId=${userId}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Failed to load book");
  }

  return (await response.json()).book;
}

export async function saveReaderProgress({
  bookId,
  userId,
  chapterIndex,
  segmentIndex,
  sentenceIndex,
}: {
  bookId: string;
  userId: UserId;
  chapterIndex: number;
  segmentIndex: number;
  sentenceIndex: number;
}) {
  await fetch("/api/progress", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      bookId,
      userId,
      chapterIndex,
      segmentIndex,
      sentenceIndex,
    }),
  });
}
