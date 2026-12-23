::  dm-quel: %quel (SQLite) storage backend for /app/chat DM & Club writs.
::
::    Stores every DM & Club writ in SQLite (table `chatwrits`) while keeping
::    zero writs in the Hoon loom. Uses an ephemeral per-event write-through
::    overlay so same-event read-your-own-writes (di-unread, diff-to-response,
::    reply meta) work identically to in-loom pact:c.
::
/-  c=chat, cv=chat-ver, d=channels
/+  ql=quel, pac=dm, cc=chat-conv, cu=channel-utils, guard
|%
+$  card     card:agent:gall
+$  entry    [=time writ=(may:c writ:c)]
+$  overlay  (map [=whom:c =id:c] entry)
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
    deleted INTEGER NOT NULL DEFAULT 0,
    updated_hex TEXT NOT NULL,
    writ_jam BLOB NOT NULL,
    PRIMARY KEY (whom, time_hex),
    UNIQUE (whom, id)
  );
  CREATE INDEX IF NOT EXISTS idx_chatwrits_whom_upd ON chatwrits(whom, updated_hex);
  CREATE INDEX IF NOT EXISTS idx_chatwrits_whom_seq ON chatwrits(whom, seq);
  '''
::  +boot: emit %register, %migrate v1, and %enable-sync for chatwrits
::
++  boot
  |=  =bowl:gall
  ^-  (list card)
  %-  boot:ql
  :*  bowl
      %chat
      ~[[1 schema-v1]]
      ~[[%chatwrits %id]]
  ==
::  +da-hex: 32-char zero-padded lowercase hex of @da (lexicographic = @da order)
::
++  da-hex
  |=  t=@da
  ^-  @t
  =/  raw=tape  (scow %ux t)
  ::  strip leading '0x' and dots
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
::  +writ-meta: extract [seq author deleted] from (may:c writ:c)
::
++  writ-meta
  |=  w=(may:c writ:c)
  ^-  [seq=@ud author=@p deleted=?]
  ?-  -.w
    %&  [seq.w (get-author-ship:cu author.w) %.n]
    %|  [seq.w (get-author-ship:cu author.w) %.y]
  ==
::  +upsert-stmt: build SQLite upsert statement for a writ
::
++  upsert-stmt
  |=  [w=whom:c =time updated=@da wr=(may:c writ:c)]
  ^-  stmt:quel
  =/  [seq=@ud who=@p del=?]  (writ-meta wr)
  =/  id=id:c  ?:(?=(%| -.wr) id.wr id.wr)
  =/  jamd=@   (jam wr)
  =/  blb=octs  [(met 3 jamd) jamd]
  :-  '''
      INSERT INTO chatwrits(whom, time_hex, id, seq, author, deleted, updated_hex, writ_jam)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(whom, time_hex) DO UPDATE SET
        seq = excluded.seq,
        author = excluded.author,
        deleted = excluded.deleted,
        updated_hex = excluded.updated_hex,
        writ_jam = excluded.writ_jam;
      '''
  :~  (t:en:ql (whom-key w))
      (t:en:ql (da-hex time))
      (t:en:ql (id-key id))
      (i:en:ql seq)
      (p:en:ql who)
      (bo:en:ql del)
      (t:en:ql (da-hex updated))
      (b:en:ql blb)
  ==
::  +decode-row: decode [time_hex writ_jam] row into [time (may:c writ:c)]
::
++  decode-row
  |=  r=row:quel
  ^-  entry
  =/  [th=@t bl=octs]  ((at-2:de:ql so:de:ql bl:de:ql) r)
  [(hex-da th) ;;((may:c writ:c) (cue q.bl))]
::  +migrate-pact: emit %tx card(s) to move an in-loom pact:c into SQLite
::
++  migrate-pact
  |=  [w=whom:c p=pact:c now=@da]
  ^-  (list card)
  =/  all=(list entry)  (tap:on:writs:c wit.p)
  ?~  all  ~
  =/  stmts=(list stmt:quel)
    %+  turn  all
    |=  [t=time wr=(may:c writ:c)]
    (upsert-stmt w t now wr)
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
    ?:  %+  lien  (ov-for w)
        |=(e=entry =(t time.e))
      %.y
    (exists:ql bowl 'SELECT 1 FROM chatwrits WHERE whom = ? AND time_hex = ?;' ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))])
  ::  +get: look up writ by id (overlay first, then SQLite)
  ::
  ++  get
    |=  [w=whom:c i=id:c]
    ^-  (unit entry)
    =/  hit=(unit entry)  (~(get by ov) [w i])
    ?^  hit  hit
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND id = ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (id-key i))]
    ?~  r  ~
    `(decode-row u.r)
  ::  +get-by-time: look up writ by time
  ::
  ++  get-by-time
    |=  [w=whom:c t=@da]
    ^-  (unit (may:c writ:c))
    =/  ovs=(list entry)
      (skim (ov-for w) |=(e=entry =(t time.e)))
    ?^  ovs  `writ.i.ovs
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND time_hex = ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex t))]
    ?~  r  ~
    `writ:(decode-row u.r)
  ::  +latest: most recent entry in whom (or ~ if empty)
  ::
  ++  latest
    |=  w=whom:c
    ^-  (unit entry)
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? ORDER BY time_hex DESC LIMIT 1;'
      ~[(t:en:ql (whom-key w))]
    =/  best=(unit entry)  ?~(r ~ `(decode-row u.r))
    %+  roll  (ov-for w)
    |=  [e=entry acc=_best]
    ?~  acc  `e
    ?:((gth time.e time.u.acc) `e acc)
  ::  +latest-non-deleted: most recent non-deleted entry in whom
  ::
  ++  latest-non-deleted
    |=  w=whom:c
    ^-  (unit entry)
    =/  r=(unit row:quel)
      %^  one:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND deleted = 0 ORDER BY time_hex DESC LIMIT 1;'
      ~[(t:en:ql (whom-key w))]
    =/  best=(unit entry)  ?~(r ~ `(decode-row u.r))
    %+  roll  (ov-for w)
    |=  [e=entry acc=_best]
    ?:  ?=(%| -.writ.e)  acc
    ?~  acc  `e
    ?:((gth time.e time.u.acc) `e acc)
  ::  +reduce: apply delta:writs:c via lib/dm, persist via %exec, update overlay
  ::
  ++  reduce
    |=  [w=whom:c now=time from-self=? =id:c del=delta:writs:c]
    ^-  [(list card) overlay (unit entry)]
    =/  existing=(unit entry)  (get w id)
    =/  cur-num=@ud  (max-seq w)
    ::  Ensure unique timestamp on %add against all existing rows in SQLite + overlay
    =/  use-now=time
      ?.  ?=(%add -.del)  now
      |-
      ?.  (has-time w now)  now
      $(now `@da`(add now ^~((div ~s1 (bex 16)))))
    ::  Build minimal 1-entry pact and delegate exact reduction rules to lib/dm
    =/  mini=pact:c
      ?~  existing
        [cur-num ~ ~ ~]
      :*  cur-num
          (put:on:writs:c *writs:c time.u.existing writ.u.existing)
          (malt ~[[id time.u.existing]])
          ~
      ==
    =/  after=pact:c  (~(reduce pac mini) use-now from-self id del)
    =/  res=(unit entry)  (~(get pac after) id)
    ?~  res
      [~ ov ~]
    ::  Skip write if identical to existing
    ?:  &(?=(^ existing) =(u.existing u.res))
      [~ ov res]
    =/  stmt=stmt:quel  (upsert-stmt w time.u.res now writ.u.res)
    =/  crd=card  (exec:ql /quel/chat/reduce/(whom-key w) sql.stmt params.stmt)
    [~[crd] (~(put by ov) [w id] u.res) res]
  ::  +top: latest count entries (oldest-first, matching top:mope:pac)
  ::
  ++  top
    |=  [w=whom:c count=@ud]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? ORDER BY time_hex DESC LIMIT ?;'
      ~[(t:en:ql (whom-key w)) (i:en:ql count)]
    (flop (turn rs decode-row))
  ::  +older: up to count entries strictly older than start (oldest-first)
  ::
  ++  older
    |=  [w=whom:c start=@da count=@ud]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND time_hex < ? ORDER BY time_hex DESC LIMIT ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex start)) (i:en:ql count)]
    (flop (turn rs decode-row))
  ::  +newer: up to count entries strictly newer than start (oldest-first)
  ::
  ++  newer
    |=  [w=whom:c start=@da count=@ud]
    ^-  (list entry)
    ?:  =(0 count)  ~
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND time_hex > ? ORDER BY time_hex ASC LIMIT ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex start)) (i:en:ql count)]
    (turn rs decode-row)
  ::  +has-newer: next newer timestamp after t, if any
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
  ::  +next-older: next older timestamp before t, if any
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
    =/  =writs:c
      %+  gas:on:writs:c  *writs:c
      ?:  =(%heavy mode)  ls
      %+  turn  ls
      |=  [=time writ=(may:c writ:c)]
      :-  time
      ?:  ?=(%| -.writ)  writ
      writ(replies *replies:c)
    =/  lat=@ud
      ?~  lt=(ram:on:writs:c writs)  0
      ?-  -.val.u.lt
        %&  seq.val.u.lt
        %|  seq.val.u.lt
      ==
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
    =/  old=(list entry)  (older w time count)
    =/  new=(list entry)  (newer w time count)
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
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND updated_hex > ? ORDER BY time_hex ASC;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex since))]
    ?~  rs  ~
    `(gas:on:writs:c *writs:c (turn rs decode-row))
  ::  +unread: SQLite + overlay backed equivalent of unread:pac
  ::
  ++  unread
    |=  [w=whom:c our=ship recency=time last-read=time unread-threads=(set id:c)]
    ^-  unread:unreads:c
    ::  Fetch all messages strictly newer than last-read from SQLite, merged with overlay
    =/  rs=(list row:quel)
      %^  rows:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND time_hex > ? ORDER BY time_hex ASC;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex last-read))]
    =/  merged=writs:c
      %+  gas:on:writs:c  *writs:c
      %+  weld  (turn rs decode-row)
      %+  skim  (ov-for w)
      |=(e=entry (gth time.e last-read))
    ::  Also include any unread-threads parents so lib/dm unread counts their replies
    =/  with-threads=pact:c
      =/  acc=writs:c  merged
      =/  dx=(map id:c time)
        %-  malt
        %+  turn  (tap:on:writs:c merged)
        |=  [t=time wr=(may:c writ:c)]
        [?:(?=(%| -.wr) id.wr id.wr) t]
      =/  tids=(list id:c)  ~(tap in unread-threads)
      |-
      ?~  tids  [0 acc dx ~]
      ?^  (~(get by dx) i.tids)  $(tids t.tids)
      =/  par=(unit entry)  (get w i.tids)
      ?~  par  $(tids t.tids)
      %=  $
        tids  t.tids
        acc   (put:on:writs:c acc time.u.par writ.u.par)
        dx    (~(put by dx) i.tids time.u.par)
      ==
    (~(unread pac with-threads) our recency last-read unread-threads)
  ::  +peek: SQLite-backed drop-in for peek:pac
  ::
  ++  peek
    |=  [w=whom:c care=@tas ver=?(%v0 %v1 %v2 %v3 %v4) =(pole knot)]
    ^-  (unit (unit rail:guard))
    ?+    pole  [~ ~]
        [%newest count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (top w (slav %ud count.pole)))
    ::
        [%older start=@ count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (older w (slav %ud start.pole) (slav %ud count.pole)))
    ::
        [%newer start=@ count=@ mode=?(%light %heavy) ~]
      (give-paged-writs w mode.pole ver (newer w (slav %ud start.pole) (slav %ud count.pole)))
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
      =/  rs=(list row:quel)
        %^  rows:ql  bowl
          'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND seq BETWEEN ? AND ? ORDER BY time_hex ASC;'
        ~[(t:en:ql (whom-key w)) (i:en:ql s) (i:en:ql e)]
      (give-paged-writs w mode.pole ver (turn rs decode-row))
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
      =/  en=(unit entry)  (get w id)
      =/  has=?
        ?:  ?=(?(%v0 %v1 %v2) ver)  ?=(^ en)
        &(?=(^ en) !?=(%| -.writ.u.en))
      ``loob+has
    ==
  ::  +search-tries: SQLite-windowed equivalent of tries-bound:search:pac
  ::
  ++  search-tries
    |=  [w=whom:c from=(unit time) tries=@ud mode=?(%text %mention) arg=*]
    ^-  [(unit time) scan:c]
    =/  rs=(list row:quel)
      ?~  from
        %^  rows:ql  bowl
          'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? ORDER BY time_hex DESC LIMIT ?;'
        ~[(t:en:ql (whom-key w)) (i:en:ql tries)]
      %^  rows:ql  bowl
        'SELECT time_hex, writ_jam FROM chatwrits WHERE whom = ? AND time_hex < ? ORDER BY time_hex DESC LIMIT ?;'
      ~[(t:en:ql (whom-key w)) (t:en:ql (da-hex u.from)) (i:en:ql tries)]
    =/  win=pact:c  [0 (gas:on:writs:c *writs:c (turn rs decode-row)) ~ ~]
    ?-  mode
      %text     (text:tries-bound:search:~(. pac win) ~ tries ;;(@t arg))
      %mention  (mention:tries-bound:search:~(. pac win) ~ tries ;;(ship arg))
    ==
  --
--
