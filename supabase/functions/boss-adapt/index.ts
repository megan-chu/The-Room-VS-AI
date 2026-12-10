import "jsr:@supabase/functions-js/edge-runtime.d.ts";

type Element = "fire" | "ice" | "lightning";
type BossForm = "kraken" | "megalodon" | "kong" | "hydra";
type Zone = "left" | "center" | "right";
type Attack = { element: string; zone: Zone; created_at: string };
type GameState = {
  status: "waiting" | "active" | "victory";
  hp: number;
  max_hp: number;
  boss_form: BossForm;
  last_adapted_at: string | null;
};
type Adaptation = {
  boss_form: BossForm;
  boss_title: string;
  immune_element: Element;
  weak_element: Element;
  target_zone: Zone | "none";
  taunt: string;
};

const MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-6-luna";
const TTS_MODEL = Deno.env.get("OPENAI_TTS_MODEL") ?? "tts-1";
const TTS_VOICE = Deno.env.get("OPENAI_TTS_VOICE") ?? "onyx";
const COOLDOWN_MS = 12_000;
const ELEMENTS: Element[] = ["fire", "ice", "lightning"];
const ZONES: Zone[] = ["left", "center", "right"];
const TITLES: Record<BossForm, string> = {
  kraken: "THE DEEP-SEA KRAKEN",
  megalodon: "MEGALODON APEX",
  kong: "THE ATOMIC TITAN APE",
  hydra: "THE THREE-HEADED HYDRA",
};
const FALLBACK_TAUNTS = [
  "Your little sparks cannot reach the deep!",
  "I have learned your rhythm. Try to keep up!",
  "The city trembles beneath my next form!",
  "Every strike teaches me how to crush you!",
];

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getApiKey(envName: string, jsonEnvName: string) {
  const direct = Deno.env.get(envName);
  if (direct) return direct;
  const entries = Deno.env.get(jsonEnvName);
  if (!entries) return null;
  try {
    return (JSON.parse(entries) as Record<string, string>).default ?? null;
  } catch {
    return null;
  }
}

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const publicKey = getApiKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
const serviceKey = getApiKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");

async function rest<T>(path: string, key: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error(`Supabase request failed (${response.status})`);
  if (response.status === 204) return null as T;
  return (await response.json()) as T;
}

async function verifyHost(authHeader: string) {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/is_host`, {
    method: "POST",
    headers: {
      apikey: publicKey!,
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  return response.ok && (await response.json()) === true;
}

function countBy<T extends string>(rows: T[]) {
  return rows.reduce<Record<string, number>>((counts, key) => {
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function fallbackAdaptation(state: GameState, stats: { elements: Record<string, number>; zones: Record<string, number> }) {
  const currentDamage = ELEMENTS.reduce((sum, element) => sum + (stats.elements[element] ?? 0), 0);
  const immune = currentDamage > 0
    ? [...ELEMENTS].sort((a, b) => (stats.elements[b] ?? 0) - (stats.elements[a] ?? 0))[0]
    : ELEMENTS[(Date.now() / COOLDOWN_MS | 0) % ELEMENTS.length];
  const weak = [...ELEMENTS].filter((element) => element !== immune)
    .sort((a, b) => (stats.elements[a] ?? 0) - (stats.elements[b] ?? 0))[0];
  const zoneCount = ZONES.reduce((sum, zone) => sum + (stats.zones[zone] ?? 0), 0);
  const target = zoneCount
    ? [...ZONES].sort((a, b) => (stats.zones[b] ?? 0) - (stats.zones[a] ?? 0))[0]
    : "none";
  const belowFortyPercent = state.hp / Math.max(1, state.max_hp) < 0.4;
  const forms: BossForm[] = ["kraken", "megalodon", "kong"];
  const currentIndex = forms.indexOf(state.boss_form);
  const form = belowFortyPercent ? "hydra" : forms[(currentIndex + 1 + forms.length) % forms.length];
  return {
    boss_form: form,
    immune_element: immune,
    weak_element: weak,
    target_zone: target,
    taunt: FALLBACK_TAUNTS[Math.floor(Math.random() * FALLBACK_TAUNTS.length)],
  };
}

async function makeAdaptation(
  state: GameState,
  stats: { elements: Record<string, number>; zones: Record<string, number> },
  apiKey: string,
) {
  const fallback = fallbackAdaptation(state, stats);
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(8_000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: "none",
      max_completion_tokens: 180,
      messages: [
        {
          role: "system",
          content: "Choose the next cinematic boss form and write one short, family-friendly taunt for a live room battle in Singapore. Return only the requested JSON. Do not choose immunity, weakness, or target zone; those are fixed by game rules.",
        },
        {
          role: "user",
          content: JSON.stringify({ current_form: state.boss_form, hp_ratio: state.hp / Math.max(1, state.max_hp), forms: Object.keys(TITLES), attacks_last_15_seconds: stats }),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "boss_adaptation",
          strict: true,
          schema: {
            type: "object",
            properties: {
              boss_form: { type: "string", enum: ["kraken", "megalodon", "kong", "hydra"] },
              taunt: { type: "string" },
            },
            required: ["boss_form", "taunt"],
            additionalProperties: false,
          },
        },
      },
    }),
  });
  if (!response.ok) throw new Error(`OpenAI adaptation failed (${response.status})`);
  const raw = await response.json();
  const content = raw.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("OpenAI returned no adaptation JSON");
  const result = JSON.parse(content) as { boss_form?: BossForm; taunt?: string };
  if (!(result.boss_form && result.boss_form in TITLES && typeof result.taunt === "string")) {
    throw new Error("OpenAI adaptation did not match the schema");
  }
  const belowFortyPercent = state.hp / Math.max(1, state.max_hp) < 0.4;
  return {
    raw,
    applied: {
      boss_form: belowFortyPercent
        ? "hydra" as BossForm
        : result.boss_form === state.boss_form ? fallback.boss_form : result.boss_form,
      immune_element: fallback.immune_element,
      weak_element: fallback.weak_element,
      target_zone: fallback.target_zone,
      taunt: result.taunt.slice(0, 180),
    },
  };
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function synthesize(taunt: string, apiKey: string) {
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    signal: AbortSignal.timeout(3_000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: TTS_MODEL, voice: TTS_VOICE, input: taunt, response_format: "mp3" }),
  });
  if (!response.ok) throw new Error(`OpenAI speech failed (${response.status})`);
  return toBase64(new Uint8Array(await response.arrayBuffer()));
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "POST required" }, 405);
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !supabaseUrl || !publicKey || !serviceKey) return json({ error: "Server is not configured" }, 500);
  if (!(await verifyHost(authHeader))) return json({ error: "Host access required" }, 403);

  const stateRows = await rest<GameState[]>("game_state?select=status,hp,max_hp,boss_form,last_adapted_at&id=eq.1", serviceKey);
  const state = stateRows[0];
  if (!state || state.status !== "active") return json({ skipped: true, reason: "game_not_active" });
  if (state.last_adapted_at && Date.now() - Date.parse(state.last_adapted_at) < COOLDOWN_MS) {
    return json({ skipped: true, reason: "cooldown" });
  }

  const claimTime = new Date().toISOString();
  const previousFilter = state.last_adapted_at
    ? `last_adapted_at=eq.${encodeURIComponent(state.last_adapted_at)}`
    : "last_adapted_at=is.null";
  const claimed = await rest<GameState[]>(`game_state?id=eq.1&status=eq.active&${previousFilter}&select=id`, serviceKey, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ last_adapted_at: claimTime }),
  });
  if (!claimed.length) return json({ skipped: true, reason: "already_adapting" });

  const windowStart = new Date(Date.now() - COOLDOWN_MS).toISOString();
  const attacks = await rest<Attack[]>(`attacks?select=element,zone,created_at&created_at=gte.${encodeURIComponent(windowStart)}&target=eq.boss`, serviceKey);
  const stats = {
    elements: countBy(attacks.map((attack) => attack.element)),
    zones: countBy(attacks.map((attack) => attack.zone)),
  };
  const started = performance.now();
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  let rawOutput: unknown = null;
  let applied = fallbackAdaptation(state, stats);
  let fallbackUsed = true;
  if (openAiKey) {
    try {
      const generated = await makeAdaptation(state, stats, openAiKey);
      rawOutput = generated.raw;
      applied = generated.applied;
      fallbackUsed = false;
    } catch (error) {
      console.warn("AI adaptation failed; applying deterministic fallback", error);
    }
  }
  const llmMs = Math.round(performance.now() - started);
  const adaptation: Adaptation = { ...applied, boss_title: TITLES[applied.boss_form] };
  const update = await rest<GameState[]>(`game_state?id=eq.1&status=eq.active&last_adapted_at=eq.${encodeURIComponent(claimTime)}&select=id`, serviceKey, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      boss_form: adaptation.boss_form,
      boss_title: adaptation.boss_title,
      immune_element: adaptation.immune_element,
      weak_element: adaptation.weak_element,
      target_zone: adaptation.target_zone,
      last_taunt: adaptation.taunt,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!update.length) return json({ skipped: true, reason: "game_ended_during_adaptation" });

  let audioBase64: string | null = null;
  let ttsMs: number | null = null;
  if (openAiKey) {
    const ttsStarted = performance.now();
    try {
      audioBase64 = await synthesize(adaptation.taunt, openAiKey);
    } catch (error) {
      console.warn("Boss taunt speech unavailable", error);
    }
    ttsMs = Math.round(performance.now() - ttsStarted);
  }
  await rest<null>("boss_adaptations", serviceKey, {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      window_stats: stats,
      model: fallbackUsed ? "fallback" : MODEL,
      raw_output: rawOutput,
      applied: adaptation,
      taunt: adaptation.taunt,
      llm_ms: llmMs,
      tts_ms: ttsMs,
      tts_ok: audioBase64 !== null,
      fallback_used: fallbackUsed,
    }),
  });

  return json({ adaptation, audioBase64, fallbackUsed });
});
