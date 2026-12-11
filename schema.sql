create table if not exists users(
  id serial primary key, name text not null, email text unique not null, password text not null,
  role text not null default 'user', banned boolean not null default false, created_at timestamptz default now());
create table if not exists posts(
  id serial primary key, user_id int not null references users(id) on delete cascade,
  offer text not null, want text not null, description text default '', level text default 'Beginner',
  image text, created_at timestamptz default now());
create table if not exists swaps(
  id serial primary key, post_id int not null references posts(id) on delete cascade,
  from_user int not null references users(id) on delete cascade, to_user int not null references users(id) on delete cascade,
  status text not null default 'pending', created_at timestamptz default now(), unique(post_id, from_user));
create table if not exists messages(
  id serial primary key, sender int not null references users(id) on delete cascade,
  receiver int not null references users(id) on delete cascade, body text not null,
  read boolean not null default false, created_at timestamptz default now());
alter table users add column if not exists bio text default '';
create table if not exists reviews(
  id serial primary key, swap_id int not null references swaps(id) on delete cascade,
  reviewer int not null references users(id) on delete cascade, reviewee int not null references users(id) on delete cascade,
  rating int not null check(rating between 1 and 5), comment text default '', created_at timestamptz default now(), unique(swap_id, reviewer));
create table if not exists saves(
  user_id int not null references users(id) on delete cascade, post_id int not null references posts(id) on delete cascade,
  created_at timestamptz default now(), primary key(user_id, post_id));
create table if not exists post_views(
  post_id int not null references posts(id) on delete cascade, viewer text not null, hits int not null default 1, primary key(post_id, viewer));
alter table users add column if not exists headline text default '';
alter table users add column if not exists location text default '';
alter table users add column if not exists languages text default '';
alter table users add column if not exists availability text default '';
alter table users add column if not exists website text default '';
create table if not exists blocks(
  blocker int not null references users(id) on delete cascade, blocked int not null references users(id) on delete cascade, primary key(blocker, blocked));
create table if not exists reports(
  id serial primary key, reporter int not null references users(id) on delete cascade,
  post_id int references posts(id) on delete cascade, user_id int references users(id) on delete cascade,
  reason text not null, details text default '', status text not null default 'open', created_at timestamptz default now());
alter table users add column if not exists credits int not null default 1;
create table if not exists certificates(
  id serial primary key, swap_id int not null references swaps(id) on delete cascade,
  learner int not null references users(id) on delete cascade, teacher int not null references users(id) on delete cascade,
  skill text not null, created_at timestamptz default now(), unique(swap_id, learner));
create table if not exists match_alerts(
  id serial primary key, user_id int not null references users(id) on delete cascade,
  post_id int not null references posts(id) on delete cascade, match_post_id int not null references posts(id) on delete cascade,
  seen boolean not null default false, created_at timestamptz default now(), unique(user_id, match_post_id));
