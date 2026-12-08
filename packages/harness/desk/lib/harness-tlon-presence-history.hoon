::  Opted-in Lens observations of actual hand publications. The public
::  status carries an opaque per-row episode and sequence. Only the
::  owner's Steward receives the runs that contributed to that row.
/-  t=harness-tlon, pr=presence, pd=steward-presence
/+  presence=harness-tlon-presence
|%
+$  episodes  (map path presence-episode:t)
+$  contributors  (map path (set @t))
+$  leases  (map path presence-lease:t)
++  owner-consent
  |=  [our=@p now=@da des=desk expected=@p]
  ^-  ?
  =/  who  (scot %p our)
  =/  at  (scot %da now)
  ::  This library ships with the owner capability. An earlier Steward has
  ::  no such scry and still receives ordinary, untagged computing statuses.
  ?.  .^(? %cu /[who]/[des]/[at]/lib/steward/thinking-stream/hoon)  |
  =/  answer  .^(json %gx /[who]/steward/[at]/v1/lens/presence/owner/(scot %p expected)/json)
  =([%b &] answer)
++  join
  |=  [all=contributors target=path run=@uv]
  ^+  all
  (~(put by all) target (~(put in (~(gut by all) target ~)) (scot %uv run)))
++  receipt
  |=  [our=@p now=@da target=path ep=presence-episode:t step=@tas detail=(list [@t json])]
  ^-  card:agent:gall
  =/  body
    %-  pairs:enjs:format
    :*  ['context' %s (spat target)]
        ['recipient' %s (scot %p owner.ep)]
        ['sequence' (numb:enjs:format seq.ep)]
        ['membershipSequence' (numb:enjs:format membership.ep)]
        detail
    ==
  =/  evt=event:v1:pd  [our id.ep ~(tap in runs.ep) %harness step now body]
  [%pass /lens/presence %agent [owner.ep %steward] %poke %steward-presence-event-1 !>(evt)]
::  Reissue an active lease immediately when its owner or contributors change,
::  even when the visible label and tool list stay the same. Inactive leases
::  stay in the input so that +sync can clear them as usual.
++  reconcile
  |=  $:  our=@p  now=@da  owner=(unit @p)  active=(map path work:presence)
          runs=contributors  live=leases  kept=episodes
      ==
  ^-  [effects=(list card:agent:gall) renewed=leases tracked=episodes]
  =?  live  |(?=(^ owner) !=(~ kept))
    %-  my
    %+  skim  ~(tap by live)
    |=  [target=path lease=presence-lease:t]
    ?.  (~(has by active) target)  &
    =/  prior  (~(get by kept) target)
    ?~  owner  =(~ prior)
    ?~  prior  |
    &(=(u.owner owner.u.prior) =(runs.u.prior (~(gut by runs) target ~)))
  =^  cards=(list card:agent:gall)  live  (sync:presence our now live active)
  ?~  owner  [cards live ~]
  =/  result  (capture our u.owner now cards runs kept)
  [-.result live +.result]
::  +capture receives the actual computing cards from +sync.
++  capture
  |=  [our=@p owner=@p now=@da effects=(list card:agent:gall) runs=contributors kept=episodes]
  ^-  (quip card:agent:gall episodes)
  =/  out=(list card:agent:gall)  ~
  =.  kept
    %-  my
    (skim ~(tap by kept) |=([path ep=presence-episode:t] =(owner owner.ep)))
  |-
  ?~  effects  [(flop out) kept]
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
      [owner (scot %uv (sham [%computing our owner target now])) 1 1 current digest]
    =/  seq  +(seq.u.prior)
    =/  membership  ?:(=(runs.u.prior current) membership.u.prior seq)
    u.prior(seq seq, membership membership, runs current, display-hash digest)
  =/  step=@tas
    ?~  prior  %set
    ?:  &(=(digest display-hash.u.prior) =(membership.ep membership.u.prior))  %renew
    %update
  =/  fields  (~(put by p.raw) 'episodeId' `json`[%s id.ep])
  =.  p.raw  (~(put by fields) 'sequence' (numb:enjs:format seq.ep))
  =.  p.raw  (~(put by p.raw) 'membershipSequence' (numb:enjs:format membership.ep))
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
