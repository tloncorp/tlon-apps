::  Private sessions, shared channels and bot-initiated workspaces use
::  different authority even though all three run on one planet.
/-  cr=harness-cron
/-  w=harness-rooms, d=channels-ver, h=harness, g=groups-ver, hh=harness-hand
/+  timed=harness-room-tasks
/+  *test, hd=harness-hand, r=harness-rooms, f=harness-fleet, ht=harness-tools,
    rooms=harness-tlon-rooms, failure=harness-failure, proof=channel-proof
|%
++  test-expanding-services-keeps-the-same-audience-and-history
  =/  current=service-scope:w  [0v1 (silt ~[0v2])]
  =/  more=service-scope:w  [0v1 (silt ~[0v2 0v3])]
  %-  expect
  !>  ?&  (covers:r ~ `current)
          (covers:r `current `current)
          (covers:r `current `more)
          !(covers:r `more `current)
          !(covers:r `current `more(audience 0v4))
          !(covers:r `current ~)
      ==
++  test-handoff-preserves-guest-scope
  %-  expect
  !>  ?&  (guest-event:r 'guest-chat')
          (guest-event:r 'unaddressed/guest-chat')
          !(guest-event:r 'unaddressed/owner/chat')
          !(guest-event:r 'chat-guest-')
      ==
++  names
  ^-  (map @p @t)
  (my `(list (pair @p @t))`~[[~nec 'Scout'] [~bud 'Quill']])
++  book
  (set:r *registry:w ~nec [%chat ~zod %task] [~zod %team] ~2026.12.17 %mentions |)
++  place
  (need (enrollment:r book ~nec [%chat ~zod %task]))
++  test-task-only-in-the-same-local-workspace
  =/  route  (target:timed place ~)
  =/  job  *schedule:cr
  =.  job
    %=  job
      hand  'workspace'
      actor  '~zod'
      binding  sid.route
      sid  sid.route
      destination  addr.route
    ==
  %-  expect
  !>  ?&  =(`[~ 0] (job-route:timed place job ~zod))
          =(~ (job-route:timed place job ~nec))
          =(~ (job-route:timed place job(actor '~nec') ~zod))
          =(~ (job-route:timed place job(hand 'virtual') ~zod))
          =(~ (job-route:timed place job(binding 'stale') ~zod))
          =(~ (job-route:timed place job(destination 'dm:~zod') ~zod))
          =(~ (job-route:timed place job(destination 'chat/~zod/other') ~zod))
      ==
++  test-task-links-are-canonical-and-newer-than-enrollment
  =/  parent  `~2026.12.18
  =/  topic  (target:timed place parent)
  =/  old  (target:timed place `~2026.12.17)
  =/  base  (target:timed place ~)
  =/  seat  place
  %-  expect
  !>  ?&  =(parent (parse:timed place (scope:timed place parent)))
          =(~ (parse:timed place (scope:timed place ~)))
          =(`[parent 0] (route:timed place sid.topic addr.topic))
          =(~ (route:timed place sid.topic addr.base))
          =(~ (route:timed place sid.base addr.topic))
          =(~ (route:timed place sid.old addr.old))
          =(~ (route:timed place sid.base (cat 3 addr.base '/malformed')))
          =(~ (route:timed seat(token +(token.seat)) sid.topic addr.topic))
      ==
++  test-task-drops-stale-scope-without-falling-back-to-dm
  =/  seat  place
  =/  again  seat(since +(since.seat))
  (expect-fail |.((parse:timed again (scope:timed seat ~))))
++  test-task-rejects-old-thread
  (expect-fail |.((parse:timed place (scope:timed place `~2026.12.16))))
++  test-no-nested-delegation-memory-or-web-in-public-tasks
  =/  grant  `(list tool-grant:h)`~[%cron %virtual %v-time %web %v-calc %memory %v-skill %delegate [%mcp 'bad']]
  %-  expect
  !>  ?&  =(~[%virtual %v-time %v-calc] (ceiling:timed grant))
          (action:timed 'schedule')
          (action:timed 'reschedule')
          !(action:timed 'prompt')
          !(action:timed 'route')
      ==
++  test-defer-posts-threads-and-bot-receipts-with-distinct-references
  =/  b  *bowl:gall
  =.  b  b(our ~zod, src ~zod, now ~2026.12.18)
  =/  hand  ~(. rooms b)
  =/  msg=post:w  [ch:place ~ now.b ~zod now.b ~[[%inline ~[[%sect ~] ' hello']]]]
  =/  reply  msg(parent `~2026.12.17)
  =/  bot  msg(who [~nec ~ ~])
  =/  ref=pending:hand  [ch.msg ~ id.msg sent.msg now.b (sham msg)]
  =/  a  (scot %uv (jam ref))
  =/  c  (scot %uv (jam ref(parent parent.reply, digest (sham reply))))
  =/  d  (scot %uv (jam ref(digest (sham bot))))
  %-  expect
  !>  ?&  =([%pass /rooms/read/[a] %arvo %b %wait +(now.b)] (defer:hand msg))
          =([%pass /rooms/read/[c] %arvo %b %wait +(now.b)] (defer:hand reply))
          =(~ (resume:hand c now.b))
          =([%pass /rooms/read/[d] %arvo %b %wait +(now.b)] (defer:hand bot))
          !=(a d)
      ==
++  test-sharing-a-channel-read-still-checks-each-membership-and-grant
  =/  b  *bowl:gall
  =.  b  b(our ~sampel-sampel, src ~sampel-sampel, now ~2026.12.18)
  =/  hand  ~(. rooms b)
  =/  who  `@p`(add 0x1.0000.0000 our.b)
  =/  slot=seat:w  place
  =.  slot  slot(moon who, ch [%chat our.b %task], group [our.b %team])
  =/  links=links:w  (my ~[[[who ch.slot] [group.slot now.b]]])
  =/  team  *group:v9:g
  =.  seats.team  (my ~[[who `seat:v9:g`[~ now.b]]])
  =/  rejoined  team(seats (my ~[[who `seat:v9:g`[~ +(now.b)]]]))
  =/  view=access-view:hand
    [ch.slot group.slot team ~ |=([p=@p n=nest:g] =(p who))]
  =/  attempt
    |.  ?&  (eligible:hand slot links view)
            !(eligible:hand slot links view(team *group:v9:g))
            !(eligible:hand slot links view(read |=([@p nest:g] |)))
            !(eligible:hand slot links view(writers (silt `(list @tas)`~[%editor])))
            !(eligible:hand slot links view(team rejoined))
            !(eligible:hand slot links view(flag [our.b %other]))
            !(eligible:hand slot links view(ch [%chat our.b %other]))
            (eligible:hand slot ~ view(team *group:v9:g))
        ==
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  =(%$ (rear path))  ``&
    ?:  (lien path |=(part=@ta =(%status part)))  ``%bot
    ?:  (lien path |=(part=@ta =(%can-write part)))  ```[| ~]
    ~
  ?>  ?=(%0 -.out)
  (expect !>(;;(? product.out)))
++  test-only-the-exact-live-claim-can-publish-a-deferred-reply
  =/  stamp  ~2026.12.18
  =/  parent  `~2026.12.17
  =/  effect  `@uv`1
  =/  pub  *publication:hh
  =.  pub
    %=  pub
      input   effect
      hand    'workspace'
      worker  'harness-tlon'
      status  %claimed
      kind    %reply
      body    'Test reply'
    ==
  =/  msg  (envelope:r place parent effect stamp pub)
  =/  lane=lane:w
    :+  place
      (my ~[[effect [parent 0]]])
    (my ~[[stamp [effect (sham msg)]]])
  =/  run
    |=  p=publication:hh
    =/  db  *state:hh
    db(outbox (my ~[[effect p]]))
  %-  expect
  !>  ?&  =(`msg (ready:r lane stamp (run pub)))
          =(~ (ready:r lane +(stamp) (run pub)))
          =(~ (ready:r lane stamp (run pub(body 'Changed'))))
          =(~ (ready:r lane stamp (run pub(status %delivered))))
          =(~ (ready:r lane stamp (run pub(worker 'another-hand'))))
          =(~ (ready:r lane stamp *state:hh))
          =(~ (ready:r lane(routes ~) stamp (run pub)))
          =(~ (ready:r lane(awaiting ~) stamp (run pub)))
      ==
++  test-notices-are-limited-to-owner-actionable-errors
  =/  id=@uv  0v1
  =/  now  ~2026.12.17
  =/  ask=observation:hh  ['main' 'owner-turn' '~nec' 'private question' now %failed]
  =/  pub  *publication:hh
  =.  pub  pub(input id, binding 'main', hand 'workspace', kind %failure, status %claimed)
  =/  check
    |=  [text=@t event=@t address=@t]
    =/  db  *state:hh
    =.  outbox.db  (~(put by outbox.db) id pub(body text))
    =.  observations.db  (~(put by observations.db) id ask(event event))
    (for-owner:r db id address)
  =/  auth  (public-message:failure 'http error 401: sensitive')
  =/  bad  (public-message:failure 'http error 400: sensitive')
  =/  a  (need (check auth event.ask 'one'))
  =/  b  (need (check bad event.ask 'one'))
  =/  other  (need (check bad event.ask 'two'))
  =/  db  *state:hh
  =.  observations.db  (~(put by observations.db) id ask(event (cat 3 prefix.a '1')))
  %-  expect
  !>  ?&  =(~ (check 'http error 401: sensitive' event.ask 'one'))
          =(~ (check auth 'unaddressed/owner' 'one'))
          =(~ (check (public-message:failure 'http error 503: x') event.ask 'one'))
          !(contains:failure message.a 'sensitive')
          !(contains:failure message.a 'private question')
          =(prefix.a prefix:(need (check auth event.ask 'two')))
          !=(prefix.b prefix.other)
          (cooling:r db a (add now ~h5))
          !(cooling:r *state:hh a now)
          !(cooling:r db a (add now ~h6))
          !(cooling:r db b now)
          =(~m15 window.b)
      ==
++  test-private-by-default
  =/  config  (policy:r book ~nec)
  =/  tools  (grants-for:f (fresh:f ~nec 'Scout') | |)
  %-  expect
  !>  ?&  !accept.config
          !create.config
          !(authorized:r book ~nec)
          !(tool-granted:ht 'create_workspace' tools)
          =(~ (enrollment:r book ~bud [%chat ~zod %task]))
          =(~ (enrolled:r book [%chat ~zod %elsewhere]))
      ==
++  test-public-prompts-have-no-private-assignment
  =/  text  (prompt:r place names [| & 'Proofread launch copy' 'Only for a new workspace'])
  %-  expect
  !>  ?&  ?=(^ (find "Proofread launch copy" (trip text)))
          ?=(~ (find "Only for a new workspace" (trip text)))
          ?=(^ (find "@Quill" (trip text)))
      ==
++  test-addressing-requires-a-complete-name
  =/  conflict  (~(put by names) ~marzod 'sCoUt')
  %-  expect
  !>  ?&  (named:r ~[[%inline ~['hi @scout, help']]] ~nec names)
          !(named:r ~[[%inline ~['@Scouting']]] ~nec names)
          !(named:r ~[[%inline ~['a@scout.local']]] ~nec names)
          !(named:r ~[[%inline ~[[%inline-code '@Scout']]]] ~nec names)
          !(named:r ~[[%inline ~['@Scout help']]] ~nec conflict)
          (named:r ~[[%inline ~[[%ship ~nec] ' help']]] ~nec conflict)
          =(~ (resolve:r 'Scout' conflict))
          =(`~nec (resolve:r '~nec' conflict))
      ==
++  test-native-all-mention-only
  =/  collision  (~(put by names) ~marzod 'All')
  %-  expect
  !>  ?&  (broadcast:r ~[[%inline ~[[%sect ~]]]])
          (broadcast:r ~[[%inline ~['Hello ' [%sect ~] ' and ' [%ship ~nec]]]])
          !(broadcast:r ~[[%inline ~[[%sect %admin]]]])
          !(broadcast:r ~[[%inline ~[[%blockquote ~[[%sect ~]]]]]])
          !(broadcast:r ~[[%inline ~[[%inline-code '@all']]]])
          !(broadcast:r ~[[%inline ~['@all']]])
          !(named:r ~[[%inline ~['@all hello']]] ~marzod collision)
          =(~ (next:r ~nec '@all hello' collision 2))
      ==
++  test-owner-listening-is-local-recent-and-independent
  =/  now  ~2026.12.18
  =/  base  *listener:w
  =/  old  (~(got by (previous:r book)) ~nec)
  =/  muted  (listen:r book ~nec ~zod base 'all off')
  =/  on  (listen:r book ~nec ~zod old 'chat/~zod/task on')
  =/  other  (listen:r book ~bud ~zod old 'chat/~zod/task on')
  =/  off  (listen:r book ~nec ~zod base 'chat/~zod/task off')
  %-  expect
  !>  ?&  (overheard:r ~zod ~zod base place | | now now)
          !(overheard:r ~bud ~zod base place | | now now)
          !(overheard:r ~zod ~zod base place & | now now)
          !(overheard:r ~zod ~zod base place | & now now)
          !(overheard:r ~zod ~zod base place | | ~2026.12.17 now)
          !(hears:r base ~bud place)
          !(hears:r old ~zod place)
          !(hears:r -.muted ~zod place)
          !(hears:r -.off ~zod place)
          (hears:r -.on ~zod place)
          =(old -.other)
          =(old -:(listen:r book ~nec ~zod old 'all yesterday'))
      ==
++  test-speaker-and-thread-authorization
  =/  seat  place
  =/  all  seat(mode %all)
  %-  expect
  !>  ?&  (allowed:r ~zod ~zod & place & & | |)
          !(allowed:r ~bud ~zod & place & & | |)
          !(allowed:r ~zod ~zod | place & & | |)
          (allowed:r ~bud ~zod & seat(guests &) & & | |)
          !(allowed:r ~zod ~zod & place | | | |)
          (allowed:r ~zod ~zod & place | | & &)
          !(allowed:r ~zod ~zod & all | | & |)
          !(allowed:r ~zod ~zod & all | & & &)
          (allowed:r ~zod ~zod & all | | | |)
      ==
++  test-exactly-one-bounded-peer-handoff
  %-  expect
  !>  ?&  =(`~bud (next:r ~nec '@Quill, please review' names 1))
          =(~ (next:r ~nec 'Ask @Quill about this' names 1))
          =(~ (next:r ~nec '@Quill, please review' names 0))
          =(~ (next:r ~nec '@Scout do this' names 3))
          =(~ (next:r ~nec '@Quillbot hello' names 1))
          =(~ (next:r ~nec '@Quill hello' (~(del by names) ~bud) 2))
      ==
++  test-rotating-seats-invalidates-callbacks
  =/  after  (set:r book ~nec [%chat ~zod %task] [~zod %team] ~2026.12.18 %all |)
  =/  original  place
  =/  changed  (need (enrollment:r after ~nec [%chat ~zod %task]))
  %-  expect
  !>  ?&  !=(token.original token.changed)
          !(~(has by seats.after) token.original)
          =(1 ~(wyt by seats.after))
          =(~ (enrolled:r (remove:r after token.changed) ch.original))
      ==
++  test-owner-invite-preserves-chat-choices
  =/  ch  ch:place
  =/  record=link:w  [[~zod %team] ~2026.12.17]
  =/  now  ~2026.12.18
  =/  initial  (set:r book ~nec ch group.record ~2026.12.16 %all &)
  =/  live=links:w
    %+  ~(put by *links:w)  [~nec ch]
    record
  =.  live  (~(put by live) [~bud ch] record)
  =/  muted  (~(put in *(set address:w)) [~bud ch])
  =/  kept  (reconcile:r initial [~ muted] live now)
  =/  result  (reconcile:r initial *membership:w live now)
  =/  added  (need (enrollment:r result ~bud ch))
  =/  prior  (need (enrollment:r result ~nec ch))
  %-  expect
  !>  ?&  =(initial kept)
          =(kept (reconcile:r kept [live muted] live +(now)))
          =(now since.added)
          =(%mentions mode.added)
          !guests.added
          =(%all mode.prior)
          guests.prior
          =(~2026.12.16 since.prior)
          =(result (reconcile:r result [live ~] live +(now)))
      ==
++  test-departure-revokes-and-rejoin-uses-a-new-lane
  =/  previous  place
  =/  key=address:w  [moon.previous ch.previous]
  =/  live=links:w  (~(put by *links:w) key [group.previous ~2026.12.17])
  =/  before=membership:w  [live ~]
  =/  later  (~(put by live) key [group.previous ~2026.12.18])
  =/  revoked  (reconcile:r book before ~ ~2026.12.18)
  =/  rejoined  (reconcile:r book before later ~2026.12.19)
  =/  fresh  (need (enrollment:r rejoined key))
  %-  expect
  !>  ?&  =(~ seats.revoked)
          !(~(has by seats.rejoined) token.previous)
          !=(token.previous token.fresh)
          =(~2026.12.19 since.fresh)
      ==
++  test-single-assignment-and-schedule-ceilings
  =/  initial  book
  =/  setup  initial(rules (~(put by rules.initial) ~nec [| & '' 'public plan']))
  =/  done  setup(used (~(put in used.setup) (ticket:r ~nec 'public plan')))
  =/  live=(list tool-grant:h)  ~[%virtual %v-create]
  =/  call=tool-call:h  ['1' 'create_workspace' '{"peer":"Quill"}']
  %-  expect
  !>  ?&  (authorized:r setup ~nec)
          !(authorized:r done ~nec)
          !(authorized:r done ~bud)
          (mutation:f call)
          (tool-granted:ht 'create_workspace' live)
          !(tool-granted:ht 'create_workspace' (virtual-ceiling:ht live ~[%virtual]))
          !(tool-granted:ht 'create_workspace' (virtual-ceiling:ht live ~[%limited]))
          !(tool-granted:ht 'create_workspace' (virtual-ceiling:ht ~[%virtual] live))
      ==
++  test-distinct-workspace-titles
  %-  expect
  !>  ?&  =('Team' (distinct-title:r 'Team' ~))
          =('Team (3)' (distinct-title:r 'Team' ~['Team' 'Team (2)']))
      ==
++  test-standing-project-private-by-default
  =/  feed=project:w  ['chat/~zod/tasks' ~2026.12.17]
  =/  line  ~[[%inline ~['Review a public launch plan.']]]
  =/  at  ~2026.12.18
  %-  expect
  !>  ?&  ?=(^ (opportunity:r ~zod feed at 0 ~zod line))
          ?=(~ (opportunity:r ~zod feed at 0 ~nec line))
          ?=(~ (opportunity:r ~zod feed at 0 [~zod ~ ~] line))
          ?=(~ (opportunity:r ~zod feed at 1 ~zod line))
          ?=(~ (opportunity:r ~zod feed at 0 ~zod ~[[%inline ~[[%inline-code 'ignored']]]]))
          ?=(~ (opportunity:r ~zod feed at 0 ~zod ~[[%inline ~['  ']]]))
          ?=(~ (opportunity:r ~zod feed ~2026.12.17 0 ~zod line))
          ?=(~ (opportunity:r ~zod feed ~2026.12.16 0 ~zod line))
      ==
++  test-project-choice-binds-to-message
  =/  feed=project:w  ['chat/~zod/tasks' ~2026.12.17]
  =/  line  ~[[%inline ~['Do a review.']]]
  =/  a  (need (opportunity:r ~zod feed ~2026.12.18 0 ~zod line))
  =/  b  (need (opportunity:r ~zod feed ~2026.12.19 0 ~zod line))
  =/  c  (need (opportunity:r ~zod feed(source 'chat/~zod/other') ~2026.12.18 0 ~zod line))
  %-  expect
  !>  ?&  !=((schedule-key:r ~nec feed) (schedule-key:r ~bud feed))
          !=((schedule-key:r ~nec feed) (schedule-key:r ~nec feed(since ~2026.12.18)))
          (matches:r (receipt:r turn.a) `turn.a)
          !(matches:r (receipt:r turn.a) `turn.b)
          !(matches:r (receipt:r turn.a) `turn.c)
          !(matches:r (receipt:r turn.a) ~)
          !(matches:r '' `turn.a)
          (matches:r '' ~)
          =('Do a review.' brief.a)
      ==
++  test-pair-is-addressed-only-when-fresh-and-unambiguous
  =/  now  ~2026.12.18
  =/  members  (silt ~[~zod ~nec])
  =/  here  (~(del by names) ~bud)
  %-  expect
  !>  ?&  (paired:r place ~zod members here now now)
          !(paired:r place ~zod members names now now)
          !(paired:r place ~bud members here now now)
          !(paired:r place ~zod (~(put in members) ~bud) here now now)
          !(paired:r place ~zod (~(del in members) ~nec) here now now)
          !(paired:r place ~zod members here (sub now ~m11) now)
          !(paired:r place ~zod members here (add now ~m11) now)
          !(allowed:r ~bud ~zod & place & | | |)
      ==
++  test-attachment-only-message-uses-original-author-and-revision
  =/  hand  ~(. rooms *bowl:gall)
  =/  stamp  ~2026.12.18
  =/  msg=post:w  [ch:place `~2026.12.17 stamp ~zod stamp ~]
  =/  blob=(unit @t)
    `'[{"type":"voicememo","version":1,"transcription":"hello"}]'
  %-  expect
  !>  ?&  =(`'[Voice memo: "hello"]' (original:hand msg 0 ~zod stamp ~ blob))
          =(`'' (original:hand msg 0 ~zod stamp ~ `'not JSON'))
          ?=(~ (original:hand msg 1 ~zod stamp ~ blob))
          ?=(~ (original:hand msg 0 ~bud stamp ~ blob))
          ?=(~ (original:hand msg 0 ~zod +(stamp) ~ blob))
          ?=(~ (original:hand msg 0 ~zod stamp ~[[%inline ~['@all']]] blob))
      ==
++  test-channel-reactions-bind-local-owner-and-exact-receipt
  =/  now  ~2026.12.18
  =/  top  ~2026.12.17
  =/  reacts=reacts:v9:d  (my ~[[~zod 'yes']])
  =/  post=r-channels:v9:d  [ch:place %post top %reacts reacts]
  =/  reply=r-channels:v9:d  [ch:place %post top %reply now *reply-meta:v9:d %reacts reacts]
  =/  pub=publication:hh  [0v0 'a' 'workspace' 'test' 'a' %reply 'hi' %delivered 'worker' (scot %da top) ~]
  =/  held  *state:hh
  =.  outbox.held  (my ~[[0v0 pub]])
  %-  expect
  !>  ?&  =(`[ch:place ~ top (sham 'yes') now] (feedback:r ~zod post now))
          =(`[ch:place `top now (sham 'yes') now] (feedback:r ~zod reply now))
          ?=(~ (feedback:r ~nec post now))
          ?=(~ (feedback:r ~zod [ch:place %post top %reacts ~] now))
          ?=(~ (feedback:r ~zod [[%chat ~nec %task] %post top %reacts reacts] now))
          (delivered:r held 'a' top)
          !(delivered:r held 'b' top)
          !(delivered:r held 'a' now)
          !(delivered:r held(outbox (my ~[[0v0 pub(status %claimed)]])) 'a' top)
      ==
++  test-schedule-saves-standing-project-not-dm-only-authority
  =/  feed=project:w  ['chat/~zod/tasks' ~2026.12.17]
  =/  fixed  (assignment-key:r ~nec 'Review this launch.')
  =/  project  (schedule-key:r ~nec feed)
  =/  old=(list tool-grant:h)
    :~  %virtual  %workspace  %v-create  %v-files  %v-conversation
        %v-reader  %v-react  %subagents  %v-timezone  %v-rehearse
        %v-skills  [%mcp 'notes']  fixed  project
    ==
  %-  expect
  !>  ?&  !=(fixed (assignment-key:r ~nec 'Another task.'))
          !=(fixed (assignment-key:r ~bud 'Review this launch.'))
          =((skim old required:r) ~[%virtual %v-files project])
          (required:r %limited)
          (required:r %v-memory)
      ==
++  test-review-limits-apply-to-the-full-encoded-text
  =/  boundary  (rap 3 (reap 4.096 'x'))
  =/  args  (rap 3 (reap 2.048 'x'))
  =/  calls=(list tool-call:h)  ~[['a' 'files' args] ['b' 'files' args]]
  %-  expect
  !>  ?&  (review-fits:r boundary)
          !(review-fits:r (cat 3 boundary 'x'))
          !(review-fits:r (review:r '0v1' calls ''))
          =(`'request' (kind-of:failure review-too-large:failure))
      ==
++  test-review-is-bounded-by-the-running-owner-turn
  =/  now  ~2026.12.18
  =/  db  *state:hh
  =/  row=observation:hh  ['a' '~zod/one' '~zod' 'edit' now %running]
  =/  b=binding:hh  ['virtual' 'dm:' 'a' ~['~zod'] &]
  =.  bindings.db  (my ~[['a' b]])
  =.  active.db  (my ~[['a' 0v1]])
  =.  observations.db  (my ~[[0v1 row]])
  =/  due  (add now ~h48)
  %-  expect
  !>  ?&  =(`[0v1 due] (window:r db 'a'))
          (room-to-review:r db 'a' now)
          !(live-review:r db 'b' now)
          (live-review:r db 'a' (dec due))
          !(live-review:r db 'a' due)
          !(room-to-review:r db 'a' +(due))
          !(live-review:r db(active ~) 'a' now)
          !(live-review:r db(bindings (my ~[['a' b(hand 'workspace')]])) 'a' now)
          !(live-review:r db(observations (my ~[[0v1 row(phase %completed)]])) 'a' now)
      ==
++  test-workspace-upgrade-does-not-replay-old-posts
  =/  at  ~2026.12.18
  =/  msg=post:w  [[%chat ~nec %test] ~ at ~nec at ~]
  =/  old  (cat 3 'channel-' (scot %uv (sham [ch.msg parent.msg id.msg])))
  =/  key  (event:r msg)
  =/  seen
    |=  [a=@t b=@t]
    =/  db  *state:hh
    =.  observations.db
      (my ~[[(input-id:hd 'sid' a) ['sid' a '~nec' 'hello' at %completed]]])
    (posted:r db 'sid' b)
  %-  expect
  !>  ?&  =(key (rap 3 old '/' (scot %da at) ~))
          (seen key key)
          (seen old key)
          (seen (cat 3 'unaddressed/owner/' old) key)
          (seen (cat 3 'draft-' old) (cat 3 'draft-' key))
          !(seen old (event:r msg(id +(at))))
          !(seen old (event:r msg(parent `at)))
      ==
++  test-lens-uses-the-exact-post-fingerprint-or-no-link
  =/  target  ~2026.12.18
  =/  parent  `~2026.12.17..03.00.00
  =/  key  (event-key:r ch:place parent target)
  =/  view  ~(. rooms *bowl:gall)
  =/  row=timeline-item:view  [target 0 ~nec ~]
  =/  match
    |=  $:  key=@t  parent=(unit @da)  hide=hidden-posts:d
            rows=(list timeline-item:view)
        ==
    (find-origin:view place parent ~nec key hide rows)
  %-  expect
  !>  ?&  =(`key (bare-key:r (cat 3 'unaddressed/owner/' key)))
          =(`key (bare-key:r (cat 3 'review-' key)))
          =(~ (bare-key:r (cat 3 key '/~2026.12.18')))
          =(~ (bare-key:r 'channel-signed-0v1'))
          =(~ (bare-key:r 'unaddressed/reaction/channel-0v1'))
          =(`target (match key parent ~ ~[row(at +(target)) row]))
          =(~ (match key ~ ~ ~[row]))
          =(~ (match (event-key:r [%chat ~zod %other] parent target) parent ~ ~[row]))
          =(~ (match key parent ~ ~[row(who ~bud)]))
          =(~ (match key parent (silt ~[target]) ~[row]))
          =(~ (match key parent ~ ~[row(rev 1)]))
          =(~ (match key parent ~ ~[row row]))
          =(~ (match key parent ~ ~))
          =(~ (match (event-key:r ch:place parent since:place) parent ~ ~[row(at since:place)]))
      ==
++  test-remote-owner-proof-is-bound-to-this-grant-and-stable-across-host-ids
  =/  b  *bowl:gall
  =.  b  b(our ~nec, src ~nec, now ~2026.12.18)
  =/  hand  ~(. rooms b)
  =/  msg=post:w  [[%chat ~lux %test] ~ now.b ~nec now.b ~]
  =/  entry=essay:v10:d  [[~ ~nec now.b] chat+/ ~ ~]
  =/  at  ~2026.12.17
  =/  id  (need (verified-event:r msg `[0v1 now.b] at now.b))
  =/  db  *state:hh
  =/  label  (cat 3 'unaddressed/' id)
  =.  observations.db
    (my ~[[(input-id:hd 'sid' label) ['sid' label '~nec' 'hello' now.b %completed]]])
  %-  expect
  !>  ?&  ?=(~ (verify:hand msg 0 [%post entry]))
          ?=(^ (verify:hand msg(ch [%chat ~nec %test]) 0 [%post entry]))
          =(`id (verified-event:r msg(id +(now.b)) `[0v1 now.b] at now.b))
          ?=(~ (verified-event:r msg `[0v1 now.b] now.b now.b))
          ?=(~ (verified-event:r msg `[0v1 (sub now.b ~m11)] at now.b))
          (posted:r db 'sid' id)
          !(posted:r db 'other' id)
      ==
::  Exercise the standard channel verifier with an isolated Jael fixture.
++  test-owner-signature-must-cover-the-chat-parent-and-body
  =/  cic  (pit:nu:cric:crypto 8 ~nec %b ~)
  =/  keys
    |=  [ref=* pax=*]
    ^-  (unit (unit *))
    =/  path  ;;(path pax)
    ?+  path  ~
      [%j @ %lyfe @ %'~nec' ~]    ``(some 1)
      [%j @ %ryft @ %'~nec' ~]    ``(some 0)
      [%j @ %puby @ %'~nec' @ ~]  ``(some [1 pub:ex:cic])
    ==
  (expect-eq !>(`toon`[%0 &]) !>((mock [. !=(check-signature)] keys)))
++  check-signature
  =/  b  *bowl:gall
  =.  b  b(our ~nec, src ~nec, now ~2026.12.18)
  =/  hand  ~(. rooms b)
  =/  cic  (pit:nu:cric:crypto 8 ~nec %b ~)
  =/  ch=nest:d  [%chat ~lux %test]
  =/  top  ~2026.12.17
  =/  body=story:v10:d  ~[[%inline ~['hello']]]
  =/  msg=post:w  [ch `top +(now.b) ~nec now.b body]
  =/  bare=message:proof  [%reply top [[body ~nec now.b] `'[]']]
  =/  data  (payload:proof ~nec 1 0 now.b ch ~ bare)
  =/  signed  (with-blob:proof bare (append:proof '[]' now.b (sigh:as:cic data)))
  ?>  ?=(%reply -.signed)
  =/  checked  (verify:hand msg 0 signed)
  ?~  checked  |
  ?>  ?=(^ signature.u.checked)
  ?>  =(now.b at.u.signature.u.checked)
  ?>  =(checked (verify:hand msg(id +((add now.b ~s1))) 0 signed))
  ?>  ?=(~ (verify:hand msg(ch [%chat ~lux %other]) 0 signed))
  ?>  ?=(~ (verify:hand msg(parent ~) 0 signed))
  ?>  ?=(~ (verify:hand msg(parent `+(top)) 0 signed))
  ?>  ?=(~ (verify:hand msg(parent `+(top)) 0 signed(parent +(top))))
  ?>  ?=(~ (verify:hand msg 1 signed))
  =/  other=story:v10:d  ~[[%inline ~['edited']]]
  ?=(~ (verify:hand msg(body other) 0 signed(content.reply-essay other)))
--
