::  Opted-in Lens observations of actual hand publications. The public
::  status carries an opaque per-row episode and sequence. Only the
::  owner's Steward receives the runs that contributed to that row.
/-  t=harness-tlon, pr=presence, pd=steward-presence
|%
+$  episodes  (map path presence-episode:t)
+$  contributors  (map path (set @t))
++  join
  |=  [all=contributors target=path run=@uv]
  ^+  all
  (~(put by all) target (~(put in (~(gut by all) target ~)) (scot %uv run)))
++  receipt
  |=  [our=@p now=@da target=path ep=presence-episode:t step=@tas detail=(list [@t json])]
  ^-  card:agent:gall
  =/  body
    %-  pairs:enjs:format
    [['context' %s (spat target)] ['sequence' (numb:enjs:format seq.ep)] detail]
  =/  evt=event:v1:pd  [our id.ep ~(tap in runs.ep) %harness step now body]
  [%pass /lens/presence %agent [our %steward] %poke %steward-presence-event-1 !>(evt)]
::  +capture only receives computing cards from +sync:harness-tlon-presence.
::  A new contributor may join mid-lease without changing the public display.
++  capture
  |=  [our=@p owner=@p now=@da effects=(list card:agent:gall) runs=contributors kept=episodes]
  ^-  (quip card:agent:gall episodes)
  =/  out=(list card:agent:gall)  ~
  =.  kept
    %-  my
    (skim ~(tap by kept) |=([path ep=presence-episode:t] =(owner owner.ep)))
  |-
  ?~  effects
    =^  extra=(list card:agent:gall)  kept
      %+  roll  ~(tap by kept)
      |=  [[target=path ep=presence-episode:t] acc=[cards=(list card:agent:gall) saved=episodes]]
      ^-  (quip card:agent:gall episodes)
      =/  current  (~(gut by runs) target ~)
      ?:  =(runs.ep current)  [cards.acc (~(put by saved.acc) target ep)]
      =.  runs.ep  current
      [[(receipt our now target ep %linked ~) cards.acc] (~(put by saved.acc) target ep)]
    [(weld (flop out) extra) kept]
  =/  c=card:agent:gall  i.effects
  ?>  ?=([%pass * %agent * %poke %presence-action-1 *] c)
  =/  a  !<(action-1:pr q.cage.task.q.c)
  ?>  ?=(?(%set %clear) -.a)
  =/  target=path  ?-(-.a %set context.key.a, %clear context.key.a)
  =/  prior  (~(get by kept) target)
  ?:  ?=(%clear -.a)
    ?~  prior  $(effects t.effects, out [c out])
    =/  ep  u.prior(seq +(seq.u.prior))
    =/  note  (receipt our now target ep %clear ~)
    $(effects t.effects, kept (~(del by kept) target), out [note c out])
  =/  raw  (need (de:json:html (need blob.display.a)))
  ?>  ?=(%o -.raw)
  =/  digest  (sham display.a)
  =/  current  (~(gut by runs) target ~)
  =/  ep=presence-episode:t
    ?~  prior
      [owner (scot %uv (sham [%computing our owner target now])) 1 current digest]
    u.prior(seq +(seq.u.prior), runs current, display-hash digest)
  =/  step=@tas  ?~(prior %set ?:(=(digest display-hash.u.prior) %renew %update))
  =/  fields  (~(put by p.raw) 'episodeId' `json`[%s id.ep])
  =.  p.raw  (~(put by fields) 'sequence' (numb:enjs:format seq.ep))
  =.  blob.display.a  `(en:json:html raw)
  =.  q.cage.task.q.c  !>(`action-1:pr`a)
  ::  The actual display is already filtered and clipped by the social hand.
  ::  Store it as sent, including changing commentary and named tools.
  =/  info=(list [@t json])
    :~  ['text' ?~(text.display.a ~ [%s u.text.display.a])]
        ['display' raw]
        ['ttlMs' (numb:enjs:format 30.000)]
    ==
  =/  note  (receipt our now target ep step info)
  $(effects t.effects, kept (~(put by kept) target ep), out [note c out])
--
