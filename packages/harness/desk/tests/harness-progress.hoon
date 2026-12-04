/-  h=harness
/+  *test, hl=harness, hg=harness-progress, decisions=harness-decisions,
    w=harness-provider-wire
/=  guards  /tests/harness-failure
|%
++  input
  |=  body=@t
  ^-  event:h
  [%input-received [0v1 [%poke ~zod] ~ ~ ~2026.1.1 [%user body]]]
++  answer
  |=  [n=@ud text=@t calls=(list tool-call:h)]
  ^-  event:h
  [%llm-completed n ?~(calls %stop %tool-calls) [0 0] [%assistant text calls]]
++  fill
  |=  [count=@ud text=@t]
  ^-  @t
  (rap 3 (reap count text))
::  The expected digests below were made by a separate implementation of
::  the digest from the same steps; each U+FFFD it was given is a stray byte
::  here.
::
++  test-a-digest-collapses-whitespace-and-marks-errors
  ;:  weld
    (expect-eq !>(513) !>((met 3 small-digest)))
    (expect-eq !>(small-digest) !>((digest:hg small-log)))
  ==
++  test-a-digest-clips-each-part-by-characters
  ;:  weld
    (expect-eq !>(4.895) !>((met 3 clip-edges-digest)))
    (expect-eq !>(clip-edges-digest) !>((digest:hg clip-edges-log)))
  ==
++  test-a-digest-reads-only-the-latest-input
  ;:  weld
    (expect-eq !>(810) !>((met 3 latest-input-digest)))
    (expect-eq !>(latest-input-digest) !>((digest:hg latest-input-log)))
  ==
++  test-a-result-is-an-error-by-its-whole-text-and-its-start
  ;:  weld
    (expect-eq !>(1.440) !>((met 3 error-test-digest)))
    (expect-eq !>(error-test-digest) !>((digest:hg error-test-log)))
  ==
++  test-a-digest-shows-the-latest-steps-renumbered
  ;:  weld
    (expect-eq !>(3.230) !>((met 3 window-47-digest)))
    (expect-eq !>(window-47-digest) !>((digest:hg window-47-log)))
  ==
::  Error windows count characters, not bytes, of the result before its
::  whitespace is collapsed; a part at its limit with trailing whitespace is
::  not clipped; a non-breaking space is not whitespace.
::
++  test-a-digest-counts-characters-before-collapsing
  ;:  weld
    (expect-eq !>(1.442) !>((met 3 edges-digest)))
    (expect-eq !>(edges-digest) !>((digest:hg edges-log)))
  ==
++  test-a-digest-replaces-each-malformed-byte
  ;:  weld
    (expect-eq !>(131) !>((met 3 malformed-digest)))
    (expect-eq !>(malformed-digest) !>((digest:hg malformed-log)))
  ==
::  "isError" is true only with true after its colon and at most one space.
::
++  test-a-result-is-flagged-only-by-is-error-true
  ;:  weld
    (expect-eq !>(1.200) !>((met 3 flags-digest)))
    (expect-eq !>(flags-digest) !>((digest:hg flags-log)))
  ==
::  A digest whose encoded string is longer than the limit is not sent;
::  one at the limit is.
::
++  test-a-digest-over-the-size-limit-is-not-sent
  =/  results=(list event:h)
    (turn (gulf 1 190) |=(n=@ud `event:h`[%tool-completed 'c' 't' (fill 320 'r')]))
  =/  sized
    |=  request=@t
    ^-  (list event:h)
    (weld results `(list event:h)`~[(answer 1 '' ~) (input request)])
  =/  base  (met 3 (en:json:html [%s (digest:hg (sized ''))]))
  =/  room  (sub max-state:hg base)
  ;:  weld
    (expect !>((lte room max-request:hg)))
    (expect-eq !>(`(digest:hg small-log)) !>((state:hg small-log)))
    (expect-eq !>(`(digest:hg (sized (fill room 'a')))) !>((state:hg (sized (fill room 'a')))))
    (expect-eq !>(~) !>((state:hg (sized (fill +(room) 'a')))))
  ==
++  clip-edges-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~  (input (fill 700 'é'))
      (answer 1 (fill 180 'x') ~[['c1' 't' (fill 260 'a')]])
      [%tool-completed 'c1' 't' (fill 320 'r')]
      (answer 2 (fill 181 'x') ~[['c2' 't' (fill 261 'a')]])
      [%tool-completed 'c2' 't' (fill 321 'r')]
      (answer 3 (fill 200 'ñ') ~[['c3' 't' (fill 100 '日本語')]])
      [%tool-completed 'c3' 't' (fill 400 'ß')]
  ==
++  window-47-log
  ^-  (list event:h)
  =/  pages=(list event:h)
    %-  zing
    %+  turn  (gulf 1 47)
    |=  i=@ud
    ^-  (list event:h)
    =/  n  (scot %ud i)
    =/  id  (cat 3 'c' n)
    =/  text  ?:(=(0 (mod i 5)) (rap 3 'Page ' n '.' ~) '')
    =/  url  (rap 3 '{"url":"https://example.com/catalog?page=' n '"}' ~)
    =/  found
      (rap 3 'page ' n ': item-' (scot %ud (mul 2 i)) ', item-' (scot %ud +((mul 2 i))) ~)
    :~  (answer i text ~[[id 'web_fetch' url]])
        [%tool-completed id 'web_fetch' found]
    ==
  (flop [(input 'Audit every page of the catalog') pages])
::  The request and its question, with zero data retention always asked for
::
++  test-a-check-asks-the-action-question-with-zero-data-retention
  =/  sent  (request:hg 'secret' 'the digest')
  =/  body  (need (de:json:html q:(need body.sent)))
  =/  questions  (need (get:w body 'questions'))
  =/  action  (need (get:w questions 'action'))
  =/  criteria  (need (get:w action 'criteria'))
  =/  keys
    |=  object=json
    ^-  (list @t)
    ?>  ?=(%o -.object)
    (sort ~(tap in ~(key by p.object)) aor)
  ;:  weld
    (expect-eq !>('https://openrouter.ai/api/alpha/decisions') !>(url.sent))
    (expect-eq !>(%'POST') !>(method.sent))
    %+  expect-eq
      !>(`header-list:http`~[['authorization' 'Bearer secret'] ['content-type' 'application/json']])
    !>(header-list.sent)
    (expect-eq !>(`[%s 'typesafe/jev-1.14']) !>((get:w body 'model')))
    (expect-eq !>(`[%s 'the digest']) !>((get:w body 'state')))
    (expect-eq !>(`(pairs:enjs:format ~[['zdr' %b &]])) !>((get:w body 'provider')))
    (expect-eq !>(`(list @t)`~['model' 'provider' 'questions' 'state']) !>((keys body)))
    (expect-eq !>(`(list @t)`~['action']) !>((keys questions)))
    (expect-eq !>(`(list @t)`~['criteria' 'instructions' 'type']) !>((keys action)))
    (expect-eq !>(`(list @t)`~['continue' 'wrap_up']) !>((keys criteria)))
    (expect-eq !>('choice') !>((str:w action 'type')))
    %+  expect-eq
      !>('The agent just hit step 24 of a turn. Based strictly on the tool calls and tool results (ignoring confident assistant narration), should the runtime grant more tool steps or tell the agent to wrap up now?')
    !>((str:w action 'instructions'))
    %+  expect-eq
      !>('Recent steps (last 6-10) are producing genuinely new data or advancing across distinct targets (different URLs, pages, files, items), recovering cleanly after earlier setup/errors, or looking up/invoking a final handoff or delivery tool right after finishing the main work.')
    !>((str:w criteria 'continue'))
    %+  expect-eq
      !>('Recent steps are looping, stalled on an unchanged gate/page, oscillating between the same tools/results, returning identical data despite varying query/page arguments, repeating a dead-end error (403/401/404) even if interleaved with succeeding calls, or wandering off-topic / trivially rewriting a finished draft.')
    !>((str:w criteria 'wrap_up'))
  ==
++  reply
  |=  [status=@ud body=@t]
  ^-  client-response:iris
  [%finished [status ~] `['application/json' (as-octs:mimes:html body)]]
++  judged
  |=  body=@t
  ^-  (each ? @t)
  (verdict:hg (parse:decisions 'action' (reply 200 body)))
++  odds
  |=  [choice=@t wrap-up=@t]
  ^-  @t
  %+  rap  3
  :~  '{"answers":{"action":{"type":"choice","choice":"'  choice
      '","probabilities":{"continue":0.5,"wrap_up":'  wrap-up  '}}},'
      '"usage":{"input_tokens":812,"output_tokens":3,"cost":0.000132}}'
  ==
::  A turn may continue only on a "continue" whose probability of "wrap_up"
::  is under one half; anything else is no verdict, and says why.
::
++  test-only-a-confident-continue-lets-a-turn-continue
  ;:  weld
    (expect-eq !>(`(each ? @t)`[%& &]) !>((judged (odds 'continue' '0.12'))))
    (expect-eq !>(`(each ? @t)`[%& &]) !>((judged (odds 'continue' '0.4999'))))
    (expect-eq !>(`(each ? @t)`[%& &]) !>((judged (odds 'continue' '0'))))
    (expect-eq !>(`(each ? @t)`[%& &]) !>((judged (odds 'continue' '3e-05'))))
    (expect-eq !>(`(each ? @t)`[%& |]) !>((judged (odds 'continue' '0.5'))))
    (expect-eq !>(`(each ? @t)`[%& |]) !>((judged (odds 'continue' '1'))))
    (expect-eq !>(`(each ? @t)`[%& |]) !>((judged (odds 'wrap_up' '0.1'))))
    (expect-eq !>(`(each ? @t)`[%| 'unknown-choice']) !>((judged (odds 'stop' '0.1'))))
    %+  expect-eq  !>(`(each ? @t)`[%| 'no-probabilities'])
    !>((judged '{"answers":{"action":{"type":"choice","choice":"continue"}}}'))
    %+  expect-eq  !>(`(each ? @t)`[%| 'no-probabilities'])
    !>((judged '{"answers":{"action":{"type":"choice","choice":"continue","probabilities":{"continue":0.9,"wrap_up":"low"}}}}'))
    %+  expect-eq  !>(`(each ? @t)`[%| 'refusal'])
    !>((judged '{"answers":{"action":{"type":"refusal","reason":"no"}}}'))
    (expect-eq !>(`(each ? @t)`[%| 'malformed']) !>((judged '{"answers":{}}')))
    (expect-eq !>(`(each ? @t)`[%| 'malformed']) !>((judged '{"answers":{"action":{"type":"choice"}}}')))
    (expect-eq !>(`(each ? @t)`[%| 'malformed']) !>((judged 'not json')))
    %+  expect-eq  !>(`(each ? @t)`[%| 'http-429'])
    !>((verdict:hg (parse:decisions 'action' (reply 429 (odds 'continue' '0.1')))))
    %+  expect-eq  !>(`(each ? @t)`[%| 'incomplete'])
    !>((verdict:hg (parse:decisions 'action' [%cancel ~])))
  ==
++  test-an-answer-reports-its-usage
  =/  parsed  (parse:decisions 'action' (reply 200 (odds 'continue' '0.12')))
  ;:  weld
    (expect-eq !>(`usage:decisions`[812 3 `'0.000132']) !>(usage.parsed))
    (expect-eq !>(`(unit @rd)``.~0.12) !>((wrap-up-odds:hg parsed)))
    %+  expect-eq  !>(`usage:decisions`[0 0 ~])
    !>(usage:(parse:decisions 'action' (reply 500 '')))
  ==
::  A grant with a check for .at answered .verdict
::
++  checked
  |=  [granted=@ud wrapped=(unit @ud) at=@ud verdict=(unit ?)]
  ^-  grant:hg
  [0v1 granted wrapped `[at 0v2 ~2026.1.1 verdict]]
++  fresh  `grant:hg`[0v1 48 ~ ~]
::  The step rule, for every combination of eligibility, grant and marker.
::
++  test-a-turn-that-is-not-eligible-keeps-its-usual-limits
  ;:  weld
    (expect-eq !>(fixed-bounds:hl) !>((bounds:hg 48 (checked 72 `60 72 `&))))
    (expect-eq !>([& fresh]) !>((boundary:hg 48 fresh 48)))
    (expect-eq !>([| fresh]) !>((boundary:hg 48 fresh 47)))
    (expect-eq !>([| fresh]) !>((boundary:hg 48 fresh 49)))
    (expect-eq !>(~) !>((due:hg 48 fresh 47)))
  ==
++  test-a-continue-in-time-grants-the-next-stage
  ;:  weld
    (expect-eq !>(`48) !>((due:hg 96 fresh 47)))
    (expect-eq !>(~) !>((due:hg 96 fresh 46)))
    (expect-eq !>(~) !>((due:hg 96 (checked 48 ~ 48 ~) 47)))
    %+  expect-eq  !>([| [0v1 72 ~ ~]])
    !>((boundary:hg 96 (checked 48 ~ 48 `&) 48))
    (expect-eq !>(`72) !>((due:hg 96 [0v1 72 ~ ~] 71)))
    %+  expect-eq  !>([| [0v1 96 ~ ~]])
    !>((boundary:hg 96 (checked 72 ~ 72 `&) 72))
    (expect-eq !>(~) !>((due:hg 96 [0v1 96 ~ ~] 95)))
    (expect-eq !>([& [0v1 96 `96 ~]]) !>((boundary:hg 96 [0v1 96 ~ ~] 96)))
    (expect-eq !>([96 96 `96]) !>((bounds:hg 96 [0v1 96 `96 ~])))
  ==
++  test-no-verdict-at-a-checkpoint-makes-it-the-last-step
  ;:  weld
    %+  expect-eq  !>([& (checked 48 `48 48 ~)])
    !>((boundary:hg 96 (checked 48 ~ 48 ~) 48))
    %+  expect-eq  !>([& (checked 48 `48 48 `|)])
    !>((boundary:hg 96 (checked 48 ~ 48 `|) 48))
    (expect-eq !>([& [0v1 48 `48 ~]]) !>((boundary:hg 96 fresh 48)))
    %+  expect-eq  !>([& (checked 72 `72 48 `&)])
    !>((boundary:hg 96 (checked 72 ~ 48 `&) 72))
  ==
::  A grant never moves once a last step's request is sent: a late
::  "continue" is recorded as none, and the marker stands.
::
++  test-a-late-continue-does-not-reopen-the-turn
  =/  late  (record:hg (checked 48 `48 48 ~) 0v2 &)
  ;:  weld
    (expect-eq !>(`[| (checked 48 `48 48 `|)]) !>(late))
    %+  expect-eq  !>([& (checked 48 `48 48 `|)])
    !>((boundary:hg 96 (checked 48 `48 48 `|) 48))
    %+  expect-eq  !>([& (checked 48 `48 48 `&)])
    !>((boundary:hg 96 (checked 48 `48 48 `&) 48))
    (expect-eq !>(`[& (checked 48 ~ 48 `&)]) !>((record:hg (checked 48 ~ 48 ~) 0v2 &)))
    (expect-eq !>(`[& (checked 48 ~ 48 `|)]) !>((record:hg (checked 48 ~ 48 ~) 0v2 |)))
    (expect-eq !>(~) !>((record:hg (checked 48 ~ 48 ~) 0v3 &)))
    (expect-eq !>(~) !>((record:hg (checked 48 ~ 48 `|) 0v2 &)))
    (expect-eq !>(~) !>((record:hg fresh 0v2 &)))
  ==
++  test-a-grant-belongs-to-one-input
  ;:  weld
    (expect-eq !>(fresh) !>((held:hg ~ 0v1)))
    (expect-eq !>([0v9 48 ~ ~]) !>((held:hg `(checked 72 `80 72 `&) 0v9)))
    (expect-eq !>((checked 72 `80 72 `&)) !>((held:hg `(checked 72 `80 72 `&) 0v1)))
  ==
::  What the head does next at .since answers with .failing trailing
::  failed calls, under .bounds
::
++  step-at
  |=  [=bounds:hl since=@ud failing=@ud]
  ^-  (unit step:h)
  =/  log  (rounds:guards since 'current_time' 'ok')
  =?  log  !=(0 failing)
    %+  weld
      (snip (rounds:guards failing 'no_such_tool' 'rejected: tool is not granted for this session'))
    (rounds:guards (sub since failing) 'current_time' 'ok')
  =/  v=view:h  *view:h
  (decide:hl v(items items:(play:hl log)) since bounds |=(~ 0))
++  halts
  |=  step=(unit step:h)
  ^-  ?
  ?=([~ %halt *] step)
::  A turn past its grant whose last step was not sent gets it, even after
::  a run of refused calls; one past its marker or its cap halts; one that
::  is not eligible halts past its limit as before.
::
++  test-a-turn-past-its-grant-without-a-marker-gets-its-last-step
  ;:  weld
    (expect-eq !>(`(unit step:h)``[%turn ~]) !>((step-at [48 96 ~] 49 0)))
    (expect-eq !>(`(unit step:h)``[%turn ~]) !>((step-at [48 96 ~] 61 4)))
    (expect !>((halts (step-at fixed-bounds:hl 49 0))))
    (expect !>((halts (step-at fixed-bounds:hl 49 4))))
    (expect !>((halts (step-at [48 96 `48] 49 0))))
    (expect !>((halts (step-at [48 96 `61] 62 4))))
    (expect !>((halts (step-at [96 96 `96] 97 0))))
    (expect !>((halts (step-at [48 96 ~] 97 0))))
    (expect !>((halts (step-at [72 96 ~] 30 4))))
    (expect-eq !>(`(unit step:h)``[%turn ~]) !>((step-at [72 96 ~] 72 0)))
  ==
++  test-the-last-step-is-at-or-past-the-grant-until-the-turn-is-spent
  ;:  weld
    (expect !>(!(final:hl [72 96 ~] 71)))
    (expect !>((final:hl [72 96 ~] 72)))
    (expect !>((final:hl [48 96 ~] 60)))
    (expect !>((final:hl [48 96 `60] 60)))
    (expect !>(!(final:hl [48 96 `60] 61)))
    (expect !>(!(final:hl [96 96 ~] 97)))
  ==
++  small-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    '  Find the\09three newest\0a\0areleases  '
    %^  answer  1
      'Searching.'
    :~
        :+  'c1'  'web_search'
        '{"q":"newest releases"}'
    ==
    :^  %tool-completed  'c1'  'web_search'
    '1. v3.2  2. v3.1  3. v3.0'
    %^  answer  2
      ''
    :~
        :+  'c2'  'web_fetch'
        '{"url":"https://example.com/v3.2"}'
    ==
    :^  %tool-completed  'c2'  'web_fetch'
    'HTTP 404 not found'
    %^  answer  3
      ' \0a '
    :~
        :+  'c3'  'web_fetch'
        '{"url":"https://example.com/a"}'
        :+  'c4'  'web_fetch'
        '{"url":"https://example.com/b"}'
    ==
    :^  %tool-completed  'c3'  'web_fetch'
    'Error: timed out'
    :^  %tool-completed  'c4'  'web_fetch'
    'release notes for v3.2'
  ==
++  small-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0aFind the three newest releases\0a\0aSTEPS SO FAR'
      ' (3 steps):\0aStep 1:\0a  assistant: "Searching."\0a  call: web_'
      'search({"q":"newest releases"})\0a  result [ok] (web_search): 1.'
      ' v3.2 2. v3.1 3. v3.0\0aStep 2:\0a  call: web_fetch({"url":"http'
      's://example.com/v3.2"})\0a  result [err] (web_fetch): HTTP 404 n'
      'ot found\0aStep 3:\0a  call: web_fetch({"url":"https://example.c'
      'om/a"})\0a  call: web_fetch({"url":"https://example.com/b"})\0a '
      ' result [err] (web_fetch): Error: timed out\0a  result [ok] (web'
      '_fetch): release notes for v3.2'
  ==
++  clip-edges-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0a\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\0a\0aS'
      'TEPS SO FAR (3 steps):\0aStep 1:\0a  assistant: "xxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"\0a  call: t(aaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa)\0a  res'
      'ult [ok] (t): rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrr\0aStep 2:\0a  assistant: "xxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxx..."\0a  call: t(aaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa...)\0a  result [ok]'
      ' (t): rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrr...\0aStep 3:\0a  assistant: "\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3'
      '\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1\c3\b1'
      '\c3\b1\c3\b1\c3\b1\c3\b1..."\0a  call: t(\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6'
      '\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6'
      '\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8\aa\9e\e6\97\a5\e6\9c\ac\e8'
      '\aa\9e\e6\97\a5\e6\9c\ac...)\0a  result [ok] (t): \c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f'
      '\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3'
      '\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f\c3\9f.'
      '..'
  ==
++  latest-input-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    'old request'
    %^  answer  1
      'old'
    :~
        :+  'c1'  't'
        '{}'
    ==
    :^  %tool-completed  'c1'  't'
    'old result'
    %-  input
    %+  rap  3
    :~
        'word word word word word word word word word word word word word'
        ' word word word word word word word word word word word word wor'
        'd word word word word word word word word word word word word wo'
        'rd word word word word word word word word word word word word w'
        'ord word word word word word word word word word word word word '
        'word word word word word word word word word word word word word'
        ' word word word word word word word word word word word word wor'
        'd word word word word word word word word word word word word wo'
        'rd word word word word word word word word word word word word w'
        'ord word word word word word word word word word word word word '
        'word word word word word word word word word word word word word'
        ' word word word word word word word word word word word word wor'
        'd word word word word word word word word word word word word wo'
        'rd word word word word word word word word word word word word w'
        'ord word word word word word word word word word word word word '
        'word word word word word word word word '
    ==
    %^  answer  2
      'new'
    :~
        :+  'c2'  't'
        '{}'
    ==
    :^  %tool-completed  'c2'  't'
    'new result'
  ==
++  latest-input-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0aword word word word word word word word word wor'
      'd word word word word word word word word word word word word wo'
      'rd word word word word word word word word word word word word w'
      'ord word word word word word word word word word word word word '
      'word word word word word word word word word word word word word'
      ' word word word word word word word word word word word word wor'
      'd word word word word word word word word word word word word wo'
      'rd word word word word word word word word word word word word w'
      'ord word word word word word word word word word word word word '
      'word word word word word word word word word word word word word'
      ' word word word word word word word word word word word word wor'
      'd word wo...\0a\0aSTEPS SO FAR (1 steps):\0aStep 1:\0a  assistan'
      't: "new"\0a  call: t({})\0a  result [ok] (t): new result'
  ==
++  error-test-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    'check\c2\a0errors'
    %^  answer  1
      ''
    :~
        :+  'c1'  'mcp'
        '{}'
    ==
    :^  %tool-completed  'c1'  'mcp'
    %+  rap  3
    :~
        '{"content":[{"type":"text","text":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxx"}],"isError":true}'
    ==
    %^  answer  2
      ''
    :~
        :+  'c2'  'mcp'
        '{}'
    ==
    :^  %tool-completed  'c2'  'mcp'
    '{"content":[],"IsError": TRUE}'
    %^  answer  3
      ''
    :~
        :+  'c3'  't'
        '{}'
    ==
    :^  %tool-completed  'c3'  't'
    %+  rap  3
    :~
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyy "error": late but inside 160'
    ==
    %^  answer  4
      ''
    :~
        :+  'c4'  't'
        '{}'
    ==
    :^  %tool-completed  'c4'  't'
    %+  rap  3
    :~
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy "error": outside 160'
    ==
    %^  answer  5
      ''
    :~
        :+  'c5'  't'
        '{}'
    ==
    :^  %tool-completed  'c5'  't'
    %+  rap  3
    :~
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz failed: in 120'
    ==
    %^  answer  6
      ''
    :~
        :+  'c6'  't'
        '{}'
    ==
    :^  %tool-completed  'c6'  't'
    %+  rap  3
    :~
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz failed'
        ': past 120'
    ==
    %^  answer  7
      ''
    :~
        :+  'c7'  't'
        '{}'
        :+  'c8'  't'
        '{}'
        :+  'c9'  't'
        '{}'
    ==
    :^  %tool-completed  'c7'  't'
    '  \0a ERROR something'
    :^  %tool-completed  'c8'  't'
    ''
    :^  %tool-completed  'c9'  't'
    'no errors here, all fine'
  ==
++  error-test-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0acheck\c2\a0errors\0a\0aSTEPS SO FAR (7 steps):'
      '\0aStep 1:\0a  call: mcp({})\0a  result [err] (mcp): {"content":'
      '[{"type":"text","text":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx...\0aStep 2:'
      '\0a  call: mcp({})\0a  result [err] (mcp): {"content":[],"IsErro'
      'r": TRUE}\0aStep 3:\0a  call: t({})\0a  result [err] (t): yyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyy "error": late but inside 160\0aStep 4:\0a  call'
      ': t({})\0a  result [ok] (t): yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy "'
      'error": outside 160\0aStep 5:\0a  call: t({})\0a  result [err] ('
      't): zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz failed: in 12'
      '0\0aStep 6:\0a  call: t({})\0a  result [ok] (t): zzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz failed: past 120\0aSt'
      'ep 7:\0a  call: t({})\0a  call: t({})\0a  call: t({})\0a  result'
      ' [err] (t): ERROR something\0a  result [ok] (t): \0a  result [ok'
      '] (t): no errors here, all fine'
  ==
++  window-47-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0aAudit every page of the catalog\0a\0aSTEPS SO FA'
      'R (24 steps):\0aStep 1:\0a  call: web_fetch({"url":"https://exam'
      'ple.com/catalog?page=24"})\0a  result [ok] (web_fetch): page 24:'
      ' item-48, item-49\0aStep 2:\0a  assistant: "Page 25."\0a  call: '
      'web_fetch({"url":"https://example.com/catalog?page=25"})\0a  res'
      'ult [ok] (web_fetch): page 25: item-50, item-51\0aStep 3:\0a  ca'
      'll: web_fetch({"url":"https://example.com/catalog?page=26"})\0a '
      ' result [ok] (web_fetch): page 26: item-52, item-53\0aStep 4:\0a'
      '  call: web_fetch({"url":"https://example.com/catalog?page=27"})'
      '\0a  result [ok] (web_fetch): page 27: item-54, item-55\0aStep 5'
      ':\0a  call: web_fetch({"url":"https://example.com/catalog?page=2'
      '8"})\0a  result [ok] (web_fetch): page 28: item-56, item-57\0aSt'
      'ep 6:\0a  call: web_fetch({"url":"https://example.com/catalog?pa'
      'ge=29"})\0a  result [ok] (web_fetch): page 29: item-58, item-59'
      '\0aStep 7:\0a  assistant: "Page 30."\0a  call: web_fetch({"url":'
      '"https://example.com/catalog?page=30"})\0a  result [ok] (web_fet'
      'ch): page 30: item-60, item-61\0aStep 8:\0a  call: web_fetch({"u'
      'rl":"https://example.com/catalog?page=31"})\0a  result [ok] (web'
      '_fetch): page 31: item-62, item-63\0aStep 9:\0a  call: web_fetch'
      '({"url":"https://example.com/catalog?page=32"})\0a  result [ok] '
      '(web_fetch): page 32: item-64, item-65\0aStep 10:\0a  call: web_'
      'fetch({"url":"https://example.com/catalog?page=33"})\0a  result '
      '[ok] (web_fetch): page 33: item-66, item-67\0aStep 11:\0a  call:'
      ' web_fetch({"url":"https://example.com/catalog?page=34"})\0a  re'
      'sult [ok] (web_fetch): page 34: item-68, item-69\0aStep 12:\0a  '
      'assistant: "Page 35."\0a  call: web_fetch({"url":"https://exampl'
      'e.com/catalog?page=35"})\0a  result [ok] (web_fetch): page 35: i'
      'tem-70, item-71\0aStep 13:\0a  call: web_fetch({"url":"https://e'
      'xample.com/catalog?page=36"})\0a  result [ok] (web_fetch): page '
      '36: item-72, item-73\0aStep 14:\0a  call: web_fetch({"url":"http'
      's://example.com/catalog?page=37"})\0a  result [ok] (web_fetch): '
      'page 37: item-74, item-75\0aStep 15:\0a  call: web_fetch({"url":'
      '"https://example.com/catalog?page=38"})\0a  result [ok] (web_fet'
      'ch): page 38: item-76, item-77\0aStep 16:\0a  call: web_fetch({"'
      'url":"https://example.com/catalog?page=39"})\0a  result [ok] (we'
      'b_fetch): page 39: item-78, item-79\0aStep 17:\0a  assistant: "P'
      'age 40."\0a  call: web_fetch({"url":"https://example.com/catalog'
      '?page=40"})\0a  result [ok] (web_fetch): page 40: item-80, item-'
      '81\0aStep 18:\0a  call: web_fetch({"url":"https://example.com/ca'
      'talog?page=41"})\0a  result [ok] (web_fetch): page 41: item-82, '
      'item-83\0aStep 19:\0a  call: web_fetch({"url":"https://example.c'
      'om/catalog?page=42"})\0a  result [ok] (web_fetch): page 42: item'
      '-84, item-85\0aStep 20:\0a  call: web_fetch({"url":"https://exam'
      'ple.com/catalog?page=43"})\0a  result [ok] (web_fetch): page 43:'
      ' item-86, item-87\0aStep 21:\0a  call: web_fetch({"url":"https:/'
      '/example.com/catalog?page=44"})\0a  result [ok] (web_fetch): pag'
      'e 44: item-88, item-89\0aStep 22:\0a  assistant: "Page 45."\0a  '
      'call: web_fetch({"url":"https://example.com/catalog?page=45"})'
      '\0a  result [ok] (web_fetch): page 45: item-90, item-91\0aStep 2'
      '3:\0a  call: web_fetch({"url":"https://example.com/catalog?page='
      '46"})\0a  result [ok] (web_fetch): page 46: item-92, item-93\0aS'
      'tep 24:\0a  call: web_fetch({"url":"https://example.com/catalog?'
      'page=47"})\0a  result [ok] (web_fetch): page 47: item-94, item-9'
      '5'
  ==
++  edges-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    'padding'
    %^  answer  1
      ''
    :~
        :+  'c1'  't'
        '{}'
    ==
    :^  %tool-completed  'c1'  't'
    %+  rap  3
    :~
        '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
        '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
        '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
        '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
        '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
        '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
        '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
        '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
        '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
        '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9 "error": inside by characters'
    ==
    %^  answer  2
      ''
    :~
        :+  'c2'  't'
        '{}'
    ==
    :^  %tool-completed  'c2'  't'
    %+  rap  3
    :~
        'a                                                               '
        '                                                                '
        '                                                                '
        '         failed: past 120 before collapsing'
    ==
    %^  answer  3
      %+  rap  3
      :~
          'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
          'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
          'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   '
      ==
    :~
        :+  'c3'  't'
        '{}'
    ==
    :^  %tool-completed  'c3'  't'
    %+  rap  3
    :~
        'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
        'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
        'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
        'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
        'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
        '  \0a\09 '
    ==
    %^  answer  4
      'Text with\c2\a0a non-breaking space \c2\a0 between spaces.'
    :~
        :+  'c4'  't'
        '{}'
    ==
    :^  %tool-completed  'c4'  't'
    %+  rap  3
    :~
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa bbb'
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    ==
    %^  answer  5
      ''
    :~
        :+  'c5'  't'
        '{"q": "two  spaces"}'
    ==
    :^  %tool-completed  'c5'  't'
    ''
  ==
++  edges-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0apadding\0a\0aSTEPS SO FAR (5 steps):\0aStep 1:'
      '\0a  call: t({})\0a  result [err] (t): \c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9'
      '\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3\a9\c3'
      '\a9\c3\a9 "error": inside by characters\0aStep 2:\0a  call: t({}'
      ')\0a  result [ok] (t): a failed: past 120 before collapsing\0aSt'
      'ep 3:\0a  assistant: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxx"\0a  call: t({})\0a  result [ok] (t): rrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'
      'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr\0aStep 4:\0a  '
      'assistant: "Text with\c2\a0a non-breaking space \c2\a0 between s'
      'paces."\0a  call: t({})\0a  result [ok] (t): aaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ...\0aStep 5:\0a  call'
      ': t({"q": "two spaces"})\0a  result [ok] (t): '
  ==
++  malformed-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    'bad \ff\ff bytes'
    %^  answer  1
      'x\ff'
    :~
        :+  'c1'  't'
        '{\ff}'
    ==
    :^  %tool-completed  'c1'  't'
    'ok \ff done'
  ==
++  malformed-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0abad \ef\bf\bd\ef\bf\bd bytes\0a\0aSTEPS SO FAR ('
      '1 steps):\0aStep 1:\0a  assistant: "x\ef\bf\bd"\0a  call: t({\ef'
      '\bf\bd})\0a  result [ok] (t): ok \ef\bf\bd done'
  ==

++  flags-log
  ^-  (list event:h)
  %-  flop
  ^-  (list event:h)
  :~
    %-  input
    'flags'
    %^  answer  1
      ''
    :~
        :+  'c1'  't'
        '{}'
        :+  'c2'  't'
        '{}'
        :+  'c3'  't'
        '{}'
        :+  'c4'  't'
        '{}'
        :+  'c5'  't'
        '{}'
    ==
    :^  %tool-completed  'c1'  't'
    '{"isError":false}'
    :^  %tool-completed  'c2'  't'
    '{"isError":  true}'
    :^  %tool-completed  'c3'  't'
    %+  rap  3
    :~
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"isError":tru'
    ==
    :^  %tool-completed  'c4'  't'
    %+  rap  3
    :~
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
        'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"isError":true'
    ==
    :^  %tool-completed  'c5'  't'
    %+  rap  3
    :~
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
        'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"ISERROR": TRUE'
    ==
  ==
++  flags-digest
  ^-  @t
  %+  rap  3
  :~
      'USER REQUEST:\0aflags\0a\0aSTEPS SO FAR (1 steps):\0aStep 1:\0a '
      ' call: t({})\0a  call: t({})\0a  call: t({})\0a  call: t({})\0a '
      ' call: t({})\0a  result [ok] (t): {"isError":false}\0a  result ['
      'ok] (t): {"isError": true}\0a  result [ok] (t): xxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
      'xxxxxxxxxxxxxxxxxxxxxxxxxxxx"isError":tru\0a  result [err] (t): '
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
      'yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy"isError":true\0a  r'
      'esult [err] (t): zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"IS'
      'ERROR": TRUE'
  ==
--
