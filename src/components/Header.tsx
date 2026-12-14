import Link from "next/link";
import { ThemeButton } from "@/components/ThemeProvider";

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-white/10 bg-brand-900/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-xl font-extrabold">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-ans-yellow text-lg">🎯</span>
          QuizAI
        </Link>
        <nav className="flex items-center gap-2 text-sm font-bold">
          <Link href="/" className="rounded-lg px-3 py-2 hover:bg-white/10">
            Thư viện đề
          </Link>
          <Link href="/import" className="rounded-lg bg-white px-3 py-2 text-brand-700 hover:bg-white/90">
            ✨ Tạo đề bằng AI
          </Link>
          <ThemeButton />
        </nav>
      </div>
    </header>
  );
}
