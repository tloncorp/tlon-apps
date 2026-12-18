::  Search across every chat this ship is in: DMs, group DMs and joined
::  chat and gallery channels. Each chat gets one native bounded search of
::  its newest messages, replies included, as the production CLI runs it.
/-  cv=chat-ver, dv=channels-ver
/+  hp=harness-tlon-history-page, hist=harness-tlon-history,
    club=harness-tlon-club-tool, authors=harness-tlon-author
|_  bowl=bowl:gall
+$  target
  $%  [%ship who=@p]
      [%club id=@uvH]
      [%channel nest=[kind=?(%chat %heap) ship=@p name=@tas]]
  ==
+$  hit
  $:  =target
      parent=(unit @t)
      id=@t
      author=author:v9:dv
      sent=@da
      content=story:v9:dv
      blob=(unit @t)
  ==
::  +tries: messages each chat's search scans; +chat-limit: chats searched;
::  +per-chat: newest hits kept per chat; +hit-limit: newest hits returned
++  tries  500
++  chat-limit  40
++  per-chat  5
++  hit-limit  20
::
++  run
  |=  args=json
  ^-  json
  ::  +query:hp validates; native search ignores case, so send it as typed.
  ?>  !=('' (query:hp args))
  =/  needle  (argument:hp args 'query')
  =/  f  (filters:hp args)
  =/  keep
    |=  row=hit
    (includes:hp f (author-ship:authors author.row) sent.row)
  =/  all  targets
  =/  searched  (scag chat-limit all)
  =/  hits=(list hit)
    %-  zing
    %+  turn  searched
    |=  =target
    (scag per-chat (sort (skim (search target needle) keep) newer))
  =/  shown=(list hit)  (scag hit-limit (sort hits newer))
  %-  pairs:enjs:format
  :~  ['results' %a (turn shown result)]
      ['chats_searched' (numb:enjs:format (lent searched))]
      ['chats_skipped' (numb:enjs:format (sub (lent all) (lent searched)))]
      ['messages_scanned_per_chat' (numb:enjs:format tries)]
      :*  'note'  %s
          ?:  =(~ shown)
            'No keyword matches found. A message described by topic may not use those exact words; find the chat with list_channels, list_dms or list_clubs and read it with history(ship OR channel) or club_history(club).'
          'Newest matches first. Check each hit\'s author against who was asked about; a keyword hit may be the question rather than the answer. For a ship or channel hit, call history_around(ship OR channel, message_id, parent?) for same-level neighbors or history with parent set to a top-level hit\'s message_id for its thread replies; for a club hit, call club_history(club, parent?) or get_club_message. Each chat is searched to a fixed depth; use search_history(ship OR channel, query) or search_club_history(club, query) to page further back in one chat.'
      ==
  ==
::
++  newer
  |=  [a=hit b=hit]
  (gth sent.a sent.b)
::
++  targets
  ^-  (list target)
  =/  base  /(scot %p our.bowl)
  =/  chat-up  .^(? %gu (weld base /chat/(scot %da now.bowl)/$))
  =/  dms=(list target)
    ?.  chat-up  ~
    %+  turn  ~(tap in .^((set @p) %gx (weld base /chat/(scot %da now.bowl)/dm/ships)))
    |=(who=@p [%ship who])
  =/  clubs=(list target)
    ?.  chat-up  ~
    %+  murn  ~(tap by clubs:~(. club bowl))
    |=  [id=@uvH crew=crew:club:v7:cv]
    ?.((~(has in team.crew) our.bowl) ~ `[%club id])
  =/  channels=(list target)
    =/  agent  (weld base /channels/(scot %da now.bowl))
    ?.  .^(? %gu (weld agent /$))  ~
    %+  murn  ~(tap in ~(key by .^(channels:v10:dv %gx (weld agent /v5/channels/noun))))
    |=  nest=[kind=?(%chat %diary %heap) ship=@p name=@tas]
    ?.  ?=(?(%chat %heap) kind.nest)  ~
    `[%channel nest]
  :(weld dms clubs channels)
::
++  search
  |=  [=target needle=@t]
  ^-  (list hit)
  =/  query  (scot %t needle)
  =/  tail=path  /search/bounded/text/[%$]/(scot %ud tries)/[query]/noun
  =/  chat  /(scot %p our.bowl)/chat/(scot %da now.bowl)/v4
  ?-  -.target
      %ship
    =/  =scam:v7:cv  .^(scam:v7:cv %gx :(weld chat /dm/(scot %p who.target) tail))
    (chat-hits target scan.scam)
  ::
      %club
    =/  =scam:v7:cv  .^(scam:v7:cv %gx :(weld chat /club/(scot %uv id.target) tail))
    (chat-hits target scan.scam)
  ::
      %channel
    =*  nest  nest.target
    =/  =scam:v10:dv
      .^  scam:v10:dv  %gx
        %+  weld
          /(scot %p our.bowl)/channels/(scot %da now.bowl)/v5/[kind.nest]/(scot %p ship.nest)
        [name.nest tail]
      ==
    %+  murn  scan.scam
    |=  =reference:v10:dv
    ^-  (unit hit)
    ?-  -.reference
        %post
      ?:  ?=(%| -.post.reference)  ~
      =*  post  +.post.reference
      `[target ~ (scot %da id:-.post) author:+.post sent:+.post content:+.post blob:+.post]
    ::
        %reply
      ?:  ?=(%| -.reply.reference)  ~
      =*  reply  +.reply.reference
      :-  ~
      :*  target  `(scot %da id-post.reference)  (scot %da id:-.reply)
          author:+.reply  sent:+.reply  content:+.reply  blob:+.reply
      ==
    ==
  ==
::
++  chat-hits
  |=  [=target =scan:v7:cv]
  ^-  (list hit)
  %+  murn  scan
  |=  =reference:v7:cv
  ^-  (unit hit)
  ?-  -.reference
      %writ
    ?:  ?=(%| -.writ.reference)  ~
    =*  writ  +.writ.reference
    `[target ~ (dm-id:hist id:-.writ) author:+.writ sent:+.writ content:+.writ blob:+.writ]
  ::
      %reply
    ?:  ?=(%| -.reply.reference)  ~
    =*  reply  +.reply.reference
    =*  parent  id.reference
    :-  ~
    :*  target  `(rap 3 (scot %p p.parent) '/' (scot %da q.parent) ~)
        (dm-id:hist id:-.reply)  author:+.reply  sent:+.reply  content:+.reply  blob:+.reply
    ==
  ==
::
++  result
  |=  =hit
  ^-  json
  =/  where=(list [@t json])
    ?-  -.target.hit
      %ship  ~[['ship' %s (scot %p who.target.hit)]]
      %club  ~[['club' %s (scot %uv id.target.hit)]]
        %channel
      =*  nest  nest.target.hit
      ~[['channel' %s (rap 3 kind.nest '/' (scot %p ship.nest) '/' name.nest ~)]]
    ==
  =/  message
    (make-message-blob:hp id.hit author.hit sent.hit content.hit blob.hit)
  =/  row  (message-json:hp message)
  ?>  ?=(%o -.row)
  %-  pairs:enjs:format
  ;:  weld
      where
      ?~(parent.hit ~ ~[['parent' %s u.parent.hit]])
      ~(tap by p.row)
  ==
--
