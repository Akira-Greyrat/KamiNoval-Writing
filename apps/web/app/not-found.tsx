import Link from "next/link";

export default function NotFound() {
  return (
    <main className="kv-app-not-found">
      <div className="kv-app-not-found__mist" aria-hidden="true" />
      <span>404</span>
      <p>风把这一页吹进了未命名的章节。</p>
      <h1>这里暂时没有故事。</h1>
      <Link href="/projects">返回项目目录</Link>
    </main>
  );
}
