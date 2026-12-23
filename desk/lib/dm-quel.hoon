::  dm-quel: normalized SQL-first %quel (SQLite) backend for /app/chat.
::
::    Normalized 4-table schema in SQLite (zero writs in the Hoon loom):
::      - chatwrits   : top-level DM & Club writs (essay_jam only, no nested replies/reacts)
::      - chatreplies : thread replies (essay_jam only, no nested reacts)
::      - chatreacts  : reactions on writs and replies (O(1) INSERT/DELETE, zero cue/jam)
::      - chatfts     : FTS5 index for mentions & text search
::
::    Unread counts, reply-meta (light mode), pagination, reactions, tombstones,
::    and search all execute directly in SQL without cueing unrelated writs.
::
::    An ephemeral per-event write-through overlay handles same-event
::    read-your-own-writes until %quel supports synchronous writes.
::
/-  c=chat, cv=chat-ver, d=channels, dv=channels-ver, s=story
/+  ql=quel, pac=dm, cc=chat-conv, cu=channel-utils, guard
|%
+$  card     card:agent:gall
+$  entry    [=time writ=(may:c writ:c)]
+$  overlay  (map [=whom:c =id:c] entry)
::
++  size-limit  256.000  ::  256KB (matches lib/dm)
::
++  schema-v1
  ^-  @t
  '''
  CREATE TABLE IF NOT EXISTS chatwrits (
    whom TEXT NOT NULL,
    time_hex TEXT NOT NULL,
    id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    author TEXT NOT NULL,
    author_jam BLOB NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    deleted_at_hex TEXT NOT NULL DEFAULT '',
    updated_hex TEXT NOT NULL,
    is_notice INTEGER NOT NULL DEFAULT 0,
    body_text TEXT NOT NULL DEFAULT '',
    mentions TEXT NOT NULL DEFAULT '',
    essay_jam BLOB,
    PRIMARY KEY (whom, time_hex),
    UNIQUE (whom, id)
  );
  CREATE INDEX IF NOT EXISTS idx_cw_whom_upd ON chatwrits(whom, updated_hex);
  CREATE INDEX IF NOT EXISTS idx_cw_whom_seq ON chatwrits(whom, seq);
  CREATE INDEX IF NOT EXISTS idx_cw_whom_unread ON chatwrits(whom, time_hex, author);

  CREATE TABLE IF NOT EXISTS chatreplies (
    whom TEXT NOT NULL,
    parent_id TEXT NOT NULL,
    time_hex TEXT NOT NULL,
    id TEXT NOT NULL,
    author TEXT NOT NULL,
    author_jam BLOB NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    deleted_at_hex TEXT NOT NULL DEFAULT '',
    body_text TEXT NOT NULL DEFAULT '',
    mentions TEXT NOT NULL DEFAULT '',
    essay_jam BLOB,
    PRIMARY KEY (whom, parent_id, time_hex),
    UNIQUE (whom, parent_id, id)
  );
  CREATE INDEX IF NOT EXISTS idx_cr_parent ON chatreplies(whom, parent_id, deleted, time_hex);
  CREATE INDEX IF NOT EXISTS idx_cr_unread ON chatreplies(whom, parent_id, time_hex, author);

  CREATE TABLE IF NOT EXISTS chatreacts (
    whom TEXT NOT NULL,
    target_type TEXT NOT NULL,
    tid TEXT NOT NULL,
    author_key TEXT NOT NULL,
    author_jam BLOB NOT NULL,
    react_jam BLOB NOT NULL,
    PRIMARY KEY (whom, target_type, tid, author_key)
  );
  CREATE INDEX IF NOT EXISTS idx_cre_target ON chatreacts(whom, target_type, tid);

  CREATE VIRTUAL TABLE IF NOT EXISTS chatfts USING fts5(
    whom UNINDEXED,
    kind UNINDEXED,
    target_id UNINDEXED,
    parent_id UNINDEXED,
    time_hex UNINDEXED,
    body_text,
    mentions
  );
  '''
::  +boot: emit %register, %migrate v1, and %enable-sync for normalized tables
::
++  boot
  |=  =bowl:gall
  ^-  (list card)
  %-  boot:ql
  :*  bowl
      %chat
      ~[[1 schema-v1]]
      ~[[%chatwrits %id] [%chatreplies %id] [%chatreacts %tid]]
  ==
::  +da-hex: 32-char zero-padded lowercase hex of @da (lexicographic = @da order)
::
++  da-hex
  |=  t=@da
  ^-  @t
  =/  raw=tape  (scow %ux t)
  =/  digs=tape
    %+  skip  (slag 2 raw)
    |=(ch=@tD =(ch '.'))
  =/  pad=@ud  ?:((gte (lent digs) 32) 0 (sub 32 (lent digs)))
  (crip (weld (reap pad '0') digs))
::  +hex-da: parse 32-char lowercase hex back to @da
::
++  hex-da
  |=  h=@t
  ^-  @da
  `@da`(rash h hex)
::  +whom-key: canonical text key for whom:c
::
++  whom-key
  |=  w=whom:c
  ^-  @t
  ?-  -.w
    %ship  (cat 3 'ship/' (scot %p p.w))
    %club  (cat 3 'club/' (scot %uv p.w))
  ==
::  +id-key: canonical text key for id:c
::
++  id-key
  |=  i=id:c
  ^-  @t
  (rap 3 (scot %p p.i) '/' (scot %ud q.i) ~)
::  +parse-id-key: parse 'ship/ud' back to id:c
::
++  parse-id-key
  |=  k=@t
  ^-  id:c
  %+  rash  k
  ;~((glue fas) ;~(pfix sig fed:ag) dem:ag)
::  +author-key: canonical text key for author:c
::
++  author-key
  |=  a=author:c
  ^-  @t
  (scot %uw (jam a))
::  +jam-octs: jam any noun into octs for SQLite BLOB
::
++  jam-octs
  |=  n=*
  ^-  octs
  =/  j=@  (jam n)
  [(met 3 j) j]
::  +extract-story: pull searchable plaintext and space-delimited @p mentions
::
++  extract-story
  |=  =story:s
  ^-  [body=@t mentions=@t]
  =/  texts=(list @t)  ~
  =/  ships=(list @t)  ~
  =/  walk-inlines
    |=  [ins=(list inline:s) ts=(list @t) ss=(list @t)]
    ^-  [(list @t) (list @t)]
    ?~  ins  [ts ss]
    =/  in=inline:s  i.ins
    ?@  in
      $(ins t.ins, ts [in ts])
    ?+    -.in  $(ins t.ins)
        %ship
      $(ins t.ins, ss [(scot %p p.in) ss])
    ::
        ?(%bold %italics %strike %blockquote)
      =/  res=[(list @t) (list @t)]  $(ins p.in)
      $(ins t.ins, ts -.res, ss +.res)
    ::
        ?(%code %inline-code)
      $(ins t.ins, ts [p.in ts])
    ::
        %link
      =/  ts2=(list @t)
        ?:(=(p.in q.in) [p.in ts] [q.in p.in ts])
      $(ins t.ins, ts ts2)
    ==
  =/  vs=(list verse:s)  story
  |-
  ?~  vs
    :-  (crip (join ' ' (turn (flop texts) trip)))
    (crip (join ' ' (turn (flop ships) trip)))
  ?.  ?=(%inline -.i.vs)
    $(vs t.vs)
  =/  [ts2=(list @t) ss2=(list @t)]  (walk-inlines p.i.vs texts ships)
  $(vs t.vs, texts ts2, ships ss2)
::  +join: join list of tapes with separator char
::
++  join
  |=  [sep=@tD ls=(list tape)]
  ^-  tape
  ?~  ls  ~
  ?~  t.ls  i.ls
  (weld i.ls [sep $(ls t.ls)])
::  +writ-stmts: decompose a full (may:c writ:c) into normalized SQLite statements
::  (used by migrate-pact on on-load)
::
++  writ-stmts
  |=  [w=whom:c =time updated=@da wr=(may:c writ:c)]
  ^-  (list stmt:quel)
  =/  wk=@t  (whom-key w)
  =/  th=@t  (da-hex time)
  =/  uh=@t  (da-hex updated)
  ?:  ?=(%| -.wr)
    =/  ik=@t  (id-key id.wr)
    :~  :-  '''
            INSERT INTO chatwrits(
              whom, time_hex, id, seq, author, author_jam,
              deleted, deleted_at_hex, updated_hex, is_notice, body_text, mentions, essay_jam
            ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 0, '', '', NULL)
            ON CONFLICT(whom, time_hex) DO UPDATE SET
              deleted = 1, deleted_at_hex = excluded.deleted_at_hex,
              updated_hex = excluded.updated_hex, essay_jam = NULL;
            '''
        :~  (t:en:ql wk)  (t:en:ql th)  (t:en:ql ik)  (i:en:ql seq.wr)
            (p:en:ql (get-author-ship:cu author.wr))  (b:en:ql (jam-octs author.wr))
            (t:en:ql (da-hex del-at.wr))  (t:en:ql uh)
        ==
    ==
  =/  ik=@t  (id-key id.wr)
  =/  is-not=?  ?=([%chat %notice ~] kind.wr)
  =/  [body=@t ments=@t]  ?:(is-not ['' ''] (extract-story content.wr))
  =/  ess=essay:c  +.+.wr
  =/  stmts=(list stmt:quel)
    :~  :-  '''
            INSERT INTO chatwrits(
              whom, time_hex, id, seq, author, author_jam,
              deleted, deleted_at_hex, updated_hex, is_notice, body_text, mentions, essay_jam
            ) VALUES (?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?, ?, ?)
            ON CONFLICT(whom, time_hex) DO UPDATE SET
              seq = excluded.seq, updated_hex = excluded.updated_hex,
              body_text = excluded.body_text, mentions = excluded.mentions,
              essay_jam = excluded.essay_jam;
            '''
        :~  (t:en:ql wk)  (t:en:ql th)  (t:en:ql ik)  (i:en:ql seq.wr)
            (p:en:ql (get-author-ship:cu author.wr))  (b:en:ql (jam-octs author.wr))
            (t:en:ql uh)  (bo:en:ql is-not)  (t:en:ql body)  (t:en:ql ments)
            (b:en:ql (jam-octs ess))
        ==
    ==
  =?  stmts  !is-not
    %+  snoc  stmts
    :-  'INSERT INTO chatfts(whom, kind, target_id, parent_id, time_hex, body_text, mentions) VALUES (?, \'writ\', ?, \'\', ?, ?, ?);'
    ~[(t:en:ql wk) (t:en:ql ik) (t:en:ql th) (t:en:ql body) (t:en:ql ments)]
  ::  Emit normalized react rows for writ
  =/  react-stmts=(list stmt:quel)
    %+  turn  ~(tap by reacts.wr)
    |=  [a=author:c r=react:c]
    ^-  stmt:quel
    :-  'INSERT OR REPLACE INTO chatreacts(whom, target_type, tid, author_key, author_jam, react_jam) VALUES (?, \'writ\', ?, ?, ?, ?);'
    :~  (t:en:ql wk)  (t:en:ql ik)  (t:en:ql (author-key a))
        (b:en:ql (jam-octs a))  (b:en:ql (jam-octs r))
    ==
  ::  Emit normalized reply + reply-react rows
  =/  reply-stmts=(list stmt:quel)
    %-  zing
    %+  turn  (tap:on:replies:c replies.wr)
    |=  [rt=@da rep=(may:c reply:c)]
    =/  rth=@t  (da-hex rt)
    ?:  ?=(%| -.rep)
      =/  rik=@t  (id-key id.rep)
      :~  :-  '''
              INSERT OR REPLACE INTO chatreplies(
                whom, parent_id, time_hex, id, author, author_jam,
                deleted, deleted_at_hex, body_text, mentions, essay_jam
              ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, '', '', NULL);
              '''
          :~  (t:en:ql wk)  (t:en:ql ik)  (t:en:ql rth)  (t:en:ql rik)
              (p:en:ql (get-author-ship:cu author.rep))  (b:en:ql (jam-octs author.rep))
              (t:en:ql (da-hex del-at.rep))
          ==
      ==
    =/  rik=@t  (id-key id.rep)
    =/  [rbody=@t rments=@t]  (extract-story content.rep)
    =/  ress=reply-essay:v10:dv  +.+.rep
    =/  rs=(list stmt:quel)
      :~  :-  '''
              INSERT OR REPLACE INTO chatreplies(
                whom, parent_id, time_hex, id, author, author_jam,
                deleted, deleted_at_hex, body_text, mentions, essay_jam
              ) VALUES (?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?);
              '''
          :~  (t:en:ql wk)  (t:en:ql ik)  (t:en:ql rth)  (t:en:ql rik)
              (p:en:ql (get-author-ship:cu author.rep))  (b:en:ql (jam-octs author.rep))
              (t:en:ql rbody)  (t:en:ql rments)  (b:en:ql (jam-octs ress))
          ==
          :-  'INSERT INTO chatfts(whom, kind, target_id, parent_id, time_hex, body_text, mentions) VALUES (?, \'reply\', ?, ?, ?, ?, ?);'
          ~[(t:en:ql wk) (t:en:ql rik) (t:en:ql ik) (t:en:ql rth) (t:en:ql rbody) (t:en:ql rments)]
      ==
    %+  weld  rs
    %+  turn  ~(tap by reacts.rep)
    |=  [a=author:c r=react:c]
    ^-  stmt:quel
    :-  'INSERT OR REPLACE INTO chatreacts(whom, target_type, tid, author_key, author_jam, react_jam) VALUES (?, \'reply\', ?, ?, ?, ?);'
    :~  (t:en:ql wk)  (t:en:ql rik)  (t:en:ql (author-key a))
        (b:en:ql (jam-octs a))  (b:en:ql (jam-octs r))
    ==
  :(weld stmts react-stmts reply-stmts)
::  +migrate-pact: emit %tx card to move an in-loom pact:c into normalized tables
::
++  migrate-pact
  |=  [w=whom:c p=pact:c now=@da]
  ^-  (list card)
  =/  all=(list entry)  (tap:on:writs:c wit.p)
  ?~  all  ~
  =/  stmts=(list stmt:quel)
    %-  zing
    %+  turn  all
    |=  [t=time wr=(may:c writ:c)]
    (writ-stmts w t now wr)
  ~[(tx:ql /quel/migrate/(whom-key w) stmts)]
::  +db: per-event door with bowl + transient write-through overlay
::
++  db
  |_  [=bowl:gall ov=overlay]
  ::  +ov-for: all overlay entries belonging to whom
  ::
  ++  ov-for
    |=  w=whom:c
    ^-  (list entry)
    %+  murn  ~(tap by ov)
    |=  [[ww=whom:c *] e=entry]
    ?:(=(w ww) `e ~)
  ::  +load-reacts: SQL query for reactions on a writ or reply
  ::
  ++  load-reacts
    |=  [w=whom:c kind=@t tid=@t]
    ^-  reacts:c
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        'SELECT author_jam, react_jam FROM chatreacts WHERE whom = ? AND target_type = ? AND tid = ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql kind) (t:en:ql tid)]
    %-  ~(gas by *reacts:c)
    %+  turn  rs
    |=  r=row:quel
    =/  [ab=octs rb=octs]  ((at-2:de:ql bl:de:ql bl:de:ql) r)
    [;;(author:c (cue q.ab)) ;;(react:c (cue q.rb))]
  ::  +load-reply-meta: pure-SQL reply-meta aggregate (zero reply essay cues!)
  ::
  ++  load-reply-meta
    |=  [w=whom:c parent-id=@t]
    ^-  reply-meta:v7:cv
    =/  agg=(unit row:quel)
      %^  one:ql  bowl
        'SELECT COUNT(*), MAX(time_hex) FROM chatreplies WHERE whom = ? AND parent_id = ? AND deleted = 0;'
      ~[(t:en:ql (whom-key w)) (t:en:ql parent-id)]
    ?~  agg  [0 ~ ~]
    =/  cnt=@ud  (nu:de:ql (snag 0 u.agg))
    ?:  =(0 cnt)  [0 ~ ~]
    =/  last-v=val:quel  (snag 1 u.agg)
    =/  last-t=(unit time)
      ?.  ?=(%text -.last-v)  ~
      `(hex-da p.last-v)
    ::  Up to 3 most recent distinct repliers
    =/  ars=(list row:quel)
      %^  rows:ql  bowl
        'SELECT author_jam FROM chatreplies WHERE whom = ? AND parent_id = ? AND deleted = 0 ORDER BY time_hex DESC LIMIT 25;'
      ~[(t:en:ql (whom-key w)) (t:en:ql parent-id)]
    =/  repliers=(set author:c)
      =|  acc=(set author:c)
      |-
      ?~  ars  acc
      ?:  =(3 ~(wyt in acc))  acc
      =/  ab=octs  (bl:de:ql (head i.ars))
      =/  a=author:c  ;;(author:c (cue q.ab))
      $(ars t.ars, acc (~(put in acc) a))
    [cnt repliers last-t]
  ::  +load-replies: SQL query for all replies of a writ (used in %heavy mode / single writ)
  ::
  ++  load-replies
    |=  [w=whom:c parent-id=@t]
    ^-  replies:c
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        '''
        SELECT time_hex, id, author_jam, deleted, deleted_at_hex, essay_jam
        FROM chatreplies
        WHERE whom = ? AND parent_id = ?
        ORDER BY time_hex ASC;
        '''
      ~[(t:en:ql (whom-key w)) (t:en:ql parent-id)]
    %+  gas:on:replies:c  *replies:c
    %+  turn  rs
    |=  r=row:quel
    =/  rt=time      (hex-da (so:de:ql (snag 0 r)))
    =/  rik=@t       (so:de:ql (snag 1 r))
    =/  rid=id:c     (parse-id-key rik)
    =/  pid=id:c     (parse-id-key parent-id)
    =/  aut=author:c  ;;(author:c (cue q:(bl:de:ql (snag 2 r))))
    =/  del=?        (bo:de:ql (snag 3 r))
    ?:  del
      =/  dat=time  (hex-da (so:de:ql (snag 4 r)))
      [rt %| [rid 0 rt aut dat]]
    =/  ess=reply-essay:v10:dv  ;;(reply-essay:v10:dv (cue q:(bl:de:ql (snag 5 r))))
    =/  rct=reacts:c  (load-reacts w 'reply' rik)
    [rt %& [[rid pid rt rct] ess]]
  ::  +decode-writ-row: assemble [time (may:c writ:c)] from chatwrits row.
  ::  In %light mode, skips loading chatreplies essays and uses SQL reply-meta!
  ::
  ++  decode-writ-row
    |=  [w=whom:c light=? r=row:quel]
    ^-  entry
    =/  t=time       (hex-da (so:de:ql (snag 0 r)))
    =/  ik=@t        (so:de:ql (snag 1 r))
    =/  id=id:c      (parse-id-key ik)
    =/  seq=@ud      (nu:de:ql (snag 2 r))
    =/  aut=author:c  ;;(author:c (cue q:(bl:de:ql (snag 3 r))))
    =/  del=?        (bo:de:ql (snag 4 r))
    ?:  del
      =/  dat=time  (hex-da (so:de:ql (snag 5 r)))
      [t %| [id seq t aut dat]]
    =/  ess=essay:c  ;;(essay:c (cue q:(bl:de:ql (snag 6 r))))
    =/  rct=reacts:c  (load-reacts w 'writ' ik)
    =/  rm=reply-meta:v7:cv  (load-reply-meta w ik)
    =/  reps=replies:c  ?:(light *replies:c (load-replies w ik))
    [t %& [[id seq t rct reps rm] ess]]
  ::  +writ-select: standard column list for decode-writ-row
  ::
  ++  writ-cols
    'time_hex, id, seq, author_jam, deleted, deleted_at_hex, essay_jam'
  ::  +max-seq: highest seq number in whom (overlay + SQLite)
  ::
  ++  max-seq
    |=  w=whom:c
    ^-  @ud
    =/  sql-max=@ud
      =/  r=(unit row:quel)
        (one:ql bowl 'SELECT COALESCE(MAX(seq), 0) FROM chatwrits WHERE whom = ?;' ~[(t:en:ql (whom-key w))])
      ?~  r  0
      (nu:de:ql (head u.r))
    %+  roll  (ov-for w)
    |=  [e=entry acc=_sql-max]
    =/  s=@ud  ?:(?=(%| -.writ.e) seq.writ.e seq.writ.e)
    (max s acc)
  ::  +has-time: check if time is already taken in whom (overlay + SQLite)
  ::
  ++  has-time
    |=  [w=whom:c t=@da]
    ^-  ?
    ?:  (lien (ov-for w) |=(e=entry =(time.e t)))
      %.y
    %^  exists:ql  bowl
      'SELECT 1 FROM chatwrits WHERE whom = ? AND time_hex = ? LIMIT 1;'
    ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))]
  ::  +has-reply-time: check if reply time is already taken in parent
  ::
  ++  has-reply-time
    |=  [w=whom:c pid=@t t=@da]
    ^-  ?
    %^  exists:ql  bowl
      'SELECT 1 FROM chatreplies WHERE whom = ? AND parent_id = ? AND time_hex = ? LIMIT 1;'
    ~[(t:en:ql (whom-key w)) (t:en:ql pid) (t:en:ql (da-hex t))]
  ::  +has-reply-id: check if reply id already exists in parent
  ::
  ++  has-reply-id
    |=  [w=whom:c pid=@t rid=@t]
    ^-  ?
    %^  exists:ql  bowl
      'SELECT 1 FROM chatreplies WHERE whom = ? AND parent_id = ? AND id = ? LIMIT 1;'
    ~[(t:en:ql (whom-key w)) (t:en:ql pid) (t:en:ql rid)]
  ::  +get: fetch writ by id (overlay first, then SQLite)
  ::
  ++  get
    |=  [w=whom:c =id:c]
    ^-  (unit entry)
    ?^  hit=(~(get by ov) [w id])
      hit
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND id = ? LIMIT 1;' ~)
      ~[(t:en:ql (whom-key w)) (t:en:ql (id-key id))]
    ?~  r  ~
    `(decode-writ-row w %.n u.r)
  ::  +get-by-time: fetch writ by server time (overlay first, then SQLite)
  ::
  ++  get-by-time
    |=  [w=whom:c t=@da]
    ^-  (unit (may:c writ:c))
    =/  ov-hit=(list entry)
      (skim (ov-for w) |=(e=entry =(time.e t)))
    ?^  ov-hit  `writ.i.ov-hit
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND time_hex = ? LIMIT 1;' ~)
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))]
    ?~  r  ~
    `writ:(decode-writ-row w %.n u.r)
  ::  +latest: newest writ in whom (for heads) — uses light mode!
  ::
  ++  latest
    |=  w=whom:c
    ^-  (unit entry)
    =/  sql-lat=(unit entry)
      =/  r=(unit row:quel)
        %^  one:ql  bowl
          (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? ORDER BY time_hex DESC LIMIT 1;' ~)
        ~[(t:en:ql (whom-key w))]
      ?~  r  ~
      `(decode-writ-row w %.y u.r)
    %+  roll  (ov-for w)
    |=  [e=entry best=_sql-lat]
    ?~  best  `e
    ?:((gte time.e time.u.best) `e best)
  ::  +latest-non-deleted: newest non-tombstoned writ in whom (for heads, %light mode)
  ::
  ++  latest-non-deleted
    |=  w=whom:c
    ^-  (unit entry)
    =/  sql-lat=(unit entry)
      =/  r=(unit row:quel)
        %^  one:ql  bowl
          (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND deleted = 0 ORDER BY time_hex DESC LIMIT 1;' ~)
        ~[(t:en:ql (whom-key w))]
      ?~  r  ~
      `(decode-writ-row w %.y u.r)
    %+  roll  (ov-for w)
    |=  [e=entry acc=_sql-lat]
    ?:  ?=(%| -.writ.e)  acc
    ?~  acc  `e
    ?:((gte time.e time.u.acc) `e acc)
  ::  +get-reply: fetch a single reply by parent-id and reply-id
  ::
  ++  get-reply
    |=  [w=whom:c parent=id:c rid=id:c]
    ^-  (unit [=time reply=(may:c reply:c)])
    ?^  hit=(~(get by ov) [w parent])
      ?:  ?=(%| -.writ.u.hit)  ~
      =/  all=(list [t=time r=(may:c reply:c)])
        (tap:on:replies:c replies.writ.u.hit)
      |-
      ?~  all  ~
      =/  cur-id=id:c  ?:(?=(%| -.r.i.all) id.r.i.all id.r.i.all)
      ?:  =(cur-id rid)  `i.all
      $(all t.all)
    =/  pid=@t  (id-key parent)
    =/  rik=@t  (id-key rid)
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        '''
        SELECT time_hex, author_jam, deleted, deleted_at_hex, essay_jam
        FROM chatreplies
        WHERE whom = ? AND parent_id = ? AND id = ? LIMIT 1;
        '''
      ~[(t:en:ql (whom-key w)) (t:en:ql pid) (t:en:ql rik)]
    ?~  r  ~
    =/  rt=time       (hex-da (so:de:ql (snag 0 u.r)))
    =/  aut=author:c  ;;(author:c (cue q:(bl:de:ql (snag 1 u.r))))
    =/  del=?         (bo:de:ql (snag 2 u.r))
    ?:  del
      `[rt %| [rid 0 rt aut (hex-da (so:de:ql (snag 3 u.r)))]]
    =/  ess=reply-essay:v10:dv  ;;(reply-essay:v10:dv (cue q:(bl:de:ql (snag 4 u.r))))
    =/  rct=reacts:c  (load-reacts w 'reply' rik)
    `[rt %& [[rid parent rt rct] ess]]
  ::  +reduce: apply delta:writs:c with targeted SQL writes (no full-writ re-jams!)
  ::
  ++  reduce
    |=  [w=whom:c now=time from-self=? =id:c del=delta:writs:c]
    ^-  [(list card) overlay (unit entry)]
    =/  wk=@t  (whom-key w)
    =/  ik=@t  (id-key id)
    =/  uh=@t  (da-hex now)
    ?-    -.del
        %add
      ::  Idempotent if already present
      ?^  ex=(get w id)
        [~ ov ex]
      =/  within-limit=?  (lte (met 3 (jam del)) size-limit)
      ?:  &(!from-self !within-limit)
        [~ ov ~]
      ?>  within-limit
      =/  t=time
        =/  cand=time  now
        |-
        ?.  (has-time w cand)  cand
        $(cand `@da`(add cand ^~((div ~s1 (bex 16)))))
      =/  seq=@ud  +((max-seq w))
      =/  ess=essay:c  essay.del
      =/  is-not=?  ?=([%chat %notice ~] kind.ess)
      =/  [body=@t ments=@t]  ?:(is-not ['' ''] (extract-story content.ess))
      =/  th=@t  (da-hex t)
      =/  wr=(may:c writ:c)  [%& [[id seq t ~ ~ [0 ~ ~]] ess]]
      =/  stmts=(list stmt:quel)
        :~  :-  '''
                INSERT INTO chatwrits(
                  whom, time_hex, id, seq, author, author_jam,
                  deleted, deleted_at_hex, updated_hex, is_notice, body_text, mentions, essay_jam
                ) VALUES (?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?, ?, ?);
                '''
            :~  (t:en:ql wk)  (t:en:ql th)  (t:en:ql ik)  (i:en:ql seq)
                (p:en:ql (get-author-ship:cu author.ess))  (b:en:ql (jam-octs author.ess))
                (t:en:ql uh)  (bo:en:ql is-not)  (t:en:ql body)  (t:en:ql ments)
                (b:en:ql (jam-octs ess))
            ==
        ==
      =?  stmts  !is-not
        %+  snoc  stmts
        :-  'INSERT INTO chatfts(whom, kind, target_id, parent_id, time_hex, body_text, mentions) VALUES (?, \'writ\', ?, \'\', ?, ?, ?);'
        ~[(t:en:ql wk) (t:en:ql ik) (t:en:ql th) (t:en:ql body) (t:en:ql ments)]
      =/  crd=card  (tx:ql /quel/chat/add/[wk] stmts)
      [~[crd] (~(put by ov) [w id] [t wr]) `[t wr]]
    ::
        %del
      =/  ex=(unit entry)  (get w id)
      ?~  ex  [~ ov ~]
      ?:  ?=(%| -.writ.u.ex)  [~ ov ex]
      =/  tomb=tombstone:c  [id seq.writ.u.ex time.u.ex author.writ.u.ex now]
      =/  stmts=(list stmt:quel)
        :~  :-  '''
                UPDATE chatwrits
                SET deleted = 1, deleted_at_hex = ?, updated_hex = ?,
                    body_text = '', mentions = '', essay_jam = NULL
                WHERE whom = ? AND id = ?;
                '''
            ~[(t:en:ql uh) (t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
            :-  'DELETE FROM chatfts WHERE whom = ? AND kind = \'writ\' AND target_id = ?;'
            ~[(t:en:ql wk) (t:en:ql ik)]
        ==
      =/  res=entry  [time.u.ex %| tomb]
      [~[(tx:ql /quel/chat/del/[wk] stmts)] (~(put by ov) [w id] res) `res]
    ::
        %add-react
      =/  ex=(unit entry)  (get w id)
      ?~  ex  [~ ov ~]
      ?:  ?=(%| -.writ.u.ex)  [~ ov ex]
      =/  stmts=(list stmt:quel)
        :~  :-  '''
                INSERT INTO chatreacts(whom, target_type, tid, author_key, author_jam, react_jam)
                VALUES (?, 'writ', ?, ?, ?, ?)
                ON CONFLICT(whom, target_type, tid, author_key)
                DO UPDATE SET react_jam = excluded.react_jam;
                '''
            :~  (t:en:ql wk)  (t:en:ql ik)  (t:en:ql (author-key author.del))
                (b:en:ql (jam-octs author.del))  (b:en:ql (jam-octs react.del))
            ==
            :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
            ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
        ==
      =/  nw=writ:c  +.writ.u.ex
      =.  reacts.nw  (~(put by reacts.nw) [author react]:del)
      =/  res=entry  [time.u.ex %& nw]
      [~[(tx:ql /quel/chat/react/[wk] stmts)] (~(put by ov) [w id] res) `res]
    ::
        %del-react
      =/  ex=(unit entry)  (get w id)
      ?~  ex  [~ ov ~]
      ?:  ?=(%| -.writ.u.ex)  [~ ov ex]
      =/  stmts=(list stmt:quel)
        :~  :-  'DELETE FROM chatreacts WHERE whom = ? AND target_type = \'writ\' AND tid = ? AND author_key = ?;'
            ~[(t:en:ql wk) (t:en:ql ik) (t:en:ql (author-key author.del))]
            :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
            ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
        ==
      =/  nw=writ:c  +.writ.u.ex
      =.  reacts.nw  (~(del by reacts.nw) author.del)
      =/  res=entry  [time.u.ex %& nw]
      [~[(tx:ql /quel/chat/unreact/[wk] stmts)] (~(put by ov) [w id] res) `res]
    ::
        %reply
      =/  ex=(unit entry)  (get w id)
      ?~  ex  [~ ov ~]
      ?:  ?=(%| -.writ.u.ex)  [~ ov ex]
      =/  rid=id:c  id.del
      =/  rik=@t    (id-key rid)
      =/  rdel=delta:replies:c  delta.del
      =/  nw=writ:c  +.writ.u.ex
      ?-    -.rdel
          %add
        ?:  (has-reply-id w ik rik)
          [~ ov ex]
        =/  within-limit=?  (lte (met 3 (jam rdel)) size-limit)
        ?:  &(!from-self !within-limit)
          [~ ov ex]
        ?>  within-limit
        =/  rt=time
          =/  cand=time  now
          |-
          ?.  (has-reply-time w ik cand)  cand
          $(cand `@da`(add cand ^~((div ~s1 (bex 16)))))
        =/  rth=@t  (da-hex rt)
        =/  ress=reply-essay:v10:dv  reply-essay.rdel
        =/  [rbody=@t rments=@t]  (extract-story content.ress)
        =/  stmts=(list stmt:quel)
          :~  :-  '''
                  INSERT INTO chatreplies(
                    whom, parent_id, time_hex, id, author, author_jam,
                    deleted, deleted_at_hex, body_text, mentions, essay_jam
                  ) VALUES (?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?);
                  '''
              :~  (t:en:ql wk)  (t:en:ql ik)  (t:en:ql rth)  (t:en:ql rik)
                  (p:en:ql (get-author-ship:cu author.ress))  (b:en:ql (jam-octs author.ress))
                  (t:en:ql rbody)  (t:en:ql rments)  (b:en:ql (jam-octs ress))
              ==
              :-  'INSERT INTO chatfts(whom, kind, target_id, parent_id, time_hex, body_text, mentions) VALUES (?, \'reply\', ?, ?, ?, ?, ?);'
              ~[(t:en:ql wk) (t:en:ql rik) (t:en:ql ik) (t:en:ql rth) (t:en:ql rbody) (t:en:ql rments)]
              :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
              ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
          ==
        =.  replies.nw  (put:on:replies:c replies.nw rt %& [[rid id rt ~] ress])
        =.  reply-meta.nw  (recompute-reply-meta replies.nw)
        =/  res=entry   [time.u.ex %& nw]
        [~[(tx:ql /quel/chat/radd/[wk] stmts)] (~(put by ov) [w id] res) `res]
      ::
          %del
        =/  rex=(unit [=time reply=(may:c reply:c)])  (get-reply w id rid)
        ?~  rex  [~ ov ex]
        ?:  ?=(%| -.reply.u.rex)  [~ ov ex]
        =/  stmts=(list stmt:quel)
          :~  :-  '''
                  UPDATE chatreplies
                  SET deleted = 1, deleted_at_hex = ?, body_text = '', mentions = '', essay_jam = NULL
                  WHERE whom = ? AND parent_id = ? AND id = ?;
                  '''
              ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik) (t:en:ql rik)]
              :-  'DELETE FROM chatfts WHERE whom = ? AND kind = \'reply\' AND target_id = ?;'
              ~[(t:en:ql wk) (t:en:ql rik)]
              :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
              ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
          ==
        =/  rtomb=tombstone:c  [rid 0 time.u.rex author.reply.u.rex now]
        =.  replies.nw  (put:on:replies:c replies.nw time.u.rex %| rtomb)
        =.  reply-meta.nw  (recompute-reply-meta replies.nw)
        =/  res=entry   [time.u.ex %& nw]
        [~[(tx:ql /quel/chat/rdel/[wk] stmts)] (~(put by ov) [w id] res) `res]
      ::
          %add-react
        =/  rex=(unit [=time reply=(may:c reply:c)])  (get-reply w id rid)
        ?~  rex  [~ ov ex]
        ?:  ?=(%| -.reply.u.rex)  [~ ov ex]
        =/  stmts=(list stmt:quel)
          :~  :-  '''
                  INSERT INTO chatreacts(whom, target_type, tid, author_key, author_jam, react_jam)
                  VALUES (?, 'reply', ?, ?, ?, ?)
                  ON CONFLICT(whom, target_type, tid, author_key)
                  DO UPDATE SET react_jam = excluded.react_jam;
                  '''
              :~  (t:en:ql wk)  (t:en:ql rik)  (t:en:ql (author-key author.rdel))
                  (b:en:ql (jam-octs author.rdel))  (b:en:ql (jam-octs react.rdel))
              ==
              :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
              ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
          ==
        =/  nr=reply:c  +.reply.u.rex
        =.  reacts.nr   (~(put by reacts.nr) [author react]:rdel)
        =.  replies.nw  (put:on:replies:c replies.nw time.u.rex %& nr)
        =/  res=entry   [time.u.ex %& nw]
        [~[(tx:ql /quel/chat/rreact/[wk] stmts)] (~(put by ov) [w id] res) `res]
      ::
          %del-react
        =/  rex=(unit [=time reply=(may:c reply:c)])  (get-reply w id rid)
        ?~  rex  [~ ov ex]
        ?:  ?=(%| -.reply.u.rex)  [~ ov ex]
        =/  stmts=(list stmt:quel)
          :~  :-  'DELETE FROM chatreacts WHERE whom = ? AND target_type = \'reply\' AND tid = ? AND author_key = ?;'
              ~[(t:en:ql wk) (t:en:ql rik) (t:en:ql (author-key author.rdel))]
              :-  'UPDATE chatwrits SET updated_hex = ? WHERE whom = ? AND id = ?;'
              ~[(t:en:ql uh) (t:en:ql wk) (t:en:ql ik)]
          ==
        =/  nr=reply:c  +.reply.u.rex
        =.  reacts.nr   (~(del by reacts.nr) author.rdel)
        =.  replies.nw  (put:on:replies:c replies.nw time.u.rex %& nr)
        =/  res=entry   [time.u.ex %& nw]
        [~[(tx:ql /quel/chat/runreact/[wk] stmts)] (~(put by ov) [w id] res) `res]
      ==
    ==
  ::  +recompute-reply-meta: helper for in-event overlay entry after reply mutation
  ::
  ++  recompute-reply-meta
    |=  =replies:c
    ^-  reply-meta:v7:cv
    =/  live=(list [time (may:c reply:c)])
      (skim (bap:on:replies:c replies) |=([* r=(may:c reply:c)] ?=(%& -.r)))
    =/  cnt=@ud  (lent live)
    =/  last=(unit time)
      ?~  live  ~
      `-.i.live
    =/  repliers=(set author:c)
      =|  acc=(set author:c)
      |-
      ?~  live  acc
      ?:  =(3 ~(wyt in acc))  acc
      ?>  ?=(%& -.+.i.live)
      $(live t.live, acc (~(put in acc) author.+.i.live))
    [cnt repliers last]
  ::  +top: latest count entries (oldest-first)
  ::
  ++  top
    |=  [w=whom:c count=@ud]
    ^-  (list entry)
    (top-mode w count %.n)
  ::
  ++  top-mode
    |=  [w=whom:c count=@ud light=?]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? ORDER BY time_hex DESC LIMIT ?;' ~)
      ~[(t:en:ql (whom-key w)) (i:en:ql count)]
    (flop (turn rs |=(r=row:quel (decode-writ-row w light r))))
  ::  +older: up to count entries strictly older than start (oldest-first)
  ::
  ++  older
    |=  [w=whom:c start=@da count=@ud]
    ^-  (list entry)
    (older-mode w start count %.n)
  ::
  ++  older-mode
    |=  [w=whom:c start=@da count=@ud light=?]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND time_hex < ? ORDER BY time_hex DESC LIMIT ?;' ~)
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex start)) (i:en:ql count)]
    (flop (turn rs |=(r=row:quel (decode-writ-row w light r))))
  ::  +newer: up to count entries strictly newer than start (oldest-first)
  ::
  ++  newer
    |=  [w=whom:c start=@da count=@ud]
    ^-  (list entry)
    (newer-mode w start count %.n)
  ::
  ++  newer-mode
    |=  [w=whom:c start=@da count=@ud light=?]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND time_hex > ? ORDER BY time_hex ASC LIMIT ?;' ~)
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex start)) (i:en:ql count)]
    (turn rs |=(r=row:quel (decode-writ-row w light r)))
  ::  +next-newer / +next-older: cursor probes
  ::
  ++  next-newer
    |=  [w=whom:c t=@da]
    ^-  (unit time)
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex FROM chatwrits WHERE whom = ? AND time_hex > ? ORDER BY time_hex ASC LIMIT 1;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))]
    ?~  r  ~
    `(hex-da (so:de:ql (head u.r)))
  ::
  ++  next-older
    |=  [w=whom:c t=@da]
    ^-  (unit time)
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex FROM chatwrits WHERE whom = ? AND time_hex < ? ORDER BY time_hex DESC LIMIT 1;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))]
    ?~  r  ~
    `(hex-da (so:de:ql (head u.r)))
  ::  +give-paged-writs: SQLite-backed equivalent of give-paged-writs:pac
  ::
  ++  give-paged-writs
    |=  [w=whom:c mode=?(%light %heavy) ver=?(%v0 %v1 %v2 %v3 %v4) ls=(list entry)]
    ^-  (unit (unit rail:guard))
    =;  p=paged-writs:c
      ?-  ver
        %v0  ``chat-paged-writs+(v3:paged-writs:v4:cc (v4:paged-writs:v7:cc p))
        %v1  ``chat-paged-writs-1+(v4:paged-writs:v7:cc p)
        %v2  ``chat-paged-writs-2+(v5:paged-writs:v7:cc p)
        %v3  ``chat-paged-writs-3+(v6:paged-writs:v7:cc p)
        %v4  ``chat-paged-writs-4+`paged-writs:v7:cv`p
      ==
    =/  =writs:c  (gas:on:writs:c *writs:c ls)
    =/  lat=@ud
      ?~  lt=(ram:on:writs:c writs)  0
      ?:(?=(%| -.val.u.lt) seq.val.u.lt seq.val.u.lt)
    =/  new=(unit time)
      ?~  ls  ~
      (next-newer w time:(rear ls))
    =/  old=(unit time)
      ?~  ls  ~
      (next-older w time.i.ls)
    [writs new old lat (wyt:on:writs:c writs)]
  ::  +get-around: SQLite-backed equivalent of get-around:pac
  ::
  ++  get-around
    |=  [w=whom:c mode=?(%light %heavy) ver=?(%v0 %v1 %v2 %v3 %v4) =time count=@ud]
    ^-  (unit (unit rail:guard))
    =/  light=?  =(%light mode)
    =/  old=(list entry)  (older-mode w time count light)
    =/  new=(list entry)  (newer-mode w time count light)
    =/  cur=(unit (may:c writ:c))  (get-by-time w time)
    =/  all=(list entry)
      ?~  cur  (welp old new)
      (welp (snoc old [time u.cur]) new)
    (give-paged-writs w mode ver all)
  ::  +changes: SQLite-backed equivalent of changes:pac
  ::
  ++  changes
    |=  [w=whom:c since=@da]
    ^-  (unit writs:c)
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND updated_hex > ? ORDER BY time_hex ASC;' ~)
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex since))]
    ?~  rs  ~
    `(gas:on:writs:c *writs:c (turn rs |=(r=row:quel (decode-writ-row w %.n r))))
  ::  +unread: pure-SQL unread counts + unread threads (zero essay cues!)
  ::
  ++  unread
    |=  [w=whom:c our=ship recency=time last-read=time unread-threads=(set id:c)]
    ^-  unread:unreads:c
    =/  wk=@t   (whom-key w)
    =/  lrh=@t  (da-hex last-read)
    ::  1. Top-level unread count + oldest unread message-key in SQL
    =/  sql-top=(list [t=time =id:c])
      =/  rs=(list row:quel)
        %^  rows:ql  bowl
          'SELECT time_hex, id FROM chatwrits WHERE whom = ? AND time_hex > ? AND author != ? ORDER BY time_hex ASC;'
        ~[(t:en:ql wk) (t:en:ql lrh) (p:en:ql our)]
      %+  turn  rs
      |=  r=row:quel
      [(hex-da (so:de:ql (snag 0 r))) (parse-id-key (so:de:ql (snag 1 r)))]
    ::  Merge any same-event overlay writs newer than last-read from non-self
    =/  merged-top=(map id:c time)
      =/  m=(map id:c time)
        (malt (turn sql-top |=([t=time =id:c] [id t])))
      %+  roll  (ov-for w)
      |=  [e=entry acc=_m]
      ?.  (gth time.e last-read)  acc
      =/  aut=author:c  ?:(?=(%| -.writ.e) author.writ.e author.writ.e)
      ?:  =((get-author-ship:cu aut) our)  acc
      =/  id=id:c  ?:(?=(%| -.writ.e) id.writ.e id.writ.e)
      (~(put by acc) id time.e)
    =/  count=@ud  ~(wyt by merged-top)
    =/  unread-top=(unit [message-key:c @ud])
      ?:  =(0 count)  ~
      =/  oldest=[=id:c =time]
        =/  ls=(list [=id:c =time])  ~(tap by merged-top)
        ?>  ?=(^ ls)
        %+  roll  t.ls
        |=  [cur=[=id:c =time] best=_i.ls]
        ?:((lth time.cur time.best) cur best)
      `[[id.oldest time.oldest] count]
    ::  2. Unread threads: pure SQL per unread thread id (no essay cues!)
    =/  [sum=@ud threads=(map message-key:c [message-key:c @ud])]
      %+  roll  ~(tap in unread-threads)
      |=  [pid=id:c sum=@ud threads=(map message-key:c [message-key:c @ud])]
      =/  pik=@t  (id-key pid)
      ::  Look up parent writ time (and ensure parent isn't tombstoned)
      =/  par-time=(unit time)
        ?^  ovh=(~(get by ov) [w pid])
          ?:(?=(%| -.writ.u.ovh) ~ `time.u.ovh)
        =/  pr=(unit row:quel)
          %^  one:ql  bowl
            'SELECT time_hex FROM chatwrits WHERE whom = ? AND id = ? AND deleted = 0 LIMIT 1;'
          ~[(t:en:ql wk) (t:en:ql pik)]
        ?~  pr  ~
        `(hex-da (so:de:ql (head u.pr)))
      ?~  par-time  [sum threads]
      =/  rs=(list row:quel)
        %^  rows:ql  bowl
          'SELECT time_hex, id FROM chatreplies WHERE whom = ? AND parent_id = ? AND time_hex > ? AND author != ? ORDER BY time_hex ASC;'
        ~[(t:en:ql wk) (t:en:ql pik) (t:en:ql lrh) (p:en:ql our)]
      =/  rm=(map id:c time)
        %-  malt
        %+  turn  rs
        |=  r=row:quel
        [(parse-id-key (so:de:ql (snag 1 r))) (hex-da (so:de:ql (snag 0 r)))]
      ::  Merge any same-event overlay replies on this parent
      =?  rm  ?=(^ (~(get by ov) [w pid]))
        =/  oe=entry  (~(got by ov) [w pid])
        ?:  ?=(%| -.writ.oe)  rm
        %+  roll  (tap:on:replies:c replies.writ.oe)
        |=  [[rt=time rep=(may:c reply:c)] acc=_rm]
        ?.  (gth rt last-read)  acc
        =/  ra=author:c  ?:(?=(%| -.rep) author.rep author.rep)
        ?:  =((get-author-ship:cu ra) our)  acc
        =/  rid=id:c  ?:(?=(%| -.rep) id.rep id.rep)
        (~(put by acc) rid rt)
      =/  rcnt=@ud  ~(wyt by rm)
      :-  (add sum rcnt)
      ?:  =(0 rcnt)  threads
      =/  oldest-r=[=id:c =time]
        =/  ls=(list [=id:c =time])  ~(tap by rm)
        ?>  ?=(^ ls)
        %+  roll  t.ls
        |=  [cur=[=id:c =time] best=_i.ls]
        ?:((lth time.cur time.best) cur best)
      %+  ~(put by threads)  [pid u.par-time]
      [[id.oldest-r time.oldest-r] rcnt]
    [recency (add count sum) unread-top threads]
  ::  +peek: SQLite-backed drop-in for peek:pac
  ::
  ++  peek
    |=  [w=whom:c care=@tas ver=?(%v0 %v1 %v2 %v3 %v4) =(pole knot)]
    ^-  (unit (unit rail:guard))
    ?+    pole  [~ ~]
        [%newest count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (top-mode w (slav %ud count.pole) =(%light mode.pole)))
    ::
        [%older start=@ count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (older-mode w (slav %ud start.pole) (slav %ud count.pole) =(%light mode.pole)))
    ::
        [%newer start=@ count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (newer-mode w (slav %ud start.pole) (slav %ud count.pole) =(%light mode.pole)))
    ::
        [%around time=@ count=@ mode=?(%light %heavy) ~]
      (get-around w mode.pole ver (slav %ud time.pole) (slav %ud count.pole))
    ::
        [%around ship=@ time=@ count=@ mode=?(%light %heavy) ~]
      =/  en=(unit entry)  (get w [(slav %p ship.pole) `@da`(slav %ud time.pole)])
      ?~  en  ``chat-paged-writs+*paged-writs:v3:cv
      (get-around w mode.pole ver time.u.en (slav %ud count.pole))
    ::
        [%range start=@ end=@ mode=?(%light %heavy) ~]
      =/  s=@ud  ?:(=(%$ start.pole) 1 (slav %ud start.pole))
      =/  e=@ud  ?:(=(%$ end.pole) (max-seq w) (slav %ud end.pole))
      =/  light=?  =(%light mode.pole)
      =/  rs=(list row:quel)
        %^  rows:ql  bowl
          (rap 3 'SELECT ' writ-cols ' FROM chatwrits WHERE whom = ? AND seq BETWEEN ? AND ? ORDER BY time_hex ASC;' ~)
        ~[(t:en:ql (whom-key w)) (i:en:ql s) (i:en:ql e)]
      (give-paged-writs w mode.pole ver (turn rs |=(r=row:quel (decode-writ-row w light r))))
    ::
        [%writ %id ship=@ time=@ ~]
      =/  id=id:c  [(slav %p ship.pole) `@da`(slav %ud time.pole)]
      ?.  ?=(%u care)
        =/  en=(unit entry)  (get w id)
        ?~  en  [~ ~]
        =/  writ=(may:c writ:c)  writ.u.en
        ?:  ?=(%| -.writ)  [~ ~]
        ?-  ver
          %v0  ``writ+(v3:writ:v5:cc (v5:writ:v7:cc +.writ))
          %v1  ``chat-writ-1+(v4:writ:v5:cc (v5:writ:v7:cc +.writ))
          %v2  ``chat-writ-2+(v5:writ:v7:cc +.writ)
          %v3  ``chat-writ-3+(mind:v7:cv writ v6:writ:v7:cc)
          %v4  ``chat-writ-4+`(may:v7:cv writ:v7:cv)`writ
        ==
      ::  %u existence check: pure SQL without cueing the writ!
      =/  r=(unit row:quel)
        %^  one:ql  bowl
          'SELECT deleted FROM chatwrits WHERE whom = ? AND id = ? LIMIT 1;'
        ~[(t:en:ql (whom-key w)) (t:en:ql (id-key id))]
      =/  has=?
        ?~  r  %.n
        ?:  ?=(?(%v0 %v1 %v2) ver)  %.y
        !(bo:de:ql (head u.r))
      ``loob+has
    ==
  ::  +search-tries: pure-SQL search across chatwrits & chatreplies
  ::  (uses SQLite FTS5 for mentions and indexed/SQL text matching — only cues hits!)
  ::
  ++  search-tries
    |=  [w=whom:c from=(unit time) tries=@ud mode=?(%text %mention) arg=*]
    ^-  [(unit time) scan:c]
    =/  wk=@t  (whom-key w)
    =/  from-hex=@t  ?~(from 'ffffffffffffffffffffffffffffffff' (da-hex u.from))
    =/  hits=(list [kind=@t tid=@t pid=@t th=@t])
      ?-    mode
          %mention
        =/  pat=@t  (rap 3 '"' (scot %p ;;(ship arg)) '"' ~)
        =/  rs=(list row:quel)
          %^  rows:ql  bowl
            '''
            SELECT kind, target_id, parent_id, time_hex
            FROM chatfts
            WHERE whom = ? AND time_hex < ? AND mentions MATCH ?
            ORDER BY time_hex DESC LIMIT ?;
            '''
          ~[(t:en:ql wk) (t:en:ql from-hex) (t:en:ql pat) (i:en:ql tries)]
        %+  turn  rs
        |=  r=row:quel
        [(so:de:ql (snag 0 r)) (so:de:ql (snag 1 r)) (so:de:ql (snag 2 r)) (so:de:ql (snag 3 r))]
      ::
          %text
        =/  nedl=@t  ;;(@t arg)
        ::  SQLite case-insensitive substring match across both writs and replies
        =/  rs=(list row:quel)
          %^  rows:ql  bowl
            '''
            SELECT 'writ' AS kind, id AS tid, '' AS pid, time_hex
            FROM chatwrits
            WHERE whom = ? AND deleted = 0 AND is_notice = 0 AND time_hex < ?
              AND INSTR(LOWER(body_text), LOWER(?)) > 0
            UNION ALL
            SELECT 'reply' AS kind, id AS tid, parent_id AS pid, time_hex
            FROM chatreplies
            WHERE whom = ? AND deleted = 0 AND time_hex < ?
              AND INSTR(LOWER(body_text), LOWER(?)) > 0
            ORDER BY time_hex DESC LIMIT ?;
            '''
          :~  (t:en:ql wk)  (t:en:ql from-hex)  (t:en:ql nedl)
              (t:en:ql wk)  (t:en:ql from-hex)  (t:en:ql nedl)
              (i:en:ql tries)
          ==
        %+  turn  rs
        |=  r=row:quel
        [(so:de:ql (snag 0 r)) (so:de:ql (snag 1 r)) (so:de:ql (snag 2 r)) (so:de:ql (snag 3 r))]
      ==
    ::  Only fetch & cue the actual matching writs/replies
    =/  items=scan:c
      %+  murn  hits
      |=  [kind=@t tid=@t pid=@t th=@t]
      ^-  (unit reference:c)
      ?:  =(kind 'writ')
        =/  en=(unit entry)  (get w (parse-id-key tid))
        ?~  en  ~
        ?:  ?=(%| -.writ.u.en)  ~
        `[%writ writ.u.en]
      =/  parent=id:c  (parse-id-key pid)
      =/  rep=(unit [=time reply=(may:c reply:c)])
        (get-reply w parent (parse-id-key tid))
      ?~  rep  ~
      ?:  ?=(%| -.reply.u.rep)  ~
      `[%reply parent reply.u.rep]
    =/  last=(unit time)
      ?~  hits  ~
      `(hex-da th:(rear hits))
    [last items]
  --
--
