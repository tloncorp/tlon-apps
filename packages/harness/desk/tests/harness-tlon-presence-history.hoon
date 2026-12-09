::  Private Lens receipts track publications, independent of their renewals.
/-  pr=presence, pd=steward-presence, t=harness-tlon
/+  *test, ph=harness-tlon-presence-history, presence=harness-tlon-presence
|%
++  target  /dm/~bus
++  now  ~2026.12.8
++  row
  |=  say=(unit @t)
  (merge:presence ~ [%dm ~bus ~] `['private session' ~ say])
++  event
  |=  xs=(list card:agent:gall)
  ^-  event:v1:pd
  =/  c  (rear xs)
  ?>  ?=([%pass [%lens %presence ~] %agent [@ %steward] %poke %steward-presence-event-1 *] c)
  !<(event:v1:pd q.cage.task.q.c)
++  recipient
  |=  xs=(list card:agent:gall)
  =/  c  (rear xs)
  ?>  ?=([%pass [%lens %presence ~] %agent [@ %steward] %poke %steward-presence-event-1 *] c)
  ship.q.c
++  sent
  |=  xs=(list card:agent:gall)
  ^-  action-1:pr
  =/  c  (snag 0 xs)
  ?>  ?=([%pass [%presence ~] %agent [@ %presence] %poke %presence-action-1 *] c)
  !<(action-1:pr q.cage.task.q.c)
++  check-set
  |=  $:  cards=(list card:agent:gall)  id=@t  seq=@ud  membership=@ud
          step=@tas  runs=(set @t)  text=@t
      ==
  ^-  tang
  =/  a  (sent cards)
  ?>  ?=(%set -.a)
  =/  blob  (need (de:json:html (need blob.display.a)))
  ?>  ?=(%o -.blob)
  =/  evt  (event cards)
  ?>  ?=(%o -.detail.evt)
  ;:  weld
      (expect-eq !>(2) !>((lent cards)))
      (expect-eq !>(step) !>(step.evt))
      (expect-eq !>(runs) !>((silt runs.evt)))
      (expect-eq !>(id) !>(episode.evt))
      (expect-eq !>(`json`[%s id]) !>((~(got by p.blob) 'episodeId')))
      (expect-eq !>((numb:enjs:format seq)) !>((~(got by p.blob) 'sequence')))
      (expect-eq !>((numb:enjs:format membership)) !>((~(got by p.blob) 'membershipSequence')))
      (expect-eq !>(~) !>((~(get by p.blob) 'runs')))
      (expect-eq !>(`(unit @t)``text) !>(text.display.a))
      (expect-eq !>(`json`[%s text]) !>((~(got by p.detail.evt) 'text')))
      (expect-eq !>(blob) !>((~(got by p.detail.evt) 'display')))
      (expect-eq !>((numb:enjs:format seq)) !>((~(got by p.detail.evt) 'sequence')))
      (expect-eq !>((numb:enjs:format membership)) !>((~(got by p.detail.evt) 'membershipSequence')))
  ==
++  test-a-published-row-renews-and-clears-one-episode
  =/  a  (join:ph ~ target 0v1)
  =/  b  (join:ph ~ target 0v2)
  =/  both  (join:ph a target 0v2)
  =/  label  'Fetching the CSV'
  =/  active  (row `label)
  =/  first  (reconcile:ph ~zod now `~bus (row ~) a ~ ~)
  =/  ep  (~(got by tracked.first) target)
  =/  idle  (reconcile:ph ~zod (add now ~s1) `~bus (row ~) a renewed.first tracked.first)
  =/  changed  (reconcile:ph ~zod (add now ~s2) `~bus active a renewed.idle tracked.idle)
  =/  joined  (reconcile:ph ~zod (add now ~s3) `~bus active both renewed.changed tracked.changed)
  =/  renewed  (reconcile:ph ~zod (add now ~s13) `~bus active both renewed.joined tracked.joined)
  =/  left  (reconcile:ph ~zod (add now ~s14) `~bus active b renewed.renewed tracked.renewed)
  =/  ended  (reconcile:ph ~zod (add now ~s15) `~bus ~ ~ renewed.left tracked.left)
  =/  again  (reconcile:ph ~zod (add now ~s16) `~bus active a renewed.ended tracked.ended)
  =/  last  (event effects.ended)
  ?>  ?=(%o -.detail.last)
  ;:  weld
      (check-set effects.first id.ep 1 1 %set (silt ~['0v1']) 'Thinking...')
      (expect-eq !>(~) !>(effects.idle))
      (check-set effects.changed id.ep 2 1 %update (silt ~['0v1']) label)
      (check-set effects.joined id.ep 3 3 %update (silt ~['0v1' '0v2']) label)
      (check-set effects.renewed id.ep 4 3 %renew (silt ~['0v1' '0v2']) label)
      (check-set effects.left id.ep 5 5 %update (silt ~['0v2']) label)
      (expect-eq !>(%clear) !>(-:(sent effects.ended)))
      (expect-eq !>(%clear) !>(step.last))
      (expect-eq !>(id.ep) !>(episode.last))
      (expect-eq !>(~['0v2']) !>(runs.last))
      (expect-eq !>(`json`[%n '6']) !>((~(got by p.detail.last) 'sequence')))
      (expect-eq !>(`json`[%n '5']) !>((~(got by p.detail.last) 'membershipSequence')))
      (expect-eq !>(~) !>(tracked.ended))
      (expect !>(!=(id.ep episode:(event effects.again))))
  ==
::  Consent changes also reissue an unchanged row, so an active lease does
::  not retain its former owner's correlation fields until the next renewal.
++  test-consent-changes-republish-an-unchanged-row
  =/  active  (row ~)
  =/  a  (join:ph ~ target 0v1)
  =/  both  (join:ph a target 0v2)
  =/  off  (reconcile:ph ~zod now ~ active a ~ ~)
  =/  idle  (reconcile:ph ~zod (add now ~s1) ~ active both renewed.off tracked.off)
  =/  on  (reconcile:ph ~zod (add now ~s2) `~bus active both renewed.idle tracked.idle)
  =/  swapped  (reconcile:ph ~zod (add now ~s3) `~nec active both renewed.on tracked.on)
  =/  off-again  (reconcile:ph ~zod (add now ~s4) ~ active both renewed.swapped tracked.swapped)
  =/  first  (event effects.on)
  =/  next  (event effects.swapped)
  ;:  weld
      (expect-eq !>(1) !>((lent effects.off)))
      (expect-eq !>(~) !>(effects.idle))
      (check-set effects.on episode.first 1 1 %set (silt ~['0v1' '0v2']) 'Thinking...')
      (check-set effects.swapped episode.next 1 1 %set (silt ~['0v1' '0v2']) 'Thinking...')
      (expect-eq !>(~bus) !>((recipient effects.on)))
      (expect-eq !>(~nec) !>((recipient effects.swapped)))
      (expect !>(!=(episode.first episode.next)))
      (expect-eq !>(effects.off) !>(effects.off-again))
      (expect-eq !>(~) !>(tracked.off-again))
  ==
::  Exercise the real owner scry and outgoing publications against an old
::  Steward and one whose independently configured owner has changed.
++  test-only-the-confirmed-steward-owner-can-receive-the-publication
  =/  check
    |=  [supported=? configured=@p expected=@p]
    ^-  tang
    =/  attempt
      |.
      =/  permit  (owner-consent:ph ~zod now %groups expected)
      =/  bound=(unit @p)  ?:(permit `expected ~)
      =/  actual  (reconcile:ph ~zod now bound (row ~) (join:ph ~ target 0v1) ~ ~)
      ?.  &(supported =(configured expected))
        (expect-eq !>(-:(sync:presence ~zod now ~ (row ~))) !>(effects.actual))
      (expect-eq !>(expected) !>((recipient effects.actual)))
    =/  out
      %+  mink  [attempt %9 2 %0 1]
      |=  [ref=* raw=*]
      ^-  (unit (unit noun))
      =/  path  ;;(path raw)
      ?:  ?=([%cu @ %groups @ %lib %steward %thinking-stream %hoon ~] path)  ``supported
      ?>  supported
      ?>  ?=([%gx @ %steward @ %v1 %lens %presence %owner @ %json ~] path)
      ``[%b =((scot %p configured) (snag 8 `(list @ta)`path))]
    ?>  ?=(%0 -.out)
    ;;(tang product.out)
  ;:  weld
      (check | ~bus ~bus)
      (check & ~nec ~bus)
      (check & ~bus ~bus)
      (check & ~zod ~zod)
  ==
--
