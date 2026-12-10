import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DAMAGE,
  type AttackResult,
  type GameState,
  type MinionHitResult,
  type Player,
  type Tool,
  type Weapon,
  type Zone,
} from "@/types/game";

/** Stage -> phones: slim game state (phones subscribe). */
export const ROOM_CHANNEL = "room-broadcast";
/** Phones -> stage: shot effects. Only the stage subscribes; phones send over HTTP without joining. */
export const INPUT_CHANNEL = "room-input";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 50 } },
  });
  return client;
}

/** Silent anonymous sign-in for players: no UI, reuses the stored session on reload. */
export async function ensureAnonSession(): Promise<string | null> {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signIn, error } = await sb.auth.signInAnonymously();
  if (error) {
    console.error("[auth] anonymous sign-in failed", error.message);
    return null;
  }
  return signIn.user?.id ?? null;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) {
    console.error(`[rpc] ${fn}`, error.message);
    return null;
  }
  return data as T;
}

export async function fetchGameState(): Promise<GameState | null> {
  const { data, error } = await getSupabase().from("game_state").select("*").eq("id", 1).single();
  if (error) {
    console.error("[db] fetchGameState", error.message);
    return null;
  }
  return data as GameState;
}

export async function fetchMyPlayer(id: string): Promise<Player | null> {
  const { data } = await getSupabase().from("players").select("*").eq("id", id).maybeSingle();
  return (data as Player | null) ?? null;
}

// Player actions
export const joinGame = (zone: Zone) => rpc<Player>("join_game", { p_zone: zone });
export const registerAttack = (weapon: Weapon) => rpc<AttackResult>("register_attack", { p_element: weapon });
export const hitMinion = (weapon: Weapon) => rpc<MinionHitResult>("hit_minion", { p_element: weapon });
export const useTool = (tool: Tool) => rpc<Player>("use_tool", { p_tool: tool });
export const fireUltimate = () => rpc<AttackResult>("fire_ultimate");

// Host actions (stage)
export const isHost = () => rpc<boolean>("is_host");
export const openLobby = (maxHp: number, countdownSeconds: number) =>
  rpc<GameState>("open_lobby", { p_max_hp: maxHp, p_countdown_seconds: countdownSeconds });
export const startBattle = () => rpc<GameState>("start_battle");
export const spawnMinions = (maxAlive: number) => rpc<number>("spawn_minions", { p_max_alive: maxAlive });
export const simulateAttacks = (count: number) => rpc<AttackResult>("simulate_attacks", { p_count: count });
export const logEvent = (type: string, details: Record<string, unknown> = {}) =>
  rpc<null>("log_event", { p_type: type, p_details: details });

/** Local mirror of the SQL boss-damage rule, used for instant optimistic feedback. */
export function computeDamage(
  weapon: Weapon,
  state: Pick<GameState, "immune_element" | "weak_element" | "target_zone">,
  player: Pick<Player, "zone" | "double_until" | "shield_until"> | null,
): number {
  let dmg: number =
    weapon === "water"
      ? DAMAGE.water
      : weapon === state.immune_element
        ? DAMAGE.immune
        : weapon === state.weak_element
          ? DAMAGE.weak
          : DAMAGE.normal;
  const now = Date.now();
  if (player?.double_until && Date.parse(player.double_until) > now) dmg *= 2;
  const shielded = player?.shield_until && Date.parse(player.shield_until) > now;
  if (player && state.target_zone === player.zone && !shielded) dmg = Math.ceil(dmg / 2);
  return dmg;
}
