/-  c=channels
/+  *test, proof=channel-proof, signer=channel-sign
|%
++  here  `nest:c`[%chat ~lux %test]
++  at  ~2026.12.12
++  raw  ' [ {"type":"metadata", "version":1,"data":{"future":42}} ] '
++  original  `essay:c`[[~[[%inline ~['hello']]] ~zod at] /chat ~ `raw]
::
++  mock-jael  (keys 1 0 & |)
++  keys
  |=  [lyf=life rif=rift known=? fake=?]
  |=  [ref=* pax=*]
  ^-  (unit (unit *))
  =/  path  ;;(path pax)
  =/  cic  (pit:nu:cric:crypto 8 ~zod %b ~)
  ?+  path  ~
    [%j @ %vile @ ~]      ``(jam `feed:jael`[[%2 ~] ~zod 0 [1 sec:ex:cic] ~])
    [%j @ %lyfe @ @ ~]    ``(some lyf)
    [%j @ %ryft @ @ ~]    ``(some rif)
    [%j @ %puby @ @ @ ~]  ``?:(known (some [1 pub:ex:cic]) ~)
    [%j @ %fake @ ~]      ``fake
    [%j @ %deed @ @ @ ~]  ?:(fake ``[1 pub:ex:cic ~] ~)
  ==
::
::  Signing always uses life 1, rift 0. Change one verifier input
::  at a time while keeping the same public key.
++  test-jael-verification
  =/  check
    |=  [ok=? lyf=life rif=rift known=? fake=?]
    %+  expect-eq  !>(`toon`[%0 ok])
    !>((mock [. !=(verify-post)] (keys lyf rif known fake)))
  ;:  weld
      (check & 1 0 & |)
      (check | 2 0 & |)
      (check | 1 1 & |)
      (check | 1 0 | |)
      (check & 1 0 | &)
      (check | 2 0 | &)
  ==
++  verify-post
  =/  add  (command:signer ~zod at here 256.000 [%add original])
  ?>  ?=(%add -.add)
  =(`at (verify:proof ~nec at ~zod here ~ [%post essay.add]))
::
++  test-channel-proof
  (expect-eq !>(`toon`[%0 &]) !>((mock [. !=(check-post)] mock-jael)))
++  check-post
  =/  add  (command:signer ~zod at here 256.000 [%add original])
  ?>  ?=(%add -.add)
  =/  msg=message:proof  [%post essay.add]
  =/  check  |=(m=message:proof (verify:proof ~nec at ~zod here ~ m))
  ?>  =(`at (check msg))
  ?>  =(raw raw:(need (open:proof blob.essay.add)))
  ?>  =(~ (check [%post essay.add(content ~)]))
  ?>  =(~ (check [%post essay.add(sent +(at))]))
  ?>  =(~ (verify:proof ~nec at ~bus here ~ msg))
  ?>  =(~ (verify:proof ~nec at ~zod [%chat ~lux %elsewhere] ~ msg))
  ?>  =(~ (verify:proof ~nec at ~zod here `at msg))
  =/  stamp  (need stamp:(need (open:proof blob.essay.add)))
  =/  changed  (append:proof raw stamp(at +(at.stamp)))
  ?>  =(~ (check [%post essay.add(blob `changed)]))
  ?>  =(~ (check [%post essay.add(blob `(append:proof '[]' stamp))]))
  ?>  =(~ (open:proof `(append:proof (need blob.essay.add) stamp)))
  =/  edit  (command:signer ~zod at here 256.000 [%edit at essay.add])
  ?>  ?=(%edit -.edit)
  ?>  =(`at (verify:proof ~nec at ~zod here `at [%post essay.edit]))
  ?>  =(~ (check [%post essay.edit]))
  &
::
++  test-reply-proof
  (expect-eq !>(`toon`[%0 &]) !>((mock [. !=(check-reply)] mock-jael)))
++  check-reply
  =/  base  original
  =/  child=reply-essay:c  [-.base ~]
  =/  add  (command:signer ~zod at here 256.000 [%reply at %add child])
  ?>  ?=([%reply @ %add *] add)
  =/  signed  reply-essay.c-reply.add
  =/  check
    |=  [parent=@da id=(unit @da) msg=reply-essay:c]
    (verify:proof ~nec at ~zod here id [%reply parent msg])
  ?>  =(`at (check at ~ signed))
  ?>  =(~ (check +(at) ~ signed))
  =/  edit  (command:signer ~zod at here 256.000 [%reply at %edit at signed])
  ?>  ?=([%reply @ %edit *] edit)
  ?>  =(`at (check at `at reply-essay.c-reply.edit))
  ?>  =(~ (check at `+(at) reply-essay.c-reply.edit))
  ?>  =([%add original] (command:signer ~zod at here 1 [%add original]))
  =/  opaque=c-post:c  [%add base(blob `'not json')]
  =(opaque (command:signer ~zod at here 256.000 opaque))
--
