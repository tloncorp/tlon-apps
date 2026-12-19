::  The planet is the only principal. Steward owns the roster, %vouch owns
::  the moon classification, and %chat owns both copies of the DM. Gall's
::  subscription table supplies our live routes, including across reloads.
/-  vb=harness-virtual, sr=steward-roster, ct=contacts, c=chat, cv=chat-ver,
    dv=channels-ver, d=story
/+  lens=harness-tlon-lens, hist=harness-tlon-history, read=harness-tlon-history-read,
    messages=harness-tlon-message-tool,
    paths=harness-tlon-paths, input=harness-tlon-input, command=harness-command,
    attachment=harness-tlon-attachment, social=harness-tlon-policy,
    story=harness-tlon-story, authors=harness-tlon-author, spec=harness-tlon-tool
|_  bowl=bowl:gall
+$  card  card:agent:gall
+$  cards  (list card)
+$  response  [who=whom:v7:cv writ=response:writs:v7:cv]
++  head
  |=  act=action:vb
  ^-  card
  [%pass /virtual/head %agent [our.bowl %harness] %poke %harness-virtual-input-1 !>(act)]
++  running
  |=  app=@tas
  ^-  ?
  .^(? %gu /(scot %p our.bowl)/(scot %tas app)/(scot %da now.bowl)/$)
++  inbox
  |=  moon=@p
  ^-  wire
  /virtual/inbox/(scot %p moon)
++  hosting
  |=  moon=@p
  ^-  ?
  (~(has by wex.bowl) (inbox moon) our.bowl %chat)
++  watched
  |=  [=wire app=@tas]
  ^-  ?
  =/  sub  (~(get by wex.bowl) wire our.bowl app)
  ?~(sub | acked.u.sub)
++  owned
  |=  moon=@p
  ^-  ?
  ?&  ?=(%earl (clan:title moon))
      =(our.bowl (^sein:title moon))
      (running %vouch)
      =(%bot .^(?(%unknown %real %bot) %gx /(scot %p our.bowl)/vouch/(scot %da now.bowl)/status/(scot %p moon)/noun))
  ==
::  A subscription may outlive the roster entry during a retirement or
::  restart. Check live authority on ingress and again before publication.
++  active
  |=  moon=@p
  ^-  ?
  ?&  (watched /virtual/roster %steward)
      (watched (inbox moon) %chat)
      (registered moon)
  ==
::  The head cannot inspect the hand's watches, but both recheck the
::  sponsor and Steward before permitting a native bot-authored action.
++  registered
  |=  moon=@p
  ^-  ?
  ?.  &((running %steward) (running %chat) (owned moon))  |
  =/  roster=update:v2:sr
    .^  update:v2:sr  %gx
      /(scot %p our.bowl)/steward/(scot %da now.bowl)/v1/roster/steward-roster-update-1
    ==
  ?.  ?=(%init -.roster)  |
  =/  bot  (~(get by bots.roster) moon)
  ?~(bot | =('harness' harness.u.bot))
++  watch-roster
  ^-  card
  [%pass /virtual/roster %agent [our.bowl %steward] %watch /v1/roster]
++  watch-inbox
  |=  moon=@p
  ^-  card
  [%pass (inbox moon) %agent [our.bowl %chat] %watch /v4/vouched/(scot %p moon)]
++  boot
  ^-  cards
  ::  Older Groups desks have no %vouch. Their ordinary bot stays usable.
  ?.  &((running %steward) (running %vouch) (running %chat))  ~
  ?.  (~(has by wex.bowl) /virtual/roster our.bowl %steward)  ~[watch-roster]
  ~[[%pass /virtual/roster %agent [our.bowl %steward] %leave ~] watch-roster]
++  contact
  |=  [moon=@p save=?]
  ^-  cards
  ?.  (running %contacts)  ~
  =/  key=path  /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/book/(scot %p moon)
  ?:  =(save .^(? %gu key))  ~
  ::  Keep a contact the owner has customized, even on retirement.
  =/  page=page:ct  ?:(save *page:ct .^(page:ct %gx (snoc key %contact-page-0)))
  ?:  !=(~ mod.page)  ~
  =/  act=action:ct  ?:(save [%page moon ~] [%wipe ~[moon]])
  ~[[%pass /virtual/contact %agent [our.bowl %contacts] %poke %contact-action-1 !>(act)]]
++  retire
  |=  [moon=@p remove=?]
  ^-  cards
  =/  wire  (inbox moon)
  ::  A removed bot may have been registered before a refused Chat watch.
  ?.  (hosting moon)  ?:(remove ~[(head %retire moon)] ~)
  :-  [%pass wire %agent [our.bowl %chat] %leave ~]
  :-  (head %retire moon)
  ?.(remove ~ (contact moon |))
++  register
  |=  [moon=@p bot=bot:v2:sr replay=? since=@da]
  ^-  cards
  ?.  =('harness' harness.bot)  (retire moon |)
  ?.  (owned moon)  ~
  :-  (head %register moon nickname.bot model.bot persona.bot)
  %+  weld  (contact moon &)
  ?.  (hosting moon)  ~[(watch-inbox moon)]
  ?.  &(replay (active moon))  ~
  (recover moon since)
++  roster-fact
  |=  [update=update:v2:sr since=@da]
  ^-  cards
  ?-  -.update
      %retired  (retire ship.update &)
      ?(%minted %configured)  (register ship.update bot.update | since)
      %init
    ::  Also reconcile retirements missed while the hand was stopped.
    =/  stale=cards
      %+  roll  ~(tap in ~(key by wex.bowl))
      |=  [[=wire =ship app=term] acc=cards]
      ^-  cards
      ?.  &(=(ship our.bowl) =(%chat app) ?=([%virtual %inbox @ ~] wire))  acc
      =/  moon  (slav %p i.t.t.wire)
      ?:  (~(has by bots.update) moon)  acc
      (weld (retire moon &) acc)
    =/  live=cards
      %+  roll  ~(tap by bots.update)
      |=  [[moon=@p bot=bot:v2:sr] acc=cards]
      ^-  cards
      (weld (register moon bot & since) acc)
    (weld stale live)
  ==
::  A human DM from our own planet must agree in the peer, writ ID and
::  bare author. Ignore bot profiles, echoes, third parties and mutations.
++  incoming
  |=  $:  moon=@p  since=@da  id=id:v7:cv  parent=(unit id:v7:cv)
          author=author:v9:dv  content=story:d  blob=(unit @t)
      ==
  ^-  cards
  ?.  &(=(our.bowl p.id) =(our.bowl author) (gth q.id since))  ~
  =/  text  (crip (trim:command (trip (text:input moon content))))
  =/  files  (heard:attachment blob)
  ?:  &(=('' text) =('' files))  ~
  ::  A quote or embedded code must never turn into a memory command
  ::  because the text projection discarded formatting.
  =.  text
    ?:  !=('' files)  (rap 3 'Message with attachments: ' text '\0a' files ~)
    ?:  !(plain:input moon content)  (cat 3 'Message with formatting: ' text)
    text
  ::  The native hand rejects overlong inputs. Do not truncate a command.
  ?:  (gth (met 3 text) 65.536)  ~
  =/  thread  ?~(parent '' (dm-id:hist u.parent))
  ~[(head %input moon our.bowl (dm-id:hist id) thread text)]
::  The inbox fact proves the vouched side. Let the owner receive the
::  write acknowledgement before entering Harness, then check the same
::  message on the owner's side. No private text goes in a timer.
+$  pending  [moon=@p id=id:v7:cv parent=(unit id:v7:cv) digest=@uv]
++  stamp
  |=  [body=story:d blob=(unit @t)]
  ^-  @uv
  ?~(blob (sham body) (sham [body u.blob]))
++  defer
  |=  $:  moon=@p  since=@da  id=id:v7:cv  parent=(unit id:v7:cv)
          author=author:v9:dv  content=story:d  blob=(unit @t)
      ==
  ^-  cards
  ?.  &(=(our.bowl p.id) =(our.bowl author) (gth q.id since))  ~
  =/  ref=pending  [moon id parent (stamp content blob)]
  ~[[%pass /virtual/read/(scot %uv (jam ref)) %arvo %b %wait +(now.bowl)]]
++  resume
  |=  [key=@ta since=@da]
  ^-  cards
  =/  ref  ;;(pending (cue (slav %uv key)))
  ?.  &((gth q.id.ref since) (active moon.ref) (running %harness))  ~
  ?.  .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/(scot %p moon.ref))  ~
  =/  reader  ~(. messages bowl)
  ?~  top=(find-dm-post:reader moon.ref (fall parent.ref id.ref))  ~
  ?.  =(chat+/ kind.u.top)  ~
  ?~  parent.ref
    ?.  &(=(id.ref id.u.top) =(digest.ref (stamp content.u.top blob.u.top)))  ~
    (incoming moon.ref since id.ref ~ author.u.top content.u.top blob.u.top)
  ?~  reply=(find-dm-reply:reader u.top id.ref)  ~
  ?.  =(digest.ref (stamp content.u.reply blob.u.reply))  ~
  (incoming moon.ref since id.ref parent.ref author.u.reply content.u.reply blob.u.reply)
::  The vouched DM reports only the added reaction. Check it again on
::  the owner copy after Chat has committed the write. A removed reaction,
::  changed author, missing parent or a synthetic profile cannot start a turn.
+$  delayed
  [moon=@p id=id:v7:cv parent=(unit id:v7:cv) digest=@uv at=@da]
++  defer-reaction
  |=  [moon=@p id=id:v7:cv parent=(unit id:v7:cv) author=author:c react=react:c]
  ^-  cards
  ?.  &(=(moon p.id) =(our.bowl author))  ~
  =/  ref=delayed  [moon id parent (sham react) now.bowl]
  ::  A visible message can still be awaiting +verify's one-second
  ::  delivery check. Let that settle and re-read the live reaction.
  ~[[%pass /virtual/reaction/(scot %uv (jam ref)) %arvo %b %wait (add now.bowl ~s2)]]
++  resume-reaction
  |=  [key=@ta since=@da]
  ^-  cards
  =/  ref  ;;(delayed (cue (slav %uv key)))
  ?.  &((gth at.ref since) (active moon.ref) (running %harness))  ~
  ?.  .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/(scot %p moon.ref))  ~
  =/  reader  ~(. messages bowl)
  ?~  post=(find-dm-post:reader moon.ref (fall parent.ref id.ref))  ~
  ?.  =(chat+/ kind.u.post)  ~
  =/  seen=(unit [author=author:c body=story:d reacts=reacts:c])
    ?~  parent.ref
      ?.  =(id.ref id.u.post)  ~
      `[author.u.post content.u.post reacts.u.post]
    ?~  reply=(find-dm-reply:reader u.post id.ref)  ~
    `[author.u.reply content.u.reply reacts.u.reply]
  ?~  seen  ~
  ?.  =(moon.ref (author-ship:authors author.u.seen))  ~
  ?~  current=(~(get by reacts.u.seen) our.bowl)  ~
  ?.  =(digest.ref (sham u.current))  ~
  =/  feedback=reaction:social
    :*  our.bowl  [%dm moon.ref parent.ref]  [id.ref q.id.ref]
        q:(fall parent.ref id.ref)  our.bowl  u.current
    ==
  =/  thread  ?~(parent.ref '' (dm-id:hist u.parent.ref))
  =/  event  (reaction-id:social feedback at.ref)
  =/  text  (reaction-text:social u.current (story-to-text:story body.u.seen))
  ~[(head %reaction (dm-id:hist id.ref) moon.ref our.bowl event thread text)]
++  message
  |=  [moon=@p since=@da event=response]
  ^-  cards
  ?.  =([%ship our.bowl] who.event)  ~
  =*  delta  response.writ.event
  ?+  -.delta  ~
      %add
    ?.  =(chat+/ kind.essay.delta)  ~
    (defer moon since id.writ.event ~ author.essay.delta content.essay.delta blob.essay.delta)
      %add-react
    (defer-reaction moon id.writ.event ~ author.delta react.delta)
      %reply
    ?:  ?=(%add-react -.delta.delta)
      (defer-reaction moon id.delta `id.writ.event author.delta.delta react.delta.delta)
    ?.  ?=(%add -.delta.delta)  ~
    =*  essay  reply-essay.delta.delta
    (defer moon since id.delta `id.writ.event author.essay content.essay blob.essay)
  ==
::  Replay a bounded page after a watch is established or restored. The
::  same stable message IDs go through the head's durable ingress ledger.
++  recover
  |=  [moon=@p since=@da]
  ^-  cards
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      /(scot %p our.bowl)/chat/(scot %da now.bowl)/v4/vouched/(scot %p moon)/dm/(scot %p our.bowl)/writs/newest/32/heavy/chat-paged-writs-4
    ==
  %+  roll  (flop (tap:on:writs:v7:cv writs.page))
  |=  [[at=@da item=(may:v7:cv writ:v7:cv)] acc=cards]
  ^-  cards
  ?:  ?=(%| -.item)  acc
  =/  post  +.item
  ?.  =(chat+/ kind:+.post)  acc
  =/  replies=cards
    %+  roll  (flop (top:dm-replies:hist replies:-.post 16))
    |=  [[when=@da value=(may:v7:cv reply:v7:cv)] rest=cards]
    ^-  cards
    ?:  ?=(%| -.value)  rest
    =/  reply  +.value
    (weld (defer moon since id:-.reply `id:-.post author:+.reply content:+.reply blob:+.reply) rest)
  %+  weld  (defer moon since id:-.post ~ author:+.post content:+.post blob:+.post)
  (weld replies acc)
::  %chat stores the moon's copy, then relays into our own ordinary DM.
::  Only the latter proves delivery. The wire carries no message content.
++  pointer
  |=  [moon=@p effect=@uv]
  ^-  (unit @t)
  ?.  (running %harness)  ~
  ::  Optional work controls are attested by the exact local engine.
  ::  A command can have controls without model activity. A model reply
  ::  can carry both. Neither a malformed card nor a stale scope blocks text.
  =/  blob=(unit @t)
    %-  mole
    |.
    %-  need
    .^  (unit @t)  %gx
      /(scot %p our.bowl)/harness/(scot %da now.bowl)/v1/bots/(scot %p moon)/work-card/(scot %uv effect)/noun
    ==
  ?.  .^(? %gu /(scot %p our.bowl)/harness/(scot %da now.bowl)/v1/bots/(scot %p moon)/activity/(scot %uv effect))  blob
  `(pointer-id:lens moon (cat 3 'virtual-' (scot %uv effect)) blob)
++  send
  |=  pub=publication:vb
  ^-  card
  (compose pub ~)
++  compose
  |=  [pub=publication:vb blob=(unit @t)]
  ^-  card
  =/  =memo:v9:dv  [(text-to-story:story text.pub) (bot-author:authors moon.pub) now.bowl]
  =/  parent=(unit id:v7:cv)  ?:(=('' thread.pub) ~ `(dm-id:spec thread.pub))
  =/  wire=wire  /virtual/send/(scot %p moon.pub)/(scot %uv effect.pub)/(scot %da now.bowl)
  =?  wire  ?=(^ parent)  (weld wire /(scot %p p.u.parent)/(scot %da q.u.parent))
  =/  diff=diff:dm:c
    ?~  parent  [[moon.pub now.bowl] %add [memo chat+/ ~ blob] `now.bowl]
    [u.parent %reply [moon.pub now.bowl] ~ %add [memo blob] `now.bowl]
  :*  %pass  wire  %agent  [our.bowl %chat]  %poke  %chat-dm-vouched-action-2
      !>(`vouched-action:dm:c`[moon.pub our.bowl diff])
  ==
++  publish
  |=  [pub=publication:vb enabled=?]
  ^-  cards
  ?.  &(enabled (active moon.pub))  ~[(head %receipt moon.pub effect.pub | '')]
  ~[(compose pub (pointer moon.pub effect.pub))]
++  delivered
  |=  [moon=@p sent=@da parent=(unit id:v7:cv)]
  ^-  ?
  =/  history  ~(. read bowl)
  ?~  parent  (dm-live:history moon [moon sent])
  ?.  (dm-live:history moon u.parent)  |
  =/  post=(may:v7:cv writ:v7:cv)
    .^  (may:v7:cv writ:v7:cv)  %gx
      (dm-post:~(. paths [our now]:bowl) moon u.parent)
    ==
  ?:  ?=(%| -.post)  |
  %+  lien  (tap:on:replies:v7:cv replies:+.post)
  |=  [at=@da item=(may:v7:cv reply:v7:cv)]
  ?&  ?=(%& -.item)
      =([moon sent] id:+.item)
  ==
++  verify
  |=  [key=path wait=?]
  ^-  cards
  ?>  ?=([@ @ @ ?(~ [@ @ ~])] key)
  =/  moon  (slav %p i.key)
  =/  effect  (slav %uv i.t.key)
  =/  sent  (slav %da i.t.t.key)
  =/  thread  t.t.t.key
  =/  parent=(unit id:v7:cv)
    ?~  thread  ~
    `[(slav %p i.thread) (slav %da i.t.thread)]
  ?:  (delivered moon sent parent)
    ~[(head %receipt moon effect & (dm-id:hist [moon sent]))]
  ?.  wait  ~[(head %receipt moon effect | '')]
  ~[[%pass (weld /virtual/verify key) %arvo %b %wait (add now.bowl ~s1)]]
++  agent
  |=  [=wire =sign:agent:gall enabled=? since=@da]
  ^-  cards
  ?.  =(our.bowl src.bowl)  ~
  ?:  &(?=([%virtual %send @ @ @ *] wire) ?=(%poke-ack -.sign))
    ?~  p.sign  (verify t.t.wire &)
    ~[(head %receipt (slav %p i.t.t.wire) (slav %uv i.t.t.t.wire) | '')]
  ?.  enabled  ~
  ?:  =(/virtual/roster wire)
    ?:  ?=(%kick -.sign)  ~[watch-roster]
    ?.  &(?=(%fact -.sign) =(%steward-roster-update-1 p.cage.sign))  ~
    (roster-fact !<(update:v2:sr q.cage.sign) since)
  ?.  ?=([%virtual %inbox @ ~] wire)  ~
  =/  moon  (slav %p i.t.t.wire)
  ?:  ?=(%kick -.sign)  ~[(watch-inbox moon)]
  ?.  ?=(?(%watch-ack %fact) -.sign)  ~
  ?.  (active moon)  ~
  ?:  ?=(%watch-ack -.sign)  ?~(p.sign (recover moon since) ~)
  ?.  =(%writ-response-4 p.cage.sign)  ~
  (message moon since !<(response q.cage.sign))
--
