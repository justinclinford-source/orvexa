# Orvexa public-beta foundation

A separate production-oriented starter for the next phase of Orvexa, based on the choices made: **Supabase + Vercel**, open public registration, and a planned M-Pesa integration. The original `../index.html` and admin preview remain demos; this project is the connected-backend foundation.

## What is scaffolded
- Next.js app suitable for Vercel.
- Supabase email/password sign-up and sign-in UI (requires configured project and email confirmation settings).
- Database-backed chronological public feed and post creation.
- Initial Postgres schema for profiles, posts, follows, likes, comments, communities, private conversations, marketplace listings/orders, safety reports, and account restrictions.
- Row Level Security policies, an admin-role table, and a separate staff-only `/admin` users console.
- Admin actions verify the signed-in user against `admin_users` on the server; suspend/disable/restore actions use server-only Supabase admin credentials and record an audit event.
- No service-role, payment, or provider credentials are committed.

## Run locally
1. Create a Supabase project.
2. Run `supabase/migrations/001_initial.sql` in Supabase SQL Editor (review it first and apply to a fresh project).
3. Copy `.env.example` to `.env.local`; set the project URL and publishable/anon key. Add the service-role key only to server-side environment settings if you will test the admin console.
4. `npm install`, then `npm run dev`.
5. In Supabase Auth, configure site URL/redirect URLs for local development and your Vercel domain. Enable email confirmation for public signup.
6. Create the first admin only through a trusted server-side/SQL operation after verifying that person's identity; never expose admin privileges in signup metadata.

## Vercel
Import this folder as a project, configure the two `NEXT_PUBLIC_` variables in Vercel, deploy a preview, verify auth redirects and RLS, then attach a domain. Keep secrets in provider environment settings only. Never put a Supabase service-role key in a `NEXT_PUBLIC_` variable or browser bundle.

## M-Pesa and public readiness
M-Pesa is **not connected yet**. Before enabling real payments, create a Safaricom Daraja business app, provision sandbox credentials, define the verified order/pricing workflow, implement server-side STK Push, validate/reconcile callbacks, add idempotency and refunds, and test with a public HTTPS callback. Store Daraja secrets only in a server-side secret manager. Do not accept client-supplied amount or trust a client success screen as proof of payment.

A public launch also needs production moderation staffing and policies, account appeal flows, rate limits/anti-abuse controls, media storage and virus/content checks, privacy/terms/age and data-retention review, backups, observability, incident response, accessibility testing, and load/security testing. Video/live, voice/video calls, creator payouts and end-to-end encryption need additional systems and threat-modeling; they are not represented as complete by this starter.

## Added section workspace
The current source includes section routes for Explore/Discover, Messages, Studio, Communities, Market, Business, News, Creator, Orvexa AI, My Profile, Safety, Create Post, Shorts, and Reels. The existing Live page remains a discovery/coming-soon page. Explore searches member profiles and communities; messaging uses the existing conversation RPC and RLS; communities can be created/joined; profiles can be edited; safety reports can be submitted; marketplace listings can be published and browsed; and public text posts can be created. Shorts and Reels upload MP4/WebM videos to the `orvexa-media` Supabase Storage bucket and distinguish formats in `posts.content_format`.

Apply `supabase/migrations/002_creator_media.sql` after the initial schema to add the video-format field and storage policies. This migration was applied to the configured Supabase project. Videos are publicly readable once published; uploads are constrained to each signed-in user's folder and limited to 100 MB.

## Not connected / still required
- The Vercel production deployment still uses the older GitHub source/archive. These newer section pages are in this local source bundle and have not yet been deployed.
- Orvexa AI needs a selected model provider and a server-side API key; no AI model call is implemented yet.
- Market checkout, orders, and M-Pesa are not connected. Listings are browse/publish only; don't treat them as a purchase flow.
- Short/Reel uploads are enabled at the database/storage layer; enforce moderation, virus scanning, quotas, and abuse controls before opening at scale.
- News currently presents public community posts, not an editorial publishing system. Business uses member-owned marketplace listings, not verified business accounts.
- The starter is not a completed or fully audited social network. Auth flows, RLS, moderation operations, retention policies, privacy/terms, accessibility, rate limits, backups, monitoring, and launch-readiness still need end-to-end review. Live broadcast, calls, payouts and end-to-end encryption remain unimplemented.
