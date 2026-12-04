/-  pv=harness-proactivity, work=harness-workspace, h=harness
/+  *test, pa=harness-proactivity, ht=harness-tools
::  One sample packet and one sample decision, shared with the reviewer's
::  evaluations: the desk must keep producing and accepting exactly these.
/*  sample-packet  %json  /tests/fixtures/proactivity/packet/json
/*  sample-decision  %json  /tests/fixtures/proactivity/decision/json
|%
++  t0  ~2026.3.11..19.30.00
++  found
  |=  [needle=@t body=@t]
  ^-  tang
  (expect !>((find-sub:ht needle body)))
::  Proactivity the owner turned on in Chicago, with one earlier decision, a
::  hold and a waiting post.
++  running
  ^-  state:pv
  =|  st=state:pv
  %=  st
    on  &
    owner  `~nec
    wording  'Review the packet.'
    preferences  'Weekdays only.'
    decisions  ~[[t0 %quiet 0v1 ~ 'Nothing new.' 0]]
    holds  ~[['task:cmp-1/0v2' 'The comparison result' 'Ready for Friday.' ~2026.3.13..15.00.00]]
    reviewed  `[0v3 t0]
    due  (add t0 ~h1)
    waiting
      :~  :*  ~nec  [%channel %chat ~lux %plans]
              [[~bus ~2026.3.11..18.00.00] ~2026.3.11..18.00.00]
              ~  ~2026.3.11..18.00.01  %mention
      ==  ==
  ==
::
++  test-proactivity-is-on-by-default
  =/  st  *state:pv
  (expect !>(on.st))
++  chicago  `(unit @t)``'America/Chicago'
::  Turned on again after being off, the first check is an hour later.
++  test-turning-proactivity-back-on-checks-an-hour-later
  =/  off  *state:pv
  =/  result  (command:pa off(on |) 'on' t0 ~)
  ;:  weld
      (expect !>(on.st.result))
      (expect-eq !>((add t0 ~h1)) !>(due.st.result))
  ==
::  Without the owner's time zone no review runs, and the report asks the
::  owner to say where they are, which the bot saves with its own tool.
++  test-the-report-shows-the-owners-time-zone-or-asks-for-it
  ;:  weld
      (found 'Time zone: America/Chicago' (report:pa *state:pv t0 chicago))
      (found 'not set, so no review runs. Tell me here where you are.' (report:pa *state:pv t0 ~))
  ==
++  test-turning-off-clears-decisions-holds-and-the-waiting-list
  =/  result  (command:pa running 'off' t0 chicago)
  ;:  weld
      (expect !>(!on.st.result))
      (expect-eq !>(~) !>(decisions.st.result))
      (expect-eq !>(~) !>(holds.st.result))
      (expect-eq !>(~) !>(reviewed.st.result))
      (expect-eq !>(~) !>(waiting.st.result))
      (expect-eq !>('Weekdays only.') !>(preferences.st.result))
      (found 'No decisions yet.' (report:pa st.result t0 chicago))
  ==
++  test-the-report-shows-the-owners-preferences-or-asks-for-them
  =/  bare  running
  ;:  weld
      (found 'Your preferences: Weekdays only.' (report:pa running t0 chicago))
      (found 'Your preferences: none. Tell me here' (report:pa bare(preferences '') t0 chicago))
  ==
++  test-missing-wording-is-reported
  =/  bare  running
  (found 'not installed, so no review runs' (report:pa bare(wording '') t0 chicago))
::  State made before the owner was known is the first owner's.
++  test-a-new-owner-starts-with-nothing-of-the-last-owners-reviews
  =/  next  (follow:pa running `~bus)
  =/  unowned  running
  =.  owner.unowned  ~
  ;:  weld
      (expect !>(on.next))
      (expect-eq !>(`(unit @p)``~bus) !>(owner.next))
      (expect-eq !>(~) !>(decisions.next))
      (expect-eq !>(~) !>(holds.next))
      (expect-eq !>(~) !>(waiting.next))
      (expect-eq !>('') !>(preferences.next))
      (expect-eq !>('Review the packet.') !>(wording.next))
      (expect-eq !>(running) !>((follow:pa running `~nec)))
      (expect-eq !>(running) !>((follow:pa unowned `~nec)))
  ==
++  test-the-report-shows-the-reach-of-the-review
  (found 'only in channels and group DMs this bot has joined' (report:pa running t0 chicago))
::
++  idle
  ^-  state:pv
  =/  st  running
  st(waiting ~)
++  noted-post
  |=  [at=@da parent=(unit @da)]
  ^-  waiting:pv
  :*  ~nec  [%channel %chat ~lux %plans]  [[~bus at] at]
      (bind parent |=(p=@da [[~nec p] p]))
      at  ?~(parent %mention %reply)
  ==
++  test-a-post-is-noted-only-while-proactivity-is-on-for-that-owner
  =/  post  (noted-post t0 ~)
  =/  off  running
  =.  on.off  |
  ;:  weld
      (expect-eq !>(post) !>(-:waiting:(noted:pa idle [%waiting post] t0)))
      (expect-eq !>(~) !>(waiting:(noted:pa off(waiting ~) [%waiting post] t0)))
      %+  expect-eq  !>(~)
      !>(waiting:(noted:pa idle [%waiting post(owner ~bus)] t0))
  ==
++  test-the-owner-answering-removes-what-waits-there
  =/  top  (noted-post ~2026.3.11..18.00.00 ~)
  =/  in-thread  (noted-post ~2026.3.11..18.10.00 `~2026.3.11..17.00.00)
  =/  st  idle
  =.  waiting.st  ~[in-thread top]
  =/  place  place.top
  =/  thread-answer  (noted:pa st [%answered ~nec place `[[~nec ~2026.3.11..17.00.00] ~2026.3.11..17.00.00]] t0)
  =/  top-answer  (noted:pa st [%answered ~nec place ~] t0)
  =/  answered-top-thread
    (noted:pa st [%answered ~nec place `key.top] t0)
  ;:  weld
      (expect-eq !>(~[top]) !>(waiting.thread-answer))
      (expect-eq !>(~[in-thread]) !>(waiting.top-answer))
      (expect-eq !>(~[in-thread]) !>(waiting.answered-top-thread))
  ==
++  test-the-waiting-list-keeps-fifty-posts-of-the-last-week
  =/  st  idle
  =.  st
    %+  roll  (gulf 1 60)
    |=  [n=@ud st=_st]
    (noted:pa st [%waiting (noted-post (add ~2026.3.11 (mul n ~m1)) ~)] t0)
  =/  old  (noted-post (sub t0 ~d8) ~)
  =/  later  (noted:pa st(waiting [old waiting.st]) [%waiting (noted-post t0 ~)] t0)
  ;:  weld
      (expect-eq !>(50) !>((lent waiting.st)))
      (expect-eq !>((add ~2026.3.11 ~m60)) !>(at:(head waiting.st)))
      (expect-eq !>(|) !>((lien waiting.later |=(w=waiting:pv =(w old)))))
  ==
::
::  The sample: Wednesday evening in Chicago, already Thursday in UTC. The
::  owner asked on Monday for a venue comparison, which finished tonight,
::  and a teammate asked them about the headcount in a shared channel.
++  sample-now  ~2026.3.12..01.30.00
++  sample-origin  `origin:pv`[0v1a.2b3c4 ~2026.3.9..15.00.00 'Can you compare the two venue quotes before Friday\'s review?']
++  sample-task
  ^-  task:work
  :*  ''  'Compare venue quotes'  ''  4  %done  ~
      'Harbor Hall is 18% cheaper; Lakeside includes catering.'  ~  ~2026.3.11..23.40.00
  ==
++  sample-waiting
  ^-  waiting:pv
  :*  ~nec  [%channel %chat ~lux %plans]
      [[~bus ~2026.3.11..22.00.00] ~2026.3.11..22.00.00]  ~
      ~2026.3.11..22.00.01  %mention
  ==
::  An earlier review held the owner's request, made weeks ago and long out
::  of the DM's window, to be reminded on Friday.
++  sample-held  'dm:~nec/~2026.02.20..09.00.00'
++  sample-state
  ^-  state:pv
  =|  st=state:pv
  %=  st
    on  &
    owner  `~nec
    wording  'Review the packet.'
    preferences  'Bring me anything with a deadline this week. Never raise newsletters. Weekdays only, after nine.'
    holds
      :~  :*  sample-held  'The owner asked to be reminded on Friday to book the caterer.'
              'Remind on Friday morning.'  ~2026.3.13..14.00.00
      ==  ==
  ==
++  sample-inputs
  ^-  inputs:pa
  :*  ~zod
      sample-now
      chicago
      :~  ['~nec/~2026.03.09..15.00.00' ~nec ~2026.3.9..15.00.00 'Can you compare the two venue quotes before Friday\'s review?']
          ['~zod/~2026.03.09..15.01.00' ~zod ~2026.3.9..15.01.00 'Yes, I will put the comparison together.']
      ==
      ~
      ~[['meeting-day' 'The weekly review is on Friday mornings.' ~2026.3.2..10.00.00]]
      ~[['venue-compare' sample-task sample-origin]]
      ~[[sample-waiting '~nec could you confirm the headcount for Friday?']]
  ==
++  sample
  ^-  built:pa
  (packet:pa sample-state sample-inputs)
::
++  test-the-sample-packet-is-what-the-desk-builds
  (expect-eq !>(sample-packet) !>(body:sample))
::  The owner's preferences are evidence: changing them makes the next check
::  review again.
++  test-changed-preferences-change-the-packets-hash
  =/  changed  sample-state
  =/  other  (packet:pa changed(preferences 'Any day.') sample-inputs)
  (expect !>(!=(hash:sample hash.other)))
++  test-the-sample-decision-is-accepted-against-the-sample-packet
  =/  reply  (decide:pa (en:json:html sample-decision) (citable:pa sample-state sample) sample-now)
  ?>  ?=(%& -.reply)
  ;:  weld
      (expect !>(?=(^ select.p.reply)))
      (expect-eq !>(2) !>((lent holds.p.reply)))
      (expect-eq !>(0) !>(dropped.p.reply))
  ==
::  The owner's Wednesday evening in Chicago, on daylight time since the
::  Sunday before, is Thursday in UTC.
++  test-the-clock-gives-the-owners-local-day
  =/  clock  (clock:pa sample-now `'America/Chicago')
  ?>  ?=(%o -.clock)
  ;:  weld
      (expect-eq !>(`json`s+'Wednesday') !>((~(got by p.clock) 'weekday')))
      (expect-eq !>(`json`s+'2026-03-11T20:30:00') !>((~(got by p.clock) 'local')))
  ==
++  test-the-hash-leaves-out-the-clock-and-earlier-reviews
  =/  later  sample-inputs
  =.  now.later  (add sample-now ~h3)
  =/  reviewed  sample-state
  =.  decisions.reviewed  ~[[sample-now %quiet 0v1 ~ 'Nothing new.' 0]]
  =/  changed  sample-inputs
  =.  facts.changed  ~
  ;:  weld
      (expect-eq !>(hash:sample) !>(hash:(packet:pa sample-state later)))
      (expect-eq !>(hash:sample) !>(hash:(packet:pa reviewed sample-inputs)))
      (expect !>(!=(hash:sample hash:(packet:pa sample-state changed))))
  ==
++  test-reviews-run-from-nine-until-nine-at-night-in-the-owners-time
  ::  Chicago is five hours behind UTC on this date, Tokyo nine ahead.
  ;:  weld
    (expect-eq !>(|) !>((awake:pa ~2026.3.11..13.59.59 'America/Chicago')))
    (expect-eq !>(&) !>((awake:pa ~2026.3.11..14.00.00 'America/Chicago')))
    (expect-eq !>(&) !>((awake:pa ~2026.3.12..01.59.59 'America/Chicago')))
    (expect-eq !>(|) !>((awake:pa ~2026.3.12..02.00.00 'America/Chicago')))
    (expect-eq !>(|) !>((awake:pa ~2026.3.11..19.30.00 'Asia/Tokyo')))
  ==
::  The review's grant admits reads and the reading actions of tools that
::  also write, and nothing else, whatever the call asks for.
++  test-a-review-may-call-only-reads
  =/  may
    |=  [name=@t args=@t]
    (call-granted:ht ['call' name args] review-tools:ht)
  ;:  weld
    (expect-eq !>(&) !>((may 'lcm_search' '{"query":"venue"}')))
    (expect-eq !>(&) !>((may 'web_search' '{"query":"venue"}')))
    (expect-eq !>(&) !>((may 'http_fetch' '{"url":"https://example.com/"}')))
    (expect-eq !>(&) !>((may 'memory' '{"operation":"read","name":"venue"}')))
    (expect-eq !>(|) !>((may 'memory' '{"operation":"save","name":"venue","text":"x"}')))
    (expect-eq !>(|) !>((may 'memory' '{"operation":"forget","name":"venue"}')))
    (expect-eq !>(&) !>((may 'workspace' '{"action":"tasks","args":{}}')))
    (expect-eq !>(|) !>((may 'workspace' '{"action":"task-create","args":{}}')))
    (expect-eq !>(|) !>((may 'workspace' '{"action":"manage","args":{"action":"tasks"}}')))
    (expect-eq !>(&) !>((may 'tlon' '{"action":"history","channel":"chat/~lux/plans"}')))
    (expect-eq !>(&) !>((may 'tlon' '{"action":"list_groups"}')))
    (expect-eq !>(|) !>((may 'tlon' '{"action":"send_dm","ship":"~bus","text":"x"}')))
    (expect-eq !>(|) !>((may 'tlon' '{"action":"react"}')))
    (expect-eq !>(|) !>((may 'tlon' 'not json')))
    (expect-eq !>(|) !>((may 'tlon_workspace_plan' '{}')))
    (expect-eq !>(|) !>((may 'tlon_react' '{}')))
    (expect-eq !>(|) !>((may 'call_mcp_tool' '{"server":"s","name":"n"}')))
    (expect-eq !>(|) !>((may 'cron_add' '{}')))
    (expect-eq !>(|) !>((may 'harness_admin' '{"method":"harness/defaults"}')))
    (expect-eq !>(|) !>((may 'run_subagent' '{}')))
  ==
::  A review reads other ships' posts beside private text, so it fetches only
::  an address it was given whole, never one it built or cut from a longer one.
++  test-a-review-fetches-only-an-address-it-was-given
  =/  given=(list item:h)
    :~  [%user '{"text":"See https://example.com/menu?day=2 and https://example.net/a/b."}']
        [%assistant 'I could try https://example.org/mine' ~]
        [%tool 'call-1' 'web_search' 'Venues\0ahttps://example.com/list\0aTwo halls.']
    ==
  =/  may
    |=  url=@t
    %+  review-fetch:ht
      ['call' 'http_fetch' (en:json:html (pairs:enjs:format ~[['url' s+url]]))]
    given
  ;:  weld
    (expect-eq !>(&) !>((may 'https://example.com/menu?day=2')))
    (expect-eq !>(&) !>((may 'https://example.com/list')))
    ::  The sentence's full stop is not part of the address.
    (expect-eq !>(&) !>((may 'https://example.net/a/b')))
    (expect-eq !>(|) !>((may 'https://example.com/menu?day=2&note=private')))
    (expect-eq !>(|) !>((may 'https://example.com/menu')))
    (expect-eq !>(|) !>((may 'https://example.net/a')))
    (expect-eq !>(|) !>((may 'https://example.org/mine')))
    (expect-eq !>(|) !>((may 'https://example.com/other')))
    (expect-eq !>(|) !>((may 'https://example.com/menu?day=2 and')))
    (expect-eq !>(|) !>((may '')))
    (expect-eq !>(|) !>((review-fetch:ht ['call' 'http_fetch' 'not json'] given)))
  ==
++  test-an-unchanged-packet-is-skipped-for-six-hours-unless-a-hold-is-due
  =/  st  sample-state
  =.  reviewed.st  `[hash:sample sample-now]
  =/  held  st
  =.  holds.held  ~[['fact:meeting-day' 'The review day' 'Friday.' (add sample-now ~h1)]]
  ;:  weld
      (expect !>((unchanged:pa st hash:sample (add sample-now ~h2))))
      (expect !>(!(unchanged:pa st hash:sample (add sample-now ~h6))))
      (expect !>(!(unchanged:pa st 0v1 (add sample-now ~h2))))
      (expect !>((unchanged:pa held hash:sample (add sample-now ~m30))))
      (expect !>(!(unchanged:pa held hash:sample (add sample-now ~h2))))
  ==
::  What the bot already said in the DM, by any path, is in the packet.
++  test-a-message-the-bot-sent-to-the-dm-is-in-the-packet
  (expect !>((find-sub:ht '"from":"bot","sent":"2026-03-09T15:01:00Z"' (en:json:html body:sample))))
++  test-a-section-over-its-cap-says-how-many-it-dropped
  =/  big  sample-inputs
  =.  facts.big
    %+  turn  (gulf 1 40)
    |=  n=@ud
    [(crip "fact-{(a-co:co n)}") (fil 3 400 'x') (add ~2026.3.1 (mul n ~m1))]
  =/  built  (packet:pa sample-state big)
  ?>  ?=(%o -.body.built)
  =/  facts  (~(got by p.body.built) 'facts')
  ?>  ?=(%o -.facts)
  =/  dropped  (~(got by p.facts) 'dropped')
  ;:  weld
      (expect !>(!=(`json`n+~.0 dropped)))
      (expect !>((~(has in ids.built) 'fact:fact-40')))
      (expect !>(!(~(has in ids.built) 'fact:fact-1')))
  ==
::  A finished task held on Wednesday for Friday is in Friday's packet,
::  however long ago it changed.
++  test-a-finished-task-held-for-a-later-day-is-in-the-packet
  =/  st  sample-state
  =/  id  (task-id:pa 'venue-compare' sample-origin)
  =.  reviewed.st  `[hash:sample ~2026.3.13]
  =/  quiet  (packet:pa st sample-inputs)
  =.  holds.st  ~[[id 'The venue comparison' 'Raise on Friday.' ~2026.3.13..14.00.00]]
  =/  held  (packet:pa st sample-inputs)
  ;:  weld
      (expect !>(!(~(has in ids.quiet) id)))
      (expect !>((~(has in ids.held) id)))
  ==
::  Deleted and created again under its ID, a held task is gone: the new
::  task has no origin, or another one, and does not stand in for it.
++  test-a-held-task-whose-id-was-used-again-is-gone
  =/  st  sample-state
  =/  id  (task-id:pa 'venue-compare' sample-origin)
  =.  holds.st  ~[[id 'The venue comparison' 'Raise on Friday.' ~2026.3.13..14.00.00]]
  =/  again  sample-inputs
  =.  tasks.again
    ~[['venue-compare' sample-task [0v9 ~2026.3.12 'Something else']]]
  =/  built  (packet:pa st again)
  ?>  ?=(%o -.body.built)
  ;:  weld
      (expect !>(!(~(has in ids.built) id)))
      (expect-eq !>(`json`a+~[s+id]) !>((~(got by p.body.built) 'gone')))
  ==
++  test-a-reply-of-another-shape-is-refused
  =/  ids  ids:sample
  =/  cite  (task-id:pa 'venue-compare' sample-origin)
  =/  try
    |=  body=@t
    =/  reply  (decide:pa body ids sample-now)
    ?=(%| -.reply)
  ;:  weld
      (expect !>((try 'Send it now.')))
      (expect !>((try '{"select":null,"holds":[]}')))
      (expect !>((try '{"select":null,"holds":[],"reason":"","extra":1}')))
      (expect !>((try '{"select":{"text":"Hi","cites":["dm:invented"],"timing":""},"holds":[],"reason":""}')))
      (expect !>((try '{"select":{"text":"","cites":["fact:meeting-day"],"timing":""},"holds":[],"reason":""}')))
      (expect !>((try '{"select":null,"holds":[{"item":"fact:meeting-day","what":"The review day","reason":"","check":"2026-03-01T00:00:00Z"}],"reason":""}')))
      (expect !>((try '{"select":null,"holds":[{"item":"fact:meeting-day","what":"The review day","reason":"","check":"2026-04-30T00:00:00Z"}],"reason":""}')))
      (expect !>(!(try '{"select":null,"holds":[],"reason":"Nothing to raise."}')))
  ==
++  test-the-soonest-ten-holds-are-kept
  =/  holds
    %+  turn  (gulf 1 12)
    |=  n=@ud
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['item' s+'fact:meeting-day']  ['what' s+'The review day']  ['reason' s+'']
        ['check' s+(crip "2026-03-{(a-co:co (add 12 n))}T00:00:00Z")]
    ==
  =/  body
    (rap 3 '{"select":null,"reason":"","holds":[' (rap 3 (join ',' holds)) ']}' ~)
  =/  reply  (decide:pa body ids:sample sample-now)
  ?>  ?=(%& -.reply)
  ;:  weld
      (expect-eq !>(10) !>((lent holds.p.reply)))
      (expect-eq !>(2) !>(dropped.p.reply))
      (expect-eq !>(~2026.3.13) !>(check:(head holds.p.reply)))
  ==
::  A held DM message that has left the packet is gone from it, yet its
::  hold can be kept and a selection may cite it.
++  test-a-held-dm-message-that-left-the-packet-can-be-kept-and-selected
  =/  ids  (citable:pa sample-state sample)
  =/  body
    %-  en:json:html
    %-  pairs:enjs:format
    :~  :-  'select'
        %-  pairs:enjs:format
        :~  ['text' s+'Reminder: book the caterer today.']
            ['cites' a+~[s+sample-held]]
            ['timing' s+'You asked for this on Friday morning.']
        ==
        :-  'holds'
        :~  %a
            %-  pairs:enjs:format
            :~  ['item' s+sample-held]  ['what' s+'The caterer reminder']
                ['reason' s+'Check it was booked.']  ['check' s+'2026-03-13T20:00:00Z']
        ==  ==
        ['reason' s+'The held reminder is due.']
    ==
  =/  reply  (decide:pa body ids sample-now)
  ;:  weld
      (expect !>(!(~(has in ids:sample) sample-held)))
      (found sample-held (en:json:html (need (~(get by (got-o body:sample)) 'gone'))))
      (expect !>(?=(%& -.reply)))
  ==
++  got-o
  |=  =json
  ^-  (map @t ^json)
  ?>  ?=(%o -.json)
  p.json
++  test-a-hold-must-say-what-its-item-is
  =/  reply
    %^  decide:pa
      '{"select":null,"holds":[{"item":"fact:meeting-day","reason":"","check":"2026-03-13T00:00:00Z"}],"reason":""}'
    ids:sample
  sample-now
  =/  blank
    %^  decide:pa
      '{"select":null,"holds":[{"item":"fact:meeting-day","what":"","reason":"","check":"2026-03-13T00:00:00Z"}],"reason":""}'
    ids:sample
  sample-now
  ;:  weld
      (expect !>(?=(%| -.reply)))
      (expect !>(?=(%| -.blank)))
  ==
::  A request the owner wrote as a reply in a thread of their DM is in
::  the packet under an ID that follows its parent's.
++  test-an-owner-request-in-a-dm-thread-is-in-the-packet
  =/  got  sample-inputs
  =.  dm.got
    %+  snoc  dm.got
    :*  '~zod/~2026.03.09..15.01.00/~nec/~2026.03.10..08.00.00'  ~nec
        ~2026.3.10..08.00.00  'Also add the parking costs, please.'
    ==
  =/  built  (packet:pa sample-state got)
  ;:  weld
      (expect !>((~(has in ids.built) 'dm:~zod/~2026.03.09..15.01.00/~nec/~2026.03.10..08.00.00')))
      (found 'Also add the parking costs' (en:json:html body.built))
  ==
--
