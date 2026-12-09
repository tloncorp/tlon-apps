::  Browser-visible transitions in an owner's normal Lens payload.
::
|%
+$  line  [at=@da client=@t seq=@ud publication=@ud revision=(unit @ud) id=@uv body=json]
+$  membership  [last=@ud runs=(set @t)]
::  Exact persisted v8 shapes for preview ships upgrading with journals.
+$  page-8  [runs=(set @t) members=(map @ud membership) lines=(map @uv line)]
+$  journal-8  [pages=(map @t page-8) index=(jug @t @t) pending=(map @t @da)]
+$  journals-8  (map ship journal-8)
::
+$  gap  (unit [lo=@ud hi=@ud])
+$  page
  $:  touched=@da  floor=(unit @ud)  lost=gap  bytes=@ud
      members=(map @ud membership)  lines=(map @uv line)
  ==
+$  journal
  $:  pages=(map @t page)
      retired=(map @t [seen=@da lost=gap])  ::  recently evicted episodes with unresolved rows
      losses=(map @t @da)   ::  known affected runs awaiting a writable entry
      held=(map @t json)    ::  owner stream only while a retained base is opaque
  ==
+$  journals  (map ship journal)
++  episode-limit  128
++  member-limit  128
++  staging-limit  1.048.576
++  loss-limit  512
::  Finite pre-link loss ledger. On overflow retire the least recent ID.
++  remember
  |=  [ledger=(map @t @da) id=@t now=@da]
  ^+  ledger
  =.  ledger  (~(put by ledger) id now)
  ?:  (lte ~(wyt by ledger) loss-limit)  ledger
  =/  others  (skip ~(tap by ledger) |=([key=@t *] =(key id)))
  =/  oldest  (sort others |=([a=[@t @da] b=[@t @da]] (lth +.a +.b)))
  ?~  oldest  !!
  (~(del by ledger) -.i.oldest)
::
++  note-gap
  |=  [old=gap l=line]
  ^-  gap
  =/  at  (fall revision.l publication.l)
  ?~  old  `[at at]
  `[(min lo.u.old at) (max hi.u.old at)]
::
++  overlaps
  |=  [loss=gap start=@ud last=@ud]
  &(?=(^ loss) (lte start hi.u.loss) (lte lo.u.loss last))
::
++  includes
  |=  [pg=page id=@t]
  (lien ~(val by members.pg) |=(m=membership (~(has in runs.m) id)))
::
++  incomplete
  |=  [pg=page id=@t]
  ?~  lost.pg  |
  %+  lien  ~(tap by members.pg)
  |=  [start=@ud m=membership]
  &((~(has in runs.m) id) (overlaps lost.pg start last.m))
::
++  new-time
  |=  [now=@da old=@da]
  ^-  @da
  ::  JS consumers persist milliseconds. Keep distinct revisions visible.
  (max now (add old +((div (bex 64) 1.000))))
::
++  number
  |=  val=json
  ^-  (unit @ud)
  ?.  ?=([%n @] val)  ~
  (rush p.val dem)
::
++  transition
  |=  [episode=@t step=@tas at=@da detail=json]
  ^-  (unit line)
  ?.  ?=(?(%shown %hidden) step)  ~
  ?.  ?=([%o *] detail)  ~
  =*  d  p.detail
  ?.  =(`json`[%s 'web'] (fall (~(get by d) 'platform') ~))  ~
  =/  surface  (fall (~(get by d) 'surface') ~)
  ?.  ?=([%s ?(%conversation %thread)] surface)  ~
  =/  client  (fall (~(get by d) 'client') ~)
  ?.  ?=([%s @] client)  ~
  ?~  p.client  ~
  =/  seq  (fall (~(get by d) 'seq') ~)
  ?~  ordinal=(number seq)  ~
  =/  sequence  (fall (~(get by d) 'sequence') ~)
  ?~  publication=(number sequence)  ~
  =/  epoch  (fall (~(get by d) 'membershipSequence') ~)
  =/  revision  (number epoch)
  ?.  |(=(~ epoch) &(?=(^ revision) (lte (fall revision 0) u.publication)))  ~
  =/  text  (fall (~(get by d) 'text') ~)
  ?.  |(=(%hidden step) ?=([%s @] text))  ~
  =/  fields=(map @t json)
    %-  my
    :~  ['at' `json`[%s (scot %da at)]]
        ['client' client]
        ['seq' seq]
        ['sequence' sequence]
        ['surface' surface]
        ['platform' `json`[%s 'web']]
        ['episode' `json`[%s episode]]
        ['step' `json`[%s step]]
    ==
  =?  fields  ?=(^ revision)  (~(put by fields) 'membershipSequence' epoch)
  =?  fields  =(%shown step)  (~(put by fields) 'text' text)
  =.  fields
    %+  roll  `(list @t)`~['reason' 'build' 'thread' 'view']
    |=  [key=@t acc=_fields]
    =/  val  (fall (~(get by d) key) ~)
    ?.  ?=([%s @] val)  acc
    (~(put by acc) key val)
  =/  id  (sham [episode p.client u.ordinal at])
  `[at p.client u.ordinal u.publication revision id [%o fields]]
::
++  owners
  |=  [page=page l=line]
  ^-  (set @t)
  ?^  revision.l
    ?~  m=(~(get by members.page) u.revision.l)  ~
    runs.u.m
  ::  An older renderer names only the physical publication. The producer
  ::  issued each lease within this inclusive membership interval.
  =/  spans  ~(tap by members.page)
  |-
  ?~  spans  ~
  =/  [start=@ud m=membership]  i.spans
  ?:  &((lte start publication.l) (lte publication.l last.m))  runs.m
  $(spans t.spans)
::
++  earlier
  |=  [a=line b=line]
  ?.  =(at.a at.b)  (lth at.a at.b)
  ?.  =(client.a client.b)  (lth client.a client.b)
  ?.  =(seq.a seq.b)  (lth seq.a seq.b)
  (lth id.a id.b)
::
++  history
  |=  payload=json
  ^-  [rows=(list json) truncated=?]
  ?.  ?=([%o *] payload)  [~ |]
  =/  lens  (~(gut by p.payload) 'lens' payload)
  ?.  ?=([%o *] lens)  [~ |]
  =/  rows  (~(gut by p.lens) 'thinkingStream' `json`~)
  =/  lost  (~(gut by p.lens) 'thinkingStreamTruncated' `json`~)
  [?:(?=([%a *] rows) p.rows ~) =(`json`[%b &] lost)]
::
++  read-line
  |=  row=json
  ^-  (unit line)
  ?.  ?=([%o *] row)  ~
  =/  episode  (~(gut by p.row) 'episode' `json`~)
  =/  step  (~(gut by p.row) 'step' `json`~)
  =/  time  (~(gut by p.row) 'at' `json`~)
  ?.  ?&(?=([%s @] episode) ?=([%s @] step) ?=([%s @] time))  ~
  ?~  at=(slaw %da p.time)  ~
  (transition p.episode p.step u.at row)
::
++  merged
  |=  [prior=(list json) fresh=(list line)]
  ^-  (list json)
  ?~  fresh  prior
  ::  Most observations extend the chronological tail one row at a time.
  ?:  &(=(~ t.fresh) !=(~ prior))
    =/  last  (read-line (rear prior))
    ?:  &(?=(^ last) (earlier u.last i.fresh))  (snoc prior body.i.fresh)
    ?:  &(?=(^ last) =(id.u.last id.i.fresh))  prior
    (merge-all prior fresh)
  (merge-all prior fresh)
::
++  merge-all
  |=  [prior=(list json) fresh=(list line)]
  ^-  (list json)
  =/  updates=(map @uv line)
    (~(gas by *(map @uv line)) (turn fresh |=(l=line [id.l l])))
  ::  The existing canonical row wins if an identity is replayed with edits.
  =.  updates
    %+  roll  (murn prior read-line)
    |=  [l=line acc=_updates]
    (~(put by acc) id.l l)
  (turn (sort ~(val by updates) earlier) |=(l=line body.l))
::
++  writable
  |=  payload=json
  ?.  ?=([%o *] payload)  |
  ?~  obj=(~(get by p.payload) 'lens')  &
  ?=([%o *] u.obj)
::
++  matches
  |=  [pg=page id=@t]
  ^-  (list line)
  (skim ~(val by lines.pg) |=(l=line (~(has in (owners pg l)) id)))
::
++  payload-limit  1.048.576
::
++  project
  |=  [payload=json rows=(list json) truncated=?]
  ^-  json
  =/  full  (write-stream payload rows truncated)
  ?~  rows  full
  ?:  (lte (met 3 (jam full)) payload-limit)  full
  ::  the base arrived under Steward's smaller ingress limit. find a
  ::  suffix that fits, measuring each candidate including the loss flag.
  =/  count  (lent rows)
  =/  lower=@ud  0
  =/  upper  count
  =/  best  (write-stream payload ~ &)
  |-
  ?:  (lte upper +(lower))  best
  =/  take  (div (add lower upper) 2)
  =/  candidate  (write-stream payload (slag (sub count take) `(list json)`rows) &)
  ?:  (lte (met 3 (jam candidate)) payload-limit)
    $(lower take, best candidate)
  $(upper take)
::
++  write-stream
  |=  [payload=json rows=(list json) truncated=?]
  ^-  json
  ?.  ?=([%o *] payload)  payload
  ::  reserve both owner fields on native envelopes and older direct runs
  =/  direct  (stream-fields p.payload ~ |)
  ?~  lens=(~(get by direct) 'lens')
    [%o (stream-fields direct rows truncated)]
  ?.  ?=([%o *] u.lens)  [%o direct]
  [%o (~(put by direct) 'lens' `json`[%o (stream-fields p.u.lens rows truncated)])]
::
++  stream-fields
  |=  [fields=(map @t json) rows=(list json) truncated=?]
  ^+  fields
  =.  fields  (~(del by fields) 'thinkingStream')
  =.  fields  (~(del by fields) 'thinkingStreamTruncated')
  =?  fields  ?=(^ rows)  (~(put by fields) 'thinkingStream' `json`[%a rows])
  ?.  truncated  fields
  (~(put by fields) 'thinkingStreamTruncated' `json`[%b &])
--
