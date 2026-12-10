import Link from "next/link";
import { MonitorPlay, Smartphone } from "lucide-react";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-10 px-6 text-center">
      <div>
        <p className="text-sm tracking-[0.3em] text-white/50">MARINA BAY · LIVE</p>
        <h1 className="mt-3 text-5xl font-black tracking-tight sm:text-7xl">
          The Room <span className="text-fire">vs</span> The AI
        </h1>
        <p className="mt-4 text-white/60">
          Everyone in the room attacks from their phone. The AI watches, adapts and mutates every 15 seconds.
        </p>
      </div>
      <div className="grid w-full gap-4 sm:grid-cols-2">
        <Link
          href="/stage"
          className="flex items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white/5 px-6 py-6 text-xl font-bold transition hover:bg-white/10"
        >
          <MonitorPlay aria-hidden /> Projector view
        </Link>
        <Link
          href="/play"
          className="flex items-center justify-center gap-3 rounded-2xl bg-fire px-6 py-6 text-xl font-bold text-black transition hover:brightness-110"
        >
          <Smartphone aria-hidden /> Phone controller
        </Link>
      </div>
    </main>
  );
}
