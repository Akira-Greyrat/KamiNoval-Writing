"use client";

import { useEffect, useState } from "react";

import {
  currentDesktopVersion,
  isDesktopRuntime,
  subscribeDesktopRuntime,
} from "../../../lib/desktop-updater";

export function DesktopUpdateSettings() {
  const [version, setVersion] = useState<string | null>(null);
  const [status, setStatus] = useState("正在读取版本信息…");
  const [desktopRuntime, setDesktopRuntime] = useState(isDesktopRuntime);

  useEffect(() => {
    setDesktopRuntime(isDesktopRuntime());
    return subscribeDesktopRuntime(setDesktopRuntime);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void currentDesktopVersion()
      .then((value) => {
        if (cancelled) return;
        setVersion(value);
        setStatus(
          value
            ? "开源版不自动检查更新。请从可信源码构建新版本。"
            : "浏览器版本无需安装桌面更新。",
        );
      })
      .catch(() => {
        if (!cancelled) setStatus("暂时无法读取桌面端版本。");
      });

    return () => {
      cancelled = true;
    };
  }, [desktopRuntime]);

  return (
    <section className="kv-settings-card">
      <h2>版本与更新</h2>
      <div className="kv-settings-card__body kv-desktop-update-settings">
        <div className="kv-settings-row">
          <div>
            <strong>当前版本</strong>
            <p>{version ? `KamiNoval ${version}` : "Web 版"}</p>
          </div>
        </div>
        <p role="status">{status}</p>
      </div>
    </section>
  );
}
