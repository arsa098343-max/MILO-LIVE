/* MILO LIVE real backend: Firebase Auth + Firestore + WebRTC (Firestore signaling).
   Demo mode in app.js keeps working if this module/CDN fails to load. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, addDoc, query, where, onSnapshot, serverTimestamp, arrayUnion, runTransaction, orderBy, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCZLVaMnbL5LT2ifDCP431uzVFD2k_aCGY",
  authDomain: "milo-live-d1ee4.firebaseapp.com",
  projectId: "milo-live-d1ee4",
  storageBucket: "milo-live-d1ee4.firebasestorage.app",
  messagingSenderId: "300383257205",
  appId: "1:300383257205:web:9da4415f952122f7f22e3c"
};
const ICE = { iceCandidatePoolSize: 10, iceServers: [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302"] },
  { urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp"], username: "openrelayproject", credential: "openrelayproject" }
] };

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = () => window.MiloApp;
const toast = m => app() && app().toast(m);

let auth, db, me = null, myProfile = null;
let unsubs = [], heartbeat = null;
let realUsers = [], followingReal = new Set();
let activeChat = null, chatUnsub = null;
/* call state */
let pc = null, dc = null, callId = null, role = null, partnerUid = null, partnerName = "";
let looking = false, inCall = false, claiming = false, connectedShown = false;
let restartTried = false, lastRestartId = null, disconnectTimer = null;
let pollInt = null, ringTimeout = null, callUnsub = null, candUnsub = null, pendingCands = [], pendingLocalCands = [];
const handledCalls = new Set();

function friendlyError(ex) {
  const c = (ex && ex.code) || "";
  const map = {
    "auth/email-already-in-use": "This email already has an account — try Log in.",
    "auth/invalid-credential": "Wrong email or password.",
    "auth/wrong-password": "Wrong password.",
    "auth/user-not-found": "No account with this email — try Sign up.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
    "auth/popup-blocked": "Popup blocked — allow popups for this site and try again.",
    "auth/network-request-failed": "Network problem — check your connection and retry.",
    "permission-denied": "Backend permission denied. Make sure you are logged in.",
    "unavailable": "Backend temporarily unavailable — retry in a moment."
  };
  return map[c] || (ex && ex.message) || "Something went wrong. Please retry.";
}
function setStatus(t) { const el = $("#backendStatus"); if (el) el.textContent = t; }
const BAD_WORDS = ["fuck","fucking","shit","bitch","bastard","asshole","dick","pussy","whore","slut","madarchod","behenchod","bhenchod","chutiya","harami","randi","kanjar","gaand","lund","kutta","kutti"];
function cleanText(s) { let out = String(s ?? ""); BAD_WORDS.forEach(w => { out = out.replace(new RegExp("\\b" + w + "\\b", "gi"), m => m[0] + "***"); }); return out; }
function callStatus(text, kind) { if (app() && app().setCallStatus) app().setCallStatus(text, kind); }
function myName() { return (myProfile && myProfile.name) || (me && (me.displayName || me.email.split("@")[0])) || "MILO user"; }
function blockedReal() { return (app() && app().getState().blockedReal) || []; }

async function ensureProfile(user, nameOverride) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const name = nameOverride || user.displayName || user.email.split("@")[0].replace(/[._-]/g, " ");
  if (!snap.exists()) {
    myProfile = { name, email: user.email, createdAt: serverTimestamp(), online: true, lastSeen: serverTimestamp(), country: "Pakistan", language: "Urdu", langs: ["Urdu", "English"], interests: ["Music", "Travel"], bio: "New on MILO LIVE 👋", blocked: [], coins: 250, vip: false, vipPlan: null, photo: user.photoURL || null, adminBlocked: false };
    await setDoc(ref, myProfile);
  } else {
    myProfile = snap.data();
    const finalName = nameOverride || myProfile.name || name;
    const patch = { online: true, lastSeen: serverTimestamp(), email: user.email, name: finalName };
    if (typeof myProfile.coins !== "number") patch.coins = 250;
    if (typeof myProfile.vip !== "boolean") patch.vip = false;
    if (myProfile.photo === undefined) patch.photo = user.photoURL || null;
    if (myProfile.adminBlocked === undefined) patch.adminBlocked = false;
    await updateDoc(ref, patch);
    myProfile = { ...myProfile, ...patch, name: finalName };
  }
  if (Array.isArray(myProfile.blocked) && app()) {
    const S = app().getState();
    S.blockedReal = [...new Set([...(S.blockedReal || []), ...myProfile.blocked])];
    app().save();
  }
  if (app() && app().syncWallet) app().syncWallet(typeof myProfile.coins === "number" ? myProfile.coins : 250, !!myProfile.vip, myProfile.photo || null);
  return myProfile;
}
function startPresence() {
  stopPresence();
  const beat = () => { if (me) updateDoc(doc(db, "users", me.uid), { online: true, lastSeen: serverTimestamp() }).catch(() => {}); };
  beat(); heartbeat = setInterval(beat, 30000);
}
function stopPresence() { if (heartbeat) clearInterval(heartbeat); heartbeat = null; }
addEventListener("beforeunload", () => { if (me) updateDoc(doc(db, "users", me.uid), { online: false, lastSeen: serverTimestamp() }).catch(() => {}); });

async function notify(to, type, text) {
  if (!me || !to || to === me.uid) return;
  try { await addDoc(collection(db, "notifications"), { to, from: me.uid, fromName: myName(), type, text, read: false, ts: serverTimestamp() }); } catch (e) {}
}

/* ---------- Wallet / VIP / photo (persisted per real user) ---------- */
async function addTx(amount, label) {
  if (!me) return;
  try { await addDoc(collection(db, "users", me.uid, "transactions"), { t: label, a: amount, ts: serverTimestamp() }); } catch (e) {}
}
async function buyCoins(amount, label) {
  if (!me) throw new Error("Log in first.");
  const ref = doc(db, "users", me.uid);
  const bal = await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const cur = snap.exists() && typeof snap.data().coins === "number" ? snap.data().coins : 250;
    const next = cur + amount;
    tx.update(ref, { coins: next });
    return next;
  });
  await addTx(amount, label);
  if (myProfile) myProfile.coins = bal;
  return bal;
}
async function spendCoins(amount, label, toUid) {
  if (!me) throw new Error("Log in first.");
  const ref = doc(db, "users", me.uid);
  const bal = await runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const cur = snap.exists() && typeof snap.data().coins === "number" ? snap.data().coins : 250;
    if (cur < amount) throw new Error("Not enough coins — top up in Wallet 🪙");
    let toSnap = null;
    if (toUid && toUid !== me.uid) toSnap = await tx.get(doc(db, "users", toUid));
    tx.update(ref, { coins: cur - amount });
    if (toSnap && toSnap.exists()) {
      const toCur = typeof toSnap.data().coins === "number" ? toSnap.data().coins : 250;
      tx.update(doc(db, "users", toUid), { coins: toCur + amount });
    }
    return cur - amount;
  });
  await addTx(-amount, label);
  if (myProfile) myProfile.coins = bal;
  return bal;
}
async function setVip(plan) {
  if (!me) throw new Error("Log in first.");
  await updateDoc(doc(db, "users", me.uid), { vip: true, vipPlan: plan, vipSince: serverTimestamp() });
  if (myProfile) { myProfile.vip = true; myProfile.vipPlan = plan; }
  await addTx(0, plan + " (demo checkout)");
  if (app() && app().syncWallet) app().syncWallet(myProfile && myProfile.coins, true, myProfile && myProfile.photo);
}
async function savePhoto(dataUrl) {
  if (!me) throw new Error("Log in first.");
  if (!dataUrl || dataUrl.length > 140000) throw new Error("Photo too large.");
  await updateDoc(doc(db, "users", me.uid), { photo: dataUrl });
  if (myProfile) myProfile.photo = dataUrl;
}

/* ---------- Discover real users + follow ---------- */
function isOnline(u) {
  if (!u.online) return false;
  const t = u.lastSeen && u.lastSeen.toMillis ? u.lastSeen.toMillis() : 0;
  return !t || (Date.now() - t < 120000);
}
function renderRealUsers() {
  const grid = $("#realGrid"), label = $("#realMembersLabel");
  if (!grid) return;
  if (!me) { grid.innerHTML = '<p class="muted">Log in to see real registered members here.</p>'; if (label) label.textContent = "LOG IN TO SEE"; if (app() && app().setRealCount) app().setRealCount(0); return; }
  if (label) label.textContent = "REAL";
  const q = ($("#fSearch")?.value || "").toLowerCase(), l = $("#fLang")?.value || "", c = $("#fCountry")?.value || "", i = $("#fInterest")?.value || "", o = $("#fOnline")?.checked;
  if (app() && app().setRealCount) app().setRealCount(realUsers.filter(u => u.uid !== me.uid && !u.adminBlocked).length);
  const list = realUsers.filter(u => u.uid !== me.uid && !u.adminBlocked && !blockedReal().includes(u.uid)
    && (!q || ((u.name || "") + " " + (u.interests || []).join(" ")).toLowerCase().includes(q))
    && (!l || (u.langs || [u.language]).includes(l)) && (!c || u.country === c)
    && (!i || (u.interests || []).includes(i)) && (!o || isOnline(u)));
  grid.innerHTML = list.length ? list.map(u => {
    const f = followingReal.has(u.uid), on = isOnline(u);
    return `<article class="glass person">${u.photo ? `<img class="real-photo" src="${esc(u.photo)}" alt="${esc(u.name || "Member")}">` : `<div class="real-avatar">${esc(app().initials(u.name || "?"))}</div>`}<div class="person-body">
      <div class="row-between"><b>${esc(u.name)} ${u.vip ? '<span class="vip-badge">👑 VIP</span>' : ""}</b><span class="${on ? "online" : "offline"}">${on ? "● Online" : "○ Offline"}</span></div>
      <p>${esc(u.country || "")} · ${esc((u.langs || [u.language || ""]).join(" / "))} · REAL member</p><p>${esc(u.bio || "")}</p>
      <div class="tags">${(u.interests || []).map(x => `<span>${esc(x)}</span>`).join("")}</div>
      <div class="cta-row"><button class="btn ${f ? "ghost" : ""}" onclick="realFollow('${u.uid}')">${f ? "Following ✓" : "Follow"}</button>
      <button class="btn ghost" onclick="openRealThread('${u.uid}')">Message</button>
      <button class="btn coral" onclick="realVideoCall('${u.uid}')">🎥 Video</button></div></div></article>`;
  }).join("") : '<p class="muted">No other real members match yet — invite a friend to sign up, then they will appear here.</p>';
}
window.realFollow = async uid => {
  if (!me) return toast("Log in first 🔐");
  const ref = doc(db, "follows", me.uid + "_" + uid);
  const target = realUsers.find(u => u.uid === uid);
  try {
    if (followingReal.has(uid)) { await deleteDoc(ref); toast("Unfollowed " + (target?.name || "member")); }
    else { await setDoc(ref, { follower: me.uid, following: uid, ts: serverTimestamp() }); notify(uid, "follow", myName() + " started following you"); toast("Following " + (target?.name || "member") + " ✓"); }
  } catch (e) { toast(friendlyError(e)); }
};

/* ---------- Real messages ---------- */
function chatIdFor(uid) { return [me.uid, uid].sort().join("_"); }
window.openRealThread = async uid => {
  if (!me) { toast("Log in first 🔐"); return app().go("login"); }
  const target = realUsers.find(u => u.uid === uid) || { name: "Member", uid };
  const cid = chatIdFor(uid);
  try {
    await setDoc(doc(db, "chats", cid), { participants: [me.uid, uid], participantNames: { [me.uid]: myName(), [uid]: target.name || "Member" }, updatedAt: serverTimestamp() }, { merge: true });
  } catch (e) { return toast(friendlyError(e)); }
  if (chatUnsub) chatUnsub();
  activeChat = { uid, name: target.name || "Member", chatId: cid };
  $("#threadHead").innerHTML = `${esc(activeChat.name)} <span class="${isOnline(target) ? "online" : "offline"}">${isOnline(target) ? "● Online" : "○ Offline"}</span> <small class="muted">real chat</small>`;
  $("#msgBox").innerHTML = '<p class="sys">Loading messages…</p>';
  chatUnsub = onSnapshot(query(collection(db, "chats", cid, "messages"), orderBy("ts", "asc")), snap => {
    $("#msgBox").innerHTML = snap.docs.map(d => { const m = d.data(); return `<div class="bubble ${m.from === me.uid ? "me" : ""}">${esc(cleanText(m.text))}</div>`; }).join("") || '<p class="sys">Say hello 👋</p>';
    $("#msgBox").scrollTop = 1e6;
  }, e => toast(friendlyError(e)));
  app().go("messages");
};
async function sendRealMessage(rawText) {
  const text = cleanText(rawText);
  if (!me || !activeChat) throw new Error("Open a real chat first.");
  await addDoc(collection(db, "chats", activeChat.chatId, "messages"), { from: me.uid, text, ts: serverTimestamp() });
  await updateDoc(doc(db, "chats", activeChat.chatId), { lastMessage: text, lastFrom: me.uid, updatedAt: serverTimestamp() }).catch(() => {});
  notify(activeChat.uid, "message", myName() + " sent you a message");
}
function renderRealThreads(chats) {
  const el = $("#realThreadList"); if (!el) return;
  if (!me) { el.innerHTML = ""; return; }
  el.innerHTML = chats.map(ch => {
    const other = (ch.participants || []).find(x => x !== me.uid);
    const name = (ch.participantNames && ch.participantNames[other]) || "Member";
    const u = realUsers.find(x => x.uid === other);
    return `<button class="thread ${activeChat && activeChat.uid === other ? "active" : ""}" onclick="openRealThread('${other}')">
      ${u && u.photo ? `<img src="${esc(u.photo)}" alt="">` : `<span class="real-avatar" style="width:48px;height:48px;border-radius:50%;font-size:18px;flex:none">${esc(app().initials(name))}</span>`}
      <span><b>${esc(name)}</b> <small class="sample">REAL</small><small>${u && isOnline(u) ? "● Online" : "○ Offline"} · ${esc(ch.lastMessage || "Start chatting")}</small></span></button>`;
  }).join("");
}

/* ---------- WebRTC ---------- */
async function getMedia() {
  const existing = app().getStream();
  if (existing && existing.getTracks().some(t => t.readyState === "live")) return existing;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  } catch (e) {
    /* Camera denied/missing is not a dead end: fall back to audio-only. */
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      toast("Camera unavailable — joining audio-only 🎙️");
    } catch (e2) {
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
      toast("Mic unavailable — joining video-only 📷");
    }
  }
  app().setStream(stream);
  return stream;
}
function setupDataChannel(ch) {
  dc = ch;
  ch.onmessage = e => {
    try { const m = JSON.parse(e.data); if (m.type === "chat") app().addCallMsg(cleanText(m.text), false); } catch (err) { app().addCallMsg(cleanText(String(e.data)), false); }
  };
}
function createPC() {
  const conn = new RTCPeerConnection(ICE);
  conn.ontrack = e => {
    const rv = $("#remoteVideo");
    rv.muted = false; rv.volume = 1; rv.playsInline = true;
    rv.srcObject = e.streams[0];
    if (rv.play) rv.play().catch(() => callStatus("● Connected — tap the video for sound", "warn"));
    showConnectedUI();
  };
  conn.onicecandidate = e => {
    if (!e.candidate) return;
    if (!callId) { pendingLocalCands.push(e.candidate.toJSON()); return; }
    const sub = role === "caller" ? "callerCandidates" : "calleeCandidates";
    addDoc(collection(db, "calls", callId, sub), e.candidate.toJSON()).catch(() => {});
  };
  conn.ondatachannel = e => setupDataChannel(e.channel);
  conn.oniceconnectionstatechange = () => {
    const s = conn.iceConnectionState;
    if (s === "checking") callStatus("⏳ Connecting your video…");
    if (s === "connected" || s === "completed") { clearTimeout(disconnectTimer); showConnectedUI(); }
    if (s === "disconnected" && inCall) { callStatus("⚠️ Connection unstable — trying to recover…", "warn"); clearTimeout(disconnectTimer); disconnectTimer = setTimeout(() => tryIceRestart(), 4000); }
    if (s === "failed" && inCall) tryIceRestart();
  };
  conn.onconnectionstatechange = () => {
    const s = conn.connectionState;
    if (s === "connecting") callStatus("⏳ Connecting…");
    if (s === "connected") { clearTimeout(disconnectTimer); showConnectedUI(); }
    if (s === "failed" && inCall) tryIceRestart();
  };
  return conn;
}
function showConnectedUI() {
  if (connectedShown || !partnerUid) return;
  connectedShown = true;
  clearTimeout(ringTimeout); clearTimeout(disconnectTimer);
  callStatus("● Connected", "ok");
  app().showConnected(partnerName || "Real person", "Random video chat");
  app().startTimer();
  toast("Connected with " + (partnerName || "a real person") + " 🎥");
}
async function tryIceRestart() {
  if (!inCall || !pc || !callId) return;
  if (restartTried) {
    callStatus("✖ Connection failed — tap Match Again to retry", "bad");
    toast("Video connection failed. Tap Match Again to retry.");
    const cid = callId; cleanupCall();
    if (cid) updateDoc(doc(db, "calls", cid), { status: "ended", endedAt: serverTimestamp() }).catch(() => {});
    app().showEnded("Connection failed");
    callStatus("✖ Connection failed — tap Match Again to retry", "bad");
    return;
  }
  restartTried = true;
  callStatus("🔄 Reconnecting… (retry 1 of 1)", "warn");
  if (role !== "caller") return; /* callee waits for caller's restart offer */
  try {
    const offer = await pc.createOffer({ iceRestart: true });
    await pc.setLocalDescription(offer);
    lastRestartId = Date.now();
    await updateDoc(doc(db, "calls", callId), { offer: { type: offer.type, sdp: offer.sdp }, restartId: lastRestartId, status: "connected" });
  } catch (e) { /* next failed event will end with retry UI */ }
}
function listenCandidates(sub) {
  if (candUnsub) candUnsub();
  candUnsub = onSnapshot(collection(db, "calls", callId, sub), snap => {
    snap.docChanges().forEach(async ch => {
      if (ch.type !== "added") return;
      const cand = new RTCIceCandidate(ch.doc.data());
      if (pc && pc.remoteDescription) { try { await pc.addIceCandidate(cand); } catch (e) { pendingCands.push(cand); } }
      else pendingCands.push(cand);
    });
  });
}
async function flushCandidates() {
  for (const c of pendingCands) { try { await pc.addIceCandidate(c); } catch (e) {} }
  pendingCands = [];
}
function flushLocalCandidates() {
  if (!callId) return;
  const sub = role === "caller" ? "callerCandidates" : "calleeCandidates";
  pendingLocalCands.forEach(c => addDoc(collection(db, "calls", callId, sub), c).catch(() => {}));
  pendingLocalCands = [];
}
function listenCallDoc() {
  if (callUnsub) callUnsub();
  const myCall = callId;
  callUnsub = onSnapshot(doc(db, "calls", myCall), async snap => {
    if (!snap.exists() || callId !== myCall) return;
    const d = snap.data();
    if (role === "caller" && d.answer && pc && (!pc.currentRemoteDescription || (d.restartId && d.restartId === lastRestartId && d.answerRestartId === d.restartId))) {
      try { await pc.setRemoteDescription(new RTCSessionDescription(d.answer)); await flushCandidates(); callStatus("⏳ Connecting your video…"); } catch (e) {}
    }
    if (role === "callee" && d.restartId && d.restartId !== lastRestartId && pc && inCall) {
      lastRestartId = d.restartId; restartTried = true;
      callStatus("🔄 Reconnecting… (retry 1 of 1)", "warn");
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(d.offer));
        await flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await updateDoc(doc(db, "calls", myCall), { answer: { type: answer.type, sdp: answer.sdp }, answerRestartId: d.restartId, status: "connected" });
      } catch (e) {}
    }
    if (d.status === "declined") { toast((partnerName || "They") + " declined the call."); cleanupCall(); app().showEnded("Call declined"); }
    if (d.status === "ended" && inCall) { toast((partnerName || "Partner") + " left the call."); cleanupCall(); app().showEnded("Partner left"); }
  });
}
function cleanupCall() {
  clearInterval(pollInt); pollInt = null;
  clearTimeout(ringTimeout);
  if (callUnsub) callUnsub(); callUnsub = null;
  if (candUnsub) candUnsub(); candUnsub = null;
  if (dc) { try { dc.close(); } catch (e) {} dc = null; }
  if (pc) { try { pc.close(); } catch (e) {} pc = null; }
  clearTimeout(disconnectTimer);
  looking = false; inCall = false; claiming = false; connectedShown = false; restartTried = false; lastRestartId = null;
  callId = null; role = null; partnerUid = null; partnerName = ""; pendingCands = []; pendingLocalCands = [];
  app() && app().stopTimer();
  app() && app().setPartner(null);
}
async function endCall(showEnded = true) {
  const cid = callId;
  if (me) deleteDoc(doc(db, "queue", me.uid)).catch(() => {});
  cleanupCall();
  if (cid) updateDoc(doc(db, "calls", cid), { status: "ended", endedAt: serverTimestamp() }).catch(() => {});
  if (showEnded) app().showEnded("Call ended");
}
async function nextCall() { await endCall(false); startMatching(); }

async function attemptMatch() {
  if (!me || !looking || inCall || claiming) return;
  let snap;
  try { snap = await getDocs(query(collection(db, "queue"), where("looking", "==", true))); }
  catch (e) { return; }
  const cands = snap.docs.map(d => d.data())
    .filter(q => q.uid !== me.uid && !blockedReal().includes(q.uid) && !(realUsers.find(u => u.uid === q.uid) || {}).adminBlocked)
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
  if (!cands.length) return;
  await claimAndCall(cands[0]);
}
async function claimAndCall(candidate) {
  claiming = true;
  callStatus("🤝 Matched — signaling…");
  let stream;
  try { stream = await getMedia(); } catch (e) { claiming = false; callStatus("✖ Camera/mic blocked — allow access and retry", "bad"); toast("Camera/mic permission is needed for a real call."); return; }
  role = "caller"; partnerUid = candidate.uid; partnerName = candidate.name || "Real person";
  pc = createPC();
  stream.getTracks().forEach(t => pc.addTrack(t, stream));
  setupDataChannel(pc.createDataChannel("chat"));
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const callRef = doc(collection(db, "calls"));
  try {
    await runTransaction(db, async tx => {
      const candSnap = await tx.get(doc(db, "queue", candidate.uid));
      const selfSnap = await tx.get(doc(db, "queue", me.uid));
      if (!candSnap.exists() || !candSnap.data().looking) throw new Error("already-claimed");
      if (!selfSnap.exists() || !selfSnap.data().looking) throw new Error("not-looking");
      tx.set(callRef, { caller: me.uid, callee: candidate.uid, callerName: myName(), calleeName: partnerName, offer: { type: offer.type, sdp: offer.sdp }, status: "ringing", random: true, createdAt: serverTimestamp() });
      tx.update(doc(db, "queue", candidate.uid), { looking: false, claimedBy: me.uid, callId: callRef.id });
      tx.update(doc(db, "queue", me.uid), { looking: false, claimedBy: candidate.uid, callId: callRef.id });
    });
  } catch (e) {
    /* Someone else claimed them (or claimed us) — discard and keep waiting/polling. */
    if (pc) { try { pc.close(); } catch (err) {} pc = null; }
    dc = null; role = null; partnerUid = null; partnerName = ""; claiming = false;
    return;
  }
  callId = callRef.id; flushLocalCandidates(); inCall = true; looking = false; claiming = false;
  clearInterval(pollInt); pollInt = null;
  app().setPartner({ uid: partnerUid, name: partnerName, real: true });
  callStatus("🤝 Matched with " + partnerName + " — signaling…");
  app().showWaiting("Connecting…", "Matched with " + esc(partnerName) + " — connecting your video…");
  listenCallDoc(); listenCandidates("calleeCandidates");
  ringTimeout = setTimeout(() => { if (inCall && !connectedShown) { toast("No answer — finding someone else…"); nextCall(); } }, 30000);
}
async function answerCall(callSnap) {
  const d = callSnap.data();
  if (inCall || handledCalls.has(callSnap.id)) return;
  handledCalls.add(callSnap.id);
  let stream;
  callStatus("🤝 Matched — signaling…");
  try { stream = await getMedia(); }
  catch (e) { callStatus("✖ Camera/mic blocked — allow access and retry", "bad"); toast("Camera/mic permission is needed for a real call."); updateDoc(doc(db, "calls", callSnap.id), { status: "declined" }).catch(() => {}); return; }
  looking = false; clearInterval(pollInt); pollInt = null;
  if (me) deleteDoc(doc(db, "queue", me.uid)).catch(() => {});
  role = "callee"; callId = callSnap.id; partnerUid = d.caller; partnerName = d.callerName || "Real person"; inCall = true;
  pc = createPC();
  stream.getTracks().forEach(t => pc.addTrack(t, stream));
  await pc.setRemoteDescription(new RTCSessionDescription(d.offer));
  await flushCandidates();
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await updateDoc(doc(db, "calls", callId), { answer: { type: answer.type, sdp: answer.sdp }, status: "connected" });
  app().setPartner({ uid: partnerUid, name: partnerName, real: true });
  callStatus("⏳ Connecting with " + partnerName + "…");
  app().showWaiting("Connecting…", "Connecting with " + esc(partnerName) + "…");
  listenCallDoc(); listenCandidates("callerCandidates");
}
async function startMatching() {
  if (!me) { toast("Log in first for real video matching 🔐"); return app().go("login"); }
  if (myProfile && myProfile.adminBlocked) { callStatus("✖ This account is blocked by admin", "bad"); return toast("This account has been blocked by an admin."); }
  if (looking || inCall) return;
  app().go("video");
  try { await getMedia(); }
  catch (e) { callStatus("✖ Camera/mic blocked — allow access and retry", "bad"); return toast("Camera/mic permission is needed for a real call. Allow it and try again."); }
  looking = true;
  callStatus("🔍 Waiting for a real person…");
  app().showWaiting("Finding a real person…", "Waiting for a real person to join… Keep this tab open — as soon as another logged-in user starts matching, you will connect.");
  try {
    await setDoc(doc(db, "queue", me.uid), { uid: me.uid, name: myName(), looking: true, ts: Date.now(), createdAt: serverTimestamp() });
  } catch (e) { looking = false; return toast(friendlyError(e)); }
  attemptMatch();
  clearInterval(pollInt);
  pollInt = setInterval(attemptMatch, 4000);
}
window.realVideoCall = async uid => {
  if (!me) { toast("Log in first 🔐"); return app().go("login"); }
  if (looking || inCall) return toast("Finish your current call first.");
  const target = realUsers.find(u => u.uid === uid);
  app().go("video");
  let stream;
  try { stream = await getMedia(); } catch (e) { callStatus("✖ Camera/mic blocked — allow access and retry", "bad"); return toast("Camera/mic permission is needed for a real call."); }
  role = "caller"; partnerUid = uid; partnerName = target?.name || "Member";
  pc = createPC();
  stream.getTracks().forEach(t => pc.addTrack(t, stream));
  setupDataChannel(pc.createDataChannel("chat"));
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const ref = await addDoc(collection(db, "calls"), { caller: me.uid, callee: uid, callerName: myName(), calleeName: partnerName, offer: { type: offer.type, sdp: offer.sdp }, status: "ringing", direct: true, createdAt: serverTimestamp() });
  callId = ref.id; flushLocalCandidates(); inCall = true;
  app().setPartner({ uid, name: partnerName, real: true });
  callStatus("📞 Calling " + partnerName + " — signaling…");
  app().showWaiting("Calling " + esc(partnerName) + "…", "Waiting for them to accept. They need MILO LIVE open and logged in.");
  notify(uid, "call", myName() + " invited you to a video call");
  listenCallDoc(); listenCandidates("calleeCandidates");
  ringTimeout = setTimeout(() => { if (inCall && !connectedShown) { toast("No answer."); endCall(true); } }, 30000);
};
function sendCallChat(rawText) {
  const text = cleanText(rawText);
  if (dc && dc.readyState === "open") { dc.send(JSON.stringify({ type: "chat", text })); return true; }
  toast("Chat connects when the call connects…");
  return false;
}
async function reportBlock(partner, reason) {
  if (!me || !partner.uid) return;
  try {
    await addDoc(collection(db, "reports"), { reporter: me.uid, reporterName: myName(), reported: partner.uid, reportedName: partner.name || "", reason, ts: serverTimestamp(), status: "open" });
    await updateDoc(doc(db, "users", me.uid), { blocked: arrayUnion(partner.uid) });
    const S = app().getState();
    S.blockedReal = [...new Set([...(S.blockedReal || []), partner.uid])]; app().save();
    renderRealUsers();
  } catch (e) { toast(friendlyError(e)); }
  await endCall(true);
}

/* ---------- Admin: real reports ---------- */
function renderRealReports(list) {
  const el = $("#realReportList"); if (!el) return;
  if (!me) { el.innerHTML = '<p class="muted">Log in to load real reports from Firestore.</p>'; return; }
  const open = list.filter(r => (r.status || "open") === "open");
  el.innerHTML = open.length ? open.map(r => `<div class="report"><b>${esc(r.reportedName || r.reported || "Member")}</b> <span class="pill">REAL</span><br><small class="muted">${esc(r.reason || "Reported")} · reported by ${esc(r.reporterName || r.reporter || "member")}</small><div class="cta-row"><button class="btn small danger-btn" onclick="realReportAction('${r.id}','block')">Block user</button><button class="btn small ghost" onclick="realReportAction('${r.id}','suspend')">Suspend</button><button class="btn small ghost" onclick="realReportAction('${r.id}','dismiss')">Dismiss</button></div></div>`).join("")
    : '<p class="muted">No open real reports 🎉</p>';
}
window.realReportAction = async (id, action) => {
  if (!me) return toast("Log in first 🔐");
  try {
    const snap = await getDoc(doc(db, "reports", id));
    if (!snap.exists()) return toast("Report already handled.");
    const r = snap.data();
    if ((action === "block" || action === "suspend") && r.reported) {
      await updateDoc(doc(db, "users", r.reported), { adminBlocked: true, adminAction: action, adminActionAt: serverTimestamp() });
      notify(r.reported, "admin", "Your account was " + (action === "block" ? "blocked" : "suspended") + " by an admin after a report.");
    }
    await updateDoc(doc(db, "reports", id), { status: action === "dismiss" ? "dismissed" : "actioned", action, reviewedBy: me.uid, reviewedAt: serverTimestamp() });
    toast(action === "dismiss" ? "Report dismissed ✓" : "User " + (action === "block" ? "blocked" : "suspended") + " 🛡️");
  } catch (e) { toast(friendlyError(e)); }
};

/* ---------- listeners ---------- */
function startListeners() {
  unsubs.push(onSnapshot(doc(db, "users", me.uid), snap => {
    if (!snap.exists()) return;
    myProfile = { ...myProfile, ...snap.data() };
    if (app() && app().syncWallet) app().syncWallet(typeof myProfile.coins === "number" ? myProfile.coins : undefined, !!myProfile.vip, myProfile.photo || null);
    if (myProfile.adminBlocked) toast("This account has been blocked by an admin.");
  }, () => {}));
  unsubs.push(onSnapshot(collection(db, "users", me.uid, "transactions"), snap => {
    const list = snap.docs.map(d => d.data()).sort((a, b) => ((b.ts?.toMillis?.() || 0) - (a.ts?.toMillis?.() || 0))).slice(0, 30)
      .map(x => ({ t: x.t, a: x.a, d: x.ts && x.ts.toDate ? x.ts.toDate().toLocaleDateString() : "" }));
    if (app() && app().setTx) app().setTx(list);
  }, () => {}));
  unsubs.push(onSnapshot(collection(db, "reports"), snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ((b.ts?.toMillis?.() || 0) - (a.ts?.toMillis?.() || 0)));
    renderRealReports(list);
  }, () => {}));
  unsubs.push(onSnapshot(collection(db, "users"), snap => {
    realUsers = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    renderRealUsers();
  }, () => {}));
  unsubs.push(onSnapshot(query(collection(db, "follows"), where("follower", "==", me.uid)), snap => {
    followingReal = new Set(snap.docs.map(d => d.data().following));
    renderRealUsers();
  }, () => {}));
  unsubs.push(onSnapshot(query(collection(db, "chats"), where("participants", "array-contains", me.uid)), snap => {
    const chats = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => ((b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)));
    renderRealThreads(chats);
  }, () => {}));
  unsubs.push(onSnapshot(query(collection(db, "notifications"), where("to", "==", me.uid)), snap => {
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => ((b.ts?.toMillis?.() || 0) - (a.ts?.toMillis?.() || 0))).slice(0, 20);
    const el = $("#realNotifList");
    if (el) el.innerHTML = list.map(n => `<div class="notif ${n.read ? "" : "unread"}">${n.type === "call" ? "🎥" : n.type === "follow" ? "👥" : "💬"} <b>${esc(n.text)}</b><br><small class="muted">real notification</small></div>`).join("");
    const dot = $("#notifDot");
    if (dot && list.some(n => !n.read)) dot.style.display = "block";
  }, () => {}));
  unsubs.push(onSnapshot(query(collection(db, "calls"), where("callee", "==", me.uid)), snap => {
    snap.docChanges().forEach(ch => {
      const d = ch.doc.data();
      if (d.status !== "ringing" || handledCalls.has(ch.doc.id) || inCall) return;
      if (blockedReal().includes(d.caller)) { updateDoc(doc(db, "calls", ch.doc.id), { status: "declined" }).catch(() => {}); handledCalls.add(ch.doc.id); return; }
      if (looking) { answerCall(ch.doc); return; }
      if (d.direct) {
        handledCalls.add(ch.doc.id);
        const cancel = $("#modalCancel");
        const prevCancel = cancel ? cancel.onclick : null;
        const restore = () => { if (cancel) cancel.onclick = prevCancel; };
        app().modal("Incoming video call 🎥", `<p class="muted"><b>${esc(d.callerName || "A member")}</b> is inviting you to a real video call.</p>`, "Accept", () => { restore(); handledCalls.delete(ch.doc.id); app().go("video"); answerCall(ch.doc); });
        if (cancel) cancel.onclick = () => { restore(); $("#modal").classList.add("hidden"); updateDoc(doc(db, "calls", ch.doc.id), { status: "declined" }).catch(() => {}); };
      }
    });
  }, () => {}));
}
function stopListeners() { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; }

/* ---------- init ---------- */
try {
  const firebaseApp = initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
  ["fSearch", "fLang", "fCountry", "fInterest", "fOnline"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", renderRealUsers);
  });
  const mark = $("#markRead");
  if (mark) mark.addEventListener("click", async () => {
    if (!me) return;
    try {
      const snap = await getDocs(query(collection(db, "notifications"), where("to", "==", me.uid), where("read", "==", false)));
      snap.docs.forEach(d => updateDoc(d.ref, { read: true }).catch(() => {}));
    } catch (e) {}
  });
  onAuthStateChanged(auth, async user => {
    stopListeners(); stopPresence();
    if (user) {
      me = user;
      try { await ensureProfile(user); } catch (e) { toast(friendlyError(e)); }
      app() && app().setUser({ name: myName(), email: user.email, uid: user.uid, real: true });
      setStatus("Backend connected ✓ Logged in as " + user.email + " — real matching, messages and members enabled.");
      startPresence(); startListeners();
    } else {
      if (looking || inCall) endCall(false);
      me = null; myProfile = null; realUsers = []; followingReal = new Set();
      if (chatUnsub) chatUnsub(); activeChat = null;
      const S = app() && app().getState();
      if (S && S.user && S.user.uid) app().clearUser();
      const rt = $("#realThreadList"); if (rt) rt.innerHTML = "";
      const rn = $("#realNotifList"); if (rn) rn.innerHTML = "";
      renderRealReports([]);
      renderRealUsers();
      setStatus("Backend connected ✓ Log in for real accounts, messages and random video matching. Demo browsing works logged out.");
    }
  });
  window.MiloBackend = {
    ready: true, friendlyError, startMatching, nextCall, endCall, sendCallChat, reportBlock, sendRealMessage,
    buyCoins, spendCoins, setVip, savePhoto, cleanText,
    isRealActive: () => looking || inCall || !!callId,
    activeRealChat: () => activeChat,
    clearRealChat: () => { if (chatUnsub) chatUnsub(); chatUnsub = null; activeChat = null; },
    authSubmit: async (mode, name, email, pass) => {
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        await updateProfile(cred.user, { displayName: name }).catch(() => {});
        me = cred.user; await ensureProfile(cred.user, name);
        app().setUser({ name, email, uid: cred.user.uid, real: true });
        toast("Welcome, " + name + " 🎉 Real account created!");
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, pass);
        me = cred.user; await ensureProfile(cred.user);
        app().setUser({ name: myName(), email, uid: cred.user.uid, real: true });
        toast("Welcome back, " + myName() + " 🎉");
      }
    },
    googleLogin: async () => {
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      me = cred.user; await ensureProfile(cred.user);
      app().setUser({ name: myName(), email: cred.user.email, uid: cred.user.uid, real: true });
      toast("Welcome, " + myName() + " 🎉");
    },
    logout: async () => {
      if (looking || inCall) await endCall(false);
      if (me) await updateDoc(doc(db, "users", me.uid), { online: false, lastSeen: serverTimestamp() }).catch(() => {});
      await signOut(auth);
    }
  };
  setStatus("Backend connected ✓ Log in for real accounts, messages and random video matching.");
} catch (e) {
  setStatus("Backend could not load — demo browsing only.");
}
