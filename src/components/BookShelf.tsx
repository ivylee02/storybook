"use client";

import { BookOpen, Library, RefreshCw, Settings } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { fetchBooks, type BookSummary, type UserId } from "@/lib/client/api";
import { StatusPill } from "./StatusPill";
import { UserSwitcher } from "./UserSwitcher";
import { ServerNotice } from "./ServerNotice";

function readStoredUser(): UserId {
  if (typeof window === "undefined") {
    return "sister";
  }

  return window.localStorage.getItem("english-reader-user") === "brother"
    ? "brother"
    : "sister";
}

export function BookShelf() {
  const [userId, setUserId] = useState<UserId>("sister");
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);

  useEffect(() => {
    setUserId(readStoredUser());
  }, []);

  const refreshBooks = useCallback(async (nextUserId = userId) => {
    setLoading(true);
    try {
      const nextBooks = await fetchBooks(nextUserId);
      setBooks(nextBooks);
      setLastLoadedAt(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "书架读取失败");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    window.localStorage.setItem("english-reader-user", userId);
    refreshBooks(userId);
  }, [refreshBooks, userId]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-md bg-teal-700 text-white">
            <Library aria-hidden="true" size={23} />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
              EnglishAI
            </p>
            <h1 className="text-2xl font-semibold text-slate-950 sm:text-3xl">
              书架
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <UserSwitcher userId={userId} onChange={setUserId} />
          <Link
            className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 shadow-sm"
            href="/admin"
          >
            <Settings aria-hidden="true" size={17} />
            管理
          </Link>
        </div>
      </header>
      <ServerNotice />
      <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
        <p>
          书架 API 读取到 <span className="font-semibold">{books.length}</span>{" "}
          本书
          {lastLoadedAt ? ` · ${lastLoadedAt.toLocaleTimeString()}` : ""}
        </p>
        <button
          className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"
          onClick={() => refreshBooks()}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={16} />
          重新读取
        </button>
      </section>

      {loading ? (
        <section className="mt-8 rounded-md border border-slate-200 bg-white p-6 text-slate-600">
          正在读取书架...
        </section>
      ) : error ? (
        <section className="mt-8 rounded-md border border-red-200 bg-red-50 p-6 text-red-700">
          {error}
        </section>
      ) : books.length === 0 ? (
        <section className="mt-8 rounded-md border border-dashed border-slate-300 bg-white p-8 text-slate-700">
          <p className="text-lg font-semibold text-slate-950">还没有书</p>
          <p className="mt-2 max-w-xl text-sm leading-6">
            请在电脑上打开管理页上传 EPUB。iPad 端只负责阅读，不需要导入文件。
          </p>
          <Link
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white"
            href="/admin"
          >
            <Settings aria-hidden="true" size={17} />
            去管理页
          </Link>
        </section>
      ) : (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <Link
              className="group flex min-h-52 flex-col rounded-md border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
              href={`/reader/${book.id}?userId=${userId}`}
              key={book.id}
            >
              <div className="flex gap-4">
                <div className="grid h-28 w-20 shrink-0 place-items-center overflow-hidden rounded bg-slate-100 text-slate-500">
                  {book.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      alt=""
                      className="h-full w-full object-cover"
                      src={book.coverUrl}
                    />
                  ) : (
                    <BookOpen aria-hidden="true" size={28} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-2 text-lg font-semibold leading-6 text-slate-950">
                      {book.title}
                    </h2>
                    <StatusPill status={book.prepStatus} />
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600">
                    {book.author}
                  </p>
                  <p className="mt-4 text-sm text-slate-700">{book.progressLabel}</p>
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between pt-5 text-sm text-slate-500">
                <span>{book.chapterCount} 章</span>
                <span>{book.segmentCount} 段</span>
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
