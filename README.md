# The Room vs The AI

A room-scale boss battle. Players scan a QR code, choose a wing, tilt their phone up to aim at the boss or down to aim at minions, and tap **SHOOT**. Attacks, health and minions are shared through Supabase.

## Local setup

Requires Node.js 24 and npm 11.

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and anon/publishable key. These browser values are safe to expose when database row-level security is enabled; never put a Supabase service/secret key in a `NEXT_PUBLIC_` variable.
3. In the Supabase dashboard, enable Anonymous sign-ins and Email OTP sign-in.
4. Run `supabase/migrations/20261210000001_init.sql` in the Supabase SQL Editor, or link the project and push it with the Supabase CLI:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

5. Allowlist the host account in the SQL Editor:

   ```sql
   insert into public.game_hosts (email) values ('host@example.com');
   ```

6. Add the local URL to Supabase Auth **URL Configuration → Redirect URLs**. For phones on the same Wi-Fi, add the laptop’s LAN URL too (for example `http://192.168.1.20:3000/**`). Add the deployed HTTPS URL before hosting a public game.
7. Start the app with `npm run dev`. Open `/stage` on the projector laptop; players scan the displayed QR code. The host signs in with the allowlisted email, opens a lobby, and starts the match.

## AI boss function

Deploy `supabase/functions/boss-adapt/index.ts` as the `boss-adapt` Edge Function. The Supabase CLI can deploy it with:

```sh
npx supabase functions deploy boss-adapt
```

Or create/deploy it from **Supabase Dashboard → Edge Functions**. Add `OPENAI_API_KEY` to **Edge Function Secrets** in the Supabase dashboard. Optional secrets are `OPENAI_MODEL` (defaults to `gpt-6-luna`), `OPENAI_TTS_MODEL` (defaults to `tts-1`), and `OPENAI_TTS_VOICE` (defaults to `onyx`).

The function verifies the signed-in user is a host, enforces a 12-second adaptation cooldown, derives immunity/weakness/target-zone from recent attacks, asks the model for a boss form and taunt, updates the game state, then attempts speech synthesis with a three-second timeout. If model generation fails, it applies a deterministic fallback.

## Deploy the web app

Import the repository into Vercel and configure these web-app environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL` (the deployed origin, such as `https://your-game.vercel.app`)

Add the deployment and local development URLs to Supabase Auth redirect URLs. Run `npm run typecheck` and `npm run build` before the demo.

## Demo flow

- `/stage` shows the lobby QR, live player counts, boss battle, minions, damage effects and victory.
- `/play` is the phone controller. Pick a wing, enable motion aim if prompted (or use the aim slider), choose an unlocked weapon, and tap **SHOOT**. Aim up for the boss and down for minions.
- The stage requires an allowlisted email host session to open lobbies, start the battle and run the adaptation loop.
