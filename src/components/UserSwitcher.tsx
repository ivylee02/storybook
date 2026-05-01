"use client";

import type { UserId } from "@/lib/client/api";

const USERS: Array<{ id: UserId; label: string }> = [
  { id: "sister", label: "妹妹" },
  { id: "brother", label: "哥哥" },
];

export function UserSwitcher({
  userId,
  onChange,
}: {
  userId: UserId;
  onChange: (userId: UserId) => void;
}) {
  return (
    <div className="inline-flex rounded-md border border-slate-200 bg-white p-1 shadow-sm">
      {USERS.map((user) => (
        <button
          className={
            user.id === userId
              ? "rounded bg-slate-950 px-3 py-1.5 text-sm font-medium text-white"
              : "rounded px-3 py-1.5 text-sm font-medium text-slate-700"
          }
          key={user.id}
          onClick={() => onChange(user.id)}
          type="button"
        >
          {user.label}
        </button>
      ))}
    </div>
  );
}

