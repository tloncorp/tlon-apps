::  quel: ergonomic synchronous reads, typed encoders/decoders, and write cards
::  for Vela's %quel SQLite database vane.
::
|%
+$  card  card:agent:gall
::  +query: synchronous parameterized read-only SQL query via %quel scry
::
++  query
  |=  [=bowl:gall sql=@t =params:quel]
  ^-  qres:quel
  =/  key=@ta  (scot %uw (jam [sql params]))
  .^(qres:quel %qx /(scot %p our.bowl)/[%$]/(scot %da now.bowl)/q/[key])
::  +rows: synchronous query returning rows (crashes with SQLite error on fail)
::
++  rows
  |=  [=bowl:gall sql=@t =params:quel]
  ^-  (list row:quel)
  =/  res=qres:quel  (query bowl sql params)
  ?:  ?=(%| -.res)
    ~|([%quel-query-error p.res] !!)
  rows.p.res
::  +one: synchronous query returning first row, or ~ if empty
::
++  one
  |=  [=bowl:gall sql=@t =params:quel]
  ^-  (unit row:quel)
  =/  rs=(list row:quel)  (rows bowl sql params)
  ?~  rs  ~
  `i.rs
::  +exists: synchronous query returning %.y if at least one row matches
::
++  exists
  |=  [=bowl:gall sql=@t =params:quel]
  ^-  ?
  ?=(^ (one bowl sql params))
::  +sync-log: synchronous scry of _sync_log entries for a desk since seq
::
++  sync-log
  |=  [=bowl:gall =desk since=@ud]
  ^-  qres:quel
  .^(qres:quel %qx /(scot %p our.bowl)/[%$]/(scot %da now.bowl)/sync/[desk]/(scot %ud since))
::  +exec: build a %q %exec write card
::
++  exec
  |=  [=wire sql=@t =params:quel]
  ^-  card
  [%pass wire %arvo %q %exec sql params]
::  +tx: build an atomic multi-statement %q %tx card
::
++  tx
  |=  [=wire stmts=(list stmt:quel)]
  ^-  card
  [%pass wire %arvo %q %tx stmts]
::  +register: build a %q %register card
::
++  register
  |=  [=wire ns=@tas owner=@tas]
  ^-  card
  [%pass wire %arvo %q %register ns owner]
::  +migrate: build a %q %migrate card
::
++  migrate
  |=  [=wire ns=@tas ver=@ud sql=@t]
  ^-  card
  [%pass wire %arvo %q %migrate ns ver sql]
::  +enable-sync: build a %q %enable-sync card
::
++  enable-sync
  |=  [=wire =desk table=@tas pk=@tas]
  ^-  card
  [%pass wire %arvo %q %enable-sync desk table pk]
::  +boot: one-liner for on-init/on-load: register + migrations + sync triggers
::
++  boot
  |=  $:  =bowl:gall
          ns=@tas
          migs=(list [ver=@ud sql=@t])
          synced=(list [table=@tas pk=@tas])
      ==
  ^-  (list card)
  =/  reg=card  (register /quel/boot/reg/[ns] ns dap.bowl)
  =/  sorted=(list [ver=@ud sql=@t])
    (sort migs |=([a=[ver=@ud @t] b=[ver=@ud @t]] (lth ver.a ver.b)))
  =/  mig-cards=(list card)
    %+  turn  sorted
    |=  [ver=@ud sql=@t]
    (migrate /quel/boot/mig/[ns]/(scot %ud ver) ns ver sql)
  =/  sync-cards=(list card)
    %+  turn  synced
    |=  [table=@tas pk=@tas]
    (enable-sync /quel/boot/sync/[table] q.byk.bowl table pk)
  [reg (weld mig-cards sync-cards)]
::  +en: parameter encoders (-> val:quel)
::
++  en
  |%
  ++  n   `val:quel`[%null ~]
  ++  t   |=(v=@t `val:quel`[%text v])
  ++  i   |=(v=@ud `val:quel`[%int (new:si & v)])
  ++  s   |=(v=@sd `val:quel`[%int v])
  ++  p   |=(v=@p `val:quel`[%text (scot %p v)])
  ++  da  |=(v=@da `val:quel`[%text (scot %da v)])
  ++  bo  |=(v=? `val:quel`[%int (new:si & ?:(v 1 0))])
  ++  f   |=(v=@rd `val:quel`[%real v])
  ++  b   |=(v=octs `val:quel`[%blob v])
  ++  un
    |*  [v=(unit) enc=gate]
    ^-  val:quel
    ?~  v  [%null ~]
    (enc u.v)
  --
::  +de: typed row and value decoders (val:quel / row:quel -> Hoon)
::
++  de
  |%
  ++  so
    |=  v=val:quel
    ^-  @t
    ?>  ?=(%text -.v)
    p.v
  ::
  ++  nu
    |=  v=val:quel
    ^-  @ud
    ?>  ?=(%int -.v)
    =/  [sig=? mag=@ud]  (old:si p.v)
    ?>  sig
    mag
  ::
  ++  ni
    |=  v=val:quel
    ^-  @sd
    ?>  ?=(%int -.v)
    p.v
  ::
  ++  pa
    |=  v=val:quel
    ^-  @p
    ?>  ?=(%text -.v)
    (slav %p p.v)
  ::
  ++  da
    |=  v=val:quel
    ^-  @da
    ?>  ?=(%text -.v)
    (slav %da p.v)
  ::
  ++  bo
    |=  v=val:quel
    ^-  ?
    !=(0 (nu v))
  ::
  ++  bl
    |=  v=val:quel
    ^-  octs
    ?>  ?=(%blob -.v)
    p.v
  ::
  ++  un
    |*  dec=gate
    |=  v=val:quel
    ?:  ?=(%null -.v)  ~
    `(dec v)
  ::  +col: look up a column value by name from [cols row]
  ::
  ++  col
    |=  [cols=(list @t) r=row:quel name=@t]
    ^-  val:quel
    |-
    ?~  cols  ~|([%quel-missing-col name] !!)
    ?~  r     ~|([%quel-short-row name] !!)
    ?:  =(i.cols name)  i.r
    $(cols t.cols, r t.r)
  ::  +at-2..at-5: positional tuple decoders for row:quel
  ::
  ++  at-2
    |*  [a=gate b=gate]
    |=  r=row:quel
    ?>  ?=([* * ~] r)
    [(a i.r) (b i.t.r)]
  ::
  ++  at-3
    |*  [a=gate b=gate c=gate]
    |=  r=row:quel
    ?>  ?=([* * * ~] r)
    [(a i.r) (b i.t.r) (c i.t.t.r)]
  ::
  ++  at-4
    |*  [a=gate b=gate c=gate d=gate]
    |=  r=row:quel
    ?>  ?=([* * * * ~] r)
    [(a i.r) (b i.t.r) (c i.t.t.r) (d i.t.t.t.r)]
  ::
  ++  at-5
    |*  [a=gate b=gate c=gate d=gate e=gate]
    |=  r=row:quel
    ?>  ?=([* * * * * ~] r)
    [(a i.r) (b i.t.r) (c i.t.t.r) (d i.t.t.t.r) (e i.t.t.t.t.r)]
  ::  +parse-rows: decode all rows from a qres:quel
  ::
  ++  parse-rows
    |*  [res=qres:quel dec=gate]
    ?:  ?=(%| -.res)
      ~|([%quel-query-error p.res] !!)
    (turn rows.p.res dec)
  ::  +parse-one: decode first row from a qres:quel, or ~ if empty
  ::
  ++  parse-one
    |*  [res=qres:quel dec=gate]
    ?:  ?=(%| -.res)
      ~|([%quel-query-error p.res] !!)
    ?~  rows.p.res  ~
    `(dec i.rows.p.res)
  --
--
