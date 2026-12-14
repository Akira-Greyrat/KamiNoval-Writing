"use client";

import { useEffect } from "react";

type RecoverableError = Error & { digest?: string };

function errorSummary(error?: RecoverableError) {
  const message = error?.message?.replace(/\s+/gu, " ").trim();

  if (!message) return "页面处理时发生了意外错误。";
  return message.length > 280 ? `${message.slice(0, 277)}...` : message;
}

export function ErrorRecoveryPage({
  error,
  reset,
}: {
  error?: RecoverableError;
  reset?: () => void;
}) {
  useEffect(() => {
    if (error) console.error("KamiNoval page error", error);
  }, [error]);

  return (
    <main className="kv-app-not-found kv-app-error" role="alert">
      <div className="kv-app-not-found__mist" aria-hidden="true" />
      <span>404</span>
      <p>这一页暂时无法打开，但你的本地项目数据没有被更改。</p>
      <h1>页面遇到了一个错误。</h1>
      <p className="kv-app-error__summary">{errorSummary(error)}</p>
      {error?.digest ? <code className="kv-app-error__digest">错误标识：{error.digest}</code> : null}
      <div className="kv-app-error__actions">
        {reset ? <button type="button" onClick={reset}>重试</button> : null}
        <a href="/projects">返回项目目录</a>
      </div>
    </main>
  );
}
