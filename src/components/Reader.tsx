"use client";

import {
  ChevronLeft,
  ChevronRight,
  Home,
  Loader2,
  Pause,
  Play,
  Send,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchBookDetail,
  saveReaderProgress,
  type BookDetail,
  type BookImage,
  type SegmentDetail,
  type UserId,
} from "@/lib/client/api";
import { UserSwitcher } from "./UserSwitcher";

function activeIndexFromProgress(book: BookDetail) {
  if (!book.progress) {
    return 0;
  }

  const index = book.segments.findIndex(
    (segment) =>
      segment.chapterIndex === book.progress?.chapterIndex &&
      segment.segmentIndex === book.progress?.segmentIndex,
  );

  return index >= 0 ? index : 0;
}

function estimateSentenceIndex(segment: SegmentDetail, currentTime: number, duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) {
    return 0;
  }

  const totalChars = Math.max(segment.text.length, 1);
  let running = 0;

  for (let index = 0; index < segment.sentences.length; index += 1) {
    running += segment.sentences[index]?.length ?? 0;
    if (currentTime / duration <= running / totalChars) {
      return index;
    }
  }

  return Math.max(segment.sentences.length - 1, 0);
}

const SPEED_OPTIONS = [
  { label: "慢", value: 0.75 },
  { label: "正常", value: 1 },
  { label: "快", value: 1.25 },
  { label: "更快", value: 1.5 },
] as const;

function readStoredSpeechRate() {
  if (typeof window === "undefined") {
    return 1;
  }

  const stored = Number(window.localStorage.getItem("english-reader-speech-rate"));
  return SPEED_OPTIONS.some((option) => option.value === stored) ? stored : 1;
}

function IllustrationGrid({
  images,
  title,
}: {
  images: BookImage[];
  title: string;
}) {
  if (images.length === 0) {
    return null;
  }

  return (
    <div className="mb-5">
      <p className="mb-2 text-sm font-semibold text-slate-600">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {images.map((image) => (
          <figure className="overflow-hidden rounded-md bg-slate-50" key={image.id}>
            <Image
              alt={image.alt || "Book illustration"}
              className="max-h-80 w-full object-contain"
              height={520}
              src={image.url}
              unoptimized
              width={900}
            />
            {image.alt ? (
              <figcaption className="px-3 py-2 text-sm text-slate-500">
                {image.alt}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>
    </div>
  );
}

export function Reader({
  bookId,
  initialUserId,
}: {
  bookId: string;
  initialUserId: UserId;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [userId, setUserId] = useState<UserId>(initialUserId);
  const [book, setBook] = useState<BookDetail | null>(null);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(0);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [replyLoading, setReplyLoading] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);

  useEffect(() => {
    setSpeechRate(readStoredSpeechRate());
  }, []);

  useEffect(() => {
    window.localStorage.setItem("english-reader-speech-rate", String(speechRate));
    if (audioRef.current) {
      audioRef.current.playbackRate = speechRate;
    }
  }, [speechRate]);

  useEffect(() => {
    window.localStorage.setItem("english-reader-user", userId);
    fetchBookDetail(bookId, userId).then((nextBook) => {
      setBook(nextBook);
      setActiveSegmentIndex(activeIndexFromProgress(nextBook));
      setActiveSentenceIndex(nextBook.progress?.sentenceIndex ?? 0);
    });
  }, [bookId, userId]);

  const segment = book?.segments[activeSegmentIndex] ?? null;
  const bookImages = book?.chapters.flatMap((item) => item.images) ?? [];
  const chapter = book?.chapters.find(
    (item) => item.index === segment?.chapterIndex,
  );
  const question = segment?.prep.questions[0];
  const sessionLeft = useSessionTimer();

  useEffect(() => {
    if (!book || !segment) {
      return;
    }

    saveReaderProgress({
      bookId: book.id,
      userId,
      chapterIndex: segment.chapterIndex,
      segmentIndex: segment.segmentIndex,
      sentenceIndex: activeSentenceIndex,
    }).catch(() => undefined);
  }, [activeSentenceIndex, book, segment, userId]);

  useEffect(() => {
    setActiveSentenceIndex(0);
    setReply(null);
    setAnswer("");
    setNotice(null);
    audioRef.current?.pause();
    audioRef.current = null;
    setIsPlaying(false);
  }, [activeSegmentIndex]);

  async function playCurrentSegment() {
    if (!segment) {
      return;
    }

    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioRef.current.play();
        setIsPlaying(true);
      }
      return;
    }

    setAudioLoading(true);
    setNotice(null);

    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ segmentId: segment.id }),
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "无法生成音频");
      }

      const audio = new Audio(payload.audio.url);
      audio.playbackRate = speechRate;
      audioRef.current = audio;
      audio.ontimeupdate = () => {
        setActiveSentenceIndex(
          estimateSentenceIndex(segment, audio.currentTime, audio.duration),
        );
      };
      audio.onended = () => {
        setIsPlaying(false);
        setActiveSentenceIndex(segment.sentences.length - 1);
      };
      await audio.play();
      setIsPlaying(true);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "播放失败");
    } finally {
      setAudioLoading(false);
    }
  }

  function moveSegment(delta: number) {
    if (!book) {
      return;
    }
    setActiveSegmentIndex((current) =>
      Math.min(Math.max(current + delta, 0), book.segments.length - 1),
    );
  }

  async function submitAnswer() {
    if (!segment || !question || !answer.trim()) {
      return;
    }

    setReplyLoading(true);
    setReply(null);

    try {
      const response = await fetch("/api/discuss", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: question.prompt,
          answer,
          segmentText: segment.text,
          childName: userId === "sister" ? "Ivy" : "reader",
        }),
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "讨论回复失败");
      }

      setReply(payload.reply.text);
    } catch (error) {
      setReply(error instanceof Error ? error.message : "讨论回复失败");
    } finally {
      setReplyLoading(false);
    }
  }

  const progressText = useMemo(() => {
    if (!book || !segment) return "";
    return `第 ${segment.chapterIndex + 1} 章 · 第 ${segment.segmentIndex + 1} 段 / 共 ${book.segments.length} 段`;
  }, [book, segment]);

  if (!book) {
    return (
      <main className="grid min-h-screen place-items-center px-4 text-slate-700">
        <div className="flex items-center gap-3 rounded-md bg-white px-5 py-4 shadow-sm">
          <Loader2 aria-hidden="true" className="animate-spin" size={20} />
          正在打开书本...
        </div>
      </main>
    );
  }

  if (!segment) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <Link
          className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600"
          href="/"
        >
          <Home aria-hidden="true" size={16} />
          书架
        </Link>
        <section className="rounded-md border border-rose-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-slate-950">{book.title}</h1>
          <p className="mt-4 leading-7 text-slate-700">
            这本书没有可提取的文字段落，所以当前版本还不能朗读、讲解或讨论它。
          </p>
          {bookImages.length ? (
            <>
              <p className="mt-3 leading-7 text-slate-700">
                我先把 EPUB 里能提取到的图片显示出来；后面加 OCR 后，才可以把图片页转成可朗读的文字。
              </p>
              <div className="mt-5">
                <IllustrationGrid images={bookImages} title="书内图片" />
              </div>
            </>
          ) : (
            <p className="mt-3 leading-7 text-slate-700">
              它看起来是图片版 EPUB，但我没有从文件里提取到可显示的图片。请换一本文字版 EPUB，或后续加入 OCR 支持后再处理它。
            </p>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-4 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <Link
            className="mb-2 inline-flex items-center gap-2 text-sm font-medium text-slate-600"
            href="/"
          >
            <Home aria-hidden="true" size={16} />
            书架
          </Link>
          <h1 className="truncate text-xl font-semibold text-slate-950 sm:text-2xl">
            {book.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {chapter?.title ?? "Reading"} · {progressText}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-md bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm">
            {sessionLeft}
          </div>
          <UserSwitcher userId={userId} onChange={setUserId} />
        </div>
      </header>

      <section className="mt-5 rounded-md border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <IllustrationGrid images={segment.images} title="本章插图" />
        <div className="min-h-64 text-2xl leading-[1.85] text-slate-800 sm:text-3xl sm:leading-[1.9]">
          {segment.sentences.map((sentence, index) => (
            <span
              className={
                index === activeSentenceIndex
                  ? "rounded bg-amber-200 px-1 text-slate-950"
                  : "px-1"
              }
              key={`${segment.id}-${index}`}
            >
              {sentence}{" "}
            </span>
          ))}
        </div>

        {notice ? (
          <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {notice}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="inline-flex h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 disabled:opacity-40"
              disabled={activeSegmentIndex === 0}
              onClick={() => moveSegment(-1)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={18} />
              上一段
            </button>
            <button
              className="inline-flex h-12 items-center gap-2 rounded-md bg-teal-700 px-5 text-sm font-semibold text-white disabled:bg-teal-400"
              disabled={audioLoading}
              onClick={playCurrentSegment}
              type="button"
            >
              {audioLoading ? (
                <Loader2 aria-hidden="true" className="animate-spin" size={19} />
              ) : isPlaying ? (
                <Pause aria-hidden="true" size={19} />
              ) : (
                <Play aria-hidden="true" size={19} />
              )}
              {isPlaying ? "暂停" : "朗读"}
            </button>
            <button
              className="inline-flex h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 disabled:opacity-40"
              disabled={activeSegmentIndex === book.segments.length - 1}
              onClick={() => moveSegment(1)}
              type="button"
            >
              下一段
              <ChevronRight aria-hidden="true" size={18} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-600">语速</span>
            <div className="inline-flex rounded-md border border-slate-200 bg-white p-1 shadow-sm">
              {SPEED_OPTIONS.map((option) => (
                <button
                  className={
                    speechRate === option.value
                      ? "rounded bg-slate-950 px-3 py-1.5 text-sm font-medium text-white"
                      : "rounded px-3 py-1.5 text-sm font-medium text-slate-700"
                  }
                  key={option.value}
                  onClick={() => setSpeechRate(option.value)}
                  type="button"
                >
                  {option.label}
                  <span className="ml-1 text-xs opacity-75">{option.value}x</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          音频由 AI 生成，请把它当作学习辅助声音。
        </p>
      </section>

      <section className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-slate-950">重点词</h2>
          {segment.prep.vocabulary.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-slate-600">
              这一段暂时没有标出生词。
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {segment.prep.vocabulary.map((item) => (
                <div className="rounded-md bg-slate-50 p-3" key={item.term}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-lg font-semibold text-slate-950">
                      {item.term}
                    </p>
                    {item.partOfSpeech ? (
                      <span className="rounded bg-white px-2 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-teal-100">
                        {item.partOfSpeech}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-slate-700">
                    {item.english}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    {item.chinese}
                  </p>
                  {item.note ? (
                    <p className="mt-2 rounded bg-white px-2 py-1.5 text-sm leading-6 text-slate-700">
                      <span className="font-medium text-slate-950">注意：</span>
                      {item.note}
                    </p>
                  ) : null}
                  {item.collocations?.length ? (
                    <div className="mt-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        固定搭配
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {item.collocations.map((phrase) => (
                          <span
                            className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800"
                            key={phrase}
                          >
                            {phrase}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {item.example ? (
                    <p className="mt-2 border-l-2 border-amber-300 pl-2 text-sm leading-6 text-slate-700">
                      <span className="font-medium text-slate-950">原文：</span>
                      {item.example}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-slate-950">讨论</h2>
          <p className="mt-3 text-lg leading-7 text-slate-900">
            {question?.prompt ?? "What did you notice in this part?"}
          </p>
          <textarea
            className="mt-4 min-h-28 w-full resize-y rounded-md border border-slate-300 px-3 py-2 text-base leading-6"
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="可以用英文回答，也可以点 iPad 键盘上的听写麦克风来说。"
            value={answer}
          />
          <button
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white disabled:bg-slate-400"
            disabled={replyLoading || !answer.trim()}
            onClick={submitAnswer}
            type="button"
          >
            {replyLoading ? (
              <Loader2 aria-hidden="true" className="animate-spin" size={17} />
            ) : (
              <Send aria-hidden="true" size={17} />
            )}
            发送
          </button>
          {reply ? (
            <p className="mt-4 rounded-md bg-teal-50 p-3 text-sm leading-6 text-teal-900">
              {reply}
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function useSessionTimer() {
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(current - 1, 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
