import { Reader } from "@/components/Reader";
import type { UserId } from "@/lib/client/api";

type ReaderPageProps = {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ userId?: string }>;
};

export default async function ReaderPage({ params, searchParams }: ReaderPageProps) {
  const [{ bookId }, query] = await Promise.all([params, searchParams]);
  const initialUserId: UserId = query.userId === "brother" ? "brother" : "sister";

  return <Reader bookId={bookId} initialUserId={initialUserId} />;
}
