export function StatusPill({ status }: { status: string }) {
  const ready = status === "ready";

  return (
    <span
      className={
        ready
          ? "rounded-full bg-teal-100 px-2.5 py-1 text-xs font-medium text-teal-800"
          : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800"
      }
    >
      {ready ? "可以阅读" : "备课中"}
    </span>
  );
}

