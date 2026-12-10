"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { BossCreature, MinionCreature } from "@/components/creatures";
import { ParticleCanvas, type ParticleCanvasHandle } from "@/components/particle-canvas";
import {
  fetchGameState,
  getSupabase,
  isHost as checkIsHost,
  logEvent,
  openLobby,
  ROOM_CHANNEL,
  simulateAttacks,
  spawnMinions,
  startBattle,
} from "@/lib/supabase";
import { playCountdownBeep, playRoarSound, playVictoryFanfare, playVoice, primeAudio } from "@/lib/sound";
import {
  ADAPT_INTERVAL_MS,
  ELEMENT_META,
  HP_PRESETS,
  LOBBY_COUNTDOWN_SECONDS,
  ZONES,
  ZONE_META,
  type AdaptResponse,
  type BossAdaptation,
  type AttackRow,
  type BroadcastState,
  type GameState,
  type Minion,
  type Zone,
} from "@/types/game";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAX_MINIONS = 5;
type StageShot = { id: number; weapon: string; zone: Zone; aimY: number };

/** Phones can't reach "localhost", so swap it for the laptop's LAN IP in dev. */
async function resolveJoinUrl(): Promise<string> {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) return `${site.replace(/\/$/, "")}/play`;
  const { protocol, hostname, port } = window.location;
  if (LOCAL_HOSTS.has(hostname)) {
    try {
      const res = await fetch("/api/lan-ip", { cache: "no-store" });
      const { ip } = (await res.json()) as { ip: string | null };
      if (ip) return `${protocol}//${ip}${port ? `:${port}` : ""}/play`;
    } catch {
      /* fall through to the current origin */
    }
  }
  return `${window.location.origin}/play`;
}

function formatCountdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type ZoneCounts = Record<Zone, number>;
type AdaptationEntry = { id: string; created_at: string; applied: BossAdaptation; fallback_used: boolean };
const emptyZones = (): ZoneCounts => ({ left: 0, center: 0, right: 0 });

export default function StagePage() {
  const [state, setState] = useState<GameState | null>(null);
  const [playUrl, setPlayUrl] = useState("");
  const [host, setHost] = useState<"checking" | "yes" | "no">("checking");
  const [email, setEmail] = useState("");
  const [loginMsg, setLoginMsg] = useState("");
  const [hpPreset, setHpPreset] = useState<number>(HP_PRESETS[2].hp);
  const [simulate, setSimulate] = useState(false);
  const [players, setPlayers] = useState<ZoneCounts>(emptyZones);
  const [minions, setMinions] = useState<Minion[]>([]);
  const [dps, setDps] = useState(0);
  const [taunt, setTaunt] = useState("");
  const [mvp, setMvp] = useState<{ totals: ZoneCounts; winner: Zone | null } | null>(null);
  const [adaptations, setAdaptations] = useState<AdaptationEntry[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState(0);
  const [shots, setShots] = useState<StageShot[]>([]);

  const stateRef = useRef<GameState | null>(null);
  const particleRef = useRef<ParticleCanvasHandle>(null);
  const minionsRef = useRef<Map<string, Minion>>(new Map());
  const playersRef = useRef<ZoneCounts>(emptyZones());
  const damageLog = useRef<{ t: number; d: number }[]>([]);
  const broadcastRef = useRef<ReturnType<ReturnType<typeof getSupabase>["channel"]> | null>(null);
  const lastSent = useRef("");
  const starting = useRef(false);
  const bossHitSinceTick = useRef(false);

  const totalPlayers = players.left + players.center + players.right;

  // ------------------------------------------------------------ setup

  useEffect(() => {
    resolveJoinUrl().then(setPlayUrl);
    fetchGameState().then((s) => {
      if (s) {
        stateRef.current = s;
        setState(s);
        setTaunt(s.last_taunt);
      }
    });
    const sb = getSupabase();
    const refreshHost = async () => {
      const { data } = await sb.auth.getSession();
      if (!data.session || data.session.user.is_anonymous) {
        setHost("no");
        return;
      }
      setHost((await checkIsHost()) ? "yes" : "no");
    };
    void refreshHost();
    const { data: sub } = sb.auth.onAuthStateChange(() => void refreshHost());
    return () => sub.subscription.unsubscribe();
  }, []);

  const sendMagicLink = async () => {
    setLoginMsg("Sending…");
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.href, shouldCreateUser: true },
    });
    setLoginMsg(error ? `Error: ${error.message}` : "Check your email and open the link on this computer.");
  };

  // Load minions + players, then keep them live.
  const loadPlayers = useCallback(async () => {
    const { data } = await getSupabase().from("players").select("zone");
    const counts = emptyZones();
    (data ?? []).forEach((p: { zone: Zone }) => counts[p.zone]++);
    playersRef.current = counts;
    setPlayers(counts);
  }, []);

  const loadMinions = useCallback(async () => {
    const { data } = await getSupabase().from("minions").select("*").eq("alive", true);
    minionsRef.current = new Map((data as Minion[] | null ?? []).map((m) => [m.id, m]));
    setMinions([...minionsRef.current.values()]);
  }, []);

  useEffect(() => {
    void loadPlayers();
    void loadMinions();
    const sb = getSupabase();
    void sb.from("boss_adaptations")
      .select("id,created_at,applied,fallback_used")
      .order("created_at", { ascending: false })
      .limit(3)
      .then(({ data }) => setAdaptations((data as AdaptationEntry[] | null) ?? []));
    const channel = sb
      .channel("stage-db")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_state" }, ({ new: row }) => {
        const prev = stateRef.current;
        const next = row as GameState;
        stateRef.current = next;
        if (prev && next.boss_form !== prev.boss_form) playRoarSound();
        if (prev && prev.status !== "victory" && next.status === "victory") playVictoryFanfare();
        if (prev && prev.status !== next.status && next.status === "waiting") {
          minionsRef.current.clear();
          setMinions([]);
          setMvp(null);
        }
        if (next.last_taunt !== prev?.last_taunt) setTaunt(next.last_taunt);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attacks" }, ({ new: row }) => {
        const a = row as AttackRow;
        damageLog.current.push({ t: performance.now(), d: a.damage });
        const wingX = a.zone === "left" ? 0.25 : a.zone === "center" ? 0.5 : 0.75;
        const hitY = a.target === "minion" ? 0.82 : 0.42;
        const color = a.element === "water" ? "#60a5fa" : ELEMENT_META[a.element].color;
        particleRef.current?.burst(window.innerWidth * wingX, window.innerHeight * hitY, color, a.damage === 0 ? 4 : 12);
        if (a.target !== "minion") bossHitSinceTick.current = true;
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "minions" }, ({ new: row, eventType }) => {
        if (eventType === "DELETE") {
          minionsRef.current.clear();
        } else {
          const m = row as Minion;
          if (m.alive) minionsRef.current.set(m.id, m);
          else minionsRef.current.delete(m.id);
        }
        setMinions([...minionsRef.current.values()]);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "players" }, () => void loadPlayers())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "boss_adaptations" }, ({ new: row }) => {
        setAdaptations((current) => [row as AdaptationEntry, ...current].slice(0, 3));
      })
      .subscribe();

    // Copy the hot state ref into React at 10 Hz so HP bursts never re-render per attack.
    const hud = window.setInterval(() => {
      if (stateRef.current) setState(stateRef.current);
      if (bossHitSinceTick.current) {
        bossHitSinceTick.current = false;
        setFlash((f) => f + 1);
      }
      const t = performance.now();
      damageLog.current = damageLog.current.filter((x) => t - x.t < 1000);
      setDps(damageLog.current.reduce((s, x) => s + x.d, 0));
      setNow(Date.now());
    }, 100);

    const playerPoll = window.setInterval(() => void loadPlayers(), 5000);

    return () => {
      window.clearInterval(hud);
      window.clearInterval(playerPoll);
      void sb.removeChannel(channel);
    };
  }, [loadPlayers, loadMinions]);

  // ------------------------------------------------------------ host loops

  // Broadcast slim state to phones at 4 Hz (and immediately on important changes).
  useEffect(() => {
    if (host !== "yes") return;
    const sb = getSupabase();
    const ch = sb
      .channel(ROOM_CHANNEL, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "shot" }, ({ payload }) => {
        const shot = payload as { weapon?: string; zone?: Zone; aimY?: number };
        if (!shot.zone || !shot.weapon || !ZONES.includes(shot.zone)) return;
        const next = { id: Date.now() + Math.random(), weapon: shot.weapon, zone: shot.zone, aimY: shot.aimY ?? 0.42 };
        setShots((current) => [...current.slice(-20), next]);
        window.setTimeout(() => setShots((current) => current.filter((item) => item.id !== next.id)), 700);
      })
      .subscribe();
    broadcastRef.current = ch;
    const send = (force: boolean) => {
      const s = stateRef.current;
      if (!s) return;
      const p = playersRef.current;
      const payload: BroadcastState = {
        status: s.status,
        hp: s.hp,
        max_hp: s.max_hp,
        boss_form: s.boss_form,
        boss_title: s.boss_title,
        immune_element: s.immune_element,
        weak_element: s.weak_element,
        target_zone: s.target_zone,
        starts_at: s.starts_at,
        players: p.left + p.center + p.right,
        minions: minionsRef.current.size,
      };
      const key = JSON.stringify(payload);
      if (!force && key === lastSent.current) return;
      lastSent.current = key;
      void ch.send({ type: "broadcast", event: "state", payload });
    };
    const id = window.setInterval(() => send(false), 250);
    const keepalive = window.setInterval(() => send(true), 2000);
    return () => {
      window.clearInterval(id);
      window.clearInterval(keepalive);
      broadcastRef.current = null;
      void sb.removeChannel(ch);
    };
  }, [host]);

  // Lobby countdown: beep the last 5 seconds, auto-start at zero.
  useEffect(() => {
    if (host !== "yes" || state?.status !== "waiting" || !state.starts_at) return;
    const left = Date.parse(state.starts_at) - now;
    const secs = Math.ceil(left / 1000);
    if (left > 0 && secs <= 5 && left % 1000 > 900) playCountdownBeep();
    if (left <= 0 && !starting.current) {
      starting.current = true;
      playCountdownBeep(true);
      void startBattle().finally(() => {
        starting.current = false;
      });
    }
  }, [host, state?.status, state?.starts_at, now]);

  // Keep minions on stage while the battle is active.
  useEffect(() => {
    if (host !== "yes" || state?.status !== "active") return;
    void spawnMinions(MAX_MINIONS);
    const id = window.setInterval(() => void spawnMinions(MAX_MINIONS), 2000);
    return () => window.clearInterval(id);
  }, [host, state?.status]);

  // AI adaptation every 15 s.
  useEffect(() => {
    if (host !== "yes" || state?.status !== "active") return;
    const adapt = async () => {
      const { data, error } = await getSupabase().functions.invoke<AdaptResponse>("boss-adapt");
      if (error || !data || data.skipped || !data.adaptation) return;
      setTaunt(data.adaptation.taunt);
      void playVoice(data.audioBase64, data.adaptation.taunt);
    };
    const id = window.setInterval(() => void adapt(), ADAPT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [host, state?.status]);

  // Simulate 30 players (server-side batch).
  useEffect(() => {
    if (host !== "yes" || !simulate || state?.status !== "active") return;
    const id = window.setInterval(() => void simulateAttacks(30), 1000);
    return () => window.clearInterval(id);
  }, [host, simulate, state?.status]);

  // Victory: MVP zone.
  useEffect(() => {
    if (state?.status !== "victory") return;
    (async () => {
      const { data } = await getSupabase().from("attacks").select("zone, damage");
      const totals = emptyZones();
      (data ?? []).forEach((a: { zone: Zone; damage: number }) => (totals[a.zone] += a.damage));
      const winner = ZONES.reduce<Zone | null>((best, z) => (!best || totals[z] > totals[best] ? z : best), null);
      setMvp({ totals, winner: winner && totals[winner] > 0 ? winner : null });
    })();
  }, [state?.status]);

  // ------------------------------------------------------------ host actions

  const onOpenLobby = async () => {
    primeAudio();
    setSimulate(false);
    const s = await openLobby(hpPreset, LOBBY_COUNTDOWN_SECONDS);
    if (s) {
      stateRef.current = s;
      setState(s);
      setTaunt(s.last_taunt);
      setMvp(null);
      void logEvent("hp_preset", { hp: hpPreset });
    }
  };

  const onStartNow = async () => {
    primeAudio();
    playCountdownBeep(true);
    const s = await startBattle();
    if (s) {
      stateRef.current = s;
      setState(s);
    }
  };

  const onToggleSimulate = () => {
    const next = !simulate;
    setSimulate(next);
    void logEvent(next ? "simulate_on" : "simulate_off");
  };

  // ------------------------------------------------------------ render

  const hpPct = state ? Math.max(0, (state.hp / state.max_hp) * 100) : 100;
  const status = state?.status ?? "waiting";
  const countdown = state?.starts_at ? Date.parse(state.starts_at) - now : 0;

  return (
    <main className="relative h-dvh w-full overflow-hidden" onPointerDown={() => primeAudio()}>
      {/* Arena backdrop (skyline + boss components plug in here) */}
      <section className="absolute inset-0 z-0 bg-gradient-to-b from-[#0a1030] via-[#0b1638] to-night" />

      <svg aria-hidden viewBox="0 0 1440 420" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[38vh] w-full opacity-90">
        <defs>
          <linearGradient id="city-glass" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#183d68"/><stop offset="1" stopColor="#070b1d"/></linearGradient>
          <linearGradient id="city-water" x1="0" x2="1"><stop stopColor="#082642"/><stop offset=".5" stopColor="#17456b"/><stop offset="1" stopColor="#081c39"/></linearGradient>
        </defs>
        <path d="M0 210H90V150H150V225H205V94H284V230H336V173H400V225H456V120H520V240H578V187H634V230H684V112H744V230H794V170H840V230H889V136H947V222H1001V180H1050V225H1104V105H1160V223H1216V156H1272V225H1328V134H1382V220H1440V420H0Z" fill="url(#city-glass)" stroke="#3c83ad" strokeOpacity=".5" strokeWidth="3"/>
        <g fill="#8be9ff" opacity=".55">
          {Array.from({ length: 72 }, (_, i) => <rect key={i} x={110 + (i % 12) * 105} y={252 + Math.floor(i / 12) * 22} width="4" height="8" rx="1" />)}
          {Array.from({ length: 36 }, (_, i) => <rect key={`upper-${i}`} x={220 + (i % 9) * 117} y={132 + Math.floor(i / 9) * 20} width="4" height="7" rx="1" />)}
        </g>
        <g fill="none" stroke="#92dfff" strokeOpacity=".62" strokeWidth="3">
          <path d="M1060 117V48Q1060 30 1078 30H1095Q1113 30 1113 48V117M1120 117V48Q1120 30 1138 30H1155Q1173 30 1173 48V117M1180 117V48Q1180 30 1198 30H1215Q1233 30 1233 48V117" />
          <path d="M1048 47Q1145 3 1245 47L1258 57Q1145 20 1035 57Z" fill="#8be9ff" fillOpacity=".12" />
        </g>
        <path d="M0 317Q360 293 720 317T1440 317V420H0Z" fill="url(#city-water)" opacity=".88" />
        <path d="M0 334Q360 310 720 334T1440 334" fill="none" stroke="#7dd3fc" strokeOpacity=".4" strokeWidth="3" />
      </svg>

      {/* Boss */}
      {status !== "waiting" && (
        <div
          key={flash}
          className="absolute left-1/2 top-[42%] z-10 w-[min(68vw,720px)] -translate-x-1/2 -translate-y-1/2 transition-transform"
          style={{ animation: "pulse-in 120ms ease-out" }}
        >
          {state && <BossCreature form={state.boss_form} />}
        </div>
      )}

      {/* Minions */}
      {status === "active" &&
        minions.map((m) => (
          <div
            key={m.id}
            className="absolute bottom-[18%] z-10 flex flex-col items-center"
            style={{ left: `${m.lane * 100}%`, animation: "minion-bob 1.4s ease-in-out infinite" }}
          >
            <MinionCreature kind={m.kind} />
            <span className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-white/20">
              <span className="block h-full bg-emerald-400" style={{ width: `${(m.hp / m.max_hp) * 100}%` }} />
            </span>
          </div>
        ))}

      {/* Phone shots fly from the player's wing toward their live tilt aim. */}
      {shots.map((shot) => (
        <span
          key={shot.id}
          aria-hidden
          className="pointer-events-none absolute z-[15] text-3xl"
          style={{ left: `${shot.zone === "left" ? 25 : shot.zone === "center" ? 50 : 75}%`, top: `${shot.aimY * 100}%` }}
        >
          <span className="block" style={{ color: shot.weapon === "water" ? "#60a5fa" : ELEMENT_META[shot.weapon as keyof typeof ELEMENT_META]?.color ?? "white", animation: "shot-fly 650ms cubic-bezier(.2,.8,.2,1) both" }}>✦</span>
        </span>
      ))}
      <ParticleCanvas ref={particleRef} />

      {/* Top HUD */}
      {status !== "waiting" && (
        <header className="absolute inset-x-0 top-0 z-20 p-6">
          <div className="mx-auto max-w-5xl">
            <div className="flex items-end justify-between gap-4">
              <h1 className="text-3xl font-black tracking-wide">{state?.boss_title}</h1>
              <div className="flex items-center gap-3 text-sm">
                {state && state.immune_element !== "none" && (
                  <span className="rounded-full border border-white/30 bg-white/10 px-3 py-1 font-bold">
                    IMMUNE: {ELEMENT_META[state.immune_element].emoji} {ELEMENT_META[state.immune_element].label}
                  </span>
                )}
                <span className="text-white/60">{dps} DPS</span>
              </div>
            </div>
            <div className="mt-2 h-5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-fire to-lightning transition-[width] duration-300"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <p className="mt-1 text-right text-xs text-white/50">
              {state?.hp.toLocaleString()} / {state?.max_hp.toLocaleString()} HP
            </p>
            {taunt && (
              <p className="mx-auto mt-3 max-w-3xl rounded-2xl bg-black/50 px-5 py-3 text-center text-xl italic">
                “{taunt}”
              </p>
            )}
          </div>
        </header>
      )}

      {status === "active" && adaptations.length > 0 && (
        <aside className="absolute bottom-6 left-6 z-20 w-80 rounded-2xl border border-cyan-200/20 bg-[#06111f]/85 p-4 shadow-[0_0_32px_rgba(34,211,238,.12)]">
          <p className="text-xs font-black tracking-[.22em] text-cyan-200">AI ADAPTATION</p>
          <div className="mt-2 space-y-3">
            {adaptations.map((entry, index) => (
              <div key={entry.id} className={index === 0 ? "" : "border-t border-white/10 pt-2 opacity-60"}>
                <p className="text-sm font-black">{entry.applied.boss_title}</p>
                <p className="mt-1 text-xs text-white/70">
                  IMMUNE {ELEMENT_META[entry.applied.immune_element].emoji}
                  <span className="mx-2 text-white/30">·</span>
                  WEAK {ELEMENT_META[entry.applied.weak_element].emoji}
                </p>
                {index === 0 && <p className="mt-1 text-xs text-cyan-100/80">{entry.fallback_used ? "Fallback adaptation" : "AI learned from your attacks"}</p>}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Lobby */}
      {status === "waiting" && (
        <section className="absolute inset-0 z-20 flex items-center justify-center gap-16 p-10">
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-black">
            {playUrl ? <QRCodeSVG value={playUrl} size={320} /> : <div className="h-80 w-80" />}
            <p className="text-2xl font-black">Scan to join the battle</p>
            <p className="font-mono text-sm text-black/60">{playUrl}</p>
          </div>
          <div className="flex max-w-md flex-col gap-6">
            <h1 className="text-6xl font-black leading-tight">
              The Room <span className="text-fire">vs</span> The AI
            </h1>
            <div>
              <p className="text-sm tracking-widest text-white/50">BATTLE STARTS IN</p>
              <p className="font-mono text-8xl font-black">{state?.starts_at ? formatCountdown(countdown) : "--:--"}</p>
            </div>
            <div>
              <p className="text-4xl font-black">{totalPlayers} players joined</p>
              <div className="mt-2 flex gap-4 text-white/70">
                {ZONES.map((z) => (
                  <span key={z}>
                    {ZONE_META[z].label}: <b>{players[z]}</b>
                  </span>
                ))}
              </div>
            </div>
            {host === "yes" && (
              <button
                onClick={() => void onStartNow()}
                className="rounded-2xl bg-fire px-8 py-5 text-2xl font-black text-black hover:brightness-110"
              >
                ▶ Start now
              </button>
            )}
          </div>
        </section>
      )}

      {/* Victory overlay */}
      {status === "victory" && (
        <section className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-black/75 text-center">
          <p className="text-8xl">🏆</p>
          <h2 className="text-7xl font-black">VICTORY!</h2>
          {mvp?.winner && (
            <p className="text-3xl">
              MVP: <b className="text-lightning">{ZONE_META[mvp.winner].label}</b>
            </p>
          )}
          {mvp && (
            <div className="flex gap-8 text-xl text-white/70">
              {ZONES.map((z) => (
                <span key={z}>
                  {ZONE_META[z].label}: {mvp.totals[z].toLocaleString()}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Corner: small QR during battle + host panel */}
      <aside className="absolute bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {status !== "waiting" && playUrl && (
          <div className="rounded-xl bg-white p-2">
            <QRCodeSVG value={playUrl} size={96} />
          </div>
        )}
        <div className="w-72 rounded-2xl bg-black/70 p-3 text-sm">
          {host === "checking" && <p className="text-white/50">Checking host…</p>}
          {host === "no" && (
            <div className="flex flex-col gap-2">
              <p className="text-white/60">Host login (magic link)</p>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="host email"
                className="rounded-lg bg-white/10 px-3 py-2 outline-none"
              />
              <button onClick={() => void sendMagicLink()} className="rounded-lg bg-white/15 py-2 font-bold">
                Send login link
              </button>
              {loginMsg && <p className="text-xs text-white/60">{loginMsg}</p>}
            </div>
          )}
          {host === "yes" && (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <select
                  value={hpPreset}
                  onChange={(e) => setHpPreset(Number(e.target.value))}
                  className="flex-1 rounded-lg bg-white/10 px-2 py-2"
                >
                  {HP_PRESETS.map((p) => (
                    <option key={p.hp} value={p.hp} className="text-black">
                      {p.label} · {p.hp.toLocaleString()} HP
                    </option>
                  ))}
                </select>
                <button onClick={() => void onOpenLobby()} className="rounded-lg bg-white/15 px-3 font-bold">
                  New lobby
                </button>
              </div>
              <button
                onClick={onToggleSimulate}
                disabled={status !== "active"}
                className={`rounded-lg py-2 font-bold ${simulate ? "bg-emerald-500 text-black" : "bg-white/10"}`}
              >
                {simulate ? "Simulating 30 players…" : "Simulate 30 players"}
              </button>
              <button
                onClick={() => void getSupabase().auth.signOut()}
                className="text-xs text-white/40 underline"
              >
                sign out
              </button>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
}
