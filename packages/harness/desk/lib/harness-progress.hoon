::  Progress checks for long turns on OpenRouter. When such a turn nears a
::  checkpoint, a decision model reads a clipped digest of its latest steps
::  and says whether it is still making progress. A turn it says is may call
::  tools for another stage, up to +ceiling answers; any other answer, or
::  none in time, leaves the turn its usual limit.
::
/-  h=harness
/+  hl=harness, decisions=harness-decisions, utf=harness-text
|%
::  The decision model, the answers a stage adds, and the most a turn gets
::
++  model  'typesafe/jev-1.14'
++  stage  24
++  ceiling  96
::  A "continue" counts only when the probability of "wrap_up" is under this.
::
++  max-wrap-up  .~0.5
::  The most a digest may take as an encoded JSON string; a longer one is
::  not sent, and the turn keeps its usual limit.
::
++  max-state  65.536
::  The steps a digest shows, and how much of each part it keeps, in
::  characters
::
++  window  24
++  max-request  700
++  max-assistant  180
++  max-args  260
++  max-result  320
::  $check: a check of checkpoint .at, sent with the turn request after
::  one answer fewer than .at
::
::  .verdict is ~ until its answer arrives, then whether the turn may
::  continue past .at.
::
+$  check  [at=@ud id=@uv sent=@da verdict=(unit ?)]
::  $grant: what a turn's input has been granted
::
::  answers that may call tools, the count at which its last step's request
::  was sent, and its check.
::
+$  grant  [input=input-id:h granted=@ud wrapped=(unit @ud) check=(unit check)]
::  +cap: the most answers a turn gets, by whether it is eligible for checks
::
++  cap
  |=  eligible=?
  ^-  @ud
  ?:(eligible ceiling max-steps:hl)
::  +held: .entry if it is .input's, else a new input's grant
::
++  held
  |=  [entry=(unit grant) input=input-id:h]
  ^-  grant
  ?:  &(?=(^ entry) =(input input.u.entry))  u.entry
  [input max-steps:hl ~ ~]
::  +bounds: a turn's step limits under .cap and .grant. A turn that is
::  not eligible has its usual limits, whatever it holds.
::
++  bounds
  |=  [cap=@ud =grant]
  ^-  bounds:hl
  ?:  (lte cap max-steps:hl)  fixed-bounds:hl
  [granted.grant cap wrapped.grant]
::  +boundary: whether the turn request after .since answers is the last
::  step, and .given after choosing. At a checkpoint, a "continue" recorded
::  for it grants another stage; without one the request is the last step.
::  A grant never moves once a last step's request has been sent.
::
++  boundary
  |=  [cap=@ud given=grant since=@ud]
  ^-  [last=? =grant]
  ?:  (lte cap max-steps:hl)  [(final:hl fixed-bounds:hl since) given]
  =?  given
      ?&  =(since granted.given)
          ?=(~ wrapped.given)
          (lth granted.given cap)
          ?=(^ check.given)
          =(granted.given at.u.check.given)
          =(`& verdict.u.check.given)
      ==
    given(granted (add stage granted.given), check ~)
  ?.  (final:hl (bounds cap given) since)  [| given]
  [& given(wrapped `since)]
::  +due: the checkpoint to ask about with the turn request after .since
::  answers, when it is the request for the answer just before one
::
++  due
  |=  [cap=@ud =grant since=@ud]
  ^-  (unit @ud)
  ?.  ?&  (lth granted.grant cap)
          ?=(~ wrapped.grant)
          =(+(since) granted.grant)
          !&(?=(^ check.grant) =(granted.grant at.u.check.grant))
      ==
    ~
  `granted.grant
::  +record: .given with check .id answered, and whether the answer came
::  before the checkpoint's request was chosen; ~ if .given awaits no such
::  answer. A late "continue" is kept as no verdict.
::
++  record
  |=  [given=grant id=@uv continue=?]
  ^-  (unit [in-time=? =grant])
  ?~  check.given  ~
  ?.  &(=(id id.u.check.given) ?=(~ verdict.u.check.given))  ~
  =/  in-time  ?=(~ wrapped.given)
  `[in-time given(check `u.check.given(verdict `&(in-time continue)))]
::  +question: whether the turn should continue, as the decision model is
::  asked it
::
++  question
  ^-  json
  %+  choice:decisions
    %+  rap  3
    :~  'The agent just hit step 24 of a turn. Based strictly on the tool calls '
        'and tool results (ignoring confident assistant narration), should the '
        'runtime grant more tool steps or tell the agent to wrap up now?'
    ==
  :~  :-  'continue'
      %+  rap  3
      :~  'Recent steps (last 6-10) are producing genuinely new data or advancing '
          'across distinct targets (different URLs, pages, files, items), '
          'recovering cleanly after earlier setup/errors, or looking up/invoking '
          'a final handoff or delivery tool right after finishing the main work.'
      ==
      :-  'wrap_up'
      %+  rap  3
      :~  'Recent steps are looping, stalled on an unchanged gate/page, oscillating '
          'between the same tools/results, returning identical data despite '
          'varying query/page arguments, repeating a dead-end error (403/401/404) '
          'even if interleaved with succeeding calls, or wandering off-topic / '
          'trivially rewriting a finished draft.'
      ==
  ==
::  +request: the check of .state, authorized by .key
::
++  request
  |=  [key=@t state=@t]
  ^-  request:http
  (request:decisions key model state ~[['action' question]])
::  +verdict: whether .answer lets the turn continue, or why it says nothing
::
++  verdict
  |=  =answer:decisions
  ^-  (each ? @t)
  ?:  ?=(%| -.result.answer)  [%| p.result.answer]
  =*  picked  p.result.answer
  ?.  |(=('continue' choice.picked) =('wrap_up' choice.picked))
    [%| 'unknown-choice']
  =/  odds  (wrap-up-odds answer)
  ?~  odds  [%| 'no-probabilities']
  [%& &(=('continue' choice.picked) (lth:rd u.odds max-wrap-up))]
++  wrap-up-odds
  |=  =answer:decisions
  ^-  (unit @rd)
  ?:  ?=(%| -.result.answer)  ~
  (~(get by odds.p.result.answer) 'wrap_up')
::  +state: the digest of .log's latest input to send, or ~ if it is too
::  long to send
::
++  state
  |=  log=(list event:h)
  ^-  (unit @t)
  =/  text  (digest log)
  ?:  (gth (met 3 (en:json:html [%s text])) max-state)  ~
  `text
::  +digest: .log's latest input and its latest +window steps, renumbered
::  from 1, each part's whitespace collapsed and clipped. A result is marked
::  as an error by markers in its own text, not by +is-error:hl.
::
++  digest
  |=  log=(list event:h)
  ^-  @t
  =/  [request=@t steps=(list [text=@t calls=(list tool-call:h) results=(list [@t @t])])]
    (latest log)
  =/  head=(list @t)
    :~  'USER REQUEST:'
        (clip request max-request)
        ''
        (rap 3 'STEPS SO FAR (' (scot %ud (lent steps)) ' steps):' ~)
    ==
  =/  shown=(list (list @t))
    %+  turn  (gulf 1 (lent steps))
    |=  n=@ud
    ^-  (list @t)
    =/  step  (snag (dec n) steps)
    =/  text  (clip text.step max-assistant)
    =/  said=(list @t)
      ?:(=('' text) ~ ~[(rap 3 '  assistant: "' text '"' ~)])
    =/  called=(list @t)
      %+  turn  calls.step
      |=  call=tool-call:h
      ^-  @t
      (rap 3 '  call: ' (clean:utf name.call) '(' (clip args.call max-args) ')' ~)
    =/  returned=(list @t)
      %+  turn  results.step
      |=  [name=@t body=@t]
      ^-  @t
      %+  rap  3
      :~  '  result ['  ?:((failing body) 'err' 'ok')  '] ('  (clean:utf name)
          '): '  (clip body max-result)
      ==
    [(rap 3 'Step ' (scot %ud n) ':' ~) :(weld said called returned)]
  =/  lines=(list @t)  (weld head `(list @t)`(zing shown))
  (rap 3 (join '\0a' lines))
::  +latest: the body of .log's latest input, and the last +window model
::  answers since it in order, each with its text, its calls and the tool
::  results recorded after it
::
++  latest
  |=  log=(list event:h)
  ^-  [@t (list [text=@t calls=(list tool-call:h) results=(list [@t @t])])]
  =|  steps=(list [text=@t calls=(list tool-call:h) results=(list [@t @t])])
  =|  results=(list [@t @t])
  =|  count=@ud
  |-  ^-  [@t (list [text=@t calls=(list tool-call:h) results=(list [@t @t])])]
  ?~  log  ['' steps]
  ?:  ?=(%input-received -.i.log)
    [?:(?=(%user -.item.input.i.log) body.item.input.i.log '') steps]
  ?:  ?=(%input-admitted -.i.log)
    [?:(?=(%user -.item.i.log) body.item.i.log '') steps]
  ?:  ?=(%tool-completed -.i.log)
    $(log t.log, results [[name.i.log body.i.log] results])
  ?.  ?=(%llm-completed -.i.log)  $(log t.log)
  =/  answer=[@t (list tool-call:h)]
    ?:(?=(%assistant -.item.i.log) [body.item.i.log calls.item.i.log] ['' ~])
  =?  steps  (lth count window)  [[-.answer +.answer results] steps]
  $(log t.log, results ~, count +(count))
::  +blank: whether .byte is ASCII whitespace
::
++  blank
  |=  byte=@
  ^-  ?
  |(=(32 byte) =(9 byte) =(10 byte) =(13 byte))
++  lower
  |=  byte=@
  ^-  @
  ?:(&((gte byte 'A') (lte byte 'Z')) (add byte 32) byte)
::  +clip: .text with runs of ASCII whitespace as one space and none at
::  either end, cut to .limit characters with its last three "..." if it is
::  longer
::
::    Only enough of .text is read to tell: four bytes per character at
::    most, and one character more than .limit. Malformed bytes are
::    replacement characters, one each.
::
++  clip
  |=  [text=@t limit=@ud]
  ^-  @t
  =/  len  (met 3 text)
  =/  room  (mul 4 +(limit))
  =|  [at=@ud size=@ud gap=? out=(list @)]
  =/  kept=@
    |-  ^-  @
    ?:  |(=(at len) (gte size room))  (rep 3 (flop out))
    =/  byte  (cut 3 [at 1] text)
    ?:  (blank byte)  $(at +(at), gap &)
    ?:  &(gap !=(0 size))  $(at +(at), size (add 2 size), gap |, out [byte 32 out])
    $(at +(at), size +(size), gap |, out [byte out])
  =/  chars  (decoded:utf kept)
  ?:  (lte (lent chars) limit)  (crip (tufa chars))
  (cat 3 (crip (tufa (scag (sub limit 3) chars))) '...')
::  +failing: whether a tool result reads as an error: it starts with
::  "error", says "isError" is true anywhere, or names an error, an HTTP
::  failure or a timeout near its start; ASCII letters in any case
::
::    Every marker is ASCII, so the searches run on .body's bytes, and only
::    its first characters are decoded.
::
++  failing
  |=  body=@t
  ^-  ?
  =/  len  (met 3 body)
  =/  start=@ud
    =|  at=@ud
    |-  ^-  @ud
    ?:  =(at len)  at
    ?.  (blank (cut 3 [at 1] body))  at
    $(at +(at))
  ?:  =(start len)  |
  ?:  =('error' (rep 3 (turn (rip 3 (cut 3 [start 5] body)) lower)))  &
  ?:  (flagged body)  &
  =/  near=tape
    %+  turn  (scag 160 (decoded:utf (cut 3 [start 644] body)))
    |=(char=@c `@tD`?:((lth char 128) (lower char) 127))
  =/  markers=(list tape)
    ~["\"error\":" "http 401" "http 403" "http 404" "http 500" "timed out"]
  ?|  (lien markers |=(marker=tape ?=(^ (find marker near))))
      ?=(^ (find "failed:" (scag 120 near)))
  ==
::  +flagged: whether .body holds "isError":true, with or without one space
::  after the colon, in any case
::
::    A byte-by-byte search of a large result is slow, so this compares
::    every position at once: each step keeps the positions whose next
::    byte also matches, using whole-atom arithmetic.
::
++  flagged
  |=  body=@t
  ^-  ?
  =/  len  (met 3 body)
  ?:  =(0 len)  |
  =/  ones  (div (dec (bex (mul 8 len))) 0xff)
  =/  marked  (matches body ones (mul 0x80 ones) 0 '"iserror":')
  ?:  =(0 marked)  |
  ?|  !=(0 (matches body ones marked 10 'true'))
      !=(0 (matches body ones marked 10 ' true'))
  ==
::  +matches: of the positions in .hits, those at which .body's bytes from
::  .at on are .marker's, ASCII letters in any case. .ones has a 1 in each
::  byte of .body, and .hits the high bit of each byte at a position.
::
::    A byte of y is zero where the byte matches. Adding 0x7f to its low
::    seven bits sets the high bit unless they are zero, and no carry
::    crosses into the next byte.
::
++  matches
  |=  [body=@t ones=@ hits=@ at=@ud marker=@t]
  ^-  @
  =/  high  (mul 0x80 ones)
  =/  low  (mul 0x7f ones)
  =/  next=@ud  0
  |-  ^-  @
  ?:  |(=(0 hits) =(next (met 3 marker)))  hits
  =/  want  (cut 3 [next 1] marker)
  =/  here  (rsh [3 (add at next)] body)
  =?  here  &((gte want 'a') (lte want 'z'))  (con here (mul 0x20 ones))
  =/  y  (mix here (mul want ones))
  =/  set  (dis high (con y (add (dis y low) low)))
  $(next +(next), hits (dis hits (mix high set)))
--
