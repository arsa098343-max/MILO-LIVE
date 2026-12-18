# MILO LIVE — Meet the world, live.

Social / random video chat website (Stitch design) with a **real Firebase backend**
plus clearly-labelled sample/demo content (sample people, demo-checkout coins/VIP, sample admin stats).

## Architecture

- `index.html` + `styles.css` + `app.js` — 10-page SPA (Home, Login/Signup, Discover,
  Random Video Chat, Messages, Profile+Notifications, Wallet, VIP, Settings, Admin).
  Demo mode works logged out and even if the backend CDN fails to load.
- `backend.js` — ES module, Firebase modular SDK (gstatic CDN 10.12.2), exposes
  `window.MiloBackend`; `app.js` exposes a `window.MiloApp` bridge (session, toasts,
  stage/timer/stream) so existing global `onclick` handlers keep working.
- Firebase project `milo-live-d1ee4`: Auth (Email/Password + Google), Firestore
  (asia-south1). The web `apiKey` in `backend.js` is a public client config, not a secret.

### Firestore collections
- `users/{uid}` — profile `{name,email,country,language,langs,interests,bio,online,lastSeen,blocked[],coins,vip,vipPlan,photo,adminBlocked,createdAt}`; presence heartbeat every 30s. `photo` is a downscaled (≤256px) JPEG data URL, no Storage bucket needed.
- `users/{uid}/transactions/*` — coin/VIP history for that account.
- `follows/{uid}_{targetId}` — follow relationships.
- `chats/{sortedUidPair}/messages/*` — real 1-to-1 messages (live via `onSnapshot`).
- `notifications/*` — follow / message / call-invite notifications.
- `queue/{uid}` — random-matching waiting queue `{uid,name,looking,ts}`.
- `calls/{callId}` — WebRTC signaling `{caller,callee,offer,answer,status,random|direct}`
  with `callerCandidates` / `calleeCandidates` ICE subcollections.
- `reports/*` — report & block submissions.

### How random matching works
1. Logged-in user taps **Start Matching** → camera/mic permission → joins `queue`.
2. Each waiting client polls the queue (4s) and also listens for incoming calls.
3. The first to find a partner **claims both queue docs + creates the call doc with
   the SDP offer in one Firestore transaction**, so two people can't be double-matched.
4. The partner's client sees the ringing call, answers (SDP answer written back),
   ICE candidates are exchanged via subcollections, media flows peer-to-peer
   (Google STUN + OpenRelay TURN). In-call chat uses a WebRTC data channel.
   The stage shows a live status line (waiting → matched/signaling → connecting →
   connected/failed). On ICE failure/disconnect the caller attempts **one ICE
   restart** (new offer via the call doc); if that also fails the UI ends the call
   with a "Match Again" retry. Camera denied/missing falls back to audio-only
   (mic denied → video-only) instead of a dead end. Remote video is
   `playsinline`, unmuted, and `play()` is called on track arrival.
5. **Next** = hang up + rejoin queue. **End/Cancel** = hang up + leave queue.
   Report/Block (with reason) writes a real report, blocks the user, and ends the call.
   Direct 🎥 Video from a real member's card sends a call invite they can accept/decline.

## Coins, VIP, photos, sample people, moderation
- **Coins/VIP persist per real account** in `users/{uid}` (`coins`, `vip`, `vipPlan`):
  wallet buys, gift spend (gift coins are credited to the receiving real user in
  the same transaction) and VIP upgrade all write to Firestore and sync live to
  the header/wallet/profile. Checkout is a **demo** — no real money is charged.
  VIP badge shows on real members in Discover. Logged-out demo balances stay local.
- **Profile photo**: upload in Profile or Settings; the image is downscaled in
  the browser to ≤256px JPEG (~<80KB) and saved to `users/{uid}.photo`; it shows
  in the header avatar, profile, Discover real cards and message threads.
- **Sample people** are hidden by default in Discover when you are logged in and
  real members exist, with a "Show sample people" toggle. Logged out they stay
  visible and labelled SAMPLE.
- **Moderation**: Admin shows **real reports** from Firestore (when logged in)
  with Block user / Suspend / Dismiss actions that update Firestore
  (`reports.status`, `users.adminBlocked`). Admin-blocked users are excluded from
  Discover and matching and cannot start matching. A simple profanity filter
  masks common English/Roman-Urdu abuse words in real messages and call chat.
  Note: there is no admin-role system yet — any logged-in user who opens Admin
  can action reports under the starter rules; add custom claims + tightened
  rules before a public launch.

## Test with 2 accounts / devices
1. Deploy (any static host / Vercel, no build step) and open the site on two
   devices or two browsers (e.g. normal + incognito).
2. Sign up with two different emails (or Google), allow camera/mic on both.
3. Check Discover → **Real members** shows the other account (online dot),
   follow + message each other (messages appear live).
4. On both: Video Chat → **Start Matching**. Within a few seconds you should
   connect with real audio/video; test mute, camera, in-call chat, gift, Next, End.
5. One device alone: matching correctly stays on "Waiting for a real person to join…".
   **Try Demo** still runs the sample-partner demo.

## Limitations (honest)
- **TURN is the free public OpenRelay service** — fine for testing, but it can be
  slow/unavailable; use your own TURN (e.g. Twilio/Metered) for production.
  One ICE-restart retry is attempted automatically on connection failure.
- **Starter Firestore rules** (any authenticated user can read/write) — tighten
  before real launch so users can only touch their own docs/chats/calls; emails
  in `users` are visible to other logged-in users until then.
- Google sign-in requires the deployed domain in Firebase Auth → Authorized domains.
- Coin/VIP checkout is a demo (no real payment gateway); balances/VIP themselves
  are real per account. Admin stats/chart/users table and sample people remain demo.
- Moderation is basic (real report queue + admin block + profanity mask); there
  is no admin-role gating, image/content scanning, or age verification beyond the
  18+ checkbox. Add those before opening to the public. 18+ only.
