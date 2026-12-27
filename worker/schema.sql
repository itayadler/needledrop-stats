create table if not exists reviews (
  id text primary key, artist text not null, album text not null, score real not null, pf real,
  genre text not null default '', date text not null, label text not null default '', styles text not null default '',
  fav text not null default '', least text not null default '', img text not null default '', sp text not null default '',
  seen_at text not null, pf_checked text, gone integer not null default 0
);
create index if not exists reviews_date on reviews(date);
create table if not exists flagged (id text primary key, name text, reason text, date text, seen_at text not null);
create table if not exists runs (at text primary key, ok integer not null, read integer, added integer, changed integer, flagged integer, note text);
create table if not exists state (key text primary key, value text);
