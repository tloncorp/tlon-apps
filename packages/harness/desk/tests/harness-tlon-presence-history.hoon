::  Private Lens receipts track publications, independent of their renewals.
/-  pr=presence, pd=steward-presence, t=harness-tlon
/+  *test, ph=harness-tlon-presence-history, presence=harness-tlon-presence
|%
++  target  /dm/~bus
++  now  ~2026.12.8
++  items
  |=  say=(unit @t)
  ^-  (list card:agent:gall)
  =/  row  (merge:presence ~ [%dm ~bus ~] `['private session' ~ say])
  -:(sync:presence ~zod now ~ row)
++  event
  |=  xs=(list card:agent:gall)
  ^-  event:v1:pd
  =/  c  (rear xs)
  ?>  ?=([%pass [%lens %presence ~] %agent [@ %steward] %poke %steward-presence-event-1 *] c)
  !<(event:v1:pd q.cage.task.q.c)
++  sent
  |=  xs=(list card:agent:gall)
  ^-  action-1:pr
  =/  c  (snag 0 xs)
  ?>  ?=([%pass [%presence ~] %agent [@ %presence] %poke %presence-action-1 *] c)
  !<(action-1:pr q.cage.task.q.c)
++  test-a-published-row-renews-and-clears-one-episode
  =/  runs  (join:ph ~ target 0v1)
  =/  first  (capture:ph ~zod ~bus now (items ~) runs ~)
  =/  ep  (~(got by +.first) target)
  =/  changed  (capture:ph ~zod ~bus (add now ~s1) (items `'Fetching the CSV') runs +.first)
  =/  renewed  (capture:ph ~zod ~bus (add now ~s11) (items `'Fetching the CSV') runs +.changed)
  =/  both  (join:ph runs target 0v2)
  =/  linked  (capture:ph ~zod ~bus (add now ~s12) ~ both +.renewed)
  =/  clear=action-1:pr  [%clear target ~zod %computing]
  =/  c=card:agent:gall  [%pass /presence %agent [~zod %presence] %poke %presence-action-1 !>(clear)]
  =/  ended  (capture:ph ~zod ~bus (add now ~s14) ~[c] ~ +.linked)
  =/  again  (capture:ph ~zod ~bus (add now ~s15) (items ~) runs +.ended)
  =/  a  (sent -.changed)
  ?>  ?=(%set -.a)
  =/  blob  (need (de:json:html (need blob.display.a)))
  ?>  ?=(%o -.blob)
  ;:  weld
      (expect-eq !>(2) !>((lent -.first)))
      (expect-eq !>(%set) !>(step:(event -.first)))
      (expect-eq !>(%update) !>(step:(event -.changed)))
      (expect-eq !>(%renew) !>(step:(event -.renewed)))
      (expect-eq !>(%linked) !>(step:(event -.linked)))
      (expect-eq !>(%clear) !>(step:(event -.ended)))
      (expect-eq !>(`(unit @t)``'Fetching the CSV') !>(text.display.a))
      (expect-eq !>(`json`[%s id.ep]) !>((~(got by p.blob) 'episodeId')))
      (expect-eq !>(`json`[%n '2']) !>((~(got by p.blob) 'sequence')))
      (expect-eq !>(~) !>((~(get by p.blob) 'runs')))
      (expect-eq !>(id.ep) !>(episode:(event -.ended)))
      (expect-eq !>(3) !>(seq:(~(got by +.linked) target)))
      (expect-eq !>((~(gut by both) target ~)) !>((silt runs:(event -.linked))))
      (expect-eq !>(~) !>(+.ended))
      (expect !>(!=(id.ep episode:(event -.again))))
  ==
--
