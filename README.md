# Our Little Cinema — starter MVP

A romantic two-person watch-room starter built with React, Vite and Supabase Realtime.

## What is included
- Private-room style UI, room code and invite URL.
- Shared-password entry screen (starter UI only; not secure authentication).
- Direct video URL support for browser-playable MP4/WebM and some HLS/M3U8 sources.
- YouTube embed loading.
- Realtime room presence, chat, video selection and basic playback events for direct video.
- Responsive dark-romance styling.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Create a Supabase project and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run:
   ```bash
   npm install
   npm run dev
   ```
5. Open the local URL in two browsers/devices and join the same room code.

## Supabase setup
Create a Supabase project. Realtime Broadcast and Presence are used through Supabase Channels. Enable Realtime for the project and make sure the project's Realtime settings permit the channel access needed for your test. This starter uses public broadcast channels and is NOT production-secure.

## Important limitations / next steps
- The shared password is only a client-side gate in this starter. It does not protect the room against a technically skilled visitor. Before public deployment, implement server-side room creation/join validation, hashed passwords, short-lived signed room tokens, rate limits and private Realtime channel authorization/RLS.
- Direct video playback works only when the URL is reachable by the browser and the server permits cross-origin media requests. M3U8/HLS is not guaranteed in every browser; add `hls.js` for broader HLS support.
- YouTube is currently embedded, but synchronized YouTube play/pause/seek is not yet wired to the official YouTube IFrame Player API.
- Arbitrary streaming websites may block iframe embedding or use DRM. This app cannot bypass DRM, access controls or provider restrictions. Use official embeds where permitted.
- The current sync implementation is a starter, not frame-accurate synchronization. A production version should use server timestamps, periodic drift correction and authoritative room state.
- Add a proper two-person room limit and robust identity/session handling before production use.

## Suggested production roadmap
1. Secure room API / Edge Functions and private Realtime authorization.
2. YouTube IFrame Player API synchronization.
3. HLS.js integration for M3U8.
4. Room expiry, reconnect recovery, host permissions and two-member limit.
5. Deploy frontend (e.g. Vercel/Netlify) and configure environment variables.
