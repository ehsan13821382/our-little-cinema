# OUR LITTLE CINEMA — synchronized player update

A two-person watch-room starter built with React, Vite and Supabase Realtime.

## Included in this update
- Direct MP4 / WebM / Ogg video playback with a custom control bar.
- Synchronized play, pause, stop, seek, ±10-second skip and playback speed for connected room members.
- A five-second room-leader heartbeat to correct playback drift, plus a state request/response so a participant joining later can receive the current video, subtitle and playback position.
- SRT and WebVTT subtitle upload, shared through the room's Supabase Realtime channel, with font size, text color, background and delay settings.
- Room presence and chat.
- YouTube official embed remains available, but YouTube playback controls are provider-controlled and are not synchronized by this custom control bar.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local` (or `.env`) in the project root.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your Supabase project URL and public anon/publishable key.
4. Run `npm install`, then `npm run dev`.

## Cloudflare Workers Builds
This project is configured for a Vite build with output directory `dist` and the Wrangler deploy command used by the current Cloudflare Worker project. Set both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Build variables and secrets**, then trigger a fresh build/deployment after changing source files or variables.

## Subtitle sharing
- Supported formats: UTF-8 `.srt` and `.vtt`.
- The subtitle text is broadcast to the other room member; no separate Storage bucket is required.
- For reliability, subtitle files are limited to 180 KB. If the subtitle is larger, split or compress the subtitle file before uploading.
- The subtitle is shared only with participants currently connected to the same Realtime channel. This starter does not persist room state or subtitle files in a database/storage bucket. A participant joining later can receive the active subtitle from an already-connected participant through the state request/response flow.

## Important limitations and security notes
- The shared password is currently only a client-side form gate. It is **not** validated by a server and does not secure the room.
- The room uses public Supabase Realtime broadcast channels in this starter. Do not use this implementation for confidential content or share room links publicly. For production, implement server-side room creation/join validation, hashed passwords, short-lived signed room tokens, private channel authorization/RLS, rate limits and a strict two-member limit.
- Browser autoplay policies can prevent a remote device from starting playback automatically until the user interacts with the page. If remote Play is blocked, tap Play once on that device; subsequent synchronization events can then be applied.
- Synchronization is near-real-time, not frame-accurate. Network delay, browser throttling and different media buffering can cause small offsets.
- HLS/M3U8 playback depends on native browser support in this version. Chrome/Firefox may need an HLS.js integration for broader support.
- YouTube uses its official embedded player and is not synchronized by this custom direct-video control bar. DRM-protected or anti-embed streaming services cannot be bypassed; use official embeds where allowed.
- SRT files should be UTF-8 encoded for Persian characters to display correctly. Subtitle styling depends on browser support for WebVTT cue styling.


## V0.3 interface updates
- Side-by-side watch layout with chat beside the player on desktop; chat moves below the player on narrow screens.
- Quick emoji buttons in chat.
- Softer control interactions and a pause-in-place action (the former Stop action no longer resets playback to 00:00).
- MKV URLs are recognized, but actual playback depends on the browser's supported codecs. For broad compatibility, convert MKV to MP4 using H.264 video + AAC audio. No server-side transcoding is included.
- Playback performance still depends on the source encoding, browser, hardware decoding, and laptop GPU/CPU. This update avoids adding heavy client-side transcoding.
