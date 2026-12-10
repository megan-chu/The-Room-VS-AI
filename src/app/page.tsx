import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Crosshair,
  MonitorPlay,
  ScanLine,
  Smartphone,
  Users,
  Zap,
} from "lucide-react";
import { BossCreature, MinionCreature } from "@/components/creatures";

const skyline = [
  [0, 16], [4, 25], [9, 13], [13, 34], [18, 22], [23, 29], [28, 18],
  [70, 23], [75, 34], [80, 17], [85, 29], [90, 21], [95, 31],
];

const stars = [
  [8, 17], [18, 11], [30, 23], [43, 10], [56, 18], [68, 8], [80, 21], [92, 12],
  [13, 35], [35, 32], [61, 31], [87, 37], [24, 47], [73, 45],
];

export default function Home() {
  return (
    <main className="min-h-dvh overflow-hidden bg-[#05070f] text-white">
      <section className="relative isolate min-h-[880px] min-h-[100svh] overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 -z-20"
          style={{
            background:
              "radial-gradient(ellipse at 25% 48%, rgba(19,105,139,.28), transparent 40%), radial-gradient(ellipse at 82% 35%, rgba(255,75,35,.17), transparent 35%), linear-gradient(180deg, #080c19 0%, #071321 55%, #03070d 100%)",
          }}
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(131,195,220,.035)_1px,transparent_1px),linear-gradient(90deg,rgba(131,195,220,.035)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:linear-gradient(to_bottom,black,transparent_82%)]" />
        {stars.map(([x, y], index) => (
          <i
            aria-hidden
            key={index}
            className="absolute h-1 w-1 rounded-full bg-cyan-100/65 shadow-[0_0_12px_rgba(103,232,249,.9)]"
            style={{ left: `${x}%`, top: `${y}%` }}
          />
        ))}

        <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" className="flex items-center gap-3" aria-label="The Room vs The AI home">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-orange-300/20 bg-orange-400/10 text-fire">
              <Zap size={20} fill="currentColor" />
            </span>
            <span className="text-sm font-black leading-tight tracking-wide sm:text-base">THE ROOM<br className="sm:hidden" /> VS THE AI</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs font-bold tracking-[.2em] text-cyan-100/60 sm:flex">
              <i className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> ROOM-SCALE ARCADE
            </span>
            <Link href="/stage" className="rounded-full border border-white/15 px-4 py-2 text-xs font-bold text-white/75 transition hover:border-white/40 hover:text-white">
              PROJECTOR <ArrowRight className="ml-1 inline" size={14} />
            </Link>
          </div>
        </header>

        <div className="relative mx-auto grid min-h-[calc(100svh-80px)] w-full max-w-7xl grid-cols-1 items-center gap-0 px-5 pb-32 pt-5 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:px-12 lg:pb-40 lg:pt-0">
          <div className="relative z-20 order-1 max-w-2xl pt-6 lg:order-2 lg:pl-6 lg:pt-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-100/15 bg-cyan-100/[.06] px-3 py-1.5 text-[10px] font-black tracking-[.24em] text-cyan-100/80 sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-fire shadow-[0_0_10px_#ff5a1f]" />
              ONE ROOM. ONE VERY ANGRY AI.
            </div>
            <h1 className="mt-5 text-[clamp(3.3rem,9vw,7rem)] font-black leading-[.83] tracking-[-.075em]">
              THE ROOM
              <span className="mt-2 block text-fire drop-shadow-[0_0_28px_rgba(255,90,31,.28)]">VS THE AI</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-200/70 sm:text-xl">
              A giant monster is coming for the room. Grab your phone, pick a side, and help everyone take it down.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/play"
                className="group flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-fire px-6 text-base font-black text-[#160a04] shadow-[0_10px_40px_rgba(255,90,31,.22)] transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 sm:min-w-56"
              >
                <Smartphone size={19} /> JOIN THE FIGHT <ArrowRight className="transition group-hover:translate-x-1" size={18} />
              </Link>
              <a href="#how-it-works" className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[.04] px-6 text-sm font-bold text-white/80 transition hover:bg-white/[.08]">
                SEE HOW IT WORKS <ArrowDown size={16} />
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-xs font-semibold text-slate-300/50 sm:text-sm">
              <span className="flex items-center gap-2"><Users size={15} className="text-cyan-200/70" /> Everyone plays together</span>
              <span className="flex items-center gap-2"><ScanLine size={15} className="text-cyan-200/70" /> No app download</span>
            </div>
          </div>

          <div className="relative order-2 mx-auto mt-[-20px] h-[390px] w-full max-w-[620px] lg:order-1 lg:mt-0 lg:h-[610px] lg:max-w-none">
            <div aria-hidden className="absolute left-[10%] top-[16%] h-[65%] w-[80%] rounded-full bg-cyan-500/10 blur-[75px]" />
            <div className="absolute left-1/2 top-[5%] z-10 w-[118%] max-w-[760px] -translate-x-1/2 drop-shadow-[0_24px_55px_rgba(0,0,0,.75)] sm:top-[-1%]">
              <BossCreature form="kraken" />
            </div>
            <div aria-hidden className="absolute inset-x-0 bottom-[12%] z-0 h-px bg-gradient-to-r from-transparent via-cyan-200/50 to-transparent shadow-[0_0_25px_rgba(34,211,238,.5)]" />
            <div aria-hidden className="absolute inset-x-0 bottom-[12%] z-0 h-[36%] bg-gradient-to-b from-cyan-500/[.09] to-transparent" />

            <div aria-hidden className="absolute inset-x-0 bottom-[12%] z-0 h-[39%] opacity-75">
              {skyline.map(([x, height], index) => (
                <span key={index} className="absolute bottom-0 w-[4.2%] border-t border-cyan-100/20 bg-gradient-to-b from-[#17334a] to-[#09111d]" style={{ left: `${x}%`, height: `${height}%` }}>
                  <i className="absolute inset-x-1 top-2 h-px bg-cyan-100/15" />
                  <i className="absolute left-1/3 top-1/3 h-1 w-1 bg-cyan-100/40 shadow-[0_0_7px_rgba(103,232,249,.7)]" />
                  <i className="absolute right-1/4 top-2/3 h-1 w-1 bg-orange-200/40" />
                </span>
              ))}
              <div className="absolute bottom-0 left-[34%] h-[83%] w-[5%] bg-[#10263b]" />
              <div className="absolute bottom-0 left-[43%] h-[95%] w-[5%] bg-[#10263b]" />
              <div className="absolute bottom-0 left-[52%] h-[82%] w-[5%] bg-[#10263b]" />
              <div className="absolute bottom-[82%] left-[32%] h-[4%] w-[27%] rounded-full border border-cyan-100/20 bg-[#183954] shadow-[0_0_18px_rgba(34,211,238,.2)]" />
            </div>

            <div className="absolute inset-x-[-4%] bottom-[2%] z-20 flex items-end justify-around sm:inset-x-[1%]">
              {[0.72, 1, 1.22, 0.85, 1.14, 0.78, 1.05, 0.88].map((scale, index) => (
                <span key={index} className={`origin-bottom ${index > 3 ? "hidden sm:block" : ""}`} style={{ transform: `scale(${scale}) translateY(${index % 2 ? 7 : 0}px)`, opacity: 0.72 + (index % 3) * 0.09 }}>
                  <MinionCreature kind="crab" />
                </span>
              ))}
            </div>
            <div className="absolute bottom-[17%] left-1/2 z-30 -translate-x-1/2 rounded-full border border-orange-200/25 bg-[#130e12]/75 px-4 py-2 text-[9px] font-black tracking-[.25em] text-orange-100/80 backdrop-blur sm:text-[10px]">
              MARINA BAY IS UNDER ATTACK
            </div>
            <div className="absolute right-[2%] top-[20%] z-20 hidden items-center gap-2 rounded-xl border border-white/10 bg-[#08111d]/70 px-3 py-2 text-[10px] font-bold tracking-widest text-white/60 backdrop-blur sm:flex">
              <Crosshair size={14} className="text-fire" /> TARGET LOCKED
            </div>
          </div>
        </div>

        <a href="#how-it-works" aria-label="Scroll to how it works" className="absolute bottom-6 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-2 text-[10px] font-bold tracking-[.28em] text-white/35 transition hover:text-white/70 sm:flex">
          THE ROOM FIGHTS AS ONE <ArrowDown size={13} />
        </a>
      </section>

      <section id="how-it-works" className="relative border-t border-white/[.07] bg-[#080c14] px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-black tracking-[.28em] text-cyan-200/60">A CO-OP ARCADE FOR THE WHOLE ROOM</p>
            <h2 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">Scan in. Lock on. Fight back.</h2>
            <p className="mt-4 text-base leading-relaxed text-white/55 sm:text-lg">The projector is the battlefield. Your phone is the controller. Every shot hits the same monster on the big screen.</p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { number: "01", icon: ScanLine, title: "Join the room", copy: "Scan the stage QR code with your phone. Choose a wing and you are in." },
              { number: "02", icon: Crosshair, title: "Aim and fire", copy: "Tilt to aim, tap to shoot. Take out the charging minions or hit the boss." },
              { number: "03", icon: Zap, title: "Outsmart the AI", copy: "The boss studies the room's attacks and mutates. Switch tactics together." },
            ].map(({ number, icon: Icon, title, copy }) => (
              <article key={number} className="group rounded-3xl border border-white/[.08] bg-white/[.025] p-6 transition hover:border-cyan-100/20 hover:bg-white/[.04] sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black tracking-[.2em] text-fire">{number}</span>
                  <Icon size={20} className="text-cyan-100/65 transition group-hover:text-cyan-100" />
                </div>
                <h3 className="mt-7 text-xl font-black">{title}</h3>
                <p className="mt-2 leading-relaxed text-white/50">{copy}</p>
              </article>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-3xl border border-orange-200/15 bg-gradient-to-r from-orange-400/[.09] to-transparent p-6 sm:flex-row sm:items-center sm:p-8">
            <div>
              <p className="text-xs font-black tracking-[.22em] text-orange-100/70">READY WHEN YOU ARE</p>
              <h3 className="mt-2 text-2xl font-black sm:text-3xl">The monster is already here.</h3>
            </div>
            <Link href="/play" className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-fire px-5 font-black text-[#160a04] transition hover:brightness-110">
              ENTER THE BATTLE <ArrowRight size={17} />
            </Link>
          </div>
          <footer className="mt-12 flex flex-col justify-between gap-3 border-t border-white/[.07] pt-6 text-xs font-semibold text-white/30 sm:flex-row">
            <span>THE ROOM VS THE AI</span>
            <span>One room. One boss. Everyone fights.</span>
            <Link href="/stage" className="transition hover:text-white/70"><MonitorPlay className="mr-1 inline" size={13} /> Open projector view</Link>
          </footer>
        </div>
      </section>
    </main>
  );
}
