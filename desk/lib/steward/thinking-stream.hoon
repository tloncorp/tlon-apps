::  Browser-visible transitions in an owner's normal Lens payload.
::
|%
+$  line  [at=@da client=@t seq=@ud publication=@ud revision=(unit @ud) id=@uv body=json]
+$  membership  [last=@ud runs=(set @t)]
+$  page  [runs=(set @t) members=(map @ud membership) lines=(map @uv line)]
+$  journal
  $:  pages=(map @t page)
      index=(jug @t @t)  ::  run -> episodes
      pending=(map @t @da)  ::  episodes without any retained run yet
  ==
+$  journals  (map ship journal)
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
++  stream
  |=  [j=journal run=@t]
  ^-  (list json)
  =/  lines=(list line)
    %-  zing
    %+  turn  ~(tap in (~(get ju index.j) run))
    |=  episode=@t
    =/  page  (~(got by pages.j) episode)
    %+  skim  ~(val by lines.page)
    |=  l=line
    (~(has in (owners page l)) run)
  =/  ordered=(list line)
    %+  sort  lines
    |=  [a=line b=line]
    ?.  =(at.a at.b)  (lth at.a at.b)
    ?.  =(client.a client.b)  (lth client.a client.b)
    ?.  =(seq.a seq.b)  (lth seq.a seq.b)
    (lth id.a id.b)
  (turn ordered |=(l=line body.l))
::
++  project
  |=  [payload=json rows=(list json)]
  ^-  json
  ?.  ?=([%o *] payload)  payload
  ::  Native envelopes and older, direct Lens records share the same field.
  =/  direct  (~(del by p.payload) 'thinkingStream')
  ?~  lens=(~(get by direct) 'lens')
    [%o ?~(rows direct (~(put by direct) 'thinkingStream' `json`[%a rows]))]
  ?.  ?=([%o *] u.lens)  [%o direct]
  =/  clean  (~(del by p.u.lens) 'thinkingStream')
  =?  clean  ?=(^ rows)  (~(put by clean) 'thinkingStream' `json`[%a rows])
  [%o (~(put by direct) 'lens' `json`[%o clean])]
--
