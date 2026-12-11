const express = require('express'), { Pool } = require('pg'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), multer = require('multer'), path = require('path'), fs = require('fs'),
  cloudinary = require('cloudinary').v2;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost') ? { rejectUnauthorized: false } : false
});
const SECRET = process.env.JWT_SECRET || 'change-this-secret';
const q = (s, p) => pool.query(s, p).then(r => r.rows);
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5e6 }, fileFilter: (r, f, cb) => cb(null, /^image\//.test(f.mimetype)) });
const upImg = file => new Promise((ok, bad) => { const st = cloudinary.uploader.upload_stream({ folder: 'tradeskill', resource_type: 'image' }, (e, r) => e ? bad(e) : ok(r.secure_url)); st.end(file.buffer); });
const wrap = f => (req, res) => f(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }); });
const auth = async (req, res, next) => {
  try {
    const { id } = jwt.verify((req.headers.authorization || '').slice(7), SECRET);
    const [u] = await q('select id,name,email,role,banned,credits from users where id=$1', [id]);
    if (!u || u.banned) throw 0; req.user = u; next();
  } catch { res.status(401).json({ error: 'Please log in to continue' }); }
};
const admin = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' });
const sign = u => jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });
const pub = u => ({ id: u.id, name: u.name, email: u.email, role: u.role, credits: u.credits ?? 0 });

const app = express();
app.use(express.json()); app.use(express.static(path.join(__dirname, 'public')));

// ---- auth
app.post('/api/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !/^\S+@\S+$/.test(email || '') || (password || '').length < 6)
    return res.status(400).json({ error: 'Enter your name, a valid email and a password of 6+ characters' });
  if ((await q('select 1 from users where email=$1', [email.toLowerCase()])).length)
    return res.status(409).json({ error: 'That email is already registered. Try logging in.' });
  const [u] = await q('insert into users(name,email,password,credits) values($1,$2,$3,2) returning *', [name.trim(), email.toLowerCase(), await bcrypt.hash(password, 10)]);
  res.json({ token: sign(u), user: pub(u) });
}));
app.post('/api/login', wrap(async (req, res) => {
  const [u] = await q('select * from users where email=$1', [(req.body.email || '').toLowerCase()]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password))) return res.status(401).json({ error: 'Email or password is incorrect' });
  if (u.banned) return res.status(403).json({ error: 'This account has been suspended' });
  res.json({ token: sign(u), user: pub(u) });
}));
app.get('/api/me', auth, (req, res) => res.json(pub(req.user)));

// ---- posts
const viewer = req => { try { return 'u' + jwt.verify((req.headers.authorization || '').slice(7), SECRET).id; } catch { return 'ip' + req.ip; } };
const uid = req => +viewer(req).slice(1) || 0;
const NB = n => `not exists(select 1 from blocks b where (b.blocker=$${n} and b.blocked=p.user_id) or (b.blocker=p.user_id and b.blocked=$${n}))`;
const RATING = '(select round(avg(rating),1) from reviews where reviewee=p.user_id) rating';
app.get('/api/posts', wrap(async (req, res) => {
  const s = '%' + (req.query.q || '') + '%', me = uid(req);
  const rows = await q(`select p.*,u.name,${RATING},exists(select 1 from saves v where v.post_id=p.id and v.user_id=$2) saved
    from posts p join users u on u.id=p.user_id where not u.banned and ${NB(2)}
    and (p.offer ilike $1 or p.want ilike $1 or p.description ilike $1) order by p.id desc limit 60`, [s, me]);
  res.json(rows);
  if (!req.query.nolog) q(`insert into post_views(post_id,viewer) select p.id,$2 from posts p where p.id=any($1::int[]) and p.user_id<>$3
    on conflict (post_id,viewer) do update set hits=post_views.hits+1`, [rows.map(r => r.id), viewer(req), me]).catch(() => {});
}));
app.get('/api/my/posts', auth, wrap(async (req, res) =>
  res.json(await q('select p.*,u.name,(select round(avg(rating),1) from reviews where reviewee=p.user_id) rating from posts p join users u on u.id=p.user_id where p.user_id=$1 order by p.id desc', [req.user.id]))));
app.post('/api/posts', auth, upload.single('image'), wrap(async (req, res) => {
  const { offer, want, description, level } = req.body;
  if (!offer || !want) return res.status(400).json({ error: 'Tell us what you can teach and what you want to learn' });
  const [p] = await q('insert into posts(user_id,offer,want,description,level,image) values($1,$2,$3,$4,$5,$6) returning *',
    [req.user.id, offer.trim(), want.trim(), (description || '').trim(), level || 'Beginner', req.file ? await upImg(req.file) : null]);
  res.json(p);
  const matches = await q(`select id,user_id from posts where id<>$1 and user_id<>$2 and offer ilike '%'||$3||'%' and want ilike '%'||$4||'%'`, [p.id, req.user.id, p.want, p.offer]).catch(()=>[]);
  for (const m of matches) {
    await q('insert into match_alerts(user_id,post_id,match_post_id) values($1,$2,$3) on conflict do nothing', [m.user_id, m.id, p.id]).catch(()=>{});
    await q('insert into match_alerts(user_id,post_id,match_post_id) values($1,$2,$3) on conflict do nothing', [req.user.id, p.id, m.id]).catch(()=>{});
  }
}));
app.delete('/api/posts/:id', auth, wrap(async (req, res) => {
  await q('delete from posts where id=$1 and (user_id=$2 or $3)', [req.params.id, req.user.id, req.user.role === 'admin']);
  res.json({ ok: true });
}));

// ---- swaps
app.post('/api/swaps', auth, wrap(async (req, res) => {
  const [p] = await q('select * from posts where id=$1', [req.body.post_id]);
  if (!p) return res.status(404).json({ error: 'That post no longer exists' });
  if (p.user_id === req.user.id) return res.status(400).json({ error: "You can't swap with yourself" });
  if ((await q('select 1 from blocks where (blocker=$1 and blocked=$2) or (blocker=$2 and blocked=$1)', [req.user.id, p.user_id])).length) return res.status(403).json({ error: "You can't swap with this member" });
  const r = await q('insert into swaps(post_id,from_user,to_user) values($1,$2,$3) on conflict do nothing returning id', [p.id, req.user.id, p.user_id]);
  if (r.length) await q('insert into messages(sender,receiver,body) values($1,$2,$3)',
    [req.user.id, p.user_id, `Hi! I'd like to swap skills. I saw you teach ${p.offer} and want to learn ${p.want}.`]);
  res.json({ to: p.user_id });
}));
app.get('/api/swaps', auth, wrap(async (req, res) => res.json(await q(
  `select s.*,p.offer,p.want,f.name from_name,t.name to_name,exists(select 1 from reviews r where r.swap_id=s.id and r.reviewer=$1) reviewed from swaps s join posts p on p.id=s.post_id
   join users f on f.id=s.from_user join users t on t.id=s.to_user where s.from_user=$1 or s.to_user=$1 order by s.id desc`, [req.user.id]))));
app.patch('/api/swaps/:id', auth, wrap(async (req, res) => {
  if (!['accepted', 'declined'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  await q('update swaps set status=$1 where id=$2 and to_user=$3', [req.body.status, req.params.id, req.user.id]);
  res.json({ ok: true });
}));
app.get('/api/dashboard', auth, wrap(async (req, res) => {
  try {
    res.json((await q(
      `select (select count(*) from posts where user_id=$1)::int posts,
   (select count(*) from swaps where to_user=$1 and status='pending')::int pending,
   (select count(*) from swaps where (to_user=$1 or from_user=$1) and status='accepted')::int active,
   (select count(*) from messages where receiver=$1 and not read)::int unread,
   coalesce((select credits from users where id=$1),0)::int credits,
   (select count(*) from match_alerts where user_id=$1 and not seen)::int alerts,
   (select count(*) from certificates where learner=$1)::int certificates`, [req.user.id]))[0]);
  } catch (e) {
    const [base] = await q(`select (select count(*) from posts where user_id=$1)::int posts,
   (select count(*) from swaps where to_user=$1 and status='pending')::int pending,
   (select count(*) from swaps where (to_user=$1 or from_user=$1) and status='accepted')::int active,
   (select count(*) from messages where receiver=$1 and not read)::int unread`, [req.user.id]);
    res.json({ ...base, credits: 0, alerts: 0, certificates: 0 });
  }
}));

// ---- messages
app.get('/api/conversations', auth, wrap(async (req, res) => {
  const rows = await q(`select distinct on (o.id) o.id,o.name,m.body,m.created_at,(m.receiver=$1 and not m.read) unread
    from messages m join users o on o.id=case when m.sender=$1 then m.receiver else m.sender end
    where (m.sender=$1 or m.receiver=$1) and not exists(select 1 from blocks b where (b.blocker=$1 and b.blocked=o.id) or (b.blocker=o.id and b.blocked=$1)) order by o.id,m.id desc`, [req.user.id]);
  res.json(rows.sort((a, b) => b.created_at - a.created_at));
}));
app.get('/api/messages/:id', auth, wrap(async (req, res) => {
  const [who] = await q('select id,name from users where id=$1', [req.params.id]);
  if (!who) return res.status(404).json({ error: 'User not found' });
  await q('update messages set read=true where sender=$1 and receiver=$2', [who.id, req.user.id]);
  res.json({ with: who, messages: await q(`select * from messages where (sender=$1 and receiver=$2) or (sender=$2 and receiver=$1) order by id`, [req.user.id, who.id]) });
}));
app.post('/api/messages', auth, wrap(async (req, res) => {
  const body = (req.body.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Write a message first' });
  if ((await q('select 1 from blocks where (blocker=$1 and blocked=$2) or (blocker=$2 and blocked=$1)', [req.user.id, req.body.to])).length) return res.status(403).json({ error: "You can't message this member" });
  await q('insert into messages(sender,receiver,body) values($1,$2,$3)', [req.user.id, req.body.to, body]);
  res.json({ ok: true });
}));

// ---- profiles, completion, reviews, matches
app.put('/api/me', auth, wrap(async (req, res) => {
  const b = req.body, t = (v, n) => String(v || '').trim().slice(0, n), site = t(b.website, 200);
  await q('update users set bio=$1,headline=$2,location=$3,languages=$4,availability=$5,website=$6 where id=$7',
    [t(b.bio, 500), t(b.headline, 80), t(b.location, 80), t(b.languages, 120), t(b.availability, 120), /^https?:\/\//i.test(site) ? site : '', req.user.id]);
  res.json({ ok: true });
}));
app.get('/api/users/:id', wrap(async (req, res) => {
  const [user] = await q(`select u.id,u.name,u.bio,u.headline,u.location,u.languages,u.availability,u.website,u.created_at,
    (select round(avg(rating),1) from reviews where reviewee=u.id) rating,(select count(*) from reviews where reviewee=u.id)::int reviews,
    (select count(*) from swaps where status='completed' and (from_user=u.id or to_user=u.id))::int done
    from users u where u.id=$1 and not u.banned`, [req.params.id]);
  if (!user) return res.status(404).json({ error: 'Member not found' });
  res.json({ user, blocked: !!(await q('select 1 from blocks where blocker=$1 and blocked=$2', [uid(req), user.id])).length,
    posts: await q('select p.*,u.name,$2::numeric rating,exists(select 1 from saves v where v.post_id=p.id and v.user_id=$3) saved from posts p join users u on u.id=p.user_id where p.user_id=$1 order by p.id desc', [user.id, user.rating, uid(req)]),
    reviews: await q('select r.rating,r.comment,r.created_at,u.name from reviews r join users u on u.id=r.reviewer where r.reviewee=$1 order by r.id desc', [user.id]),
    certificates: await q(`select c.id,c.skill,c.created_at,u.name teacher_name,c.teacher from certificates c join users u on u.id=c.teacher where c.learner=$1 order by c.id desc`, [user.id]) });
}));
app.post('/api/swaps/:id/complete', auth, wrap(async (req, res) => {
  const [sw] = await q(`update swaps set status='completed' where id=$1 and status='accepted' and (from_user=$2 or to_user=$2) returning *`, [req.params.id, req.user.id]);
  const [cur] = sw ? [sw] : await q(`select * from swaps where id=$1 and status='completed' and (from_user=$2 or to_user=$2)`, [req.params.id, req.user.id]);
  if (!cur) return res.status(400).json({ error: 'Swap not found or not ready to complete' });
  const [p] = await q('select offer,want from posts where id=$1', [cur.post_id]);
  if (p) {
    const [c1] = await q('insert into certificates(swap_id,learner,teacher,skill) values($1,$2,$3,$4) on conflict do nothing returning id', [cur.id, cur.from_user, cur.to_user, p.offer]);
    const [c2] = await q('insert into certificates(swap_id,learner,teacher,skill) values($1,$2,$3,$4) on conflict do nothing returning id', [cur.id, cur.to_user, cur.from_user, p.want]);
    if (sw && (c1 || c2)) await q('update users set credits=credits+1 where id=$1 or id=$2', [cur.from_user, cur.to_user]);
  }
  res.json({ ok: true, completed: true });
}));
app.post('/api/reviews', auth, wrap(async (req, res) => {
  const { swap_id, comment } = req.body, rating = Math.round(+req.body.rating);
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose a rating from 1 to 5' });
  const [s] = await q(`select * from swaps where id=$1 and status='completed' and (from_user=$2 or to_user=$2)`, [swap_id, req.user.id]);
  if (!s) return res.status(400).json({ error: 'You can review a swap once it is marked complete' });
  await q('insert into reviews(swap_id,reviewer,reviewee,rating,comment) values($1,$2,$3,$4,$5) on conflict do nothing',
    [s.id, req.user.id, s.from_user === req.user.id ? s.to_user : s.from_user, rating, (comment || '').slice(0, 500)]);
  res.json({ ok: true });
}));
app.get('/api/matches', auth, wrap(async (req, res) => res.json(await q(
  `select distinct p.*,u.name,(select round(avg(rating),1) from reviews where reviewee=p.user_id) rating,exists(select 1 from saves v where v.post_id=p.id and v.user_id=$1) saved
   from posts p join users u on u.id=p.user_id
   join posts m on m.user_id=$1 and p.offer ilike '%'||m.want||'%' and p.want ilike '%'||m.offer||'%'
   where p.user_id<>$1 and not u.banned and ${NB(1)} order by p.id desc limit 6`, [req.user.id]))));

// ---- wishlist and insights
app.post('/api/saves/:id', auth, wrap(async (req, res) => {
  const r = await q('delete from saves where user_id=$1 and post_id=$2 returning 1', [req.user.id, req.params.id]);
  if (!r.length) await q('insert into saves(user_id,post_id) select $1,id from posts where id=$2', [req.user.id, req.params.id]);
  res.json({ saved: !r.length });
}));
app.get('/api/saves', auth, wrap(async (req, res) => res.json(await q(
  `select p.*,u.name,true saved,${RATING} from saves s join posts p on p.id=s.post_id join users u on u.id=p.user_id
   where s.user_id=$1 and not u.banned and ${NB(1)} order by s.created_at desc`, [req.user.id]))));
app.get('/api/insights', auth, wrap(async (req, res) => res.json(await q(
  `select p.id,p.offer,p.want,
   (select count(*) from post_views v where v.post_id=p.id)::int reach,
   (select coalesce(sum(hits),0) from post_views v where v.post_id=p.id)::int views,
   (select count(*) from saves s where s.post_id=p.id)::int saves,
   (select count(*) from swaps w where w.post_id=p.id)::int requests
   from posts p where p.user_id=$1 order by p.id desc`, [req.user.id]))));

// ---- edit post, block, report
app.put('/api/posts/:id', auth, upload.single('image'), wrap(async (req, res) => {
  const { offer, want, description, level } = req.body;
  if (!offer || !want) return res.status(400).json({ error: 'Tell us what you can teach and what you want to learn' });
  const r = await q('update posts set offer=$1,want=$2,description=$3,level=$4,image=coalesce($5,image) where id=$6 and user_id=$7 returning *',
    [offer.trim(), want.trim(), (description || '').trim(), level || 'Beginner', req.file ? await upImg(req.file) : null, req.params.id, req.user.id]);
  if (!r.length) return res.status(404).json({ error: 'Post not found' });
  res.json(r[0]);
}));
app.post('/api/blocks/:id', auth, wrap(async (req, res) => {
  if (+req.params.id === req.user.id) return res.status(400).json({ error: "You can't block yourself" });
  const r = await q('delete from blocks where blocker=$1 and blocked=$2 returning 1', [req.user.id, req.params.id]);
  if (!r.length) await q(`insert into blocks(blocker,blocked) select $1::int,id from users where id=$2 and role<>'admin'`, [req.user.id, req.params.id]);
  res.json({ blocked: !r.length });
}));
app.get('/api/blocks', auth, wrap(async (req, res) => res.json(await q(
  'select u.id,u.name from blocks b join users u on u.id=b.blocked where b.blocker=$1 order by u.name', [req.user.id]))));
app.post('/api/reports', auth, wrap(async (req, res) => {
  const { post_id, user_id, reason, details } = req.body;
  if (!reason || !(post_id || user_id)) return res.status(400).json({ error: 'Choose a reason for your report' });
  if (user_id && +user_id === req.user.id) return res.status(400).json({ error: "You can't report yourself" });
  await q(`insert into reports(reporter,post_id,user_id,reason,details) select $1::int,$2::int,$3::int,$4::text,$5::text
    where not exists(select 1 from reports where reporter=$1::int and status='open' and post_id is not distinct from $2::int and user_id is not distinct from $3::int)`,
    [req.user.id, post_id || null, user_id || null, String(reason).slice(0, 60), String(details || '').slice(0, 500)]);
  res.json({ ok: true });
}));
app.get('/api/admin/reports', auth, admin, wrap(async (req, res) => {
  try {
    res.json(await q(`select r.id,r.reason,r.details,r.status,r.created_at,rp.name reporter,r.post_id,p.offer,p.want,tu.name target_name,coalesce(r.user_id,p.user_id) target_user
   from reports r join users rp on rp.id=r.reporter left join posts p on p.id=r.post_id left join users tu on tu.id=coalesce(r.user_id,p.user_id)
   order by (r.status='open') desc, r.id desc limit 100`));
  } catch { res.json([]); }
}));
app.patch('/api/admin/reports/:id', auth, admin, wrap(async (req, res) => {
  if (!['resolved', 'dismissed'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  await q('update reports set status=$1 where id=$2', [req.body.status, req.params.id]); res.json({ ok: true });
}));

// ---- alerts, credits, certificates
app.get('/api/alerts', auth, wrap(async (req, res) => {
  const rows = await q(`select a.id,a.seen,a.created_at,p.offer my_offer,p.want my_want,m.offer match_offer,m.want match_want,u.name match_name,u.id match_user_id
    from match_alerts a join posts p on p.id=a.post_id join posts m on m.id=a.match_post_id join users u on u.id=m.user_id
    where a.user_id=$1 order by a.seen asc, a.id desc limit 30`, [req.user.id]);
  res.json(rows);
}));
app.post('/api/alerts/read', auth, wrap(async (req, res) => { await q('update match_alerts set seen=true where user_id=$1', [req.user.id]); res.json({ ok: true }); }));
app.post('/api/credits/topup', auth, wrap(async (req, res) => {
  const [u] = await q('update users set credits=coalesce(credits,0)+3 where id=$1 returning credits', [req.user.id]);
  res.json({ credits: u.credits });
}));
app.get('/api/certificates', auth, wrap(async (req, res) => {
  const missing = await q(`select s.id,s.from_user,s.to_user,s.post_id,p.offer,p.want from swaps s join posts p on p.id=s.post_id
    where s.status='completed' and (s.from_user=$1 or s.to_user=$1)
    and not exists(select 1 from certificates c where c.swap_id=s.id and c.learner=$1)`, [req.user.id]).catch(()=>[]);
  for (const sw of missing) {
    const skill = sw.from_user === req.user.id ? sw.offer : sw.want;
    const teacher = sw.from_user === req.user.id ? sw.to_user : sw.from_user;
    await q('insert into certificates(swap_id,learner,teacher,skill) values($1,$2,$3,$4) on conflict do nothing', [sw.id, req.user.id, teacher, skill]).catch(()=>{});
  }
  res.json(await q(`select c.id,c.skill,c.created_at,u.name teacher_name,c.teacher from certificates c join users u on u.id=c.teacher where c.learner=$1 order by c.id desc`, [req.user.id]));
}));

app.get('/api/certificates/:id', wrap(async (req, res) => {
  const [c] = await q(`select c.id,c.skill,c.created_at,c.learner,c.teacher,l.name learner_name,u.name teacher_name
    from certificates c join users l on l.id=c.learner join users u on u.id=c.teacher where c.id=$1`, [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Certificate not found' });
  res.json(c);
}));

// ---- admin
app.get('/api/admin/stats', auth, admin, wrap(async (req, res) => res.json((await q(
  `select (select count(*) from users)::int users,(select count(*) from posts)::int posts,
   (select count(*) from swaps where status='accepted')::int swaps,(select count(*) from messages)::int messages`))[0])));
app.get('/api/admin/users', auth, admin, wrap(async (req, res) => res.json(await q(
  `select u.id,u.name,u.email,u.role,u.banned,u.created_at,(select count(*) from posts where user_id=u.id)::int posts from users u order by id desc`))));
app.patch('/api/admin/users/:id', auth, admin, wrap(async (req, res) => {
  await q(`update users set banned=$1 where id=$2 and role<>'admin'`, [!!req.body.banned, req.params.id]);
  res.json({ ok: true });
}));

let ready;
async function init() {
  if (!ready) ready = (async () => {
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    const email = (process.env.ADMIN_EMAIL || 'admin@tradeskill.local').toLowerCase(), pw = process.env.ADMIN_PASSWORD || 'admin12345';
    if (!(await q('select 1 from users where email=$1', [email])).length)
      await q(`insert into users(name,email,password,role) values('Admin',$1,$2,'admin')`, [email, await bcrypt.hash(pw, 10)]);
  })().catch(e => { ready = null; throw e; });
  return ready;
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  init().then(() => app.listen(PORT, () => console.log(`Tradeskill running on http://localhost:${PORT}`))).catch(e => { console.error('Startup failed:', e.message); process.exit(1); });
}

module.exports = async (req, res) => { try { await init(); return app(req, res); } catch (e) { console.error(e); res.status(500).json({ error: 'Startup failed' }); } };
module.exports.app = app;