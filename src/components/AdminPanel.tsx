"use client";

import { Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { deleteBook, fetchBooks, type BookSummary } from "@/lib/client/api";
import { StatusPill } from "./StatusPill";
import { ServerNotice } from "./ServerNotice";

export function AdminPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingBookId, setDeletingBookId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);

  async function refresh({ announce = false }: { announce?: boolean } = {}) {
    setRefreshing(true);
    try {
      setBooks(await fetchBooks("sister"));
      const refreshedAt = new Date();
      setLastRefreshedAt(refreshedAt);
      if (announce) {
        setMessage(`已刷新：${refreshedAt.toLocaleTimeString()}。`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "刷新失败");
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    refresh().catch((err: Error) => setMessage(err.message));
  }, []);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];

    if (!file) {
      setMessage("请选择一个 EPUB 文件。");
      return;
    }

    const formData = new FormData();
    formData.set("file", file);
    setBusy(true);
    setMessage("正在上传并解析...");

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "上传失败");
      }

      if (fileRef.current) {
        fileRef.current.value = "";
      }
      setSelectedFileName(null);
      await refresh();
      setMessage(
        [
          payload.note,
          payload.book.replacedCount
            ? `已替换 ${payload.book.replacedCount} 个旧版本。`
            : null,
          `已导入《${payload.book.title}》。`,
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "上传失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(book: BookSummary) {
    const confirmed = window.confirm(
      `确定删除《${book.title}》吗？这会删除电脑本地保存的书籍、图片、音频缓存和阅读进度。`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingBookId(book.id);
    setMessage(`正在删除《${book.title}》...`);

    try {
      await deleteBook(book.id);
      await refresh();
      setMessage(`已删除《${book.title}》。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除失败");
    } finally {
      setDeletingBookId(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">
            EnglishAI
          </p>
          <h1 className="text-2xl font-semibold text-slate-950 sm:text-3xl">
            管理台
          </h1>
        </div>
        <Link
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm"
          href="/"
        >
          返回书架
        </Link>
      </header>
      <ServerNotice />

      <section className="mt-6 rounded-md border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-950">导入 EPUB</h2>
        <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={handleUpload}>
          <input
            accept=".epub,application/epub+zip,application/zip,application/octet-stream"
            className="sr-only"
            id="epub-upload"
            onChange={(event) => {
              setSelectedFileName(event.target.files?.[0]?.name ?? null);
              setMessage(null);
            }}
            ref={fileRef}
            type="file"
          />
          <label
            className="flex min-h-11 flex-1 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            htmlFor="epub-upload"
          >
            {selectedFileName ?? "选择 EPUB 文件"}
          </label>
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={busy}
            type="submit"
          >
            <Upload aria-hidden="true" size={18} />
            上传
          </button>
        </form>
        {selectedFileName?.toLowerCase().endsWith(".epub.zip") ? (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-800">
            这个文件名显示为 .epub.zip。EPUB 本身就是 ZIP 容器，系统有时会这样显示；如果里面只有一本 EPUB，或 EPUB 内容在一个顶层文件夹里，上传时会自动整理。
          </p>
        ) : null}
        {message ? <p className="mt-3 text-sm text-slate-700">{message}</p> : null}
        <p className="mt-4 text-sm leading-6 text-slate-600">
          API key 请写入电脑上的 <code>.env.local</code> 后重启服务。第一版不在 iPad
          端提供文件导入。
        </p>
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">已导入书籍</h2>
            {lastRefreshedAt ? (
              <p className="mt-1 text-xs text-slate-500">
                最近刷新：{lastRefreshedAt.toLocaleTimeString()}
              </p>
            ) : null}
          </div>
          <button
            className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={refreshing}
            onClick={() => refresh({ announce: true })}
            type="button"
          >
            <RefreshCw
              aria-hidden="true"
              className={refreshing ? "animate-spin" : undefined}
              size={16}
            />
            刷新
          </button>
        </div>
        <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
          {books.length === 0 ? (
            <p className="p-5 text-sm text-slate-600">暂无书籍。</p>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">书名</th>
                  <th className="px-4 py-3 font-medium">作者</th>
                  <th className="px-4 py-3 font-medium">进度</th>
                  <th className="px-4 py-3 font-medium">状态</th>
                  <th className="px-4 py-3 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr className="border-t border-slate-100" key={book.id}>
                    <td className="px-4 py-3 font-medium text-slate-950">
                      {book.title}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{book.author}</td>
                    <td className="px-4 py-3 text-slate-600">{book.progressLabel}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={book.prepStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        className="inline-flex h-9 items-center gap-2 rounded-md border border-rose-200 bg-white px-3 text-sm font-medium text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={deletingBookId === book.id || busy}
                        onClick={() => handleDelete(book)}
                        type="button"
                      >
                        {deletingBookId === book.id ? (
                          <Loader2
                            aria-hidden="true"
                            className="animate-spin"
                            size={16}
                          />
                        ) : (
                          <Trash2 aria-hidden="true" size={16} />
                        )}
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </main>
  );
}
