# MILO LIVE — Meet the world, live.

Social / random video chat website (Stitch design) with a **real Firebase backend**
plus clearly-labelled sample/demo content (sample people, demo coins/VIP/admin).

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
- `users/{uid}` — profile `{name,email,country,language,langs,interests,bio,online,lastSeen,blocked[],createdAt}`; presence heartbeat every 30s.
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
   (STUN: `stun.l.google.com:19302`). In-call chat uses a WebRTC data channel.
5. **Next** = hang up + rejoin queue. **End/Cancel** = hang up + leave queue.
   Report/Block writes a report, blocks the user, and ends the call.
   Direct 🎥 Video from a real member's card sends a call invite they can accept/decline.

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
- **No TURN server** — calls behind strict/symmetric NAT or some mobile networks
  may fail to connect; add a TURN service (e.g. Twilio/Metered) for production.
- **Starter Firestore rules** (any authenticated user can read/write) — tighten
  before real launch so users can only touch their own docs/chats/calls; emails
  in `users` are visible to other logged-in users until then.
- Google sign-in requires the deployed domain in Firebase Auth → Authorized domains.
- Coins, VIP, gifts balance, admin dashboard and sample people remain demo data.
- No moderation tooling beyond report/block records; add admin review + abuse
  controls before opening to the public. 18+ only.
