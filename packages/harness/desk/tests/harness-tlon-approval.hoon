/-  t=harness-tlon, c=channels, d=story, g=groups, hc=harness-command
/+  *test, ask=harness-tlon-approval, story=harness-tlon-story
|%
++  room  `nest:c`[%chat ~lux %test]
++  two
  ^-  approvals:t
  =/  one  (open:ask *approvals:t 'd1234' [~dev [%place ~] ~2026.9.9])
  (open:ask one 'c5678' [~dev [%place `room] ~2026.9.9])
::  The ship's DM and one channel are two places, each with one request.
::
++  test-a-request-is-found-by-ship-and-place-and-by-id
  ;:  weld
      (expect-eq !>(`'d1234') !>((find:ask two ~dev ~)))
      (expect-eq !>(`'c5678') !>((find:ask two ~dev `room)))
      (expect-eq !>(~) !>((find:ask two ~bus ~)))
      (expect-eq !>(`[~dev [%place `room] ~2026.9.9]) !>((~(get by by-id:two) 'c5678')))
  ==
++  test-closing-a-request-removes-it-by-id-and-by-place
  =/  closed  (close:ask two 'd1234')
  ;:  weld
      (expect-eq !>(~(key by by-id.closed)) !>((silt ~['c5678'])))
      %+  expect-eq
        !>(~(key by by-topic.closed))
      !>((silt `(list [@p topic:t])`~[[~dev %place `room]]))
      (expect-eq !>(closed) !>((close:ask closed 'd1234')))
  ==
++  test-keeping-some-requests-drops-the-rest-from-both-indexes
  =/  kept  (keep:ask two |=(=approval:t =([%place ~] topic.approval)))
  %+  expect-eq
    !>(kept)
  !>(`approvals:t`[(my ~[['d1234' [~dev [%place ~] ~2026.9.9]]]) (my ~[[[~dev %place ~] 'd1234']]) ~])
::  ~dev's DM request opened a second before its channel request.
::
++  staggered
  ^-  approvals:t
  =/  one  (open:ask *approvals:t 'd1234' [~dev [%place ~] ~2026.9.9])
  (open:ask one 'c5678' [~dev [%place `room] ~2026.9.9..00.00.01])
++  test-a-request-expires-48-hours-after-it-opened-and-one-a-second-younger-is-kept
  ;:  weld
      %+  expect-eq
        !>(`(list [@t approval:t])`~[['d1234' [~dev [%place ~] ~2026.9.9]]])
      !>((expired:ask staggered ~2026.9.11))
      %+  expect-eq
        !>(`(list [@t approval:t])`~)
      !>((expired:ask staggered ~2026.9.10..23.59.59))
      (expect-eq !>((close:ask staggered 'd1234')) !>((live:ask staggered ~2026.9.11)))
      (expect-eq !>(staggered) !>((live:ask staggered ~2026.9.10..23.59.59)))
  ==
++  test-the-next-expiry-is-the-oldest-requests
  ;:  weld
      (expect-eq !>(`~2026.9.11) !>((next-expiry:ask staggered)))
      %+  expect-eq
        !>(`~2026.9.11..00.00.01)
      !>((next-expiry:ask (close:ask staggered 'd1234')))
      (expect-eq !>(~) !>((next-expiry:ask *approvals:t)))
  ==
++  test-a-ships-requests-are-counted-across-its-places
  =/  more  (open:ask staggered 'd9999' [~bus [%place ~] ~2026.9.9])
  ;:  weld
      (expect-eq !>(2) !>((held:ask more ~dev)))
      (expect-eq !>(1) !>((held:ask more ~bus)))
      (expect-eq !>(0) !>((held:ask more ~bel)))
  ==
::  As OpenClaw's: one notice per ten minutes.
::
++  test-the-full-queue-notice-is-sent-at-most-once-per-ten-minutes
  =/  told=(list notice:t)  ~[[0 ~2026.9.9 'approval-cap' ~dev '~dev' '100']]
  =/  other=(list notice:t)  ~[[0 ~2026.9.9 'permission-denied' ~dev '~dev' 'x']]
  ;:  weld
      (expect-eq !>(&) !>((full-allowed:ask ~2026.9.9 ~)))
      (expect-eq !>(&) !>((full-allowed:ask ~2026.9.9 other)))
      (expect-eq !>(|) !>((full-allowed:ask ~2026.9.9..00.09.59 told)))
      (expect-eq !>(&) !>((full-allowed:ask ~2026.9.9..00.10.00 told)))
      %+  expect-eq
        !>('Pending approval queue is full (100). New requests are dropped until existing ones are approved, denied, or blocked.')
      !>((full-text:ask 100))
  ==
::  As OpenClaw's: the initial of a DM, a channel or a group and four hex
::  digits, never an id that is already open.
::
++  test-request-ids-are-short-and-unique-among-open-requests
  =/  first  (fresh-id:ask *approvals:t [%place ~] 0v1)
  =/  taken  (open:ask *approvals:t first [~dev [%place ~] ~2026.9.9])
  =/  second  (fresh-id:ask taken [%place ~] 0v1)
  =/  channel  (fresh-id:ask *approvals:t [%place `room] 0v1)
  =/  group  (fresh-id:ask *approvals:t [%group ~lux %club] 0v1)
  ;:  weld
      (expect-eq !>(5) !>((met 3 first)))
      (expect-eq !>('d') !>((cut 3 [0 1] first)))
      (expect-eq !>('c') !>((cut 3 [0 1] channel)))
      (expect-eq !>('g') !>((cut 3 [0 1] group)))
      (expect !>(?=(^ (rush (rsh 3 first) (star hit)))))
      (expect !>(!=(first second)))
      (expect-eq !>(5) !>((met 3 second)))
  ==
::  A hundred characters, not bytes: a multibyte character is never split.
::
++  test-a-preview-keeps-the-first-hundred-characters
  =/  long  (crip (reap 150 'a'))
  =/  wide  (crip (weld (reap 99 'a') "éé"))
  ;:  weld
      (expect-eq !>((crip (reap 100 'a'))) !>((preview:ask long)))
      (expect-eq !>((crip (weld (reap 99 'a') "é"))) !>((preview:ask wide)))
      (expect-eq !>('short') !>((preview:ask 'short')))
      ::  On one line, without a direction override
      %+  expect-eq  !>('a bc')
      !>((preview:ask (rap 3 'a\0ab' (crip (tufa ~[^-(@c ^-(@ 0x202e))])) 'c' ~)))
  ==
::  An id as typed, and none when absent; a token after the id, as a
::  button sends, is the request's. Text after the id that is no token
::  names the command without reading as it, and gets its usage. Other
::  commands and ordinary text are not the hand's.
::
++  test-the-approval-commands-are-read-with-their-id-and-token
  ;:  weld
      (expect-eq !>(`[%& %allow `'d1234' ~]) !>((read-hand:ask '/allow d1234')))
      (expect-eq !>(`[%& %reject `'c5678' ~]) !>((read-hand:ask '  /reject   c5678 ')))
      (expect-eq !>(`[%& %ban `'D1234' ~]) !>((read-hand:ask '/ban D1234')))
      (expect-eq !>(`[%& %allow ~ ~]) !>((read-hand:ask '/allow')))
      (expect-eq !>(`[%& %allow `'d1234' `0v1.2abcd]) !>((read-hand:ask '/allow d1234 0v1.2abcd')))
      (expect-eq !>(`[%& %allow `'d1234' `0v1.2abcd]) !>((read-hand:ask '/allow\0ad1234\090v1.2abcd')))
      (expect-eq !>(`[%| %ban]) !>((read-hand:ask '/ban d1 d2')))
      (expect-eq !>(`[%| %allow]) !>((read-hand:ask '/allow d1234 ~dev')))
      (expect-eq !>(`[%| %ban]) !>((read-hand:ask '/ban d1234 dev')))
      (expect-eq !>(~) !>((read-hand:ask '/allowed d1234')))
      (expect-eq !>(~) !>((read-hand:ask '/help')))
      (expect-eq !>(~) !>((read-hand:ask '/help me')))
      (expect-eq !>(~) !>((read-hand:ask 'allow d1234')))
      (expect-eq !>(~) !>((read-hand:ask '/Allow d1234')))
  ==
::  +hand-commands:hc, which the bot tells people about, declares every hand
::  command and no others: each name alone reads as that command, or names
::  it without reading as it.
::
++  kinds
  ^-  (list hand-name:ask)
  ~[%allow %reject %ban %pending %banned %unban %revoke %owner-listen]
++  test-the-command-list-names-every-hand-command
  =/  names  (turn hand-commands:hc |=(=command-entry:hc name.command-entry))
  ;:  weld
      %-  expect
      !>  %+  levy  names
          |=  name=@tas
          =/  read  (read-hand:ask (cat 3 '/' name))
          ?|  =(`[%| name] read)
              &(?=([~ %& *] read) =(name -.p.u.read))
          ==
      (expect-eq !>(`(list @tas)`(sort `(list @tas)`kinds aor)) !>((sort names aor)))
  ==
::  The listings take nothing after them; an unban's ship is read with or
::  without its sig, in any case. Anything else after either names the
::  command without reading as it.
::
++  test-the-listings-and-unban-are-read-with-their-ship
  ;:  weld
      (expect-eq !>(`[%& %pending ~]) !>((read-hand:ask ' /pending ')))
      (expect-eq !>(`[%& %banned ~]) !>((read-hand:ask '/banned')))
      (expect-eq !>(`[%| %pending]) !>((read-hand:ask '/pending d1234')))
      (expect-eq !>(`[%| %banned]) !>((read-hand:ask '/banned ~dev')))
      (expect-eq !>(`[%& %unban ~sampel-palnet]) !>((read-hand:ask '/unban ~sampel-palnet')))
      (expect-eq !>(`[%& %unban ~dev]) !>((read-hand:ask '/unban  Dev ')))
      (expect-eq !>(`[%| %unban]) !>((read-hand:ask '/unban')))
      (expect-eq !>(`[%| %unban]) !>((read-hand:ask '/unban ~dev ~bus')))
      (expect-eq !>(`[%| %unban]) !>((read-hand:ask '/unban d1234')))
  ==
::  A revoke's ship, then dm or a channel's nest, if any; as a grant's
::  place, dm is ~ and no place is none.
::
++  test-a-revoke-is-read-with-its-ship-and-place
  =/  room=nest:c  [%chat ~lux %test]
  ;:  weld
      (expect-eq !>(`[%& %revoke ~nec ~]) !>((read-hand:ask '/revoke ~nec')))
      (expect-eq !>(`[%& %revoke ~nec `%dm]) !>((read-hand:ask '/revoke nec dm')))
      (expect-eq !>(`[%& %revoke ~nec `room]) !>((read-hand:ask '/revoke ~nec chat/~lux/test')))
      (expect-eq !>(`[%| %revoke]) !>((read-hand:ask '/revoke')))
      (expect-eq !>(`[%| %revoke]) !>((read-hand:ask '/revoke ~nec dm/~lux')))
      (expect-eq !>(`[%| %revoke]) !>((read-hand:ask '/revoke ~nec dm extra')))
      (expect-eq !>(`(unit place:t)`~) !>((revoke-place:ask ~)))
      (expect-eq !>(`(unit place:t)``~) !>((revoke-place:ask `%dm)))
      (expect-eq !>(`(unit place:t)```room) !>((revoke-place:ask `room)))
  ==
::  OpenClaw's usage where it has one, else the declared arguments.
::
++  test-a-command-that-does-not-read-is-answered-with-its-usage
  ;:  weld
      (expect-eq !>('Usage: /unban ~ship-name') !>((usage:ask %unban)))
      (expect-eq !>('Usage: /revoke ~ship-name') !>((usage:ask %revoke)))
      %+  expect-eq  !>('Usage: /owner-listen <channel-nest|all> [on|off]')
      !>((usage:ask %owner-listen))
      (expect-eq !>('Usage: /pending') !>((usage:ask %pending)))
      (expect-eq !>('Usage: /banned') !>((usage:ask %banned)))
      %+  expect-eq  !>('Usage: /allow [request id] [button token]')
      !>((usage:ask %allow))
  ==
::  Exact first, then the one id the text begins, case as typed; no id is
::  the only open request, and none of several. With a token, the exact id
::  of the request that token was made for only.
::
++  test-an-order-finds-its-request-as-openclaw-does
  =/  three  (open:ask staggered 'c5699' [~bus [%place `room] ~2026.9.9..00.00.02])
  =/  one  (open:ask *approvals:t 'c5699' [~bus [%place `room] ~2026.9.9..00.00.02])
  =/  dm  (button-token:ask 'd1234' [~dev [%place ~] ~2026.9.9])
  =/  older  (button-token:ask 'd1234' [~dev [%place ~] ~2026.9.8])
  ;:  weld
      (expect-eq !>(`['d1234' [~dev [%place ~] ~2026.9.9]]) !>((pick:ask three `'d1234' ~)))
      (expect-eq !>(`['d1234' [~dev [%place ~] ~2026.9.9]]) !>((pick:ask three `'d1' ~)))
      (expect-eq !>(~) !>((pick:ask three `'c56' ~)))
      (expect-eq !>(~) !>((pick:ask three `'D1234' ~)))
      (expect-eq !>(~) !>((pick:ask three `'d9999' ~)))
      (expect-eq !>(~) !>((pick:ask three ~ ~)))
      (expect-eq !>(`['c5699' [~bus [%place `room] ~2026.9.9..00.00.02]]) !>((pick:ask one ~ ~)))
      (expect-eq !>(~) !>((pick:ask *approvals:t ~ ~)))
      (expect-eq !>(`['d1234' [~dev [%place ~] ~2026.9.9]]) !>((pick:ask three `'d1234' `dm)))
      (expect-eq !>(~) !>((pick:ask three `'d1234' `older)))
      (expect-eq !>(~) !>((pick:ask three `'d1' `dm)))
  ==
++  test-several-open-requests-are-listed-oldest-first
  %+  expect-eq
    !>  %-  text-to-story:story
        %+  rap  3
        :~  'More than one approval is pending. Send the command again with an ID:'
            '\0ad1234 ~dev dm/~dev'
            '\0ac5678 ~dev chat/~lux/test'
        ==
  !>((choices:ask staggered))
++  test-the-replies-to-the-owner-are-openclaws
  =/  room  (channel-label:ask [%chat ~lux %test] `['Room' ~])
  =/  bare  (channel-label:ask [%chat ~lux %test] ~)
  =/  reads  |=(text=@t (text-to-story:story text))
  ;:  weld
      %+  expect-eq
        !>((reads 'Approved DM access for ~dev. They will be able to message the bot.'))
      !>((confirmation:ask %allow ~dev ~))
      %+  expect-eq
        !>((reads 'Approved ~dev for Room (chat/~lux/test). They will be able to interact in this channel.'))
      !>((confirmation:ask %allow ~dev `room))
      (expect-eq !>((reads 'Denied DM request from ~dev.')) !>((confirmation:ask %reject ~dev ~)))
      %+  expect-eq
        !>((reads 'Denied ~dev for chat/~lux/test.'))
      !>((confirmation:ask %reject ~dev `bare))
      %+  expect-eq
        !>((reads 'Blocked ~dev. They will no longer be able to contact the bot.'))
      !>((confirmation:ask %ban ~dev `bare))
      (expect-eq !>('No pending approval found for ID: #d1234') !>((unknown:ask `'d1234')))
      (expect-eq !>('No pending approval found.') !>((unknown:ask ~)))
      %+  expect-eq
        !>('Could not block ~dev: block failed. Request stays pending, try again.')
      !>((block-failed:ask ~dev))
  ==
++  test-a-channel-is-named-by-its-titles-and-nest-as-openclaw-names-it
  =/  label
    |=  named=(unit [channel=@t group=(unit @t)])
    (paragraphs:story ~[(channel-label:ask [%chat ~lux %test] named)])
  =/  reads  |=(text=@t (text-to-story:story text))
  ;:  weld
      (expect-eq !>((reads 'chat/~lux/test')) !>((label ~)))
      (expect-eq !>((reads 'chat/~lux/test')) !>((label `['test' ~])))
      (expect-eq !>((reads 'Room (chat/~lux/test)')) !>((label `['Room' ~])))
      (expect-eq !>((reads 'Lux (chat/~lux/test)')) !>((label `['test' `'Lux'])))
      (expect-eq !>((reads 'Room in Lux (chat/~lux/test)')) !>((label `['Room' `'Lux'])))
      ::  A host's title, and a name that is not a term, are text.
      %+  expect-eq
        !>(~[[%inline ~['[x](y) (chat/' [%ship ~lux] '/a*b*)']]])
      !>((paragraphs:story ~[(channel-label:ask [%chat ~lux ^-(@tas ^-(@ 'a*b*'))] `['[x](y)' ~])]))
  ==
++  test-a-group-is-named-by-its-title-and-flag-as-openclaw-names-it
  =/  label
    |=  title=(unit @t)
    (paragraphs:story ~[(group-label:ask [~lux %club] title)])
  =/  reads  |=(text=@t (text-to-story:story text))
  ;:  weld
      (expect-eq !>((reads '~lux/club')) !>((label ~)))
      (expect-eq !>((reads '~lux/club')) !>((label `'~lux/club')))
      (expect-eq !>((reads 'Club (~lux/club)')) !>((label `'Club')))
  ==
++  test-the-replies-to-a-group-request-are-openclaws
  =/  club  (group-label:ask [~lux %club] `'Club')
  =/  bare  (group-label:ask [~lux %club] ~)
  =/  reads  |=(text=@t (text-to-story:story text))
  ;:  weld
      %+  expect-eq
        !>((reads 'Approved group invite from ~dev to Club (~lux/club). Joining group...'))
      !>((group-confirmation:ask %allow ~dev club))
      %+  expect-eq
        !>((reads 'Denied group invite from ~dev to ~lux/club.'))
      !>((group-confirmation:ask %reject ~dev bare))
      %+  expect-eq
        !>((reads 'Could not decline ~lux/club: invite decline failed. Request stays pending, try again.'))
      !>((decline-failed:ask [~lux %club]))
      %+  expect-eq
        !>((reads 'Could not join ~lux/club: invite accept failed. Request stays pending, try again.'))
      !>((join-failed:ask [~lux %club]))
      %+  expect-eq
        !>((reads 'Blocked ~dev, but could not submit the decline for ~lux/club. Request stays pending, try again.'))
      !>((ban-decline-failed:ask ~dev [~lux %club]))
      %+  expect-eq
        !>((reads 'Could not decline ~lux/club after its request expired: invite decline failed. The invite stays on the ship.'))
      !>((expiry-decline-failed:ask [~lux %club]))
      %+  expect-eq
        !>((reads 'Pending requests (1):\0a\0a  #g1234 - Group invite from ~dev to Club (~lux/club)\0a\0aUse /allow, /reject, or /ban with the ID.'))
      !>((pending-text:ask ~[['g1234' [~dev [%group ~lux %club] ~2026.9.9] `club]] 1))
  ==
::  A host's text is one line of what a client shows, its line breaks and
::  separators spaces and its direction controls gone.
::
++  test-a-hosts-text-is-shown-on-one-line
  =/  sep  |=(code=@ (crip (tufa ~[^-(@c code)])))
  ;:  weld
      (expect-eq !>('a b c d e f') !>((bounded:ask (rap 3 'a\0ab\0dc' (sep 0x2028) 'd' (sep 0x85) 'e\7ff' ~))))
      (expect-eq !>('a b') !>((bounded:ask (rap 3 'a' (sep 0x2029) 'b' ~))))
      %+  expect-eq
        !>('RoomABC')
      !>((bounded:ask (rap 3 'Room' (sep 0x202e) 'A' (sep 0x2066) 'B' (sep 0x200f) 'C' (sep 0x61c) ~)))
      (expect-eq !>('x y') !>((squeezed:ask 'x\0ay')))
      (expect-eq !>('é') !>((bounded:ask 'é')))
  ==
::  Characters, not bytes, are counted, as a client's decoder counts them,
::  each byte of a malformed sequence a replacement character.
::
++  test-a-hosts-text-is-cut-on-what-a-client-shows
  =/  fffd  (crip (tufa ~[^-(@c ^-(@ 0xfffd))]))
  =/  marks  |=(n=@ud (rap 3 (reap n fffd)))
  =/  e  (snag 0 (tuba "é"))
  ;:  weld
      (expect-eq !>((crip (reap 80 'a'))) !>((bounded:ask (crip (reap 80 'a')))))
      (expect-eq !>((cat 3 (crip (reap 77 'a')) '...')) !>((bounded:ask (crip (reap 81 'a')))))
      %+  expect-eq
        !>((cat 3 (crip (tufa (reap 77 e))) '...'))
      !>((bounded:ask (crip (tufa (reap 81 e)))))
      (expect-eq !>((cat 3 (marks 77) '...')) !>((bounded:ask (rep 3 (reap 81 0x80)))))
      (expect-eq !>((rap 3 (marks 38) '...' (marks 39) ~)) !>((squeezed:ask (rep 3 (reap 400 0x80)))))
      ::  A truncated sequence, an overlong form and a surrogate
      (expect-eq !>((rap 3 'a' (marks 2) 'b' ~)) !>((bounded:ask (rap 3 'a' 0x82e2 'b' ~))))
      (expect-eq !>((marks 2)) !>((bounded:ask ^-(@ 0xafc0))))
      (expect-eq !>((marks 3)) !>((bounded:ask ^-(@ 0x80.a0ed))))
      %+  expect-eq
        !>((rap 3 'a' (crip (tufa ~[^-(@c ^-(@ 0x1.f600))])) 'b' ~))
      !>((bounded:ask (rap 3 'a' 0x8098.9ff0 'b' ~)))
  ==
::  Two untitled channels on one host, alike but for their ends, are named
::  apart, by the start and the end of their nests.
::
++  test-long-nests-that-differ-at-the-end-get-different-labels
  =/  stem  (reap 200 'a')
  =/  label
    |=  last=@t
    =/  name  ^-(@tas ^-(@ (crip (snoc stem last))))
    (paragraphs:story ~[(channel-label:ask [%chat ~lux name] ~)])
  ;:  weld
      (expect-eq !>(|) !>(=((label 'b') (label 'c'))))
      %+  expect-eq
        !>  :~  :-  %inline
                :~  'chat/'  [%ship ~lux]
                    (rap 3 '/' (crip (reap 28 'a')) '...' (crip (snoc (reap 38 'a') 'b')) ~)
            ==  ==
      !>((label 'b'))
  ==
::  A message's preview is cut on its characters, without crashing on a
::  tab or a malformed byte, which the UTF-8 decoder crashes on.
::
++  test-a-preview-is-cut-without-crashing
  ;:  weld
      (expect-eq !>('a b') !>((preview:ask 'a\09b')))
      (expect-eq !>((crip (tufa ~[^-(@c ^-(@ 0xfffd))]))) !>((preview:ask ^-(@ 0xff))))
  ==
::  Names a remote group's host could give it, which %groups does not check,
::  to make a reply show a link, an image, a table, a mention, formatting,
::  another line or reversed text, or run past eighty characters
::
++  hostile-names
  ^-  (list @t)
  :~  '[Tap](https://evil.example)'
      'x\0a![a](https://evil.example/a.png)\0a'
      'a ~zod b'
      '**x**'
      '| a | b |\0a|---|---|\0a| [x](https://evil.example) | c |'
      (rap 3 'Room' 0xa8.80e2 'Next' ~)
      (rap 3 'Room' 0xae.80e2 'ABC' ~)
      (rep 3 (reap 400 0x80))
  ==
::  Whether .reply is one paragraph of text on one line, its only mention
::  the group's host ~lux
::
++  plain
  |=  reply=story:d
  ^-  ?
  ?.  ?=([[%inline *] ~] reply)  |
  %+  levy  p.i.reply
  |=  =inline:d
  ?@  inline  (levy (trip inline) |=(c=@ (gte c 32)))
  =([%ship ~lux] inline)
::  The replies that name a group by its flag, a bare command's list
::  included, show a host's name for it as text on one line.
::
++  test-the-replies-that-name-a-group-show-its-name-as-written
  %-  zing
  %+  turn  hostile-names
  |=  raw=@t
  =/  =flag:g  [~lux ^-(@tas ^-(@ raw))]
  =/  pending  (open:ask *approvals:t 'g1' [~dev [%group flag] ~2026.9.9])
  =.  pending  (open:ask pending 'd1' [~dev [%place ~] ~2026.9.9..00.00.01])
  ;:  weld
      (expect-eq !>(&) !>((plain (decline-failed:ask flag))))
      (expect-eq !>(&) !>((plain (join-failed:ask flag))))
      (expect-eq !>(&) !>((plain (expiry-decline-failed:ask flag))))
      (expect-eq !>(&) !>((plain (group-confirmation:ask %allow ~lux (group-label:ask flag ~)))))
      %+  expect-eq  !>(&)
      !>  =/  reply  (ban-decline-failed:ask ~lux flag)
          (plain reply)
      %+  expect-eq  !>(&)
      !>  =/  reply  (choices:ask pending)
          ?&  ?=([[%inline *] ~] reply)
              %+  levy  p.i.reply
              |=  =inline:d
              ?@  inline  (levy (trip inline) |=(c=@ (gte c 32)))
              ?=(?(%ship %break) -.inline)
          ==
  ==
::  The target comes first and the action second, and nothing else is the
::  command: OpenClaw's swapped and listing forms are not read, nor is a DM.
::  `all`, `on` and `off` are lower case.
::
++  test-owner-listen-is-read-target-first
  =/  room=nest:c  [%chat ~lux %test]
  =/  usage  `[%| %owner-listen]
  ;:  weld
      (expect-eq !>(`[%& %owner-listen %all ~]) !>((read-hand:ask '/owner-listen all')))
      (expect-eq !>(`[%& %owner-listen %all `&]) !>((read-hand:ask '/owner-listen all on')))
      (expect-eq !>(`[%& %owner-listen %all `|]) !>((read-hand:ask ' /owner-listen all  off ')))
      %+  expect-eq  !>(`[%& %owner-listen room ~])
      !>((read-hand:ask '/owner-listen chat/~lux/test'))
      %+  expect-eq  !>(`[%& %owner-listen [%diary ~lux %notes] `|])
      !>((read-hand:ask '/owner-listen diary/~lux/notes off'))
      %+  expect-eq  !>(`[%& %owner-listen [%heap ~lux %pics] `&])
      !>((read-hand:ask '/owner-listen heap/~lux/pics on'))
      %+  expect-eq  !>(`[%& %owner-listen room `&])
      !>((read-hand:ask '/owner-listen chat/~lux/test on'))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen ALL Off')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen chat/~lux/test OFF')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen all on now')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen all maybe')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen list')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen status')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen on all')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen off chat/~lux/test')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen on')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen dm')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen dm off')))
      (expect-eq !>(usage) !>((read-hand:ask '/owner-listen chat/~lux off')))
  ==
::  The switch's lines are OpenClaw's; the channels the owner chose off,
::  then those it chose on, follow the switch's line, sorted, each nest as
::  /owner-listen reads it back, and a section with none is left out. A
::  channel's reply says whether the owner is heard there and never says
::  off after on.
::
++  test-the-owner-listen-replies
  =/  room=nest:c  [%chat ~lux %test]
  =/  text  |=(reply=story:d (story-to-text:story reply))
  =/  on  'Owner-listen is on in chat/~lux/test.'
  =/  off  'Owner-listen is off in chat/~lux/test.'
  =/  global  'Owner-listen is off for all channels.'
  ;:  weld
      (expect-eq !>('Global owner-listen: on.') !>((text (listening:ask & ~))))
      (expect-eq !>('Global owner-listen: off.') !>((text (listening:ask | ~))))
      %+  expect-eq
        !>('Global owner-listen: on.\0aOff in:\0a• chat/~lux/b\0a• heap/~lux/a')
      !>((text (listening:ask & (my `(list [p=nest:c q=?])`~[[[%heap ~lux %a] |] [[%chat ~lux %b] |]]))))
      %+  expect-eq
        !>('Global owner-listen: off.\0aOn in:\0a• chat/~wes/c')
      !>((text (listening:ask | (my `(list [p=nest:c q=?])`~[[[%chat ~wes %c] &]]))))
      %+  expect-eq
        !>('Global owner-listen: on.\0aOff in:\0a• chat/~lux/b\0aOn in:\0a• chat/~wes/c')
      !>((text (listening:ask & (my `(list [p=nest:c q=?])`~[[[%chat ~wes %c] &] [[%chat ~lux %b] |]]))))
      (expect-eq !>('Global owner-listen is now on.') !>((listen-set:ask &)))
      (expect-eq !>('Global owner-listen is now off.') !>((listen-set:ask |)))
      ::  <nest> on, under the switch on and then off
      (expect-eq !>(on) !>((text (channel-listening:ask room `& & &))))
      %+  expect-eq
        !>  'Owner-listen is on in chat/~lux/test, but off for all channels. Send /owner-listen all on.'
      !>((text (channel-listening:ask room `& | |)))
      ::  <nest> off, whatever the switch
      (expect-eq !>(off) !>((text (channel-listening:ask room `| & |))))
      (expect-eq !>(off) !>((text (channel-listening:ask room `| | |))))
      ::  <nest>: heard, unheard under the switch on, and the switch off
      (expect-eq !>(on) !>((text (channel-listening:ask room ~ & &))))
      (expect-eq !>(off) !>((text (channel-listening:ask room ~ & |))))
      (expect-eq !>(global) !>((text (channel-listening:ask room ~ | |))))
      %+  expect-eq  !>('Usage: /owner-listen <channel-nest|all> [on|off]')
      !>(listen-usage:ask)
  ==
::  A reply that names a nest names its host as text, as /owner-listen
::  reads it back, never as a mention a client could show by nickname.
::
++  test-the-owner-listen-replies-name-a-nest-without-a-mention
  =/  room=nest:c  [%chat ~lux %test]
  =/  mentionless
    |=  =story:d
    ^-  ?
    %+  levy  story
    |=  =verse:d
    ?.  ?=(%inline -.verse)  |
    (levy p.verse |=(=inline:d |(?=(@ inline) ?=(%break -.inline))))
  ;:  weld
      (expect-eq !>(&) !>((mentionless (listening:ask & (my ~[[room |] [[%chat ~wes %c] &]])))))
      (expect-eq !>(&) !>((mentionless (channel-listening:ask room `& & &))))
      (expect-eq !>(&) !>((mentionless (channel-listening:ask room `& | |))))
      (expect-eq !>(&) !>((mentionless (channel-listening:ask room `| & |))))
  ==
::  The components of a card's A2UI update, by id
::
++  parts
  |=  blob=@t
  ^-  (list [id=@t (map @t json)])
  =/  field
    |=  [=json key=@t]
    ^-  ^json
    ?>  ?=(%o -.json)
    (~(got by p.json) key)
  =/  parsed  (need (de:json:html blob))
  ?>  ?=([%a * ~] parsed)
  =/  messages  (field i.p.parsed 'messages')
  ?>  ?=([%a * * ~] messages)
  =/  update  (field i.t.p.messages 'updateComponents')
  ?>  ?=(%o -.update)
  =/  all  (~(got by p.update) 'components')
  ?>  ?=(%a -.all)
  %+  turn  p.all
  |=  c=json
  ?>  ?=(%o -.c)
  [(so:dejs:format (~(got by p.c) 'id')) p.c]
::  Each button of a card, in order: its id, the line and the status the
::  app shows once it is used, and its tone
::
++  hints
  |=  blob=@t
  ^-  (list [id=@t result=@t status=@t tone=(unit @t)])
  %+  murn  (parts blob)
  |=  [id=@t c=(map @t json)]
  ?.  =(`[%s 'Button'] (~(get by c) 'component'))  ~
  =/  tone  (~(get by c) 'tone')
  :^  ~  id  (so:dejs:format (~(got by c) 'resultLabel'))
  [(so:dejs:format (~(got by c) 'statusLabel')) ?~(tone ~ `(so:dejs:format u.tone))]
::  The owner answers a DM, a channel or a group request card: each of
::  Allow, Reject and Block carries the line that replaces the buttons and
::  the card's status, Block is red, and the eyebrow is the kicker the
::  status is shown beside.
::
++  test-card-hints
  =/  hinted
    |=  [=topic:t =named:ask]
    (hints blob:(card:ask 'x1234' [~dev topic ~2026.9.9] named ~))
  =/  eyebrow
    (~(got by (malt (parts blob:(card:ask 'x1234' [~dev [%place ~] ~2026.9.9] [%dm ~] ~)))) 'eyebrow')
  ;:  weld
      (expect-eq !>(`[%s 'kicker']) !>((~(get by eyebrow) 'role')))
      (expect-eq !>(`[%s 'caption']) !>((~(get by eyebrow) 'variant')))
      %+  expect-eq
        !>  :~  ['allow' 'You allowed ~dev to DM the bot.' 'Allowed' ~]
                ['reject' 'You rejected ~dev\'s request.' 'Rejected' ~]
                ['ban' 'You blocked ~dev.' 'Blocked' `'destructive']
            ==
      !>((hinted [%place ~] [%dm ~]))
      %+  expect-eq
        !>  :~  ['allow' 'You let the bot reply to ~dev in Room.' 'Allowed' ~]
                ['reject' 'You rejected ~dev\'s request.' 'Rejected' ~]
                ['ban' 'You blocked ~dev.' 'Blocked' `'destructive']
            ==
      !>((hinted [%place `room] [%channel 'Room' `'Lux']))
      %+  expect-eq
        !>  :~  ['allow' 'You let the bot join Club.' 'Allowed' ~]
                ['reject' 'You declined the invite to Club.' 'Rejected' ~]
                ['ban' 'You blocked ~dev.' 'Blocked' `'destructive']
            ==
      !>((hinted [%group ~lux %club] [%group [~lux %club] `'Club']))
  ==
::  /pending lists a DM, a channel and a group request: every row's Allow,
::  Reject and Block carry their own line, status and tone, and each row
::  is a card of its own, with no divider between them, so the app
::  replaces only the answered row's buttons. The card has no kicker.
::
++  test-pending-hints
  =/  shown=(list [id=@t =approval:t where=(unit (list inline:d))])
    :~  ['d1234' [~dev [%place ~] ~2026.9.9] ~]
        ['c5678' [~dev [%place `room] ~2026.9.9] `(channel-label:ask room `['Room' `'Lux'])]
        ['g9abc' [~dev [%group ~lux %club] ~2026.9.9] `(group-label:ask [~lux %club] `'Club')]
    ==
  =/  blob  (pending-card:ask shown)
  =/  by-id  (malt (parts blob))
  =/  framed
    |=  prefix=@t
    =/  c  (~(got by by-id) (cat 3 prefix 'Card'))
    [(~(got by c) 'component') (~(got by c) 'child')]
  ;:  weld
      %+  expect-eq
        !>  :~  ['item0Allow' 'You allowed ~dev.' 'Allowed' ~]
                ['item0Reject' 'You rejected ~dev\'s request.' 'Rejected' ~]
                ['item0Block' 'You blocked ~dev.' 'Blocked' `'destructive']
                ['item1Allow' 'You allowed ~dev.' 'Allowed' ~]
                ['item1Reject' 'You rejected ~dev\'s request.' 'Rejected' ~]
                ['item1Block' 'You blocked ~dev.' 'Blocked' `'destructive']
                ['item2Allow' 'You allowed ~dev.' 'Allowed' ~]
                ['item2Reject' 'You rejected ~dev\'s request.' 'Rejected' ~]
                ['item2Block' 'You blocked ~dev.' 'Blocked' `'destructive']
            ==
      !>((hints blob))
      %+  expect-eq
        !>  ^-  json
            :-  %a
            %+  turn
              `(list @t)`~['eyebrow' 'title' 'titleDivider' 'item0Card' 'item1Card' 'item2Card']
            |=(id=@t [%s id])
      !>((~(got by (~(got by by-id) 'body')) 'children'))
      (expect-eq !>(~) !>((~(get by (~(got by by-id) 'eyebrow')) 'role')))
      (expect-eq !>(|) !>((~(has by by-id) 'item1Divider')))
      %+  expect-eq
        !>(~[[[%s 'Card'] [%s 'item0']] [[%s 'Card'] [%s 'item1']] [[%s 'Card'] [%s 'item2']]])
      !>((turn `(list @t)`~['item0' 'item1' 'item2'] framed))
  ==
::  /pending with the most rows it cards stays within the 50 components
::  the app allows a card (LIMITS in packages/api/src/client/a2ui.ts);
::  the app draws no card that has more.
::
++  test-pending-size
  =/  row=[id=@t =approval:t where=(unit (list inline:d))]
    ['d1234' [~dev [%place ~] ~2026.9.9] ~]
  %+  expect-eq
    !>(&)
  !>((lte (lent (parts (pending-card:ask (reap carded:ask row)))) 50))
::  What a DM request, a channel request and a group invite each ask, as
::  /pending words it without the id, the channel and the group by their ids.
::
++  test-asked
  ;:  weld
      (expect-eq !>('DM from ~dev') !>((asked:ask [~dev [%place ~] ~2026.9.9])))
      %+  expect-eq  !>('Mention in chat/~lux/test by ~dev')
      !>((asked:ask [~dev [%place `room] ~2026.9.9]))
      %+  expect-eq  !>('Group invite from ~dev to ~lux/club')
      !>((asked:ask [~dev [%group [~lux %club]] ~2026.9.9]))
  ==
--
