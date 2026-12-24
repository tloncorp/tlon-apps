::  tests for the %search agent
::
::    the agent's contract is that submitting work is cheap and doing it
::    is deferred: a %touch must produce a timer and nothing else, and the
::    index must only change once that timer fires.
::
/-  se=search
/+  sl=search, logs
/+  *test-agent
/=  agent  /app/search
|%
++  dap  %search
++  sid  ~sidwyn-nimnev-nocsyx-lassul
::
++  bt
  |=  id=@ud
  ^-  target:v1:se
  [%note [sid %notebook] id]
::
++  ent
  |=  [id=@ud title=@t text=@t]
  ^-  entry:v1:se
  [(bt id) title 'Notebook' text `sid ~2026.1.1 ~]
::
++  act
  |=  =action:v1:se
  ^-  cage
  search-action-1+!>(action)
::  +producers-up: the agents %search backfills from are all running
::
++  producers-up
  ^-  scry
  |=  pax=path
  ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
    :-  ~
    !>  ^-  resolver:v1:se
        |=  sc=scope:v1:se
        |=  t=target:v1:se
        ^-  (unit resolved:v1:se)
        ?.  ?=(%note -.t)  ~
        `[~ |.((ent id.t 'Freeze plan' 'verify the sunrise order'))]
  ?:  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
    :-  ~
    !>  ^-  backfill:v1:se
        :-  |.(~)
        |=  [c=cursor:v1:se limit=@ud]
        [~ ~]
  ?:(?=([%gu @ @ @ %$ ~] pax) `!>(&) ~)
::  +setup: init, then swallow the /init rebuild timer +on-init arms
::
++  setup
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our sid, src sid)))
  ;<  *  bind:m  (do-init dap agent)
  ;<  ~  bind:m  (set-scry-gate producers-up)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2026.1.1)))
  (pure:m ~)
::  +hits: query the agent's own scry surface
::
::  +mock-peek: +got-peek calls on-peek without the mare scry gate
::
++  mock-peek
  |=  request=path
  =/  m  (mare ,cage)
  ^-  form:m
  |=  s=state
  =/  res=toon
    %+  mock  [. !=((~(on-peek agent.s bowl.s) request))]
    |=  [ref=* pax=*]
    ^-  (unit (unit *))
    ?~  v=(scry.s ;;(path pax))  ~
    ``q.u.v
  ?.  ?=(%0 -.res)  |+~['search peek failed']
  =/  peek  !<((unit (unit cage)) [-:!>(*(unit (unit cage))) p.res])
  ?~  peek  |+~['missing agent response']
  ?~  u.peek  |+~['missing search page']
  &+[u.u.peek s]
::
++  hits
  |=  query=@t
  =/  m  (mare ,(list @ud))
  ^-  form:m
  ;<  =cage  bind:m  (mock-peek /x/v1/hits/0/50/[query])
  =+  !<(=result:v1:se q.cage)
  %-  pure:m
  %+  turn  hits.result
  |=  h=hit:v1:se
  ?>(?=([%note *] target.doc.h) id.target.doc.h)
::
++  docs-indexed
  =/  m  (mare ,@ud)
  ^-  form:m
  ;<  =cage  bind:m  (got-peek /x/v1/status)
  =+  !<(=status:v1:se q.cage)
  (pure:m docs.status)
::
::  on-init must not index anything inline — it defers the backfill to a
::  timer so the producing agents have come up by the time we ask them
::
++  test-init-defers-rebuild
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our sid, src sid)))
  ;<  caz=(list card)  bind:m  (do-init dap agent)
  ;<  b=bowl  bind:m  get-bowl
  (ex-cards caz ~[(ex-arvo /init [%b %wait now.b])])
::
++  ex-cards-with-logs
  =/  ex  ex-cards
  ex(drop-logs |)
::
++  test-crash-reports-original-trace
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  why=tang  ~['index-failed']
  ;<  caz=(list card)  bind:m  (do-fail %poke why)
  %+  ex-cards-with-logs  caz
  ~[(ex-card (~(on-fail logs b /logs) %poke why))]
::
::  the posting budget can split a single note. reload before the next
::  wake and let a live edit supersede both halves of the old result.
::
++  test-reload-partial-row
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  tid  (digest:sl (bt 7))
  =/  keys  (turn (gulf 1 300) |=(n=@ud (cat 3 'word' (scot %ud n))))
  =|  i=index:v1:se
  =.  docs.i   (~(put by docs.i) tid [(bt 7) '' '' '' `sid now.b ~])
  =.  trail.i  (~(put by trail.i) tid (silt keys))
  =.  terms.i
    =/  ps  (~(put by *postings:v1:se) tid 2)
    (malt (turn keys |=(k=key:v1:se [k ps])))
  =/  timer  (ex-arvo /backfill [%b %wait (add now.b ~s1)])
  =/  old  [%0 i ~ ~ ~ ~ 0 | | now.b]
  ;<  c=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m  (ex-cards c ~[timer])
  ;<  d=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~[timer])
  ;<  r=(list card)  bind:m  (do-load agent ~)
  ;<  ~  bind:m  (ex-cards r ~)
  ;<  ids=(list @ud)  bind:m  (hits 'word1 word300')
  ;<  ~  bind:m  (ex-equal !>(ids) !>(`(list @ud)`~[7]))
  ;<  e=(list card)  bind:m
    (do-poke (act [%touch ~[(ent 8 '' 'separate') (ent 7 '' 'aurora')]]))
  ;<  ~  bind:m  (ex-cards e ~[(ex-arvo /drain [%b %wait now.b])])
  ;<  l=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards l ~)
  ;<  gone=(list @ud)  bind:m  (hits 'word1 word300')
  ;<  ~  bind:m  (ex-equal !>(gone) !>(~))
  ;<  end=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards end ~)
  ;<  fresh=(list @ud)  bind:m  (hits 'aurora')
  (ex-equal !>(fresh) !>(`(list @ud)`~[7]))
::
::  the two %1 snapshots have different index layouts and timer fields
::
++  test-upgrade-packed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  tid  (digest:sl (bt 7))
  =|  i=packed:sl
  =/  keys=(list key:v1:se)  ~['sunrise']
  =.  docs.i   (~(put by docs.i) tid [(jam keys) (bt 7) `sid ~2026.1.1 ~])
  =.  terms.i  (~(put by terms.i) 'sunrise' (~(put by *postings:v1:se) tid 8))
  =/  old  [%1 i ~ ~ ~ ~ 0 | | ~2026.1.1 |]
  ;<  c=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m  (ex-cards c ~[(ex-arvo /backfill [%b %wait (add now.b ~s1)])])
  ;<  before=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(before) !>(`(list @ud)`~[7]))
  ;<  d=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~)
  ;<  after=(list @ud)  bind:m  (hits 'sunrise')
  (ex-equal !>(before) !>(after))
::
++  test-upgrade-slim
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =|  i=slim:sl
  =.  docs.i    (~(put by docs.i) 5 [(bt 7) `sid ~2026.1.1 ~])
  =.  by-tid.i  (~(put by by-tid.i) (digest:sl (bt 7)) 5)
  =.  terms.i   (~(put by terms.i) 'sunrise' (~(put by *(map did:sl rank:v1:se)) 5 8))
  =/  old  [%1 i(next 6, live 1) ~ ~ ~ ~ ~ ~['sunrise'] 0 & | ~2026.1.1]
  ;<  c=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m  (ex-cards c ~[(ex-arvo /backfill [%b %wait (add now.b ~s1)])])
  ;<  d=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~)
  ;<  hits1=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(hits1) !>(`(list @ud)`~[7]))
  ;<  finish=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards finish ~)
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 8 '' 'sunrise')]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  (ex-equal !>(n) !>(2))
::
++  test-init-with-suspended-producer-resumes
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  bk=[ship term]  [sid %notebook]
  =/  e1=entry:v1:se  [[%note bk 7] '' 'Book' 'resumednote' `sid ~2026.1.5 ~]
  =/  bf=backfill:v1:se
    :-  |.(~[[~2026.1.5 [%note bk ~]]])
    |=  [c=cursor:v1:se limit=@ud]
    ^-  batch:v1:se
    [~[e1] ~]
  =/  notes-up=scry
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
      `!>(bf)
    ?:  ?=([%gx @ @ @ %v1 %search-backfill %noun ~] pax)
      `!>(`backfill:v1:se`[|.(~) |=([cursor:v1:se @ud] [~ ~])])
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      `!>(`resolver:v1:se`|=(scope:v1:se |=(t=target:v1:se `[~ |.(e1)])))
    (producers-up pax)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gu @ %notes @ %$ ~] pax)  `!>(|)
    (notes-up pax)
  ;<  c1=(list card)  bind:m  (do-arvo /init [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c1 ~[(ex-arvo /resume [%b %wait (add now.b ~s30)])])
  ;<  st=cage  bind:m  (got-peek /x/v1/status)
  =+  !<(=status:v1:se q.st)
  ;<  ~  bind:m  (ex-equal !>(pending.status) !>(1))
  ::  bring %notes back up and fire /resume -> seeds and indexes e1
  ;<  ~  bind:m  (set-scry-gate notes-up)
  ;<  c2=(list card)  bind:m  (do-arvo /resume [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c2 ~[(ex-arvo /backfill [%b %wait (add now.b ~s1)])])
  ;<  c3=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c3 ~)
  ;<  ids=(list @ud)  bind:m  (hits 'resumednote')
  (ex-equal !>(ids) !>(`(list @ud)`~[7]))
::
++  test-compaction-sweeps-after-threshold
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  entries
    %+  turn  (gulf 1 270)
    |=  i=@ud
    (ent i '' (cat 3 'shared word' (scot %ud i)))
  ;<  *  bind:m  (do-poke (act [%touch entries]))
  ::  5 drain batches of 64 index all 270 docs
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  st0=cage  bind:m  (got-peek /x/v1/status)
  =+  !<(s0=status:v1:se q.st0)
  ;<  ~  bind:m  (ex-equal !>([docs.s0 keys.s0]) !>([270 271]))
  ::  erase 260 docs (dead = 260 >= 256 and 5*260 > 10 live)
  =/  erases=(list target:v1:se)  (turn (gulf 1 260) bt)
  ;<  *  bind:m  (do-poke (act [%erase erases]))
  ::  5 drain batches process all 260 erases; the 5th arms a sweep wake
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  c5=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  b=bowl  bind:m  get-bowl
  =/  wake  (ex-arvo /backfill [%b %wait (add now.b ~s1)])
  ;<  ~  bind:m  (ex-cards c5 ~[wake])
  ::  540 postings plus 271 term changes span four paced wakes
  ::
  ;<  c6=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c6 ~[wake])
  ;<  *  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  c9=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c9 ~)
  ;<  st1=cage  bind:m  (got-peek /x/v1/status)
  =+  !<(s1=status:v1:se q.st1)
  (ex-equal !>([docs.s1 keys.s1]) !>([10 11]))
::
::  %wipe arms compaction when surviving docs from another source remain
::
++  test-wipe-arms-compaction
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  chat-entry=entry:v1:se
    [[%chat [%ship sid] [sid ~2026.1.1] ~] '' 'DM' 'survivor' `sid ~2026.1.1 ~]
  =/  entries=(list entry:v1:se)
    :-  chat-entry
    %+  turn  (gulf 1 260)
    |=  i=@ud
    (ent i '' (cat 3 'wiped' (scot %ud i)))
  ;<  *  bind:m  (do-poke (act [%touch entries]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  b=bowl  bind:m  get-bowl
  ;<  cw=(list card)  bind:m  (do-poke (act [%wipe %notes]))
  ;<  ~  bind:m  (ex-cards cw ~[(ex-arvo /backfill [%b %wait (add now.b ~s1)])])
  ;<  *  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  cs=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards cs ~)
  ;<  st=cage  bind:m  (got-peek /x/v1/status)
  =+  !<(=status:v1:se q.st)
  (ex-equal !>([docs.status keys.status]) !>([1 1]))
::
++  test-unreadable-index-reports-and-rebuilds
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  ;<  caz=(list card)  bind:m  (do-load agent `!>(%unknown))
  %+  ex-cards-with-logs  caz
  ~[(ex-poke-wire /logs) (ex-arvo /init %b %wait now.b)]
::
++  test-failed-wake-reports-and-retries
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  why=tang  ~['index-failed']
  ;<  wake=(list card)  bind:m  (do-arvo /init [%behn %wake `why])
  %+  ex-cards-with-logs  wake
  ~[(ex-poke-wire /logs) (ex-arvo /init %b %wait (add now.b ~s5))]
::
::  the whole point of the agent: a submission costs one timer and leaves
::  the index untouched until that timer fires
::
++  test-touch-defers-indexing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    (do-poke (act [%touch ~[(ent 1 'Freeze plan' 'verify the sunrise order')]]))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-arvo /drain [%b %wait ~2026.1.1])])
  ::  nothing indexed yet
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(0))
  ;<  ids=(list @ud)  bind:m  (hits 'sunrise')
  (ex-equal !>(ids) !>(`(list @ud)`~))
::
::  ...and once it does fire, the document is searchable
::
++  test-drain-indexes-queued-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m
    (do-poke (act [%touch ~[(ent 1 'Freeze plan' 'verify the sunrise order')]]))
  ;<  caz=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ::  queue drained, so no follow-up timer
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(1))
  ;<  ids=(list @ud)  bind:m  (hits 'sunrise')
  (ex-equal !>(ids) !>(`(list @ud)`~[1]))
::
::  a second submission while a drain is already scheduled must not arm a
::  second timer — one drain event handles the whole queue
::
++  test-touch-arms-one-timer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'first message')]]))
  ;<  caz=(list card)  bind:m
    (do-poke (act [%touch ~[(ent 2 '' 'second message')]]))
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  (ex-equal !>(n) !>(2))
::
::  an erase submitted after a touch retracts the document
::
++  test-erase-retracts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'transient wording')]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-poke (act [%erase ~[(bt 1)]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(0))
  ;<  ids=(list @ud)  bind:m  (hits 'transient')
  (ex-equal !>(ids) !>(`(list @ud)`~))
::
::  %rebuild purges the named source, seeds frontiers and drains newest-first
::
++  test-rebuild-backfills-newest-first
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'stale wording')]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  =/  old-book=[ship term]  [sid %old]
  =/  new-book=[ship term]  [sid %new]
  =/  e-new=entry:v1:se  [[%note new-book 10] '' 'New' 'fresh' `sid ~2026.1.5 ~]
  =/  e-mid=entry:v1:se  [[%note new-book 11] '' 'New' 'middle' `sid ~2026.1.3 ~]
  =/  e-old=entry:v1:se  [[%note old-book 20] '' 'Old' 'older' `sid ~2026.1.2 ~]
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
      :-  ~
      !>  ^-  backfill:v1:se
          :-  |.
              :~  [~2026.1.2 [%note old-book ~]]
                  [~2026.1.5 [%note new-book ~]]
              ==
          |=  [c=cursor:v1:se limit=@ud]
          ^-  batch:v1:se
          ?.  ?=(%note -.c)  [~ ~]
          ?:  =(book.c new-book)
            ?~  before.c
              [~[e-new] `[~2026.1.3 [%note new-book `[~2026.1.5 10]]]]
            [~[e-mid] ~]
          [~[e-old] ~]
    (producers-up pax)
  ;<  caz=(list card)  bind:m
    (do-poke (act [%rebuild (silt `(list source:v1:se)`~[%notes])]))
  ::  stale docs purged, history timer armed, nothing indexed inline
  ;<  ~  bind:m  (ex-cards caz ~[(ex-arvo /backfill [%b %wait (add ~2026.1.1 ~s1)])])
  ;<  n0=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n0) !>(0))
  ::  both halves of the first wake choose the freshest remaining head
  ;<  c1=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c1 ~[(ex-arvo /backfill [%b %wait (add ~2026.1.1 ~s1)])])
  ;<  h1=(list @ud)  bind:m  (hits 'fresh')
  ;<  m1=(list @ud)  bind:m  (hits 'middle')
  ;<  o1=(list @ud)  bind:m  (hits 'older')
  ;<  ~  bind:m  (ex-equal !>(h1) !>(`(list @ud)`~[10]))
  ;<  ~  bind:m  (ex-equal !>(m1) !>(`(list @ud)`~[11]))
  ;<  ~  bind:m  (ex-equal !>(o1) !>(`(list @ud)`~))
  ;<  c2=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c2 ~)
  ;<  o2=(list @ud)  bind:m  (hits 'older')
  (ex-equal !>(o2) !>(`(list @ud)`~[20]))
::
::  Recent rooms share the first tick. Live changes get a separate immediate
::  timer even with a history wake outstanding. A reload arms neither twice.
::
++  test-live-ahead-of-history
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  a=[ship term]  [sid %one]
  =/  z=[ship term]  [sid %two]
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?.  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
      (producers-up pax)
    :-  ~
    !>  ^-  backfill:v1:se
        :-  |.(~[[~2026.1.4 [%note a ~]] [~2026.1.3 [%note z ~]]])
        |=  [c=cursor:v1:se limit=@ud]
        ^-  batch:v1:se
        ?>  ?=(%note -.c)
        ?^  before.c
          ?>  =(8 limit)
          [~[(ent 10 '' 'archive')] ~]
        ?>  =(4 limit)
        ?:  =(book.c z)
          [~[(ent 9 '' 'secondbook')] ~]
        :-  (turn (gulf 1 limit) |=(i=@ud (ent i '' 'firstbook')))
        `[~2026.1.2 [%note a `[~2026.1.3 4]]]
  ;<  c=(list card)  bind:m
    (do-poke (act [%rebuild (silt `(list source:v1:se)`~[%notes])]))
  =/  timer  (ex-arvo /backfill [%b %wait (add now.b ~s1)])
  ;<  ~  bind:m  (ex-cards c ~[timer])
  ;<  l=(list card)  bind:m  (do-poke (act [%touch ~[(ent 50 '' 'instant')]]))
  ;<  ~  bind:m  (ex-cards l ~[(ex-arvo /drain [%b %wait now.b])])
  ;<  saved=(list card)  bind:m  (do-load agent ~)
  ;<  ~  bind:m  (ex-cards saved ~)
  ;<  d=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~)
  ;<  live=(list @ud)  bind:m  (hits 'instant')
  ;<  ~  bind:m  (ex-equal !>(live) !>(`(list @ud)`~[50]))
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(1))
  ;<  h=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards h ~[timer])
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(6))
  ;<  second=(list @ud)  bind:m  (hits 'secondbook')
  ;<  ~  bind:m  (ex-equal !>(second) !>(`(list @ud)`~[9]))
  ::  If both timers are due, history yields and the drain restarts it.
  ;<  *  bind:m  (do-poke (act [%erase ~[(bt 50)]]))
  ;<  h=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards h ~)
  ;<  d=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~[timer])
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(5))
  ;<  h=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards h ~)
  ;<  past=(list @ud)  bind:m  (hits 'archive')
  (ex-equal !>(past) !>(`(list @ud)`~[10]))
::
::  Old index rows remain searchable throughout a bounded, restartable
::  upgrade. The old /drain wake must not run any history work.
::
++  test-upgrade-keeps-results
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  ix=index:v1:se
    =|  i=index:v1:se
    =/  n  33
    |-  ^+  i
    ?:  =(0 n)  i
    =/  tid  (digest:sl (bt n))
    =/  doc=doc:v1:se  [(bt n) '' 'Notebook' 'old copy' `sid ~2026.1.1 ~]
    =/  ps=postings:v1:se  (~(gut by terms.i) 'sunrise' ~)
    =.  terms.i  (~(put by terms.i) 'sunrise' (~(put by ps) tid 2))
    =.  docs.i   (~(put by docs.i) tid doc)
    =.  trail.i  (~(put by trail.i) tid (silt `(list @t)`~['sunrise']))
    $(n (dec n))
  =/  old  [%0 ix ~ ~ ~ ~ 0 & | ~2026.1.1]
  ;<  c=(list card)  bind:m  (do-load agent `!>(old))
  =/  timer  (ex-arvo /backfill [%b %wait (add now.b ~s1)])
  ;<  ~  bind:m  (ex-cards c ~[timer])
  ;<  stale=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards stale ~)
  ;<  first=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>((lent first)) !>(33))
  ;<  c=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c ~[timer])
  ;<  c=(list card)  bind:m  (do-load agent ~)
  ;<  ~  bind:m  (ex-cards c ~)
  ;<  mixed=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(mixed) !>(first))
  ;<  c=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c ~)
  ;<  last=(list @ud)  bind:m  (hits 'sunrise')
  (ex-equal !>(last) !>(first))
::
::  Upgrade while the old immediate timer owns both a live edit and
::  unfinished history. Preserve the job's epoch and the precise cursor.
::
++  test-upgrade-queued-work
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  cursor=cursor:v1:se  [%note [sid %notebook] `[~2026.1.1 42]]
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?.  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
      (producers-up pax)
    :-  ~
    !>  ^-  backfill:v1:se
        :-  |.(~)
        |=  [c=cursor:v1:se limit=@ud]
        ?>  =(c cursor)
        [~[(ent 41 '' 'archived')] ~]
  =|  q=(qeu [epoch=@ud =job:v1:se])
  =.  q  (~(put to q) [3 %touch (ent 50 '' 'queued')])
  =/  epochs  (~(put by *(map source:v1:se @ud)) %notes 3)
  =/  old  [%0 *index:v1:se q epochs ~[[~2026.1.1 cursor]] ~ 1 & | ~2026.1.1]
  ;<  cards=(list card)  bind:m  (do-load agent `!>(old))
  ;<  ~  bind:m  (ex-cards cards ~)
  ;<  d=(list card)  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards d ~[(ex-arvo /backfill [%b %wait (add ~2026.1.1 ~s1)])])
  ;<  live=(list @ud)  bind:m  (hits 'queued')
  ;<  ~  bind:m  (ex-equal !>(live) !>(`(list @ud)`~[50]))
  ;<  h=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards h ~)
  ;<  past=(list @ud)  bind:m  (hits 'archived')
  (ex-equal !>(past) !>(`(list @ud)`~[41]))
::
::  suspending a producer mid-backfill defers its frontier without spinning
::  and resumes once the producer is running again
::
++  test-suspended-producer-resumes-backfill
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  b=bowl  bind:m  get-bowl
  =/  bk=[ship term]  [sid %notebook]
  =/  e1=entry:v1:se  [[%note bk 1] '' 'Book' 'firstpage' `sid ~2026.1.5 ~]
  =/  e2=entry:v1:se  [[%note bk 2] '' 'Book' 'secondpage' `sid ~2026.1.4 ~]
  =/  bf=backfill:v1:se
    :-  |.(~[[~2026.1.5 [%note bk ~]]])
    |=  [c=cursor:v1:se limit=@ud]
    ^-  batch:v1:se
    ?.  ?=(%note -.c)  [~ ~]
    ?~  before.c
      [~[e1] `[~2026.1.4 [%note bk `[~2026.1.5 1]]]]
    [~[e2] ~]
  =/  notes-up=scry
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-backfill %noun ~] pax)
      `!>(bf)
    (producers-up pax)
  ;<  ~  bind:m  (set-scry-gate notes-up)
  ;<  *  bind:m  (do-poke (act [%rebuild (silt `(list source:v1:se)`~[%notes])]))
  ::  page 1 drains normally
  ;<  *  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  h1=(list @ud)  bind:m  (hits 'firstpage')
  ;<  ~  bind:m  (ex-equal !>(h1) !>(`(list @ud)`~[1]))
  ::  suspend %notes before page 2
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gu @ %notes @ %$ ~] pax)  `!>(|)
    (notes-up pax)
  ::  backfill defers the frontier and schedules /resume in ~s30 (no spin)
  ;<  c2=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c2 ~[(ex-arvo /resume [%b %wait (add now.b ~s30)])])
  ::  status still reports pending work while paused
  ;<  st=cage  bind:m  (got-peek /x/v1/status)
  =+  !<(=status:v1:se q.st)
  ;<  ~  bind:m  (ex-equal !>(pending.status) !>(1))
  ::  resume %notes and fire /resume -> re-arms /backfill -> page 2 indexed
  ;<  ~  bind:m  (set-scry-gate notes-up)
  ;<  c3=(list card)  bind:m  (do-arvo /resume [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c3 ~[(ex-arvo /backfill [%b %wait (add now.b ~s1)])])
  ;<  c4=(list card)  bind:m  (do-arvo /backfill [%behn %wake ~])
  ;<  ~  bind:m  (ex-cards c4 ~)
  ;<  h2=(list @ud)  bind:m  (hits 'secondpage')
  (ex-equal !>(h2) !>(`(list @ud)`~[2]))
::
::  %reset empties the index outright
::
++  test-reset-clears-index
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'some wording')]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-poke (act [%reset ~]))
  ;<  n=@ud  bind:m  docs-indexed
  (ex-equal !>(n) !>(0))
::
::  the index is local: a foreign ship can't submit into it
::
++  test-foreign-poke-rejected
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(src ~bus)))
  ;<  ~  bind:m
    (ex-fail (do-poke (act [%touch ~[(ent 1 '' 'injected wording')]])))
  (pure:m ~)
++  test-wipe-cancels-pending-touch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'old')]]))
  ;<  *  bind:m  (do-poke (act [%wipe %notes]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  (ex-equal !>(n) !>(0))
::
++  test-revoked-hit-is-absent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-poke (act [%touch ~[(ent 1 '' 'sunrise')]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  before=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(before) !>(`(list @ud)`~[1]))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      `!>(`resolver:v1:se`|=(scope:v1:se |=(target:v1:se ~)))
    (producers-up pax)
  ;<  ids=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(ids) !>(`(list @ud)`~))
  ;<  ~  bind:m  (set-scry-gate |=(pax=path `!>(|)))
  ;<  stopped=(list @ud)  bind:m  (hits 'sunrise')
  ;<  ~  bind:m  (ex-equal !>(stopped) !>(`(list @ud)`~))
  ;<  ~  bind:m  (set-scry-gate producers-up)
  ;<  restored=(list @ud)  bind:m  (hits 'sunrise')
  (ex-equal !>(restored) !>(before))
::
::  Three drain batches, with every fourth note no longer visible.
::  A page boundary must count readable matches only, including for a typo.
::
++  test-paging-past-revoked-matches
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  entries
    %+  turn  (gulf 1 136)
    |=  i=@ud
    =/  e  (ent i '' 'search')
    e(time (add ~2026.1.1 i))
  ;<  *  bind:m  (do-poke (act [%touch entries]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(64))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  n=@ud  bind:m  docs-indexed
  ;<  ~  bind:m  (ex-equal !>(n) !>(136))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      :-  ~
      !>  ^-  resolver:v1:se
          |=  sc=scope:v1:se
          |=  t=target:v1:se
          ^-  (unit resolved:v1:se)
          ?.  ?=(%note -.t)  ~
          ?:  =(0 (mod id.t 4))  ~
          `[~ |.((ent id.t '' 'search'))]
    (producers-up pax)
  ;<  a=cage  bind:m  (mock-peek /x/v1/matches/notes/all/all/all/0/50/serch)
  ;<  b=cage  bind:m  (mock-peek /x/v1/matches/notes/all/all/all/50/50/serch)
  ;<  c=cage  bind:m  (mock-peek /x/v1/matches/notes/all/all/all/100/50/serch)
  =+  !<(pa=result:v1:se q.a)
  =+  !<(pb=result:v1:se q.b)
  =+  !<(pc=result:v1:se q.c)
  ;<  ~  bind:m  (ex-equal !>([total.pa total.pb total.pc]) !>([51 101 102]))
  ;<  ~  bind:m
    (ex-equal !>([(lent hits.pa) (lent hits.pb) (lent hits.pc)]) !>([50 50 2]))
  =/  ids
    %+  turn  (weld hits.pa (weld hits.pb hits.pc))
    |=  h=hit:v1:se
    ?>(?=([%note *] target.doc.h) id.target.doc.h)
  =/  expected  (skip (flop (gulf 1 136)) |=(i=@ud =(0 (mod i 4))))
  (ex-equal !>(ids) !>(expected))
::
::  A client without the Note can verify a quoted phrase only in the excerpt.
::
++  test-note-phrase-across-lines
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  body=@t  (cat 3 (crip (reap 336 'x')) ' Bright\0a  violet')
  =/  note  (ent 1 'Plan' body)
  ;<  *  bind:m  (do-poke (act [%touch ~[note]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      :-  ~
      !>  ^-  resolver:v1:se
          |=  sc=scope:v1:se
          |=  t=target:v1:se
          ^-  (unit resolved:v1:se)
          ?.  =(t target.note)  ~
          `[~ |.(note)]
    (producers-up pax)
  =/  q  (scot %t 'bright violet')
  ;<  c=cage  bind:m  (mock-peek /x/v1/matches/notes/all/all/all/0/5/[q])
  =+  !<(p=result:v1:se q.c)
  ;<  ~  bind:m  (ex-equal !>(total.p) !>(1))
  =/  hit  (snag 0 hits.p)
  (ex-equal !>((contains:sl 'Bright violet' snippet.doc.hit)) !>(&))
::
::  skipped hits and the lookahead hit must never force their load trap
::
++  test-skipped-hits-stay-lazy
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  entries
    %+  turn  (gulf 1 8)
    |=  i=@ud
    =/  e  (ent i '' 'lazy')
    e(time (add ~2026.1.1 i))
  ;<  *  bind:m  (do-poke (act [%touch entries]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ::  newest-first order is 8, 7, 6, 5, 4, 3, 2, 1.
  ::  with skip=2 count=3, only 6, 5, 4 are returned; 8, 7 (skipped) and
  ::  3 (lookahead) crash if forced.
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      :-  ~
      !>  ^-  resolver:v1:se
          |=  sc=scope:v1:se
          |=  t=target:v1:se
          ^-  (unit resolved:v1:se)
          ?.  ?=(%note -.t)  ~
          ?:  |((gte id.t 7) (lte id.t 3))
            `[~ |.(!!)]
          `[~ |.((ent id.t '' 'lazy'))]
    (producers-up pax)
  ;<  c=cage  bind:m  (mock-peek /x/v1/matches/notes/all/all/all/2/3/lazy)
  =+  !<(p=result:v1:se q.c)
  =/  ids
    %+  turn  hits.p
    |=  h=hit:v1:se
    ?>(?=([%note *] target.doc.h) id.target.doc.h)
  ;<  ~  bind:m  (ex-equal !>(total.p) !>(6))
  (ex-equal !>(ids) !>(`(list @ud)`~[6 5 4]))
::
::  delegated %can-read and %synced checks consult %groups and filter hits
::
++  test-group-perm-checks
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  grp=[ship term]  [sid %team]
  =/  entries
    :~  (ent 1 '' 'beacon')
        (ent 2 '' 'beacon')
        (ent 3 '' 'beacon')
    ==
  ;<  *  bind:m  (do-poke (act [%touch entries]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      :-  ~
      !>  ^-  resolver:v1:se
          |=  sc=scope:v1:se
          |=  t=target:v1:se
          ^-  (unit resolved:v1:se)
          ?.  ?=(%note -.t)  ~
          =/  p=perm:v1:se
            ?:  =(1 id.t)  [%synced [sid %hosted]]
            ?:  =(2 id.t)  [%can-read grp [%notes sid %allowed]]
            [%can-read grp [%notes sid %denied]]
          `[`p |.((ent id.t '' 'beacon'))]
    ?:  ?=([%gu @ %groups @ %groups @ @ ~] pax)
      `!>(&)
    ?:  ?=([%gx @ %groups @ %v2 %groups @ %hosted %channels %can-read %noun ~] pax)
      !!
    ?:  ?=([%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~] pax)
      :-  ~
      !>  |=  [who=ship nest=[term ship term]]
          ^-  ?
          =(%allowed +>.nest)
    (producers-up pax)
  ;<  ids=(list @ud)  bind:m  (hits 'beacon')
  (ex-equal !>(ids) !>(`(list @ud)`~[2 1]))
::
::  group-scoped queries pre-filter on indexed group before calling resolver
::
++  test-scope-prefilter-skips-resolver
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  =/  alpha=[p=ship q=term]  [sid %alpha]
  =/  beta=[p=ship q=term]   [sid %beta]
  =/  e1=entry:v1:se  [(bt 1) '' 'Alpha' 'horizon' `sid ~2026.1.1 `alpha]
  =/  e2=entry:v1:se  [(bt 2) '' 'Beta' 'horizon' `sid ~2026.1.2 `beta]
  =/  e3=entry:v1:se  [[%chat [%ship sid] [sid ~2026.1.3] ~] '' 'DM' 'horizon' `sid ~2026.1.3 ~]
  ;<  *  bind:m  (do-poke (act [%touch ~[e1 e2 e3]]))
  ;<  *  bind:m  (do-arvo /drain [%behn %wake ~])
  ::  crash if %search ever calls resolver for %chat or for beta (id 2)
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  pax=path
    ?:  ?=([%gx @ %notes @ %v1 %search-entry %noun ~] pax)
      :-  ~
      !>  ^-  resolver:v1:se
          |=  sc=scope:v1:se
          |=  t=target:v1:se
          ^-  (unit resolved:v1:se)
          ?>  &(?=(%note -.t) =(1 id.t))
          `[~ |.(e1)]
    ?:  ?=([%gx @ %chat @ %v1 %search-entry %noun ~] pax)
      !!
    (producers-up pax)
  =/  sc=@ta  (scot %t (rap 3 (scot %p sid) '/alpha' ~))
  ;<  c=cage  bind:m  (mock-peek /x/v1/matches/all/[sc]/all/all/0/50/horizon)
  =+  !<(p=result:v1:se q.c)
  =/  ids
    %+  turn  hits.p
    |=  h=hit:v1:se
    ?>(?=([%note *] target.doc.h) id.target.doc.h)
  (ex-equal !>(ids) !>(`(list @ud)`~[1]))
--
