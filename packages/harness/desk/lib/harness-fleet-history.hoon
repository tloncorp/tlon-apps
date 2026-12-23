::  The hand supplies the destination. The model supplies only a query and
::  a scoped cursor. A DM can contain several file conversations and several
::  permission epochs, so a live Chat row alone is not sufficient authority.
/-  h=harness, hh=harness-hand, vf=harness-fleet, t=harness-tlon, wr=harness-rooms
/-  chat, dv=channels-ver, pv=harness-proactivity
/+  virtual=harness-tlon-virtual, authors=harness-tlon-author
/+  fleet=harness-fleet, hd=harness-hand, hp=harness-tlon-history-page,
    reader=harness-tlon-history-read, messages=harness-tlon-message-tool,
    conversation=harness-tlon-conversation-tool, spec=harness-tlon-tool,
    social=harness-tlon-policy, utf=harness-text
|_  bowl=bowl:gall
+$  lane  [sid=@t to=destination:t since=(unit @da)]
::  +direct: no caller-supplied target, no parent outside the live DM
::
++  direct
  |=  [profile=profile:vf hands=state:hh sid=@t]
  ^-  (unit lane)
  ?~  bound=(~(get by bindings.hands) sid)  ~
  =*  b  u.bound
  ?.  ?&  enabled.b  =('virtual' hand.b)  =(sid sid.b)
          =(actors.b ~[(scot %p our.bowl)])  =('dm:' (end [3 3] address.b))
      ==
    ~
  =/  thread=@t  (rsh [3 3] address.b)
  ?.  =(sid (conversation:fleet profile thread))  ~
  =/  parent  ?:(=('' thread) ~ `(dm-id:spec thread))
  `[sid [%dm moon.profile parent] ~]
::  The room hand rechecks membership before every event. Only its active
::  observation and enrollment token determine the current thread.
++  public
  |=  [room=lane:wr hands=state:hh sid=@t]
  ^-  (unit lane)
  ?~  active=(~(get by active.hands) sid)  ~
  ?~  route=(~(get by routes.room) u.active)  ~
  =/  dest=destination:t  [%channel ch.place.room parent.u.route]
  ?.  =(sid (session-id:social `@ud``@`token.place.room dest))  ~
  ?:  &(?=(^ parent.u.route) (lte u.parent.u.route since.place.room))  ~
  `[sid dest `since.place.room]
::  +window: the later of enrollment and the history grant
::
::  narrow only the tool's view. the enrollment still binds scheduled
::  work to the original seat and thread.
::
++  window
  |=  [room=(unit lane:wr) grants=(map @p @da)]
  ^+  room
  ?~  room  ~
  ?~  start=(~(get by grants) moon.place.u.room)  room
  `u.room(since.place (max u.start since.place.u.room))
::  +visibility: one live hide list per call, including retries
::
::  a hidden parent makes the entire thread unavailable.
::
++  visibility
  |=  to=destination:t
  ^-  (unit hidden-posts:dv)
  ?.  (available:~(. conversation bowl) to)  ~
  ?.  ?=(%channel -.to)  `~
  =/  hidden
    .^(hidden-posts:dv %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  &(?=(^ parent.to) (~(has in hidden) u.parent.to))  ~
  `hidden
++  readable
  |=  [since=@da hidden=hidden-posts:dv id=@da]
  ^-  ?
  &((gth id since) !(~(has in hidden) id))
::  Publication ids are the receipt from Chat. An unacknowledged model
::  completion has no authority to make an unrelated message visible.
++  published
  |=  [sid=@t hands=state:hh]
  ^-  (set @t)
  %-  silt
  %+  murn  ~(val by outbox.hands)
  |=  pub=publication:hh
  ^-  (unit @t)
  ?.  &(=(sid sid.pub) =('virtual' hand.pub) =(%delivered status.pub))  ~
  `external.pub
::  Only compare projections of the live row. A stored attachment marker
::  cannot be supplied by a caller to make unrelated text match.
++  matches
  |=  [seen=@t body=@t]
  ^-  ?
  =/  text  (clean:fleet body)
  ?|  =(seen text)
      =(seen (cat 3 'Message with formatting: ' text))
      =(seen (cat 3 'Message with attachments: ' text))
      =(seen (cat 3 'Message with attachments: \0a' text))
  ==
++  member
  |=  [sid=@t hands=state:hh accepted=(set @t) msg=message:hp]
  ^-  ?
  ?:  (~(has in accepted) id.msg)  &
  ?.  =(author.msg our.bowl)  |
  ?~  obs=(~(get by observations.hands) (input-id:hd sid id.msg))  |
  ::  Do not turn a command that produced a local notice, or edited text
  ::  replacing the original post, into new evidence.
  ?&  =(binding.u.obs sid)  =(id.msg event.u.obs)
      =(actor.u.obs (scot %p our.bowl))
      (matches text.u.obs text.msg)
  ==
++  root
  |=  [profile=profile:vf hands=state:hh sid=@t msg=message:hp]
  ^-  ?
  ?~  view=(~(get by viewed.profile) sid)  |
  ?.  &(=(epoch.u.view epoch.profile) =('' subject.u.view))  |
  =/  main  (conversation:fleet profile(contexts ~) '')
  (member main hands (published main hands) msg)
++  parent
  |=  [profile=profile:vf hands=state:hh sid=@t]
  ^-  (unit @t)
  ?~  lane=(direct profile hands sid)  ~
  =*  to  to.u.lane
  ?.  ?=([%dm * ^] to)  ~
  ?.  (available:~(. conversation bowl) to)  ~
  ?~  post=(find-dm-post:~(. messages bowl) moon.profile u.parent.to)  ~
  =/  msg  (dm-post:hp u.post)
  ?.  (root profile hands sid msg)  ~
  `(rap 3 'Thread parent (reference material): ' (clip:utf text.msg 1.600) ~)
::  A review sees only the current, unthreaded, unfocused owner DM. Filter
::  the same live rows as the history tool, including any edited messages.
++  review
  |=  [profile=profile:vf hands=state:hh]
  ^-  (unit [sid=@t dm=(list message:pv)])
  =/  sid  (conversation:fleet profile(contexts ~) '')
  ?~  lane=(direct profile hands sid)  ~
  ?.  (available:~(. conversation bowl) to.u.lane)  ~
  =/  accepted  (published sid hands)
  =/  recent  (load:~(. reader bowl) to.u.lane ~ 50)
  :-  ~
  :-  sid
  %+  murn  rows.recent
  |=  row=row:hp
  ^-  (unit message:pv)
  ?~  msg=message.row  ~
  ?.  (member sid hands accepted u.msg)  ~
  `[id.u.msg author.u.msg sent.u.msg text.u.msg]
++  history
  |=  $:  profile=profile:vf  hands=state:hh  sid=@t
          room=(unit lane:wr)  call=tool-call:h
      ==
  ^-  @t
  =/  lane
    ?~  room  (direct profile hands sid)
    (public u.room hands sid)
  ?~  lane  'error: no active conversation'
  =*  to  to.u.lane
  ?~  hidden=(visibility to)  'error: conversation unavailable'
  ::  +load uses exact thread scries. Verify the live parent first.
  ?:  &(?=([%dm * ^] to) ?=(~ (find-dm-post:~(. messages bowl) who.to u.parent.to)))
    'error: thread unavailable'
  ?:  &(?=([%channel * ^] to) ?=(~ (find-post:~(. messages bowl) nest.to u.parent.to)))
    'error: thread unavailable'
  =/  options
    %-  mole
    |.
    =/  args  (need (de:json:html args.call))
    ?>  ?=(%o -.args)
    =/  keys  (silt ~['query' 'cursor' 'after' 'before' 'actor'])
    ?>  =(~ (~(dif in ~(key by p.args)) keys))
    =/  needle=@t  ?:(=('tlon_search_history' name.call) (query:hp args) '')
    =/  filter  (filters:hp args)
    =/  scope  (sham [moon.profile epoch.profile u.lane name.call needle filter])
    [needle filter scope (position:hp scope (argument:hp args 'cursor'))]
  ?~  options  'error: invalid query, filters or cursor for this conversation'
  =/  [needle=@t filter=bounds:hp scope=@uv before=(unit @da)]  u.options
  =/  found  (load:~(. reader bowl) to before ?:(=('' needle) 21 65))
  =/  accepted=(set @t)  ?~(room (published sid hands) ~)
  =/  rows
    %+  turn  rows.found
    |=  row=row:hp
    ^+  row
    ?~  message.row  row
    =/  ok
      ?^  since.u.lane  (readable u.since.u.lane u.hidden at.row)
      (member sid hands accepted u.message.row)
    ?:(ok row row(message ~))
  =?  parent.found  &(=(~ room) ?=(^ parent.found) !(root profile hands sid u.parent.found))  ~
  =/  page  (scan:hp (select:hp filter rows) needle)
  (en:json:html (encode:hp scope page (matching-message:hp filter parent.found) needle))
::  A model can identify a visible message and an emoji, never select a
::  ship, account, author, channel, thread, or speaking identity. A delayed
::  approval repeats the live lookup, including ownership of the parent.
+$  reaction  [to=destination:t message=@t emoji=(unit @t)]
++  react
  |=  $:  profile=profile:vf  hands=state:hh  sid=@t
          room=(unit lane:wr)  call=tool-call:h
      ==
  ^-  (unit reaction)
  ?.  (registered:~(. virtual bowl) moon.profile)  ~
  =/  lane
    ?~  room  (direct profile hands sid)
    (public u.room hands sid)
  ?~  lane  ~
  =*  to  to.u.lane
  ?~  hidden=(visibility to)  ~
  %-  mole
  |.
  =/  args  (need (de:json:html args.call))
  ?>  ?=(%o -.args)
  =/  emoji=(unit @t)
    ?:  =('tlon_unreact' name.call)
      ?>  =(~(key by p.args) (silt ~['message_id']))
      ~
    ?>  =(~(key by p.args) (silt ~['message_id' 'emoji']))
    =/  value  (required:spec args 'emoji' 32)
    ?>  !=(':' (end [3 1] value))
    `value
  =/  msg  (visible-message profile hands u.lane u.hidden args &)
  [to id.msg emoji]
::  The same grant check protects older reactions, exact reads and context
::  windows. A parent is only eligible in a DM if the main hand saw it.
++  visible-message
  |=  [profile=profile:vf hands=state:hh place=lane hidden=hidden-posts:dv args=json parent-ok=?]
  ^-  message:hp
  =*  to  to.place
  ?>  ?.  ?=(%channel -.to)  &
      =/  id  (timestamp:spec (required:spec args 'message_id' 256))
      (readable (need since.place) hidden id)
  =/  found  (lookup:~(. messages bowl) parent-ok args to)
  ?>  ?=(%& -.found)
  =*  msg  p.found
  ?:  ?=(%channel -.to)  msg
  ?>  ?=(%dm -.to)
  ?>  ?:  &(?=(^ parent.to) =((dm-id:spec id.msg) u.parent.to))
        (root profile hands sid.place msg)
      (member sid.place hands (published sid.place hands) msg)
  msg
++  one
  |=  [profile=profile:vf hands=state:hh sid=@t room=(unit lane:wr) args=json around=?]
  ^-  @t
  =/  lane  ?~(room (direct profile hands sid) (public u.room hands sid))
  ?~  lane  'error: no active conversation'
  =*  to  to.u.lane
  ?~  hidden=(visibility to)  'error: conversation unavailable'
  =/  op
    %-  mole
    |.
    =/  msg  (visible-message profile hands u.lane u.hidden args !around)
    ?.  around  (render:~(. messages bowl) args msg)
    =/  accepted  (published sid hands)
    %^  around-with:~(. messages bowl)  to  msg
    |=  neighbor=message:hp
    ?^  since.u.lane  (readable u.since.u.lane u.hidden (timestamp:spec id.neighbor))
    (member sid hands accepted neighbor)
  ?~  op  'error: missing message or invalid arguments for this conversation'
  (en:json:html u.op)
::  +here: reuse exactly the same visibility filters as the short tools.
::  Reject even optional redirect fields. They must never fall through to
::  the unrestricted single-moon hand.
++  here
  |=  [profile=profile:vf hands=state:hh sid=@t room=(unit lane:wr) call=tool-call:h args=json action=@t]
  ^-  @t
  ?.  ?=(%o -.args)  'error: invalid request'
  =/  scope  (~(get by p.args) 'scope')
  ?:  &(?=(^ scope) !=([%s 'here'] u.scope))  'error: only scope=here is available for this conversation'
  =.  p.args  (~(del by (~(del by p.args) 'action')) 'scope')
  ?:  ?=(?(%'get_message' %'history_around') action)
    =/  keys  (silt ~['message_id' 'offset'])
    ?.  =(~ (~(dif in ~(key by p.args)) keys))  'error: cannot change conversation'
    (one profile hands sid room args =('history_around' action))
  =/  name  ?:(=('history' action) 'tlon_read_history' 'tlon_search_history')
  (history profile hands sid room call(name name, args (en:json:html args)))
::  Only the selected engine may stamp the author. The
::  internal intent has no agent-facing poke handler and is consumed
::  inside the very same Gall event. It cannot turn into an owner poke.
++  deliver
  |=  [moon=@p seat=(unit seat:wr) dest=wire intent=reaction]
  ^-  card:agent:gall
  =*  to  to.intent
  =*  emoji  emoji.intent
  =/  author  (bot-author:authors moon)
  ?~  seat
    ?>  &(?=(%dm -.to) =(moon who.to))
    =/  id  (dm-id:spec message.intent)
    =/  top  (fall parent.to id)
    =/  diff=diff:dm:chat
      ?:  =(id top)
        [id ?~(emoji [%del-react author] [%add-react author u.emoji])]
      [top %reply id ~ ?~(emoji [%del-react author] [%add-react author u.emoji])]
    =/  via  (weld /moon/(scot %p moon) dest)
    :*  %pass  via  %agent  [our.bowl %chat]  %poke  %chat-dm-vouched-action-2
        !>(`vouched-action:dm:chat`[moon our.bowl diff])
    ==
  ?>  &(?=(%channel -.to) =(moon moon.u.seat) =(ch.u.seat nest.to))
  =/  id  (timestamp:spec message.intent)
  =/  action=a-channels:v10:dv
    ?:  |(?=(~ parent.to) =(id u.parent.to))
      [%channel nest.to %post ?~(emoji [%del-react id author] [%add-react id author u.emoji])]
    :*  %channel  nest.to  %post  %reply  u.parent.to
        ?~(emoji [%del-react id author] [%add-react id author u.emoji])
    ==
  =/  via  (weld /room/(scot %uv token.u.seat) dest)
  [%pass via %agent [our.bowl %channels] %poke %channel-action-2 !>(action)]
--
