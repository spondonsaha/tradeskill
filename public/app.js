const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null, token = localStorage.getItem('t'), poll;

async function api(p, o = {}) {
  const h = {}; if (token) h.Authorization = 'Bearer ' + token;
  let b = o.body; if (b && !(b instanceof FormData)) { h['Content-Type'] = 'application/json'; b = JSON.stringify(b); }
  const r = await fetch('/api' + p, { method: o.method || 'GET', headers: h, body: b });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}
const toast = m => { const t = $('#toast'); t.innerHTML = `<span>${esc(m)}</span><i class="tprog" aria-hidden="true"></i>`; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2800); };
const ava = n => `<span class="ava" style="--h:${[...n].reduce((a, c) => a + c.charCodeAt(0), 0) * 37 % 360}">${esc(n[0]).toUpperCase()}</span>`;
const ago = d => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function tabs(r) {
  const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = { home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', browse: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', msg: '<path d="M4 5h16v11H8l-4 4z"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', plus: '<path d="M12 5v14M5 12h14"/>', login: '<path d="M10 17l5-5-5-5M15 12H3M15 4h5v16h-5"/>' };
  const t = (h, ic, l, on, cls = '') => `<a class="${cls} ${on ? 'on' : ''}" href="#/${h}" aria-label="${l}">${svg(I[ic])}<span>${l}</span></a>`;
  $('#tabs').innerHTML = me
    ? t('', 'home', 'Home', r === '') + t('browse', 'browse', 'Browse', r === 'browse') + t('new', 'plus', 'Post', false, 'plus') + t('messages', 'msg', 'Chats', r === 'messages') + t('dash', 'me', 'Me', ['dash', 'saved', 'u', 'admin', 'edit'].includes(r))
    : t('', 'home', 'Home', r === '') + t('browse', 'browse', 'Browse', r === 'browse') + t('login', 'login', 'Log in', r === 'login') + t('register', 'plus', 'Join', r === 'register');
}

function nav() {
  const r = location.hash.split('/')[1] || '';
  tabs(r);
  const a = (h, t) => `<a class="l ${r === h ? 'on' : ''}" href="#/${h}">${t}</a>`;
  $('#nav').innerHTML = `<div class="wrap"><a class="logo" href="#/"><i></i>Tradeskill</a>${a('browse', 'Browse skills')}
  ${me ? a('dash', 'Dashboard') + a('saved', 'Saved') + a('certificates', 'Certificates') + a('messages', 'Messages') + (me.role === 'admin' ? a('admin', 'Admin') : '') + '<a class="btn sm hide-m" href="#/new">Post a skill</a><a class="l" href="#" id="out">Log out</a>'
    : a('login', 'Log in') + '<a class="btn sm" href="#/register">Join free</a>'}</div>`;
  const o = $('#out'); if (o) o.onclick = e => { e.preventDefault(); localStorage.removeItem('t'); token = me = null; location.hash = '#/'; route(); };
}

const hue = s => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
const SKILLS = ['Guitar', 'Python', 'Spanish', 'Photography', 'Piano', 'Design', 'Cooking', 'Math', 'Yoga', 'Drawing'];
const chips = () => SKILLS.map(s => `<a href="#/browse/${s}">${s}</a>`).join('');
const certCard = (c, learner) => {
  const url = location.origin + location.pathname + '#/certificate/' + c.id;
  const li = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url);
  const liAdd = 'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=' + encodeURIComponent(c.skill + ' Skill Certificate') + '&organizationName=' + encodeURIComponent('Tradeskill') + '&issueYear=' + new Date(c.created_at).getFullYear() + '&issueMonth=' + (new Date(c.created_at).getMonth()+1) + '&certUrl=' + encodeURIComponent(url) + '&certId=' + encodeURIComponent('TS-' + c.id);
  return `<div class="cert"><div class="cert-in"><small>Tradeskill Certificate</small><h3>${esc(c.skill)}</h3><p><b>${esc(learner)}</b> completed <b>${esc(c.skill)}</b> learning with <b>${esc(c.teacher_name)}</b>.</p><div class="cert-foot"><span>${new Date(c.created_at).toLocaleDateString()}</span><span class="cert-seal">Verified Swap</span></div></div><div class="cert-actions"><a class="btn sm" href="${li}" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a><a class="btn sm alt" href="${liAdd}" target="_blank" rel="noopener noreferrer">Add to LinkedIn</a><button class="btn sm alt" data-copycert="${c.id}">Copy link</button><a class="btn sm ghost" href="#/certificate/${c.id}">View</a></div></div>`;
};

const card = p => `<article class="card" style="--h:${hue(p.offer)};--h2:${hue(p.want)}"><div class="media">${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.offer)} lesson" loading="lazy">` : `<div class="ph"><span>${esc(p.offer[0])}</span></div>`}<em class="lv">${esc(p.level)}</em>${p.rating ? `<em class="rt">* ${p.rating}</em>` : ''}${p.user_id !== me?.id ? `<button class="hrt ${p.saved ? 'on' : ''}" data-save="${p.id}" aria-label="Save to wishlist">${p.saved ? '&#9829;' : '&#9825;'}</button>` : ''}</div>
<div class="swap"><div class="t"><small>I can teach</small><b>${esc(p.offer)}</b></div><i aria-hidden="true">&harr;</i><div class="w"><small>I want to learn</small><b>${esc(p.want)}</b></div></div>
<div class="cb"><p>${esc(p.description) || 'Open to a friendly, relaxed swap.'}</p><footer>${ava(p.name)}<a href="#/u/${p.user_id}">${esc(p.name)}</a>${p.user_id === me?.id ? `<a class="btn sm alt" href="#/edit/${p.id}">Edit</a>` : `<button class="flag" data-rp="${p.id}" title="Report this post" aria-label="Report this post">&#9873;</button><button class="btn sm" data-swap="${p.id}">Propose swap</button>`}</footer></div></article>`;

const empty = (t, l, h) => `<div class="empty"><p>${t}</p>${l ? `<p style="margin-top:14px"><a class="btn sm" href="${h}">${l}</a></p>` : ''}</div>`;

async function home() {
  const ps = await api('/posts').catch(() => []);
  app.innerHTML = `<div class="wrap"><section class="hero"><div><p class="eyebrow">The skill-swap community</p><h1>Trade skills, <span class="grad">not money.</span></h1>
  <p>Teach what you know, learn what you love. Tradeskill pairs people for real 1:1 swaps - with credits, smart matches and shareable certificates.</p>
  <div class="row"><a class="btn big" href="#/${me ? 'new' : 'register'}">${me ? 'Post a skill' : 'Start swapping free'}</a><a class="btn ghost big" href="#/browse">Browse skills</a></div></div>
  <div class="stage" aria-hidden="true"><div class="c a"><small>I can teach</small><b>Guitar</b><span class="tag">Beginner friendly</span></div><div class="sw">&harr;</div><div class="c b"><small>I want to learn</small><b>Spanish</b><span class="tag">Hola! Let's swap</span></div>
  <div class="chip2 c1">* 4.9 - swap completed</div><div class="chip2 c2">Guitar &harr; Spanish</div></div></section>
  <div class="chips pop">${chips()}</div>
  <section class="sec"><h2>Three steps to your first swap</h2><div class="steps"><div><i>1</i><b>Post your skill</b>Say what you can teach and what you want to learn. Add a photo.</div><div><i>2</i><b>Propose a swap</b>Find someone whose skill matches your goal and send a request.</div><div><i>3</i><b>Trade lessons</b>Chat, set a schedule, teach each other, then leave a review.</div></div></section>
  <section class="sec"><h2>Fresh from the community</h2>${ps.length ? `<div class="grid">${ps.slice(0, 6).map(card).join('')}</div>` : empty('No skills posted yet. Be the first.', 'Post a skill', '#/new')}</section>
  <section class="cta"><h2>Everyone knows something someone else wants to learn.</h2><a class="btn big" href="#/${me ? 'new' : 'register'}">${me ? 'Post a skill' : 'Create your free account'}</a></section></div>
  <footer class="foot"><div class="wrap"><a class="logo" href="#/"><i></i>Tradeskill</a><span>Teach one thing. Learn another.</span></div></footer>`;
}

async function browse(pre = '') {
  app.innerHTML = `<div class="wrap sec"><h2>Browse skills</h2><form class="search" id="sf" role="search"><input id="q" type="search" value="${esc(decodeURIComponent(pre))}" placeholder="Search guitar, Python, cooking..." aria-label="Search skills"><button class="btn">Search</button></form><div class="chips">${chips()}</div><div id="res"></div></div>`;
  const load = async () => { const ps = await api('/posts?q=' + encodeURIComponent($('#q').value)); $('#res').innerHTML = ps.length ? `<div class="grid">${ps.map(card).join('')}</div>` : empty('Nothing matches that search. Try another skill.'); reveal(); };
  $('#sf').onsubmit = e => { e.preventDefault(); load(); }; load();
}

function authView(reg) {
  app.innerHTML = `<div class="auth"><aside><h2>${reg ? 'Your next teacher wants to learn from you.' : 'Pick up where your last swap left off.'}</h2></aside><div class="panel"><h1>${reg ? 'Join Tradeskill' : 'Welcome back'}</h1><form id="af">
  ${reg ? '<label>Your name<input name="name" required autocomplete="name"></label>' : ''}<label>Email<input name="email" type="email" required autocomplete="email"></label>
  <label>Password<input name="password" type="password" required minlength="6" autocomplete="${reg ? 'new' : 'current'}-password"></label>
  <p class="err" id="er"></p><button class="btn">${reg ? 'Create account' : 'Log in'}</button></form>
  <p style="margin-top:16px;color:var(--mut)">${reg ? 'Already a member? <a href="#/login"><u>Log in</u></a>' : 'New here? <a href="#/register"><u>Create an account</u></a>'}</p></div></div>`;
  $('#af').onsubmit = async e => {
    e.preventDefault();
    try {
      const d = await api(reg ? '/register' : '/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      token = d.token; me = d.user; localStorage.setItem('t', token); location.hash = '#/dash'; route();
    } catch (x) { $('#er').textContent = x.message; }
  };
}

function newPost(p = null) {
  app.innerHTML = `<div class="wrap"><div class="postgrid"><div class="panel"><h1>${p ? 'Edit your post' : 'Post a skill'}</h1><form id="pf">
  <div class="two"><label>I can teach<input name="offer" placeholder="Guitar" required value="${esc(p?.offer)}"></label><label>I want to learn<input name="want" placeholder="Programming" required value="${esc(p?.want)}"></label></div>
  <label>Your level<select name="level">${['Beginner', 'Intermediate', 'Advanced'].map(l => `<option ${p?.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>What will you cover?<textarea name="description" rows="4" placeholder="Chords, strumming and one full song in 6 weeks.">${esc(p?.description)}</textarea></label>
  <label>Photo<input type="file" name="image" accept="image/*" id="im"></label><img id="pv" alt="Preview"${p?.image ? ` src="${esc(p.image)}" style="display:block"` : ''}>
  <p class="err" id="er"></p><button class="btn">${p ? 'Save changes' : 'Publish post'}</button></form></div>
  <aside class="postside"><p class="eyebrow dark">Live preview</p><div id="live"></div><p class="mut" style="margin-top:14px">This is how your split swap card will look to the community.</p></aside></div></div>`;
  const live = () => {
    const offer = $('#pf').offer.value.trim() || 'Guitar', want = $('#pf').want.value.trim() || 'Spanish';
    const lvl = $('#pf').level.value, desc = $('#pf').description.value.trim() || 'Open to a friendly, relaxed swap.';
    const box = $('#live'); if (!box) return;
    box.innerHTML = `<article class="card livecard" style="--h:${hue(offer)};--h2:${hue(want)}"><div class="media"><div class="ph"><span>${esc(offer[0])}</span></div><em class="lv">${esc(lvl)}</em><em class="rt">* 5.0</em></div>
    <div class="swap"><div class="t"><small>I can teach</small><b>${esc(offer)}</b></div><i aria-hidden="true">&harr;</i><div class="w"><small>I want to learn</small><b>${esc(want)}</b></div></div>
    <div class="cb"><p>${esc(desc)}</p><footer>${ava(me ? me.name : 'You')}<a href="#/u/${me ? me.id : ''}">${esc(me ? me.name : 'You')}</a><span class="you">Preview</span></footer></div></article>`;
    box.classList.remove('flip'); void box.offsetWidth; box.classList.add('flip');
  };
  live(); $('#pf').addEventListener('input', live);
  $('#im').onchange = e => { const f = e.target.files[0]; if (f) { const v = $('#pv'); v.src = URL.createObjectURL(f); v.style.display = 'block'; v.classList.remove('pop'); void v.offsetWidth; v.classList.add('pop'); } };
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    try { await api(p ? '/posts/' + p.id : '/posts', { method: p ? 'PUT' : 'POST', body: new FormData(e.target) }); toast(p ? 'Changes saved' : 'Published'); location.hash = '#/dash'; }
    catch (x) { $('#er').textContent = x.message; }
  };
}

function shell(active, html) {
  const l = (h, t) => `<a class="${active === h ? 'on' : ''}" href="#/${h}">${t}</a>`;
  app.innerHTML = `<div class="shell"><aside class="side"><div class="me">${ava(me.name)}<div><b>${esc(me.name)}</b><small>${me.role === 'admin' ? 'Administrator' : 'Member'}</small></div></div>
  ${l('dash', 'Overview')}${l('messages', 'Messages')}${l('saved', 'Saved skills')}${l('certificates', 'Certificates')}${l('new', 'Post a skill')}${l('browse', 'Browse skills')}<a href="#/u/${me.id}">My profile</a>${me.role === 'admin' ? l('admin', 'Admin panel') : ''}</aside><section class="main"><nav class="qlinks" aria-label="Sections">${[['dash', 'Overview'], ['messages', 'Messages'], ['saved', 'Saved'], ['certificates','Certificates'], ['new', 'Post a skill'], ['u/' + me.id, 'My profile']].concat(me.role === 'admin' ? [['admin', 'Admin']] : []).map(x => `<a class="${active === x[0] ? 'on' : ''}" href="#/${x[0]}">${x[1]}</a>`).join('')}</nav>${html}</section></div>`;
}

async function dash() {
  const [s, sw, ps, mt, ins, bl, alerts, certs] = await Promise.all([api('/dashboard'), api('/swaps'), api('/my/posts'), api('/matches'), api('/insights'), api('/blocks'), api('/alerts').catch(()=>[]), api('/certificates').catch(()=>[])]);
  const t = (n, l) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`;
  const row = x => {
    const mine = x.to_user === me.id, other = mine ? x.from_name : x.to_name, oid = mine ? x.from_user : x.to_user;
    return `<div class="item">${ava(other)}<div class="g"><b>${esc(other)}</b><em>${mine ? 'wants to learn' : 'you asked about'} ${esc(x.offer)} / teaches ${esc(x.want)}</em></div>
    <span class="pill ${x.status}">${x.status}</span>${mine && x.status === 'pending' ? `<button class="btn sm mint" data-st="accepted" data-id="${x.id}">Accept</button><button class="btn sm alt" data-st="declined" data-id="${x.id}">Decline</button>` : ''}
    ${x.status === 'accepted' ? `<button class="btn sm mint" data-done="${x.id}">Mark complete</button>` : ''}${x.status === 'completed' && !x.reviewed ? `<button class="btn sm" data-rev="${x.id}">Leave review</button>` : ''}<a class="btn sm alt" href="#/messages/${oid}">Message</a></div>`;
  };
  shell('dash', `<h1>Hi ${esc(me.name.split(' ')[0])}, here is your week</h1><div class="tiles">${t(s.credits ?? 0,'Credits')}${t(s.pending, 'Requests waiting')}${t(s.active, 'Active swaps')}${t(s.alerts ?? 0, 'Smart alerts')}${t(s.certificates ?? 0,'Certificates')}</div>
  <div class="creditbar panel"><div class="g"><b>Swap Credits</b><em>Use 1 credit to propose a swap. Earn +1 when a swap is completed. New members get starter credits.</em><span class="cbar" aria-hidden="true"><i id="creditbar-fill" style="width:${Math.min(100,(s.credits ?? 0) * 10)}%"></i></span></div><div class="row"><span class="creditpill"><span class="coin" aria-hidden="true"></span>${s.credits ?? 0} credits</span><button class="btn sm" id="topup">Add 3 credits</button></div></div>
  ${alerts.length ? `<h2>Smart match alerts</h2><div class="list">${alerts.map(a=>`<div class="item ${a.seen?'':'unseen'}"><div class="g"><b>${esc(a.match_name)} is a smart match</b><em>They teach <b>${esc(a.match_offer)}</b> and want <b>${esc(a.match_want)}</b></em><div class="matchflow"><span class="mchip">${esc(a.match_offer)}</span><i class="glowline" aria-hidden="true"></i><span class="mchip alt">${esc(a.match_want)}</span></div></div><a class="btn sm" href="#/u/${a.match_user_id}">View profile</a></div>`).join('')}</div><p style="margin:-4px 0 14px"><button class="btn sm alt" id="markAlerts">Mark alerts as seen</button></p>` : `<h2>Smart match alerts</h2>${empty('No smart matches yet. Post a skill and we-ll alert you when someone is a good fit.')}`}
  <h2>Your certificates</h2>
  ${certs.length ? `<div class="certs">${certs.map(c=>certCard(c, me.name)).join('')}</div>` : empty('No certificates yet. When a swap is completed, you will earn a digital badge you can share on LinkedIn.', 'Open certificates', '#/certificates')}
  ${mt.length ? `<h2>Matches for you</h2><p class="mut" style="margin:-6px 0 14px">These members teach what you want to learn and want what you teach.</p><div class="grid">${mt.map(card).join('')}</div>` : ''}<h2>Swap requests</h2><div class="list">${sw.map(row).join('') || empty('No swap requests yet. Browse skills and propose your first swap.', 'Browse skills', '#/browse')}</div>
  ${ins.length ? `<h2>Post insights</h2><div class="list">${ins.map(i => { const mx = Math.max(i.reach, i.views, i.saves, i.requests, 1); const cols = [['Reached', i.reach], ['Views', i.views], ['Saves', i.saves], ['Requests', i.requests]]; return `<div class="item"><div class="g"><b>${esc(i.offer)} &harr; ${esc(i.want)}</b><em>${i.reach ? Math.round(i.requests / i.reach * 100) : 0}% of people reached asked to swap</em></div><div class="ins">${cols.map(([l, v]) => `<span title="${l}: ${v}"><em class="mbar"><i style="height:${Math.max(10, Math.round(v / mx * 100))}%"></i></em><b>${v}</b>${l}</span>`).join('')}</div></div>`; }).join('')}</div>` : ''}<h2>Your posts</h2>${ps.length ? `<div class="grid" id="mine">${ps.map(card).join('')}</div>` : empty('You have not posted a skill yet.', 'Post a skill', '#/new')}${bl.length ? `<h2>Blocked members</h2><div class="list">${bl.map(x => `<div class="item">${ava(x.name)}<div class="g"><b>${esc(x.name)}</b></div><button class="btn sm alt" data-block="${x.id}">Unblock</button></div>`).join('')}</div>` : ''}`);
  document.querySelectorAll('#mine .card footer').forEach((f, i) => { f.insertAdjacentHTML('beforeend', `<button class="btn sm red" data-del="${ps[i].id}">Delete</button>`); });
  const tu = $('#topup'); if (tu) tu.onclick = async () => { try { const bar = $('#creditbar-fill'); if (bar) coinFly(bar); const d = await api('/credits/topup',{method:'POST'}); toast('Credits added: ' + d.credits); setTimeout(route, 650); } catch(x){ toast(x.message); } };
  const ma = $('#markAlerts'); if (ma) ma.onclick = async () => { await api('/alerts/read',{method:'POST'}).catch(()=>{}); toast('Alerts marked as seen'); route(); };
}

async function messages(id) {
  const cs = await api('/conversations'), picked = !!id; id = id || cs[0]?.id;
  shell('messages', `<h1>Messages</h1><div class="chat${picked ? ' picked' : ''}"><div class="convs">${cs.map(c => `<a class="${c.id == id ? 'on' : ''}" href="#/messages/${c.id}">${ava(c.name)}<span><b>${esc(c.name)}</b><small>${esc(c.body)}</small></span>${c.unread ? '<i class="dot"></i>' : ''}</a>`).join('') || '<p class="empty" style="border:0">No conversations yet. Propose a swap to start one.</p>'}</div>
  <div class="thread">${id ? `<div class="th"><a class="back" href="#/messages" aria-label="Back to chats">&lsaquo;</a><h3 id="who"></h3></div><div id="msgs" aria-live="polite"></div><form id="mf"><input name="body" placeholder="Write a message" autocomplete="off" required aria-label="Message"><button class="btn" aria-label="Send message"><span>Send</span><i class="plane" aria-hidden="true">&#10148;</i></button></form>` : '<p class="empty" style="margin:20px">Pick a conversation to start chatting.</p>'}</div></div>`);
  if (!id) return;
  const load = async () => {
    const d = await api('/messages/' + id), box = $('#msgs'); if (!box) return;
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 40, prev = +box.dataset.n || 0;
    $('#who').textContent = d.with.name;
    box.innerHTML = d.messages.map((m, i, all) => `<div class="m ${m.sender === me.id ? 'me' : ''}" title="${ago(m.created_at)}">${esc(m.body)}${i === all.map(x => x.sender).lastIndexOf(me.id) && m.sender === me.id ? `<small>${m.read ? 'Seen' : 'Sent'}</small>` : ''}</div>`).join('') || '<p style="color:var(--mut)">Say hello and agree on what you will teach each other.</p>';
    box.querySelectorAll('.m').forEach((m, i) => { if (prev && i >= prev) m.classList.add('new'); }); box.dataset.n = d.messages.length;
    if (end) box.scrollTop = box.scrollHeight;
  };
  await load(); $('#msgs').scrollTop = 1e6;
  $('#mf').onsubmit = async e => { e.preventDefault(); const i = e.target.body, btn = e.target.querySelector('.btn'), box = $('#msgs'); if (!i.value.trim()) return; const typ = document.createElement('div'); typ.className = 'typing'; typ.innerHTML = '<i></i><i></i><i></i>'; box.append(typ); box.scrollTop = 1e6; btn.classList.add('sent'); try { await api('/messages', { method: 'POST', body: { to: id, body: i.value } }); i.value = ''; await load(); $('#msgs').scrollTop = 1e6; } catch (x) { toast(x.message); typ.remove(); } finally { setTimeout(() => btn.classList.remove('sent'), 400); } };
  poll = setInterval(() => load().catch(() => {}), 4000);
}

function reportDlg(t) {
  if (!me) { location.hash = '#/login'; return; }
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h3>Report this ${t.post_id ? 'post' : 'member'}</h3><label>Reason<select>${['Spam or scam', 'Inappropriate content', 'Harassment', 'Fake or misleading', 'Other'].map(r => `<option>${r}</option>`).join('')}</select></label>
  <label>Details (optional)<textarea rows="3" maxlength="500"></textarea></label><div class="two"><button class="btn red" value="ok">Send report</button><button class="btn alt" value="x">Cancel</button></div></form>`;
  document.body.append(d); d.showModal();
  d.onclose = async () => {
    if (d.returnValue === 'ok') try { await api('/reports', { method: 'POST', body: { ...t, reason: d.querySelector('select').value, details: d.querySelector('textarea').value } }); toast('Thanks, our team will review this'); } catch (x) { toast(x.message); }
    d.remove();
  };
}

async function saved() {
  const ps = await api('/saves');
  shell('saved', `<h1>Saved skills</h1>${ps.length ? `<div class="grid">${ps.map(card).join('')}</div>` : empty('Tap the heart on any skill to keep it here for later.', 'Browse skills', '#/browse')}`);
}

async function adminView() {
  if (me.role !== 'admin') { location.hash = '#/dash'; return; }
  const [s, us, ps, rs] = await Promise.all([
    api('/admin/stats').catch(() => ({ users: 0, posts: 0, swaps: 0, messages: 0 })),
    api('/admin/users').catch(() => []),
    api('/posts?nolog=1').catch(() => []),
    api('/admin/reports').catch(() => [])
  ]);
  const t = (n, l) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`;
  shell('admin', `<h1>Admin panel</h1><div class="tiles">${t(s.users, 'Members')}${t(s.posts, 'Skill posts')}${t(s.swaps, 'Accepted swaps')}${t(s.messages, 'Messages sent')}</div>
  <h2>Reports${rs.filter(r => r.status === 'open').length ? ` (${rs.filter(r => r.status === 'open').length} open)` : ''}</h2><div class="list">${rs.map(r => `<div class="item"><span class="pill ${r.status === 'open' ? '' : 'ok'}">${r.status}</span><div class="g"><b>${esc(r.reason)}: ${r.post_id ? esc(r.offer) + ' &harr; ' + esc(r.want) : 'member ' + esc(r.target_name)}</b><em>Reported by ${esc(r.reporter)}${r.details ? ' - ' + esc(r.details) : ''}</em></div>${r.status === 'open' ? `${r.post_id ? `<button class="btn sm red" data-del="${r.post_id}">Remove post</button>` : ''}${r.target_user ? `<button class="btn sm red" data-ban="${r.target_user}" data-to="true">Suspend member</button>` : ''}<button class="btn sm mint" data-rep="${r.id}" data-rs="resolved">Resolve</button><button class="btn sm alt" data-rep="${r.id}" data-rs="dismissed">Dismiss</button>` : ''}</div>`).join('') || empty('No reports. Everything looks calm.')}</div><h2>Members</h2><div class="scroll"><table class="tbl"><tr><th>Name</th><th>Email</th><th>Posts</th><th>Joined</th><th>Status</th><th></th></tr>${us.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.posts}</td><td>${new Date(u.created_at).toLocaleDateString()}</td>
  <td><span class="pill ${u.banned ? 'bad' : 'ok'}">${u.role === 'admin' ? 'admin' : u.banned ? 'suspended' : 'active'}</span></td>
  <td>${u.role === 'admin' ? '' : `<button class="btn sm ${u.banned ? 'mint' : 'red'}" data-ban="${u.id}" data-to="${!u.banned}">${u.banned ? 'Restore' : 'Suspend'}</button>`}</td></tr>`).join('')}</table></div>
  <h2>Skill posts</h2><div class="scroll"><table class="tbl"><tr><th>Teaches</th><th>Wants</th><th>By</th><th></th></tr>${ps.map(p => `<tr><td>${esc(p.offer)}</td><td>${esc(p.want)}</td><td>${esc(p.name)}</td><td><button class="btn sm red" data-del="${p.id}">Remove</button></td></tr>`).join('')}</table></div>`);
}

async function certificatePage(id) {
  const c = await api('/certificates/' + id);
  const url = location.origin + location.pathname + '#/certificate/' + c.id;
  const li = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(url);
  const liAdd = 'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=' + encodeURIComponent(c.skill + ' Skill Certificate') + '&organizationName=' + encodeURIComponent('Tradeskill') + '&issueYear=' + new Date(c.created_at).getFullYear() + '&issueMonth=' + (new Date(c.created_at).getMonth()+1) + '&certUrl=' + encodeURIComponent(url) + '&certId=' + encodeURIComponent('TS-' + c.id);
  app.innerHTML = `<div class="wrap sec"><div class="cert-page"><p class="mut" style="margin-bottom:14px">Digital skill certificate</p><div class="cert cert-big"><div class="cert-in"><small>Tradeskill Certificate of Skill Completion</small><h3>${esc(c.skill)}</h3><p style="font-size:1.1rem;margin:10px 0"><b>${esc(c.learner_name)}</b> completed <b>${esc(c.skill)}</b> learning with <b>${esc(c.teacher_name)}</b>.</p><p class="mut">This badge was earned through a completed real skill swap on Tradeskill.</p><div class="cert-foot"><span>Issued ${new Date(c.created_at).toLocaleDateString()}</span><span class="cert-seal">Verified Swap - TS-${c.id}</span></div></div><div class="cert-actions"><a class="btn" href="${li}" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a><a class="btn alt" href="${liAdd}" target="_blank" rel="noopener noreferrer">Add to LinkedIn profile</a><button class="btn alt" data-copycert="${c.id}">Copy certificate link</button></div></div><div class="panel" style="margin-top:18px"><h2 style="margin:0 0 8px">Share this badge</h2><p class="mut">Use -Share on LinkedIn- to post your achievement, or -Add to LinkedIn profile- to add it under Licenses & Certifications.</p></div></div></div>`;
}
async function certificatesPage() {
  const certs = await api('/certificates').catch(()=>[]);
  shell('certificates', `<h1>Certificates & badges</h1><p class="mut" style="margin:-6px 0 18px">Earn a digital skill certificate when you complete a swap. Share it on LinkedIn or copy your badge link.</p>${certs.length ? `<div class="certs">${certs.map(c=>certCard(c, me.name)).join('')}</div>` : empty('No certificates yet. Complete a swap to earn your first skill badge.', 'Browse skills', '#/browse')}`);
}

async function profile(id) {
  const d = await api('/users/' + id), u = d.user, own = me && me.id == u.id;
  const fld = (k, l, ph) => `<label>${l}<input name="${k}" value="${esc(u[k])}" placeholder="${ph}" maxlength="120"></label>`;
  const meta = [['Location', u.location], ['Speaks', u.languages], ['Available', u.availability]].filter(x => x[1]).map(x => `<span class="tagk"><small>${x[0]}</small>${esc(x[1])}</span>`).join('') + (u.website ? `<a class="tagk" href="${esc(u.website)}" target="_blank" rel="noopener noreferrer nofollow"><small>Website</small>Visit &rarr;</a>` : '');
  app.innerHTML = `<div class="wrap sec"><div class="panel prof">${ava(u.name)}<div class="g"><h1>${esc(u.name)}</h1>${u.headline ? `<p class="hl">${esc(u.headline)}</p>` : ''}
  <p class="mut">${u.rating ? '<span class="stars">&#9733; ' + u.rating + '</span> from ' + u.reviews + ' review' + (u.reviews == 1 ? '' : 's') : 'No reviews yet'} - ${u.done} swap${u.done == 1 ? '' : 's'} completed - <span class="coin"></span>${u.credits ?? 0} credits - joined ${new Date(u.created_at).toLocaleDateString()}</p>
  ${meta ? `<div class="metas">${meta}</div>` : ''}
  ${own ? `<form id="bf">${fld('headline', 'Headline', 'Guitarist and self-taught developer')}<div class="two">${fld('location', 'Location', 'Dhaka, Bangladesh')}${fld('languages', 'Languages', 'Bangla, English')}</div><div class="two">${fld('availability', 'Availability', 'Evenings and weekends')}${fld('website', 'Website', 'https://')}</div>
  <label>About you<textarea name="bio" rows="3" maxlength="500" placeholder="Tell people how you like to teach.">${esc(u.bio)}</textarea></label><button class="btn sm">Save profile</button></form>`
    : `<p style="margin-top:10px">${esc(u.bio) || 'This member has not written a bio yet.'}</p>${me ? `<div class="row" style="margin-top:16px"><a class="btn sm" href="#/messages/${u.id}">Message</a><button class="btn sm alt" data-block="${u.id}">${d.blocked ? 'Unblock' : 'Block'}</button><button class="btn sm alt" data-ru="${u.id}">Report</button></div>` : ''}`}</div></div>
  ${d.certificates?.length ? `<h2>Skill certificates</h2><p class="mut" style="margin:-6px 0 14px">Earned by completing real swaps.</p><div class="certs">${d.certificates.map(c=>certCard(c,u.name)).join('')}</div>` : ''}
  <h2>Skills offered</h2>${d.posts.length ? `<div class="grid">${d.posts.map(card).join('')}</div>` : empty('No posts yet.')}
  <h2>Reviews</h2><div class="list">${d.reviews.map(r => `<div class="item"><span class="pill ok stars" aria-label="${r.rating} out of 5">${'&#9733;'.repeat(r.rating)}</span><div class="g"><b>${esc(r.name)}</b><em>${esc(r.comment) || 'No comment'}</em></div></div>`).join('') || empty('Reviews appear here after a completed swap.')}</div></div>`;
  if (own) $('#bf').onsubmit = async e => { e.preventDefault(); try { await api('/me', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('Profile saved'); route(); } catch (x) { toast(x.message); } };
}

function review(id) {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h3>How was your swap?</h3><label>Rating<select><option value="5">5 - Excellent</option><option value="4">4 - Good</option><option value="3">3 - Okay</option><option value="2">2 - Poor</option><option value="1">1 - Bad</option></select></label>
  <label>Comment<textarea rows="3" maxlength="500" placeholder="What did you learn?"></textarea></label><div class="two"><button class="btn" value="ok">Submit review</button><button class="btn alt" value="x">Cancel</button></div></form>`;
  document.body.append(d); d.showModal();
  d.onclose = async () => {
    if (d.returnValue === 'ok') try { await api('/reviews', { method: 'POST', body: { swap_id: +id, rating: d.querySelector('select').value, comment: d.querySelector('textarea').value } }); toast('Review posted'); route(); } catch (x) { toast(x.message); }
    d.remove();
  };
}

app.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.swap) { if (!me) { location.hash = '#/login'; return; } const d = await api('/swaps', { method: 'POST', body: { post_id: +b.dataset.swap } }); toast('Swap request sent'); location.hash = '#/messages/' + d.to; }
    if (b.dataset.st) { await api('/swaps/' + b.dataset.id, { method: 'PATCH', body: { status: b.dataset.st } }); toast('Request ' + b.dataset.st); route(); }
    if (b.dataset.save) { if (!me) { location.hash = '#/login'; return; } const d = await api('/saves/' + b.dataset.save, { method: 'POST' }); b.classList.toggle('on', d.saved); b.textContent = d.saved ? '&#9829;' : '&#9825;'; if (d.saved) heartBurst(b); toast(d.saved ? 'Saved to your wishlist' : 'Removed from wishlist'); }
    if (b.dataset.block) { const d = await api('/blocks/' + b.dataset.block, { method: 'POST' }); toast(d.blocked ? 'Member blocked. You will no longer see each other\'s posts.' : 'Member unblocked'); route(); }
    if (b.dataset.rp || b.dataset.ru) reportDlg(b.dataset.rp ? { post_id: +b.dataset.rp } : { user_id: +b.dataset.ru });
    if (b.dataset.rep) { await api('/admin/reports/' + b.dataset.rep, { method: 'PATCH', body: { status: b.dataset.rs } }); toast('Report ' + b.dataset.rs); route(); }
    if (b.dataset.done) { await api('/swaps/' + b.dataset.done + '/complete', { method: 'POST' }); toast('Swap marked complete'); route(); }
    if (b.dataset.rev) review(b.dataset.rev);
    if (b.dataset.del && confirm('Delete this post?')) { await api('/posts/' + b.dataset.del, { method: 'DELETE' }); toast('Deleted'); route(); }
    if (b.dataset.ban) { await api('/admin/users/' + b.dataset.ban, { method: 'PATCH', body: { banned: b.dataset.to === 'true' } }); toast('Member updated'); route(); }
    if (b.dataset.copycert) { const url = location.origin + location.pathname + '#/certificate/' + b.dataset.copycert; try { await navigator.clipboard.writeText(url); } catch { prompt('Copy certificate link:', url); } const old = b.textContent; b.textContent = 'Copied!'; b.classList.add('copied'); setTimeout(() => { b.textContent = old; b.classList.remove('copied'); }, 2000); toast('Certificate link copied'); }
  } catch (x) { toast(x.message); }
});

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const io = 'IntersectionObserver' in window && !reduced ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; const el = e.target; io.unobserve(el);
  if (el.dataset.n) return count(el);
  el.classList.add('vis');
  if (el.classList.contains('steps')) { setTimeout(() => el.classList.remove('rv'), 50); return; }
  setTimeout(() => el.classList.remove('rv', 'vis'), 1300);
}), { threshold: .1 }) : null;
function count(el) {
  const n = +el.dataset.n, t0 = performance.now();
  (function f(t) { const k = Math.min(1, (t - t0) / 1000); el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
}
function reveal() {
  if (!io) return;
  document.querySelectorAll('#app .card,#app .item,#app .steps,#app .steps>div,#app .tile,#app .sec h2,#app .cta,#app .tbl,#app .cert,#app .postside').forEach((el, i) => {
    if (el.classList.contains('rv')) return; el.classList.add('rv'); el.style.setProperty('--d', (i % 6) * 80 + 'ms'); io.observe(el);
  });
  document.querySelectorAll('#app .tile b,#app .ins b').forEach(el => { const n = parseInt(el.textContent); if (isNaN(n) || el.dataset.n) return; el.dataset.n = n; el.textContent = '0'; io.observe(el); });
}

function heartBurst(b) {
  if (reduced) return;
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('span');
    s.className = 'hburst'; s.innerHTML = '&#10084;';
    s.style.setProperty('--a', (i * 45) + 'deg');
    s.style.setProperty('--dist', (18 + Math.random() * 14) + 'px');
    b.append(s); setTimeout(() => s.remove(), 700);
  }
}
function coinFly(target) {
  const b = $('#topup'); if (!b || reduced) return;
  const r = target.getBoundingClientRect(), br = b.getBoundingClientRect();
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('span');
    c.className = 'flycoin'; c.style.left = (br.left + br.width / 2) + 'px'; c.style.top = (br.top + br.height / 2) + 'px';
    c.style.setProperty('--dx', (r.left + r.width / 2 - (br.left + br.width / 2)) + 'px');
    c.style.setProperty('--dy', (r.top + r.height / 2 - (br.top + br.height / 2)) + 'px');
    c.style.animationDelay = (i * 90) + 'ms';
    document.body.append(c); setTimeout(() => c.remove(), 900);
  }
}
const navShadow = () => $('#nav').classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', navShadow, { passive: true }); navShadow();
if (!reduced) {
  document.addEventListener('pointermove', e => {
    const c = e.target.closest('.card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    c.style.setProperty('--tx', (-py * 5).toFixed(2) + 'deg');
    c.style.setProperty('--ty', (px * 6).toFixed(2) + 'deg');
  });
  document.addEventListener('pointerleave', e => { const c = e.target.closest && e.target.closest('.card'); if (c) { c.style.setProperty('--tx', '0deg'); c.style.setProperty('--ty', '0deg'); } }, true);
  document.addEventListener('mouseover', e => {
    const st = e.target.closest('.stage'); if (!st || st._t) return; st._t = 1;
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('span'); s.className = 'spark';
      s.innerHTML = i % 2 ? '&#9834;' : '&#128172;';
      s.style.left = (34 + Math.random() * 32) + '%'; s.style.top = (34 + Math.random() * 32) + '%';
      s.style.setProperty('--dx', (Math.random() * 80 - 40).toFixed(0) + 'px');
      s.style.setProperty('--dy', (-40 - Math.random() * 60).toFixed(0) + 'px');
      s.style.animationDelay = (i * 45) + 'ms';
      st.append(s); setTimeout(() => s.remove(), 1100);
    }
    setTimeout(() => { st._t = 0; }, 1200);
  });
}
document.addEventListener('input', e => {
  const f = e.target; if (!/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
  if (f.type === 'file') return;
  f.classList.remove('bad');
  f.classList.toggle('good', f.checkValidity && f.value.trim() !== '');
});
document.addEventListener('invalid', e => { e.target.classList.add('bad'); }, true);
document.addEventListener('dragover', e => { const l = e.target.closest('label'); if (l && l.querySelector('input[type=file]')) { e.preventDefault(); l.classList.add('drag'); } });
document.addEventListener('dragleave', e => { const l = e.target.closest('label'); if (l) l.classList.remove('drag'); });
document.addEventListener('drop', e => { const l = e.target.closest('label'); if (l && l.querySelector('input[type=file]')) { e.preventDefault(); l.classList.remove('drag'); } });

const guarded = new Set(['edit', 'saved', 'dash', 'new', 'messages', 'admin', 'certificates']);
async function route() {
  clearInterval(poll);
  if (token && !me) me = await api('/me').catch(() => { localStorage.removeItem('t'); token = null; return null; });
  const [, r = '', a] = location.hash.slice(1).split('/');
  nav();
  if (me) api('/dashboard').then(s => { if (s.unread) document.querySelectorAll('#nav a[href="#/messages"],#tabs a[href="#/messages"]').forEach(m => m.insertAdjacentHTML('beforeend', `<b class="bdg">${s.unread}</b>`)); }).catch(() => {});
  if (guarded.has(r) && !me) { location.hash = '#/login'; return; }
  const v = { '': home, browse: () => browse(a), login: () => authView(0), register: () => authView(1), dash, new: newPost, messages: () => messages(a), admin: adminView, certificate: () => certificatePage(a), certificates: certificatesPage, edit: async () => { const p = (await api('/my/posts')).find(x => x.id == a); if (!p) throw new Error('Post not found'); newPost(p); }, saved, u: () => profile(a) }[r] || home;
  const sk = setTimeout(() => { app.innerHTML = '<div class="wrap sec"><div class="grid">' + '<div class="skel"></div>'.repeat(3) + '</div></div>'; }, 300);
  try { await v(); } catch (x) { app.innerHTML = empty(esc(x.message)); }
  clearTimeout(sk); reveal();
  scrollTo(0, 0);
}
addEventListener('hashchange', route); route();
