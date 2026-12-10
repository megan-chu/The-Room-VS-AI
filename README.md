# The Room vs The AI

![The Room vs The AI: a kraken over the Marina Bay skyline with an army of crabs marching toward the audience](docs/thumbnail.jpg)

**▶ Play it live: https://the-room-vs-ai.vercel.app** · open [`/stage`](https://the-room-vs-ai.vercel.app/stage) on a big screen, scan the QR with your phone. Built in 90 minutes at Supabase Builder Day Singapore.

The whole room fights one AI boss together. The projector shows a kaiju over the Marina Bay skyline and an army of crabs marching toward the audience. Everyone scans a QR code, no sign-up, and their phone becomes a controller showing the same monsters: **tap the boss or a crab to shoot it**. Every 15 seconds the AI studies how the room is attacking and **mutates**: it goes immune to your favourite element, picks a new form, targets the wing doing the most damage, and taunts you out loud.

## How to play

1. **Host** opens `/stage` on the projector laptop, signs in (email magic link, allowlisted host), picks an HP size and presses **New lobby**.
2. **Players** scan the QR, pick their wing (Left / Center / Right) and wait.
3. Host presses **Start now**. There is no timer; only the host starts the battle.
4. Everyone starts with 💧 **Water**. Killing crabs unlocks 🔥 Fire (2 kills), ❄️ Ice (4) and ⚡ Lightning (6), charges the **MEGA BLAST**, and drops tools (💥 Double damage, 🛡️ Shield, 🌀 Rapid fire).
5. Hit the boss with its **weak** element for critical damage; its **immune** element does nothing. When the boss attacks your wing, your damage is halved unless you use a Shield.
6. Boss HP hits 0: victory screen with the MVP wing.

HP presets: 5,000 (solo / a few players), 25,000, 60,000 (a room of about 60), 150,000.

## How it uses Supabase

| Feature | Supabase |
|---|---|
| Zero-friction players | **Anonymous sign-ins**: each phone gets a real user ID silently |
| Host-only controls | **Email OTP** + `game_hosts` allowlist checked in SQL (`is_host()`) |
| Cheat-proof combat | Tables are read-only to browsers (**RLS**); every write goes through `SECURITY DEFINER` **Postgres functions** (`register_attack`, `hit_minion`, `fire_ultimate`, `use_tool`, `open_lobby`, `start_battle`, `spawn_minions`) with atomic HP updates and a per-player rate limit |
| Live projector | **Realtime Postgres changes** (game state, attacks, minions, players) |
| Phone sync | **Realtime Broadcast**: the stage fans out a slim state twice a second; phones send shots on a stage-only channel |
| The AI | **Edge Function** `boss-adapt`: game rules decide immunity / weakness / target wing; OpenAI `gpt-6-luna` (strict JSON schema) picks the next form and taunt; `tts-1` voices it; deterministic fallback if the model fails |
| Audit trail | `boss_adaptations` (every AI decision with latency) and `game_events` (host actions, victories) |

Stack: Next.js 16, React 19, Tailwind 4, Supabase, OpenAI, Vercel.

## Run it yourself

Requires Node.js 24.

1. `npm ci`
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL and publishable (anon) key.
3. Supabase dashboard: enable **Anonymous sign-ins** and **Email** sign-in.
4. Apply the schema: paste `supabase/migrations/20261210000001_init.sql` into the SQL Editor, or:
   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```
5. Allowlist the host: `insert into public.game_hosts (email) values ('host@example.com');`
6. Deploy the AI function and its secrets:
   ```sh
   npx supabase secrets set OPENAI_API_KEY=sk-... OPENAI_MODEL=gpt-6-luna OPENAI_TTS_MODEL=tts-1 OPENAI_TTS_VOICE=onyx
   npx supabase functions deploy boss-adapt --no-verify-jwt
   ```
   (The function checks the host itself.)
7. Auth → URL Configuration: set the Site URL and add redirect URLs (`http://localhost:3000/**`, your LAN URL, your deployed URL).
8. `npm run dev -- -H 0.0.0.0`, open `http://localhost:3000/stage` on the laptop; phones on the same Wi-Fi scan the QR.

Deploy the web app to Vercel with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and optionally `NEXT_PUBLIC_SITE_URL`. The OpenAI key lives only in Supabase secrets.

## Notes

- Keep the host `/stage` tab open during a battle: it spawns crabs, runs the AI loop and broadcasts state to phones.
- Free-tier Realtime allows about 100 messages/s. Each tap currently costs about 3 Realtime messages at the stage, so very large rooms should use a paid plan (next step: cut this to 1 per tap).
- Boss and crab art is original SVG.
