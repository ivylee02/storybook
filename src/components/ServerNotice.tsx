"use client";

import { Wifi } from "lucide-react";
import { useEffect, useState } from "react";

type ServerInfo = {
  lanUrls: string[];
};

export function ServerNotice() {
  const [origin, setOrigin] = useState("");
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch("/api/server-info")
      .then((response) => response.json())
      .then((payload: ServerInfo) => setServerInfo(payload))
      .catch(() => setServerInfo({ lanUrls: [] }));
  }, []);

  const primaryLanUrl = serverInfo?.lanUrls[0];
  const isLocalhost =
    origin.includes("localhost") || origin.includes("127.0.0.1");

  return (
    <aside className="mt-4 rounded-md border border-teal-200 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-950">
      <div className="flex gap-3">
        <Wifi aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
        <div>
          <p className="font-semibold">当前连接：{origin || "正在检测..."}</p>
          {primaryLanUrl ? (
            <p className="mt-1">
              iPad 请打开{" "}
              <a className="font-semibold underline" href={primaryLanUrl}>
                {primaryLanUrl}
              </a>
              。{isLocalhost ? "不要在 iPad 上使用 localhost。" : ""}
            </p>
          ) : (
            <>
              <p className="mt-1">
                如果你已经在 iPad 上看到这个页面，说明 iPad 已经连到这台电脑。
              </p>
              <p className="mt-1">
                系统没有自动识别到可推荐的 Wi-Fi IP；请以当前浏览器地址栏里的地址为准。
              </p>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
