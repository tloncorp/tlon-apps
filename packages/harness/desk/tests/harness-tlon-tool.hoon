/-  t=harness-tlon, a=activity-ver
/+  *test, spec=harness-tlon-tool, contact=harness-tlon-contact-tool, ops=harness-tlon-operations,
    deny=harness-tlon-denial, ht=harness-tools, defaults=harness-defaults, clock=harness-tlon-clock
|%
++  test-catalog-and-independent-grant
  %-  expect
  !>  ?&  =(~[%tlon] (tool-families:ht ~[%tlon]))  (tool-granted:ht 'tlon' default-tools:defaults)
          !(tool-granted:ht 'tlon' ~[%tlon-read %tlon-write])
          =(`%harness-tlon (tool-hand:ht 'tlon'))
          =(~[%tlon] (without-tlon:ht ~[%tlon %tlon-read]))
      ==
++  test-help-shows-how-to-chain-notes-and-use-bucket-ids
  =/  search  (help:spec 'search_notes')
  =/  text  (en:json:html schema:spec)
  %-  expect
  !>  ?&  (find-sub:ht '{"action":"search_notes","query":"planning","notebook":"~zod/work"}' search)
          (find-sub:ht 'next_cursor' search)
          (find-sub:ht search (invalid-call:spec 'search_notes'))
          !(find-sub:ht 'PRIVATE' (invalid-call:spec 'PRIVATE'))
          (find-sub:ht 'notebook and note_id' search)
          (find-sub:ht 'note_id, revision and citation' (help:spec 'create_note'))
          (find-sub:ht 'copy the citation' (help:spec 'notes'))
          (find-sub:ht 'copy the citation' text)
          (find-sub:ht '"note_id":"42"' (help:spec 'get_note'))
          (find-sub:ht '"revision":"3"' (help:spec 'edit_note'))
          (find-sub:ht '"name":"design-files"' (help:spec 'create_bucket'))
          (find-sub:ht 'Prefer targeted search' text)
          (find-sub:ht 'Copy exact IDs' text)
      ==
++  test-parallel-sending-guidance
  =/  jon  schema:spec
  =/  text  (en:json:html jon)
  %+  expect-eq
    !>([& & & &])
  !>  :*  =(%o -.jon)  (find-sub:ht 'automatically delivered' text)
          (find-sub:ht 'parallel channels' text)
          (find-sub:ht 'Do not use send_dm or send_channel to answer that conversation' text)
      ==
++  test-the-model-knows-how-to-share-a-group-or-channel
  =/  instructions  '/1/group/<group> or /1/chan/<channel>'
  %-  expect
  !>  ?&  (find-sub:ht instructions (en:json:html schema:spec))
          (find-sub:ht instructions (help:spec 'groups'))
          (find-sub:ht instructions (help:spec 'messages'))
      ==
++  test-cross-chat-search-guidance
  =/  text  (en:json:html schema:spec)
  =/  msg-help  (help:spec 'messages')
  %-  expect
  !>  ?&  (find-sub:ht 'scope=all to search every DM, group DM and joined channel' text)
          (find-sub:ht 'lcm_search covers only your own sessions' text)
          (find-sub:ht 'Check hit authors' text)
          (find-sub:ht 'history_around' text)
          (find-sub:ht 'history(parent)' text)
          (find-sub:ht 'club_history or get_club_message' text)
          (find-sub:ht 'keep parent for replies' text)
          (find-sub:ht 'club_history(club,parent?,cursor?) for context' msg-help)
          (find-sub:ht 'next_cursor as cursor with the same club and parent' msg-help)
          (find-sub:ht 'get_club_message(club,message_id,parent?)' msg-help)
          (find-sub:ht 'parent for replies' msg-help)
          (find-sub:ht 'search_history hit is a nearby question' msg-help)
          (find-sub:ht 'read its thread replies' msg-help)
      ==
++  test-quote-receipt-names-author
  =/  lib  ~(. ops *bowl:gall)
  =/  sample  ['~2026.9.9' ~nec ~2026.9.9 'Sour usually means under-extraction.' |]
  =/  react  (quote-receipt:lib 'accepted' 'react' sample)
  =/  edit  (quote-receipt:lib 'accepted' 'edit_message' sample)
  =/  del  (quote-receipt:lib 'accepted' 'delete_message' sample)
  %-  expect
  !>  ?&  =(react 'accepted. The post reacted to (by ~nec) reads: Sour usually means under-extraction.')
          =(edit 'accepted. The edited post (by ~nec) previously read: Sour usually means under-extraction.')
          =(del 'accepted. The deleted post (by ~nec) read: Sour usually means under-extraction.')
      ==
++  test-tlon-tool-replaces-conversation-search
  =/  both  (en:json:html (tool-defs:ht ~[%tlon %tlon-read]))
  =/  read  (en:json:html (tool-defs:ht ~[%tlon-read]))
  %-  expect
  !>  ?&  !(find-sub:ht '"tlon_search_history"' both)
          !(find-sub:ht '"tlon_history_page"' both)
          (find-sub:ht '"tlon_read_history"' both)
          (find-sub:ht '"tlon_search_history"' read)
      ==
++  test-help-topic-aliases
  %-  expect
  !>  ?&  =((help:spec 'groups') (help:spec 'channels'))
          =((help:spec 'contacts') (help:spec 'profile'))
          (find-sub:ht 'get_note(notebook,note_id,revision?,offset?)' (help:spec 'get_note'))
          (find-sub:ht 'move_channel(group,channel,section,index?)' (help:spec 'move_channel'))
          (find-sub:ht 'within the same section' (help:spec 'move_channel'))
          (find-sub:ht 'admin_ready' (help:spec 'owner'))
          !(find-sub:ht 'automatically delivered' (help:spec 'messages'))
          !(find-sub:ht 'search_history' (help:spec 'history'))
      ==
++  test-channel-help-separates-ordinary-channels-from-notes
  =/  help  (help:spec 'create_channel')
  %-  expect
  !>  ?&  %+  find-sub:ht
            'create_channel(group,name,title,description?,kind=chat|diary|heap?,account=owner?)'
          help
          (find-sub:ht 'create_channel(group,title,kind=notes,readers?)' help)
          (find-sub:ht 'create_notebook with account=owner' help)
      ==
++  test-identifiers
  %-  expect
  !>  ?&  =([~nec %test] (flag:spec '~nec/test'))
          =([%chat ~nec %test] (nest:spec 'chat/~nec/test'))
          =(~ (mole |.((flag:spec '~nec/test/extra'))))  =(~ (mole |.((ship:spec 'nec'))))
          =(~ (mole |.((slug:spec '../escape'))))
      ==
++  test-read-defaults-preserve-threads-and-explicit-targets
  =/  lib  ~(. ops *bowl:gall)
  =/  dm=destination:t  [%dm ~nec `[~nec ~2026.9.9]]
  =/  chan=destination:t  [%channel [%chat ~nec %test] `~2026.9.9]
  =/  book=destination:t  [%notes ~nec %plans]
  =/  empty=json  [%o ~]
  =/  search  (pairs:enjs:format ~[['query' %s 'test']])
  =/  blank-club
    (pairs:enjs:format ~[['query' %s 'test'] ['ship' %s '~bud'] ['club' %s '']])
  =/  null-club  (pairs:enjs:format ~[['query' %s 'test'] ['club' ~]])
  =/  all  (pairs:enjs:format ~[['query' %s 'test'] ['scope' %s 'all']])
  =/  explicit  (pairs:enjs:format ~[['ship' %s '~bud']])
  =/  post  (pairs:enjs:format ~[['scope' %s 'here'] ['message_id' %s (scot %da ~2026.9.10)]])
  =/  resolved
    |=  result=(each json @t)
    ?>  ?=(%& -.result)
    (destination:spec p.result)
  %-  expect
  !>  ?&  =(dm (resolved (read-args:lib empty 'history' `dm)))
          =(dm (resolved (read-args:lib search 'search_history' `dm)))
          =(&+blank-club (read-args:lib blank-club 'search_history' `dm))
          =(dm (resolved (read-args:lib null-club 'search_history' `dm)))
          =(chan (resolved (read-args:lib post 'get_message' `chan)))
          =(chan (resolved (read-args:lib post 'history_around' `chan)))
          =(&+explicit (read-args:lib explicit 'history' `dm))
          =(&+all (read-args:lib all 'search_history' `dm))
          ?=([%| *] (read-args:lib search 'search_history' `book))
          =(&+explicit (read-args:lib explicit 'history' `book))
          =(&+all (read-args:lib all 'search_history' `book))
          =(&+search (read-args:lib search 'search_history' ~))
          ?=([%| *] (read-args:lib post 'get_message' ~))
          !(conversation-read:spec 'send_dm')
      ==
::
++  test-club-search-never-defaults-to-a-dm-or-all-chats
  =/  lib  ~(. ops *bowl:gall)
  =/  dm=destination:t  [%dm ~nec ~]
  =/  args  (pairs:enjs:format ~[['query' %s 'test'] ['club' %s '0v1']])
  =/  refused
    |+'error: invalid_arg(club) use search_club_history(club,query) and keep parent for replies'
  ;:  weld
      (expect-eq !>(refused) !>((read-args:lib args 'search_history' `dm)))
      (expect-eq !>(refused) !>((read-args:lib args 'search_history' ~)))
  ==
::
++  test-club-reads-never-default-to-the-current-conversation
  =/  lib  ~(. ops *bowl:gall)
  =/  dm=destination:t  [%dm ~nec ~]
  =/  id  (rap 3 '~nec/' (scot %da ~2026.9.9) ~)
  =/  root  (rap 3 '~bud/' (scot %da ~2026.9.8) ~)
  =/  args
    (pairs:enjs:format ~[['club' %s '0v1'] ['message_id' %s id] ['parent' %s root]])
  =/  history
    |+'error: invalid_arg(club) use club_history(club) and keep parent for replies'
  =/  message
    |+'error: invalid_arg(club) use get_club_message(club,message_id) and keep parent for replies'
  ;:  weld
      (expect-eq !>(history) !>((read-args:lib args 'history' `dm)))
      (expect-eq !>(history) !>((read-args:lib args 'history_around' `dm)))
      (expect-eq !>(message) !>((read-args:lib args 'get_message' `dm)))
  ==
::
++  test-explicit-destination-and-thread
  =/  parent  (rap 3 '~nec/' (scot %da ~2026.9.9) ~)
  =/  args  (pairs:enjs:format ~[['ship' %s '~nec'] ['parent' %s parent]])
  =/  ambiguous  (pairs:enjs:format ~[['ship' %s '~nec'] ['channel' %s 'chat/~nec/test']])
  %-  expect
  !>  ?&  =(`destination:t`[%dm ~nec `[~nec ~2026.9.9]] (destination:spec args))
          =(~ (mole |.((destination:spec ambiguous))))  =(~ (mole |.((timestamp:spec '123'))))
          =(~ (mole |.((dm-id:spec '~nec/~2026.9.9/extra'))))
      ==
++  blank-arguments
  ^-  json
  =/  schema  schema:spec
  ?>  ?=(%o -.schema)
  =/  function  (~(got by p.schema) 'function')
  ?>  ?=(%o -.function)
  =/  parameters  (~(got by p.function) 'parameters')
  ?>  ?=(%o -.parameters)
  =/  properties  (~(got by p.parameters) 'properties')
  ?>  ?=(%o -.properties)
  [%o (~(run by p.properties) |=(value=json `json`[%s '']))]
++  test-send-dm-with-empty-unused-arguments
  =/  args  blank-arguments
  ?>  ?=(%o -.args)
  =.  p.args  (~(put by p.args) 'action' [%s 'send_dm'])
  =.  p.args  (~(put by p.args) 'ship' [%s '~malmur-halmex'])
  =.  p.args  (~(put by p.args) 'text' [%s 'Hello!'])
  =/  clean
    %-  pairs:enjs:format
    ~[['action' %s 'send_dm'] ['ship' %s '~malmur-halmex'] ['text' %s 'Hello!']]
  =/  lib  ~(. ops *bowl:gall)
  =/  result  (run:lib args /tlon-tool/1 ~2026.9.9)
  %-  expect
  !>  ?&  ?=(^ effect.result)  =((run:lib clean /tlon-tool/1 ~2026.9.9) result)
          =(`destination:t`[%dm ~malmur-halmex ~] (destination:spec args))
      ==
++  test-send-channel-with-empty-unused-arguments
  =/  args  blank-arguments
  ?>  ?=(%o -.args)
  =.  p.args  (~(put by p.args) 'action' [%s 'send_channel'])
  =.  p.args  (~(put by p.args) 'channel' [%s 'chat/~nec/test'])
  =.  p.args  (~(put by p.args) 'text' [%s 'Hello!'])
  =.  p.args  (~(put by p.args) 'parent' [%s (scot %da ~2026.9.8)])
  =/  clean
    %-  pairs:enjs:format
    :~  ['action' %s 'send_channel']  ['channel' %s 'chat/~nec/test']  ['text' %s 'Hello!']
        ['parent' %s (scot %da ~2026.9.8)]
    ==
  =/  lib  ~(. ops *bowl:gall)
  (expect-eq !>((run:lib clean /tlon-tool/1 ~2026.9.9)) !>((run:lib args /tlon-tool/1 ~2026.9.9)))
++  test-optional-argument-defaults
  =/  args  blank-arguments
  =/  nulls  (pairs:enjs:format ~[['ship' ~] ['channel' ~] ['parent' ~] ['offset' ~]])
  =/  rows=(list json)  ~[[%s 'contact']]
  %-  expect
  !>  ?&  =(0 (offset:spec args))  =(0 (offset:spec nulls))
          =('secret' (string:spec args 'privacy' 'secret' 16))
          =('chat' (string:spec args 'kind' 'chat' 16))  !(has:spec args 'path')
          !(has:spec nulls 'ship')  =((directory:spec [%o ~] rows) (directory:spec args rows))
      ==
++  test-null-unused-destination
  =/  args  (pairs:enjs:format ~[['ship' %s '~nec'] ['channel' ~] ['parent' ~]])
  (expect-eq !>(`destination:t`[%dm ~nec ~]) !>((destination:spec args)))
++  test-empty-arguments-do-not-bypass-validation
  =/  empty  blank-arguments
  =/  bad-offset  (pairs:enjs:format ~[['offset' %s 'abc']])
  =/  bad-type  (pairs:enjs:format ~[['ship' %s '~nec'] ['channel' %b |]])
  =/  null-required  (pairs:enjs:format ~[['text' ~]])
  %-  expect
  !>  ?&  =(~ (mole |.((destination:spec empty))))
          =(~ (mole |.((required:spec empty 'text' 16.384))))
          =(~ (mole |.((required:spec null-required 'text' 16.384))))
          =(~ (mole |.((offset:spec bad-offset))))  =(~ (mole |.((destination:spec bad-type))))
      ==
++  test-empty-content-is-explicit
  =/  args  blank-arguments
  =/  keys=(list @t)
    ~['text' 'title' 'description' 'nickname' 'bio' 'status' 'avatar' 'cover' 'source' 'html']
  =/  okay  (levy keys |=(key=@t &((has:spec args key) =('' (string:spec args key 'fallback' 16)))))
  (expect !>(okay))
++  test-null-profile-fields-are-omitted
  =/  args  (pairs:enjs:format ~[['nickname' ~] ['bio' %s ''] ['avatar' ~]])
  =/  edits  (decode:contact args)
  %-  expect
  !>  ?&  =(1 ~(wyt by edits))  =(`~ (~(get by edits) %bio))  !(~(has by edits) %nickname)
          !(~(has by edits) %avatar)
      ==
++  test-profile-patch-preserves-omitted-fields
  =/  args  (pairs:enjs:format ~[['nickname' %s 'Test'] ['bio' %s '']])
  =/  edits  (decode:contact args)
  =/  okay
    ?&  =(2 ~(wyt by edits))
        =(`[%text 'Test'] (~(get by edits) %nickname))
        =(`~ (~(get by edits) %bio))
        !(~(has by edits) %avatar)
        =(~ (mole |.((decode:contact [%o ~]))))
    ==
  (expect !>(okay))
++  test-profile-validates-image-url
  =/  good  (pairs:enjs:format ~[['avatar' %s 'https://example.com/avatar.png']])
  =/  bad  (pairs:enjs:format ~[['avatar' %s 'javascript:alert(1)']])
  (expect !>(&(?=(^ (mole |.((decode:contact good)))) =(~ (mole |.((decode:contact bad)))))))
++  test-metadata-patch-preserves-image-and-cover
  =/  args  (pairs:enjs:format ~[['title' %s 'New']])
  =/  lib  ~(. ops *bowl:gall)
  %+  expect-eq
    !>(['New' 'Description' 'image' 'cover'])
  !>((metadata:lib args ['Old' 'Description' 'image' 'cover']))
++  test-denial-authentic-addresses
  =/  post=incoming-event:v8:a  [%dm-post [[~nec ~2026.9.9] ~2026.9.9] [%ship ~nec] ~ |]
  ?>  ?=(%dm-post -.post)
  %-  expect
  !>  ?&  =(`~nec (sender:deny ~lux post))  =(~ (sender:deny ~lux post(whom [%ship ~zod])))
          =(~ (sender:deny ~nec post))  =(`~nec (sender:deny ~lux [%dm-invite %ship ~nec]))
      ==
++  test-denial-rate-and-deduplication
  =/  notices=(list notice:t)  ~[[0 ~2026.9.9 'permission-denied' ~nec '~nec' 'event']]
  %-  expect
  !>  ?&  !(allowed:deny (add ~2026.9.9 ~m1) ~nec 'next' notices)
          (allowed:deny (add ~2026.9.9 ~m5) ~nec 'next' notices)
          !(allowed:deny (add ~2026.9.9 ~m5) ~nec 'event' notices)
          (allowed:deny ~2026.9.9 ~bud 'new' notices)
      ==
++  test-denial-global-budget
  =/  notices=(list notice:t)
    (turn (gulf 1 8) |=(n=@ud `notice:t`[n ~2026.9.9 'permission-denied' `@p`n '' '']))
  %-  expect
  !>  ?&  !(allowed:deny ~2026.9.9 ~zod 'fresh' notices)
          (allowed:deny (add ~2026.9.9 ~m1) ~zod 'fresh' notices)
      ==
++  test-denial-channel-addressing
  =/  post=incoming-event:v8:a
    [%post [[~nec ~2026.9.9] ~2026.9.9] [%chat ~bud %test] [~bud %test] ~ |]
  ?>  ?=(%post -.post)
  =/  reply=incoming-event:v8:a
    :*  %reply  [[~nec ~2026.9.9] ~2026.9.9]  [[~lux ~2026.9.8] ~2026.9.8]  [%chat ~bud %test]
        [~bud %test]  ~  |
    ==
  %-  expect
  !>  ?&  =(~ (sender:deny ~lux post))  =(`~nec (sender:deny ~lux post(mention &)))
          =(`~nec (sender:deny ~lux reply))
      ==
::  Notices of .kinds at .address, newest first.
++  bot-feed
  |=  [address=@t kinds=(list @t)]
  ^-  (list notice:t)
  (turn kinds |=(kind=@t `notice:t`[0 ~2026.9.9 kind ~nec address '']))
++  here  'chat/~bud/test'
++  there  'chat/~bud/test/~2026.9.8'
++  test-bot-run-reads-only-its-own-conversation
  %+  expect-eq
    !>(`(list [? ?])`~[[| |] [& |]])
  !>  ^-  (list [? ?])
      :~  (bot-run:deny here (bot-feed there ~['bot-message' 'bot-message' 'bot-message']))
          %+  bot-run:deny  here
          ;:  weld
            (bot-feed here ~['bot-message'])
            (bot-feed there ~['message' 'bot-limit'])
            (bot-feed here ~['bot-message' 'bot-message'])
          ==
      ==
++  test-bot-run-skips-other-kinds
  %+  expect-eq
    !>(`[? ?]`[& |])
  !>  ^-  [? ?]
      %+  bot-run:deny  here
      %+  bot-feed  here
      :~  'bot-message'  'refusal'  'bot-message'  'refusal-notice'
          'permission-denied'  'contact'  'bot-message'
      ==
++  test-bot-run-caps-at-three-bot-messages
  %+  expect-eq
    !>(`(list [? ?])`~[[& |] [| |] [| |]])
  !>  ^-  (list [? ?])
      :~  (bot-run:deny here (bot-feed here ~['bot-message' 'bot-message' 'bot-message']))
          (bot-run:deny here (bot-feed here ~['bot-message' 'bot-message']))
          (bot-run:deny here ~)
      ==
++  test-bot-run-a-person-among-the-newest-three-is-not-capped
  %+  expect-eq
    !>(`(list [? ?])`~[[| |] [| |]])
  !>  ^-  (list [? ?])
      :~  (bot-run:deny here (bot-feed here ~['bot-message' 'message' 'bot-message' 'bot-message']))
          %+  bot-run:deny  here
          %+  bot-feed  here
          ~['bot-message' 'bot-message' 'message' 'bot-message' 'bot-message' 'bot-message']
      ==
++  test-bot-run-is-reported-until-a-person-speaks
  %+  expect-eq
    !>(`(list [? ?])`~[[& &] [& &] [& |]])
  !>  ^-  (list [? ?])
      :~  ::  A delayed refusal of an earlier admitted message.
          %+  bot-run:deny  here
          (bot-feed here ~['refusal' 'bot-limit' 'bot-message' 'bot-message' 'bot-message'])
          ::  The run rebuilt after the feed evicted its first bot messages.
          %+  bot-run:deny  here
          (bot-feed here ~['bot-message' 'bot-message' 'bot-message' 'bot-limit' 'bot-message'])
          %+  bot-run:deny  here
          %+  bot-feed  here
          :~  'bot-message'  'bot-message'  'bot-message'  'message'
              'bot-limit'  'bot-message'  'bot-message'  'bot-message'
          ==
      ==
++  test-bot-run-ends-when-the-feed-evicts-its-oldest-bot-message
  =/  full=(list notice:t)
    (weld (bot-feed there (reap 125 'contact')) (bot-feed here ~['bot-message' 'bot-message' 'bot-message']))
  =/  next=(list notice:t)  (scag 128 (weld (bot-feed there ~['contact']) full))
  %+  expect-eq
    !>(`[@ud [? ?] [? ?]]`[128 [& |] [| |]])
  !>  ^-  [@ud [? ?] [? ?]]
      [(lent full) (bot-run:deny here full) (bot-run:deny here next)]
++  test-tool-deadline-with-tlon-replies-disabled
  =/  state=state-14:t  *state-14:t
  =.  enabled.policy.state  |
  =.  tool-receipts.state
    %-  my
    ~[[0v1 `tool-receipt:t`[['s' 1 ['c' 'tlon' '{}']] %sending 'pending' ~2026.9.9]]]
  %-  expect
  !>  ?&  !enabled.policy.state  =(`(add ~2026.9.9 ~m1) (deadline:clock ~2026.9.9 state))
          =(~ (deadline:clock ~2026.9.9 state(tool-receipts ~)))
      ==
--
