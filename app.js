const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const PEOPLE=[
{id:1,name:"Ayesha Khan",age:24,country:"Pakistan",lang:"Urdu",langs:["Urdu","English"],interests:["Music","Movies"],online:true,img:"assets/person6.jpg",bio:"Music lover, late-night conversations and old songs.",followers:"12.4k"},
{id:2,name:"Sara Malik",age:23,country:"Pakistan",lang:"Urdu",langs:["Urdu","English"],interests:["Art","Travel"],online:true,img:"assets/person1.jpg",bio:"Designer who loves sketching and new cities.",followers:"8.1k"},
{id:3,name:"Liam Carter",age:27,country:"UK",lang:"English",langs:["English"],interests:["Gaming","Movies"],online:true,img:"assets/person2.jpg",bio:"Gamer, film fan, always up for a good chat.",followers:"21k"},
{id:4,name:"Noor Alami",age:25,country:"UAE",lang:"Arabic",langs:["Arabic","English"],interests:["Food","Travel"],online:false,img:"assets/person3.jpg",bio:"Foodie exploring cafes and cultures.",followers:"9.7k"},
{id:5,name:"Lucia Gomez",age:26,country:"Spain",lang:"Spanish",langs:["Spanish","English"],interests:["Music","Art"],online:true,img:"assets/person4.jpg",bio:"Singer and painter from sunny Spain.",followers:"15.2k"},
{id:6,name:"Arjun Mehta",age:28,country:"India",lang:"Hindi",langs:["Hindi","English"],interests:["Gaming","Food"],online:true,img:"assets/person5.jpg",bio:"Techie, gamer and street-food hunter.",followers:"11.3k"},
{id:7,name:"Emma Wilson",age:24,country:"Canada",lang:"English",langs:["English"],interests:["Travel","Movies"],online:false,img:"assets/person7.jpg",bio:"Travel stories and movie nights.",followers:"18.6k"},
{id:8,name:"Hassan Raza",age:26,country:"Pakistan",lang:"Urdu",langs:["Urdu","English"],interests:["Music","Gaming"],online:true,img:"assets/person8.jpg",bio:"Guitar, gaming and good company.",followers:"6.9k"}];
const GIFTS=[{e:"🌹",n:"Rose",c:10},{e:"⭐",n:"Star",c:25},{e:"👑",n:"Crown",c:100},{e:"🚀",n:"Rocket",c:250},{e:"💎",n:"Diamond",c:500}];
let S=JSON.parse(localStorage.getItem("milo_state")||"null")||{user:null,coins:250,vip:false,following:[],tx:[{t:"Welcome bonus",a:250,d:new Date().toLocaleDateString()}],theme:"dark",settings:{notifications:true,onlineStatus:true,matchLang:false,sounds:true},notifRead:false,blocked:[],blockedReal:[]};
S.blockedReal=S.blockedReal||[];S.blocked=S.blocked||[];S.following=S.following||[];
const save=()=>localStorage.setItem("milo_state",JSON.stringify(S));
function toast(m){const t=document.createElement("div");t.className="toast";t.textContent=m;$("#toasts").append(t);setTimeout(()=>t.remove(),3200)}
function go(p){location.hash=p}
function initials(n){return n.split(" ").map(x=>x[0]).slice(0,2).join("").toUpperCase()}
function syncHeader(){$("#coinBalance").textContent=S.coins;$("#walletBalance").textContent=S.coins;$("#avatarBtn").textContent=S.user?initials(S.user.name):"?";$("#walletVip").classList.toggle("hidden",!S.vip);$("#notifDot").style.display=S.notifRead?"none":"block";document.documentElement.dataset.theme=S.theme;$("#themeBtn").textContent=S.theme==="dark"?"☀️":"🌙"}
/* routing */
function route(){const p=(location.hash||"#home").slice(1);const page=$("#page-"+p)?p:"home";$$(".page").forEach(x=>x.classList.toggle("active",x.id==="page-"+page));$$(".mainnav a").forEach(a=>a.classList.toggle("active",a.getAttribute("href")==="#"+page));$("#mainNav").classList.remove("open");window.scrollTo(0,0);if(page==="admin")drawChart()}
addEventListener("hashchange",route);$("#burger").onclick=()=>$("#mainNav").classList.toggle("open");
$("#themeBtn").onclick=()=>{S.theme=S.theme==="dark"?"light":"dark";save();syncHeader();toast(S.theme==="dark"?"Dark theme on 🌙":"Light theme on ☀️")};
/* people cards */
function personCard(p){const f=S.following.includes(p.id);return `<article class="glass person"><img src="${p.img}" alt="${p.name}"><div class="person-body"><div class="row-between"><b>${p.name}, ${p.age}</b><span class="${p.online?"online":"offline"}">${p.online?"● Online":"○ Offline"}</span></div><p>${p.country} · ${p.langs.join(" / ")} · ${p.followers} followers</p><p>${p.bio}</p><div class="tags">${p.interests.map(i=>`<span>${i}</span>`).join("")}</div><div class="cta-row"><button class="btn ${f?"ghost":""}" onclick="toggleFollow(${p.id})">${f?"Following ✓":"Follow"}</button><button class="btn ghost" onclick="openThread(${p.id})">Message</button><button class="btn coral" onclick="go('video')">🎥 Video</button></div></div></article>`}
window.toggleFollow=id=>{const p=PEOPLE.find(x=>x.id===id);if(S.following.includes(id)){S.following=S.following.filter(x=>x!==id);toast("Unfollowed "+p.name)}else{S.following.push(id);toast("Following "+p.name+" ✓")}save();renderPeople()};
function renderPeople(){$("#trendingGrid").innerHTML=PEOPLE.filter(p=>p.online).slice(0,4).map(personCard).join("");$("#profileGrid").innerHTML=PEOPLE.slice(4).map(personCard).join("");renderDiscover()}
function renderDiscover(){const q=$("#fSearch").value.toLowerCase(),l=$("#fLang").value,c=$("#fCountry").value,i=$("#fInterest").value,o=$("#fOnline").checked;
const list=PEOPLE.filter(p=>(!q||(p.name+" "+p.interests.join(" ")).toLowerCase().includes(q))&&(!l||p.langs.includes(l))&&(!c||p.country===c)&&(!i||p.interests.includes(i))&&(!o||p.online)&&!S.blocked.includes(p.id));
$("#discoverGrid").innerHTML=list.map(personCard).join("");$("#discoverEmpty").classList.toggle("hidden",list.length>0)}
["fSearch","fLang","fCountry","fInterest","fOnline"].forEach(id=>$("#"+id).addEventListener("input",renderDiscover));
/* auth */
let authMode="login";
function setAuth(m){authMode=m;$("#tabLogin").classList.toggle("active",m==="login");$("#tabSignup").classList.toggle("active",m==="signup");$("#nameField").classList.toggle("hidden",m==="login");$("#authTitle").textContent=m==="login"?"Welcome back":"Create your account";$("#authSubmit").textContent=m==="login"?"Log in":"Sign up free";$("#authError").textContent=""}
$("#tabLogin").onclick=()=>setAuth("login");$("#tabSignup").onclick=()=>setAuth("signup");
$("#authForm").onsubmit=async e=>{e.preventDefault();const email=$("#authEmail").value.trim(),pass=$("#authPass").value,name=$("#authName").value.trim();const err=$("#authError");
if(authMode==="signup"&&name.length<2)return err.textContent="Please enter your name.";
if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return err.textContent="Please enter a valid email address.";
if(pass.length<6)return err.textContent="Password must be at least 6 characters.";
if(!$("#ageCheck").checked)return err.textContent="Please confirm you are 18+.";
if(window.MiloBackend&&MiloBackend.ready){try{$("#authSubmit").disabled=true;await MiloBackend.authSubmit(authMode,name,email,pass);go("discover")}catch(ex){err.textContent=MiloBackend.friendlyError(ex)}finally{$("#authSubmit").disabled=false}return}
S.user={name:authMode==="signup"?name:email.split("@")[0].replace(/[._-]/g," ").replace(/\b\w/g,c=>c.toUpperCase()),email};save();syncHeader();renderProfile();renderSession();toast("Welcome, "+S.user.name+" 🎉");go("discover")};
$("#googleBtn").onclick=async()=>{if(window.MiloBackend&&MiloBackend.ready){try{await MiloBackend.googleLogin();go("discover")}catch(ex){$("#authError").textContent=MiloBackend.friendlyError(ex)}}else toast("Backend not loaded — demo browsing only.")};
function renderSession(){$("#sessionBox").innerHTML=S.user?`<p class="muted">Logged in as <b>${S.user.name}</b> (${S.user.email}) ${S.user.uid?"· real account ✓":"· demo session"}</p><button class="btn ghost full" onclick="logout()">Log out</button>`:"";$("#settingsAccount").textContent=S.user?`Logged in as ${S.user.name} · ${S.user.email}${S.user.uid?" · real account":" · demo session"}`:"Not logged in — demo browsing mode."}
window.logout=async()=>{if(window.MiloBackend&&MiloBackend.ready&&S.user&&S.user.uid){try{await MiloBackend.logout()}catch(e){}}S.user=null;save();syncHeader();renderProfile();renderSession();toast("Logged out. See you soon!");go("home")};
/* video */
let partner=null,partnerIdx=0,callSecs=0,callInt=null,stream=null,muted=false,camOff=false;
$("#giftBar").innerHTML=GIFTS.map((g,i)=>`<button class="gift" onclick="sendGift(${i})">${g.e} ${g.n} · ${g.c}🪙</button>`).join("");
async function selfCam(){try{stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});$("#selfVideo").srcObject=stream;$("#selfVideo").classList.remove("hidden");$("#selfFallback").classList.add("hidden")}catch(e){$("#selfFallback").textContent=S.user?initials(S.user.name):"You";toast("Camera not allowed — showing avatar preview instead.")}}
function match(){const pool=PEOPLE.filter(p=>p.online&&!S.blocked.includes(p.id));partner=pool[partnerIdx%pool.length];partnerIdx++;
$("#stageOverlay").classList.remove("hidden");$("#stageOverlay").innerHTML=`<div class="pulse-ring">🔍</div><h2>Finding someone for you…</h2><p>Matching by language & interests (demo)</p>`;
$("#partnerInfo").classList.add("hidden");$("#callTimer").classList.add("hidden");clearInterval(callInt);
setTimeout(()=>{if(!partner)return;$("#partnerImg").src=partner.img;$("#stageOverlay").classList.add("hidden");
$("#partnerInfo").innerHTML=`<b>${partner.name}, ${partner.age}</b> · ${partner.country}<br><small>${partner.langs.join(" / ")} · ${partner.interests.join(", ")} · SAMPLE</small>`;$("#partnerInfo").classList.remove("hidden");
$("#callTimer").classList.remove("hidden");callSecs=0;$("#callTimer").textContent="00:00";callInt=setInterval(()=>{callSecs++;$("#callTimer").textContent=String(Math.floor(callSecs/60)).padStart(2,"0")+":"+String(callSecs%60).padStart(2,"0")},1000);
$("#callChat").innerHTML=`<p class="sys">Connected with ${partner.name} (sample partner)</p>`;setTimeout(()=>addCallMsg(`Hi! I'm ${partner.name} 👋 Where are you from?`,false),900);toast("Connected with "+partner.name+" 🎥")},1600)}
function startMatchLogic(){if(window.MiloBackend&&MiloBackend.ready){if(S.user&&S.user.uid){MiloBackend.startMatching()}else{toast("Log in first for real video matching 🔐");go("login")}}else{selfCam();match()}}
window.restartMatch=()=>startMatchLogic();
window.demoMatchLogic=()=>{if(window.MiloBackend&&MiloBackend.isRealActive&&MiloBackend.isRealActive())MiloBackend.endCall(false);selfCam();match()};
$("#startMatch").onclick=()=>startMatchLogic();
const _demoBtn=$("#demoMatch");if(_demoBtn)_demoBtn.onclick=()=>demoMatchLogic();
$("#nextBtn").onclick=()=>{if(window.MiloBackend&&MiloBackend.isRealActive&&MiloBackend.isRealActive())return MiloBackend.nextCall();if(!partner)return toast("Start matching first.");toast("Finding next person…");match()};
$("#endBtn").onclick=()=>{if(window.MiloBackend&&MiloBackend.isRealActive&&MiloBackend.isRealActive())return MiloBackend.endCall(true);if(!partner)return toast("No active call.");clearInterval(callInt);partner=null;$("#partnerInfo").classList.add("hidden");$("#callTimer").classList.add("hidden");
$("#stageOverlay").classList.remove("hidden");$("#stageOverlay").innerHTML=`<div class="pulse-ring">🎥</div><h2>Call ended</h2><p>Hope it was a good chat!</p><button class="btn coral big" onclick="restartMatch()">Match Again</button> <button class="btn ghost big" onclick="demoMatchLogic()">Try Demo</button>`;toast("Call ended")};
$("#muteBtn").onclick=e=>{muted=!muted;if(stream)stream.getAudioTracks().forEach(t=>t.enabled=!muted);e.currentTarget.classList.toggle("off",muted);toast(muted?"Microphone muted 🔇":"Microphone on 🎙️")};
$("#camBtn").onclick=e=>{camOff=!camOff;if(stream)stream.getVideoTracks().forEach(t=>t.enabled=!camOff);$("#selfVideo").classList.toggle("hidden",camOff||!stream);$("#selfFallback").classList.toggle("hidden",!camOff&&!!stream);e.currentTarget.classList.toggle("off",camOff);toast(camOff?"Camera off 📷":"Camera on 📷")};
function addCallMsg(t,me){const d=document.createElement("div");d.className="bubble"+(me?" me":"");d.textContent=t;$("#callChat").append(d);$("#callChat").scrollTop=1e6}
$("#callChatForm").onsubmit=e=>{e.preventDefault();const v=$("#callChatInput").value.trim();if(!v)return;if(!partner)return toast("Match with someone first.");if(partner.real&&window.MiloBackend){if(MiloBackend.sendCallChat(v)){addCallMsg(v,true);$("#callChatInput").value=""}return}addCallMsg(v,true);$("#callChatInput").value="";setTimeout(()=>addCallMsg(["That's interesting! Tell me more 😊","Haha, same here!","Nice! What do you do for fun?"][Math.floor(Math.random()*3)],false),1100)};
window.sendGift=i=>{const g=GIFTS[i];if(!partner)return toast("Match with someone first.");if(S.coins<g.c)return toast("Not enough coins — top up in Wallet 🪙");
S.coins-=g.c;S.tx.unshift({t:`Gift ${g.e} ${g.n} to ${partner.name}`,a:-g.c,d:new Date().toLocaleDateString()});save();syncHeader();renderTx();addCallMsg(`You sent ${g.e} ${g.n}`,true);toast(`${g.e} ${g.n} sent · -${g.c} coins`);if(partner.real&&window.MiloBackend)MiloBackend.sendCallChat(`🎁 Sent you ${g.e} ${g.n}`);else setTimeout(()=>addCallMsg("Thank you for the gift! 💖",false),900)};
/* modal */
let modalCb=null;function modal(title,body,ok,cb){$("#modalTitle").textContent=title;$("#modalBody").innerHTML=body;$("#modalOk").textContent=ok;modalCb=cb;$("#modal").classList.remove("hidden")}
$("#modalCancel").onclick=()=>$("#modal").classList.add("hidden");$("#modalOk").onclick=()=>{$("#modal").classList.add("hidden");if(modalCb)modalCb()};
$("#reportBtn").onclick=()=>{if(!partner)return toast("Match with someone first.");const p=partner;modal("Report & block "+p.name+"?",`<p class="muted">Choose a reason. ${p.real?"The report is saved to the backend and this person is blocked from matching you again.":"In this demo the sample partner is blocked locally and skipped in matching."}</p><select id="repReason"><option>Inappropriate behaviour</option><option>Spam / scam</option><option>Under 18 concern</option><option>Other</option></select>`,"Report & Block",async()=>{const reason=($("#repReason")||{}).value||"Other";if(p.real&&window.MiloBackend){await MiloBackend.reportBlock(p,reason);toast(p.name+" reported & blocked 🛡️")}else{S.blocked.push(p.id);save();renderPeople();toast(p.name+" reported & blocked 🛡️");$("#endBtn").click()}})};
/* messages */
let threads={1:[{t:"Hi! Loved your music picks 🎵",me:false},{t:"Thank you! What's your favourite song?",me:true}],2:[{t:"Your sketches are beautiful!",me:false}],3:[{t:"GG last night 🎮",me:false},{t:"Rematch this weekend?",me:false}]};
let activeThread=1,unread={2:1,3:2};
function renderThreads(){$("#threadList").innerHTML=Object.keys(threads).map(id=>{const p=PEOPLE.find(x=>x.id==id),last=threads[id][threads[id].length-1];return `<button class="thread ${id==activeThread?"active":""}" onclick="openThread(${id},true)"><img src="${p.img}"><span><b>${p.name}</b> ${unread[id]?`<span class="badge">${unread[id]}</span>`:""}<small>${p.online?"● Online":"○ Offline"} · ${last?last.t:""}</small></span></button>`}).join("");
const total=Object.values(unread).reduce((a,b)=>a+b,0);$("#msgBadge").textContent=total;$("#msgBadge").style.display=total?"inline":"none"}
window.openThread=(id,stay)=>{if(window.MiloBackend&&MiloBackend.clearRealChat)MiloBackend.clearRealChat();activeThread=id;if(!threads[id])threads[id]=[{t:"Hi! Nice to meet you 👋",me:false}];unread[id]=0;const p=PEOPLE.find(x=>x.id===id);
$("#threadHead").innerHTML=`${p.name} <span class="${p.online?"online":"offline"}">${p.online?"● Online":"○ Offline"}</span> <small class="muted">${p.country} · sample chat</small>`;
$("#msgBox").innerHTML=threads[id].map(m=>`<div class="bubble ${m.me?"me":""}">${m.t}</div>`).join("");renderThreads();if(!stay)go("messages")};
const REPLIES=["That's lovely! Tell me more 😊","Haha exactly!","Sounds great — video chat later? 🎥","I was just thinking the same!"];
$("#msgForm").onsubmit=async e=>{e.preventDefault();const v=$("#msgInput").value.trim();if(!v)return;if(window.MiloBackend&&MiloBackend.activeRealChat&&MiloBackend.activeRealChat()){try{await MiloBackend.sendRealMessage(v);$("#msgInput").value=""}catch(ex){toast("Message failed: "+MiloBackend.friendlyError(ex))}return}threads[activeThread].push({t:v,me:true});$("#msgInput").value="";openThread(activeThread,true);
const typing=document.createElement("div");typing.className="bubble";typing.textContent="typing…";$("#msgBox").append(typing);
setTimeout(()=>{typing.remove();threads[activeThread].push({t:REPLIES[Math.floor(Math.random()*REPLIES.length)],me:false});openThread(activeThread,true)},1300)};
$("#emojiRow").innerHTML=["😊","😂","❤️","👍","🎉","🌹","👑","🔥"].map(e=>`<button type="button" onclick="document.getElementById('msgInput').value+='${e}'">${e}</button>`).join("");
$("#emojiBtn").onclick=()=>$("#emojiRow").classList.toggle("hidden");
/* profile + notifications */
function renderProfile(){const u=S.user;$("#profileCard").innerHTML=u?`<div class="initials">${initials(u.name)}</div><h2>${u.name} ${S.vip?'<span class="vip-badge">👑 VIP</span>':""}</h2><p class="muted">${u.email}</p><p>${u.uid?"Real account ✓ · ":"Demo session · "}Following <b>${S.following.length}</b> sample people · 🪙 ${S.coins} coins (demo)</p><div class="cta-row"><button class="btn coral" onclick="go('video')">🎥 Video Chat</button><button class="btn ghost" onclick="go('settings')">Edit in Settings</button></div>`
:`<div class="initials">?</div><h2>Guest</h2><p class="muted">Log in to create your profile, follow people and keep your coins.</p><button class="btn coral" onclick="go('login')">Log in / Sign up</button>`}
const NOTIFS=[{e:"💬",t:"Sara Malik sent you a message",w:"5 min ago"},{e:"👥",t:"Liam Carter started following you",w:"1 hour ago"},{e:"🎥",t:"Video chat invite from Ayesha Khan",w:"2 hours ago"},{e:"🪙",t:"Welcome bonus: 250 coins added",w:"Today"}];
function renderNotifs(){$("#notifList").innerHTML=NOTIFS.map(n=>`<div class="notif ${S.notifRead?"":"unread"}">${n.e} <b>${n.t}</b><br><small class="muted">${n.w} · sample</small></div>`).join("")}
$("#markRead").onclick=()=>{S.notifRead=true;save();syncHeader();renderNotifs();toast("All notifications marked read ✓")};
/* wallet + vip */
const PACKS=[{c:100,p:"$0.99"},{c:550,p:"$4.99",pop:true},{c:1200,p:"$9.99"},{c:3000,p:"$19.99"}];
$("#packGrid").innerHTML=PACKS.map((p,i)=>`<div class="glass pack ${p.pop?"popular":""}">${p.pop?'<span class="pill">Most popular</span>':""}<div style="font-size:40px">🪙</div><h3>${p.c} coins</h3><div class="price">${p.p}</div><p class="muted">Demo purchase</p><button class="btn coral full" onclick="buyPack(${i})">Buy Coins</button></div>`).join("");
window.buyPack=i=>{const p=PACKS[i];S.coins+=p.c;S.tx.unshift({t:`Coin pack ${p.c} (${p.p} demo)`,a:p.c,d:new Date().toLocaleDateString()});save();syncHeader();renderTx();renderProfile();toast(`+${p.c} coins added 🪙`)};
function renderTx(){$("#txList").innerHTML=S.tx.length?S.tx.map(t=>`<div class="list-row"><span>${t.t}<br><small class="muted">${t.d}</small></span><b style="color:${t.a>0?"#10B981":"#F87171"}">${t.a>0?"+":""}${t.a} 🪙</b></div>`).join(""):'<p class="muted">No transactions yet.</p>'}
const PLANS=[{n:"VIP Monthly",p:"$9.99/mo"},{n:"VIP 3 Months",p:"$24.99",pop:true},{n:"VIP Yearly",p:"$59.99/yr"}];
function renderVip(){$("#vipGrid").innerHTML=PLANS.map((p,i)=>`<div class="glass pack ${p.pop?"popular":""}"><div style="font-size:40px">👑</div><h3>${p.n}</h3><div class="price">${p.p}</div><p class="muted">VIP badge · priority matching label · exclusive gifts (demo)</p><button class="btn coral full" onclick="buyVip('${p.n}')">${S.vip?"VIP Active ✓":"Upgrade to VIP"}</button></div>`).join("")}
window.buyVip=n=>{if(S.vip)return toast("VIP already active 👑");S.vip=true;S.tx.unshift({t:n+" (demo)",a:0,d:new Date().toLocaleDateString()});save();syncHeader();renderProfile();renderTx();toast("Welcome to VIP 👑 Badge added to your profile!");renderVip()};
/* settings */
const SETTINGS=[["notifications","Notifications","Messages, follows and call invites"],["onlineStatus","Show online status","Let people see when you are online"],["matchLang","Match my language first","Prefer partners who speak your language"],["sounds","Sounds","Matching and message sounds"]];
function renderSettings(){$("#settingsList").innerHTML=SETTINGS.map(([k,t,d])=>`<div class="list-row"><span><b>${t}</b><br><small class="muted">${d}</small></span><button class="switch ${S.settings[k]?"on":""}" onclick="toggleSetting('${k}')" aria-label="${t}"></button></div>`).join("")+
`<div class="list-row"><span><b>Theme</b><br><small class="muted">Dark / light appearance</small></span><button class="btn ghost small" onclick="document.getElementById('themeBtn').click()">${S.theme==="dark"?"Switch to Light ☀️":"Switch to Dark 🌙"}</button></div>`}
window.toggleSetting=k=>{S.settings[k]=!S.settings[k];save();renderSettings();toast("Setting saved ✓")};
$("#logoutBtn").onclick=()=>logout();
$("#resetBtn").onclick=()=>modal("Reset demo data?","<p class='muted'>Coins, VIP, follows, settings and login in this browser will be cleared.</p>","Reset",()=>{localStorage.removeItem("milo_state");location.hash="home";location.reload()});
/* admin */
let reports=[{id:1,who:"SampleUser_42",why:"Spam links in chat",sev:"High"},{id:2,who:"Guest_918",why:"Inappropriate behaviour report",sev:"Medium"},{id:3,who:"PromoBot_7",why:"Repeated coin scam messages",sev:"High"}];
let adminUsers=PEOPLE.map(p=>({name:p.name,country:p.country,plan:p.id%3?"Free":"VIP",status:"Active"}));
function renderAdmin(){$("#adminStats").innerHTML=[["Sample users","12,480"],["Online now (sample)","842"],["VIP members (sample)","1,204"],["Open reports",reports.length]].map(([t,v])=>`<div class="glass stat"><b>${v}</b><span>${t}</span></div>`).join("");
$("#reportList").innerHTML=reports.length?reports.map(r=>`<div class="report"><b>${r.who}</b> <span class="pill">${r.sev}</span><br><small class="muted">${r.why} · sample</small><div class="cta-row"><button class="btn small danger-btn" onclick="reportAction(${r.id},'suspended')">Suspend</button><button class="btn small ghost" onclick="reportAction(${r.id},'blocked')">Block</button><button class="btn small ghost" onclick="reportAction(${r.id},'dismissed')">Dismiss</button></div></div>`).join(""):'<p class="muted">Queue clear 🎉</p>';
renderAdminUsers()}
window.reportAction=(id,act)=>{const r=reports.find(x=>x.id===id);reports=reports.filter(x=>x.id!==id);renderAdmin();toast(`${r.who} ${act} (demo)`)};
function renderAdminUsers(){const q=($("#adminSearch").value||"").toLowerCase();$("#adminUsers").innerHTML=adminUsers.filter(u=>u.name.toLowerCase().includes(q)).map((u,i)=>`<tr><td><b>${u.name}</b></td><td>${u.country}</td><td>${u.plan}</td><td>${u.status}</td><td><button class="btn small ghost" onclick="adminToggle(${i})">${u.status==="Active"?"Suspend":"Activate"}</button></td></tr>`).join("")}
window.adminToggle=i=>{adminUsers[i].status=adminUsers[i].status==="Active"?"Suspended":"Active";renderAdminUsers();toast(adminUsers[i].name+" → "+adminUsers[i].status+" (demo)")};
$("#adminSearch").addEventListener("input",renderAdminUsers);
function drawChart(){const c=$("#chart");if(!c)return;const x=c.getContext("2d"),data=[42,65,58,90,76,120,104],days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];x.clearRect(0,0,520,220);
data.forEach((v,i)=>{const h=v*1.4,bx=30+i*68;const g=x.createLinearGradient(0,200-h,0,200);g.addColorStop(0,"#E879F9");g.addColorStop(1,"#7C3AED");x.fillStyle=g;x.beginPath();x.roundRect(bx,200-h,42,h,8);x.fill();x.fillStyle=getComputedStyle(document.body).color;x.font="13px Inter";x.fillText(days[i],bx+6,218);x.fillText(v,bx+10,192-h)})}
/* backend bridge (backend.js) */
window.MiloApp={
 getState:()=>S,toast,go,initials,modal,addCallMsg,selfCam,renderPeople,renderProfile,renderSession,syncHeader,save,
 setUser:u=>{S.user=u;save();syncHeader();renderProfile();renderSession()},
 clearUser:()=>{S.user=null;save();syncHeader();renderProfile();renderSession()},
 getStream:()=>stream,
 setStream:s=>{stream=s;const v=$("#selfVideo");v.srcObject=s;v.classList.remove("hidden");$("#selfFallback").classList.add("hidden")},
 setPartner:p=>{partner=p},
 getPartner:()=>partner,
 startTimer:()=>{clearInterval(callInt);callSecs=0;$("#callTimer").textContent="00:00";$("#callTimer").classList.remove("hidden");callInt=setInterval(()=>{callSecs++;$("#callTimer").textContent=String(Math.floor(callSecs/60)).padStart(2,"0")+":"+String(callSecs%60).padStart(2,"0")},1000)},
 stopTimer:()=>{clearInterval(callInt);$("#callTimer").classList.add("hidden")},
 showWaiting:(title,text)=>{$("#remoteVideo").classList.add("hidden");$("#partnerInfo").classList.add("hidden");const o=$("#stageOverlay");o.classList.remove("hidden");o.innerHTML=`<div class="pulse-ring">🔍</div><h2>${title}</h2><p>${text}</p><button class="btn ghost big" onclick="MiloBackend&&MiloBackend.endCall(true)">Cancel</button>`},
 showConnected:(name,sub)=>{$("#stageOverlay").classList.add("hidden");$("#partnerImg").classList.add("hidden");$("#remoteVideo").classList.remove("hidden");$("#partnerInfo").innerHTML=`<b>${name}</b><br><small>${sub} · REAL</small>`;$("#partnerInfo").classList.remove("hidden");$("#callChat").innerHTML=`<p class="sys">Connected with ${name} (real person)</p>`},
 showEnded:(msg)=>{partner=null;$("#remoteVideo").classList.add("hidden");$("#remoteVideo").srcObject=null;$("#partnerImg").classList.remove("hidden");$("#partnerInfo").classList.add("hidden");const o=$("#stageOverlay");o.classList.remove("hidden");o.innerHTML=`<div class="pulse-ring">🎥</div><h2>${msg||"Call ended"}</h2><p>Match again to meet another real person.</p><button class="btn coral big" onclick="restartMatch()">Match Again</button> <button class="btn ghost big" onclick="demoMatchLogic()">Try Demo</button>`}
};
/* init */
setTimeout(()=>{if(!window.MiloBackend){const el=$("#backendStatus");if(el)el.textContent="Backend could not load — demo browsing only."}},6000);
syncHeader();renderPeople();renderSession();renderProfile();renderNotifs();renderTx();renderVip();renderSettings();renderAdmin();openThread(1,true);route();
