::  Only confirmed channel writes can address a workspace bot. The hand
::  shares the ordinary publications watch and Groups' live access checks.
/-  w=harness-rooms, d=channels-ver, g=groups-ver, t=harness-tlon
/+  desk=harness-rooms, virtual=harness-tlon-virtual,
    perm=harness-tlon-permissions,
    spec=harness-tlon-tool, paths=harness-tlon-paths,
    groups=harness-tlon-group-policy, hist=harness-tlon-history-read,
    attachment=harness-tlon-attachment, membership=harness-tlon-membership,
    social=harness-tlon-policy, io=harness-tlon-io, proof=channel-proof,
    authors=harness-tlon-author, story=harness-tlon-story, utf=harness-text
|_  bowl=bowl:gall
+*  roster  ~(. virtual bowl)
    access  ~(. directory:perm bowl)
    read-path  ~(. paths [our now]:bowl)
    history  ~(. hist bowl)
+$  card  card:agent:gall
++  running
  ^-  ?
  &((running:roster %groups) (running:roster %channels))
++  known
  ^-  groups:v9:g
  ?.(running ~ groups:access)
::  +audience: consent is for a particular set of members on a
::  local secret group. A pending invitation is an unsettled audience.
::
+$  audience-info  [stamp=@uv others=(list @p)]
++  audience
  |=  [flag=flag:g team=group:v9:g]
  ^-  (unit audience-info)
  ?.  ?&  =(our.bowl p.flag)  =(%secret privacy.admissions.team)
          (~(has by seats.team) our.bowl)  =(~ invited.admissions.team)
      ==
    ~
  =/  rows  ~(tap by seats.team)
  ?:  (lien rows |=([@p seat=seat:v9:g] =(0 joined.seat)))  ~
  =/  identity
    %+  turn  rows
    |=  [who=@p seat=seat:v9:g]
    [who joined.seat]
  =/  others
    %+  skip  ~(tap in ~(key by seats.team))
    |=  who=@p
    |(=(who our.bowl) (owned:roster who))
  `[(sham [flag identity others]) others]
++  destinations
  |=  book=registry:w
  ^-  [versions=(map @t @uv) display=json]
  =/  local  known
  =/  flags
    %-  silt
    %+  murn  ~(val by seats.book)
    |=  item=seat:w
    ^-  (unit flag:g)
    ?~  team=(~(get by local) group.item)  ~
    ?.  (~(has by seats.u.team) moon.item)  ~
    `group.item
  =/  rows
    %+  murn  ~(tap in flags)
    |=  flag=flag:g
    ^-  (unit [id=@t stamp=@uv entry=json])
    ?~  team=(~(get by local) flag)  ~
    ?~  scope=(audience flag u.team)  ~
    =/  id  (flag-id:spec flag)
    =/  others  (turn others.u.scope |=(who=@p `json`[%s (scot %p who)]))
    :-  ~
    :+  id  stamp.u.scope
    %-  pairs:enjs:format
    :~  ['id' %s id]  ['title' %s title.meta.u.team]
        ['audience' %s (scot %uv stamp.u.scope)]  ['others' %a others]
    ==
  :-  (my `(list (pair @t @uv))`(turn rows |=([id=@t stamp=@uv *] [id stamp])))
  [%a (turn rows |=([@t @uv entry=json] entry))]
++  titles
  ^-  (list @t)
  (turn ~(val by known) |=(team=group:v9:g title.meta.team))
::  Read the governing group once for this channel and this event. The
::  native read gate and writer set are never stored on a bot or session.
+$  access-view
  $:  ch=nest:d
      flag=flag:g
      team=group:v9:g
      writers=(set @tas)
      read=$-([@p nest:g] ?)
  ==
++  inspect
  |=  ch=nest:d
  ^-  (unit access-view)
  ?.  &(=(%chat kind.ch) running)  ~
  ?.  .^(? %gu (channel:read-path %v4 ch))  ~
  ?.  (loaded:membership ch .^(v-channels:v10:d %gx v-channels:read-path))  ~
  =/  rules=perm:v9:d  .^(perm:v9:d %gx (channel-permissions:read-path ch))
  =/  flag  group.rules
  ?.  .^(? %gu (group-exists:read-path flag))  ~
  =/  team=group:v9:g
    .^  group:v9:g  %gx
      /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/(scot %p p.flag)/[q.flag]/group-2
    ==
  ?.  &((~(has by channels.team) ch) (~(has in active-channels.team) ch))  ~
  ?.  (can-write:access ch)  ~
  ?~  seat=(~(get by seats.team) our.bowl)  ~
  ?:  =(0 joined.u.seat)  ~
  =/  read
    .^($-([@p nest:g] ?) %gx (group-can-read:read-path flag))
  ?.  (read our.bowl ch)  ~
  `[ch flag team writers.rules read]
++  where
  |=  ch=nest:d
  ^-  (unit flag:g)
  ?~  view=(inspect ch)  ~
  `flag.u.view
::  A sponsored member must qualify in its own right, including bans and
::  writer roles. Read the native decision for each individual identity.
++  entitled
  |=  [who=@p view=access-view]
  ^-  ?
  ?.  (read.view who ch.view)  |
  =/  write
    .^  (unit [admin=? roles=(set @tas)])  %gx
      (group-can-write:read-path flag.view ch.view who)
    ==
  (writable:perm writers.view write)
++  eligible
  |=  [place=seat:w links=links:w view=access-view]
  ^-  ?
  ?.  &((owned:roster moon.place) =(ch.place ch.view) =(group.place flag.view))  |
  =/  record  (~(get by links) [moon.place ch.place])
  ::  A pre-existing manual channel grant can precede a Groups seat.
  ?~  seat=(~(get by seats.team.view) moon.place)  ?=(~ record)
  ?:  =(0 joined.u.seat)  |
  ?.  ?~(record & =([group.place joined.u.seat] u.record))  |
  (entitled moon.place view)
::  Background posts require an actual member on a locally hosted team,
::  even when a manual listening grant predates the membership. A stale or
::  hidden parent is not a request to post at the top level instead.
++  task-target
  |=  [seat=seat:w parent=(unit @da)]
  ^-  ?
  ?.  &((running:roster %channels) =(our.bowl ship.ch.seat) =(our.bowl -.group.seat))  |
  ?~  view=(inspect ch.seat)  |
  ?.  &((~(has by seats.team.u.view) moon.seat) (eligible seat ~ u.view))  |
  ?~  parent  &
  ?.  (gth u.parent since.seat)  |
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  (~(has in hidden) u.parent)  |
  ?~  top=(exact:history [%channel ch.seat ~] u.parent u.parent)  |
  live.u.top
++  current
  |=  [place=seat:w links=links:w]
  ^-  ?
  ?~  view=(inspect ch.place)  |
  (eligible place links u.view)
::  Refresh one changed group, or recover the whole local roster on boot.
::  A fact is a wake-up only. Authority comes from the current scry.
++  memberships
  |=  [bots=(set @p) changed=(unit flag:g) previous=links:w]
  ^-  links:w
  =/  base=links:w
    ?~  changed  ~
    %+  roll  ~(tap by previous)
    |=  [[key=address:w old=link:w] acc=links:w]
    ?:  =(group.old u.changed)  acc
    (~(put by acc) key old)
  =/  teams  known
  =/  flags  ?~(changed ~(tap in ~(key by teams)) ~[u.changed])
  %+  roll  flags
  |=  [flag=flag:g acc=_base]
  ?.  =(our.bowl p.flag)  acc
  ?~  team=(~(get by teams) flag)  acc
  =/  local  (~(int in bots) ~(key by seats.u.team))
  ?:  =(~ local)  acc
  %+  roll  ~(tap in active-channels.u.team)
  |=  [nest=nest:g acc=_acc]
  ?.  &(=(%chat p.nest) =(our.bowl p.q.nest))  acc
  =/  ch=nest:d  [%chat our.bowl q.q.nest]
  ?~  view=(inspect ch)  acc
  ?.  =(flag flag.u.view)  acc
  %+  roll  ~(tap in local)
  |=  [moon=@p acc=_acc]
  =/  member  (~(got by seats.u.team) moon)
  ?.  ?&  !=(0 joined.member)
          (owned:roster moon)
          (entitled moon u.view)
      ==
    acc
  (~(put by acc) [moon ch] [flag joined.member])
++  follow
  ^-  card
  [%pass /coord/members %agent [our.bowl %groups] %watch /v3/groups]
++  listen
  ^-  (list card)
  ?.  running  ~
  ?:  (~(has by wex.bowl) /coord/members our.bowl %groups)  ~
  ~[follow]
::  Select just the newest owner post in the bounded live channel page.
::  Newer unshareable owner content does not cause an older post to be sent.
++  project-chat
  |=  source=@t
  ^-  ?
  =/  ch  (nest:spec source)
  ?&  =(%chat kind.ch)
      =(our.bowl ship.ch)
      =(source (nest-id:spec ch))
      ?=([~ ^] (where ch))
  ==
++  latest
  |=  feed=project:w
  ^-  (unit opportunity:w)
  ?.  (project-chat source.feed)  ~
  =/  ch  (nest:spec source.feed)
  =/  page=paged-posts:v9:d
    .^  paged-posts:v9:d  %gx
      (weld (channel-posts:read-path %v4 ch) /newest/24/outline/channel-posts-4)
    ==
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  =/  rows  (tap:on-posts:v9:d posts.page)
  =/  newest=@da  since.feed
  =|  result=(unit opportunity:w)
  |-  ^+  result
  ?~  rows  result
  =/  [id=@da post=(may:v9:d post:v9:d)]  i.rows
  ?:  |((lte id newest) ?=(%| -.post))  $(rows t.rows)
  =*  item  +.+.post
  ?.  =(our.bowl author.item)  $(rows t.rows)
  =.  result
    ?:  (~(has in hidden) id)  ~
    (opportunity:desk our.bowl feed id rev.item author.item content.item)
  $(rows t.rows, newest id)
::  A channel and an optional live parent determine one bounded page.
::  Callers check the audience and hidden parent before reading.
+$  timeline-item  [at=@da rev=@ud who=author:v9:d body=story:v9:d]
++  timeline
  |=  [ch=nest:d parent=(unit @da) before=@da count=@ud]
  ^-  (list timeline-item)
  ?~  parent
    =/  page=paged-posts:v9:d
      .^  paged-posts:v9:d  %gx
        (weld (channel-posts:read-path %v4 ch) /older/(scot %ud before)/(scot %ud count)/outline/channel-posts-4)
      ==
    %+  murn  (tap:on-posts:v9:d posts.page)
    |=  [at=@da post=(may:v9:d post:v9:d)]
    ?:  ?=(%| -.post)  ~
    `[at [rev author content]:+.+.post]
  ?~  top=(exact:history [%channel ch ~] u.parent u.parent)  ~
  ?.  live.u.top  ~
  =/  replies=replies:v9:d
    .^  replies:v9:d  %gx
      (weld (channel-replies:read-path %v4 ch u.parent) /older/(scot %ud before)/(scot %ud count)/channel-replies-4)
    ==
  %+  murn  (tap:on-replies:v9:d replies)
  |=  [at=@da reply=(may:v9:d reply:v9:d)]
  ?:  ?=(%| -.reply)  ~
  `[at [rev author content]:+.+.reply]
::  The old journal kept the exact channel, parent and post fingerprint.
::  A matching author and an unedited, visible post are also required.
::  The answer is used only for navigation, never for replay or dispatch.
++  find-origin
  |=  $:  place=seat:w  parent=(unit @da)  actor=@p  key=@t
          hidden=hidden-posts:d  rows=(list timeline-item)
      ==
  ^-  (unit @da)
  =/  hits
    %+  skim  rows
    |=  row=timeline-item
    ?&  =(0 rev.row)  (gth at.row since.place)
        !(~(has in hidden) at.row)
        =(actor (author-ship:authors who.row))
        =(key (event-key:desk ch.place parent at.row))
    ==
  ?.  ?=([^ ~] hits)  ~
  `at.i.hits
++  origin
  |=  [place=seat:w parent=(unit @da) actor=@t event=@t at=@da]
  ^-  @t
  ?.  &(=(our.bowl ship.ch.place) =(our.bowl -.group.place))  event
  ?~  key=(bare-key:desk event)  event
  ?~  author=(slaw %p actor)  event
  ?~  view=(inspect ch.place)  event
  ?.  (eligible place ~ u.view)  event
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  &(?=(^ parent) (~(has in hidden) u.parent))  event
  =/  page  (timeline ch.place parent +(at) 16)
  ?~  hit=(find-origin place parent u.author u.key hidden page)  event
  (rap 3 event '/' (scot %da u.hit) ~)
::  A mention should be able to refer to another bot's last public answer.
::  Re-read the same timeline for this inference only. Exclude owner posts,
::  guests, edits, deleted messages, attachment blobs and earlier enrollments.
++  recent
  |=  $:  place=seat:w  names=(map @p @t)
          parent=(unit @da)  before=@da
      ==
  ^-  (list quote:w)
  =/  ch  ch.place
  ?.  &(=(our.bowl ship.ch) =(our.bowl -.group.place))  ~
  ?~  view=(inspect ch)  ~
  ?.  &((eligible place ~ u.view) (owner-team team.u.view))  ~
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  &(?=(^ parent) (~(has in hidden) u.parent))  ~
  =/  rows  (timeline ch parent before 8)
  =/  snippets=(list quote:w)
    %+  murn  rows
    |=  [at=@da rev=@ud who=author:v9:d body=story:v9:d]
    ^-  (unit quote:w)
    ?.  ?&  =(0 rev)  ?=(^ who)
            (gth at since.place)  (lth at before)
            !(~(has in hidden) at)
            !=(ship.who moon.place)
            (~(has by names) ship.who)
            (owned:roster ship.who)
        ==
      ~
    =/  words  (clip-plain:utf (story-to-text:story body) 600)
    ?:  =('' words)  ~
    `[[at ship.who (~(got by names) ship.who) (sham body)] words]
  (flop (scag 4 (flop snippets)))
++  citations
  |=  [place=seat:w parent=(unit @da) refs=(list citation:w)]
  ^-  (list json)
  ?~  refs  ~
  =/  view  (inspect ch.place)
  =/  permitted
    ?~  view  |
    &((eligible place ~ u.view) (owner-team team.u.view))
  =/  hidden
    ?.  permitted  *hidden-posts:d
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  %+  turn  refs
  |=  ref=citation:w
  ^-  json
  =/  fields=(list [@t json])
    :~  ['kind' %s 'message']  ['included' %b &]  ['teammate' %b &]
        ['label' %s name.ref]  ['authorShip' %s (scot %p author.ref)]
    ==
  =/  preview=(unit @t)
    ?.  permitted  ~
    ?:  (~(has in hidden) stamp.ref)  ~
    ?:  &(?=(^ parent) (~(has in hidden) u.parent))  ~
    ?.  (owned:roster author.ref)  ~
    ::  A reply may have quoted its top-level parent. Resolve that
    ::  source in the channel, never in the list of replies to itself.
    =/  thread  ?:(=(parent `stamp.ref) ~ parent)
    ?~  rows=(timeline ch.place thread +(stamp.ref) 1)  ~
    =*  row  i.rows
    ?.  ?&  =(stamp.ref at.row)  =(0 rev.row)  ?=(^ who.row)
            =(author.ref ship.who.row)  =(digest.ref (sham body.row))
        ==
      ~
    `(clip-plain:utf (story-to-text:story body.row) 600)
  ?~  preview  (pairs:enjs:format [['reason' %s 'Original message unavailable'] fields])
  %-  pairs:enjs:format
  [['sourceId' %s (scot %ud stamp.ref)] ['preview' %s u.preview] fields]
::  Publications arrive at v4, which omits a reply's blob. Read one
::  specific, still-original message at v5. Do not use text from an edit
::  or attachment metadata to select bot mentions or recipients.
++  original
  |=  $:  msg=post:w  rev=@ud  author=author:v9:d  sent=@da
          content=story:v9:d  blob=(unit @t)
      ==
  ^-  (unit @t)
  ?.  ?&  =(0 rev)  =(who.msg author)
          =(sent.msg sent)  =(body.msg content)
      ==
    ~
  `(text-with-blob:attachment content blob)
+$  verified  [text=@t signature=(unit [id=@uv at=@da])]
++  verify
  |=  [msg=post:w revision=@ud entry=message:proof]
  ^-  (unit verified)
  =/  parent=(unit @da)  ?:(?=(%reply -.entry) `parent.entry ~)
  ?.  =(parent parent.msg)  ~
  =/  data
    ?:  ?=(%post -.entry)  [author sent content blob]:essay.entry
    [author sent content blob]:reply-essay.entry
  ?~  text=(original msg revision data)  ~
  ::  Only a remote assertion of our own identity needs sender proof.
  ::  Refuse a missing or bad signature even with guest access enabled.
  ?:  |(=(our.bowl ship.ch.msg) !=(our.bowl who.msg))  `[u.text ~]
  =/  checked
    %-  mole
    |.  (verified-message:~(. io bowl) our.bowl ch.msg body.msg entry)
  ?.  ?=([~ ~ *] checked)  ~
  `[u.text u.checked]
++  heard
  |=  msg=post:w
  ^-  (unit verified)
  ?.  (running:roster %channels)  ~
  ?.  .^(? %gu (channel:read-path %v5 ch.msg))  ~
  =/  top  (fall parent.msg id.msg)
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  |((~(has in hidden) top) (~(has in hidden) id.msg))  ~
  =/  page=paged-posts:v10:d
    .^  paged-posts:v10:d  %gx
      %+  weld  (channel-posts:read-path %v5 ch.msg)
      /older/(scot %ud +(top))/1/outline/channel-posts-5
    ==
  =/  post  (get:on-posts:v10:d posts.page top)
  ?.  ?=([~ %& *] post)  ~
  ?~  parent.msg
    (verify msg rev:+.+.u.post [%post +.+.+.u.post])
  =/  replies=replies:v10:d
    .^  replies:v10:d  %gx
      %+  weld  (channel-replies:read-path %v5 ch.msg top)
      /older/(scot %ud +(id.msg))/1/channel-replies-5
    ==
  =/  reply  (get:on-replies:v10:d replies id.msg)
  ?.  ?=([~ %& *] reply)  ~
  (verify msg rev:+.+.u.reply [%reply top +.+.+.u.reply])
++  thread-root
  |=  msg=post:w
  ^-  (unit [who=@p body=@t digest=(unit @uv)])
  ?~  parent.msg  ~
  =/  entry  (exact:history [%channel ch.msg ~] u.parent.msg u.parent.msg)
  ?~  entry  ~
  ?.  live.u.entry  ~
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  (~(has in hidden) u.parent.msg)  ~
  =/  digest  ?.(?=(^ author.u.entry) ~ `(sham content.u.entry))
  `[(author-ship:authors author.u.entry) (story-to-text:story content.u.entry) digest]
++  head
  |=  op=input:w
  ^-  card
  [%pass /virtual/room-input %agent [our.bowl %harness] %poke %harness-virtual-room-input-1 !>(op)]
::  Finish the channel write before preparing any turns. Behn keeps just
::  the locator and a digest. Re-read the post on the next event.
+$  pending
  [ch=nest:d parent=(unit @da) id=@da sent=@da at=@da digest=@uv]
++  defer
  |=  msg=post:w
  ^-  card
  =/  ref=pending  [ch.msg parent.msg id.msg sent.msg now.bowl (sham msg)]
  [%pass /rooms/read/(scot %uv (jam ref)) %arvo %b %wait +(now.bowl)]
++  resume
  |=  [key=@ta since=@da]
  ^-  (list card)
  =/  ref  ;;(pending (cue (slav %uv key)))
  ?.  &((gth at.ref since) (running:roster %harness))  ~
  =/  top  (fall parent.ref id.ref)
  ?~  row=(exact:history [%channel ch.ref parent.ref] top id.ref)  ~
  ?.  live.u.row  ~
  =/  msg=post:w  [ch.ref parent.ref id.ref author.u.row sent.ref content.u.row]
  ?.  =(digest.ref (sham msg))  ~
  ~[(head %post msg)]
++  resume-feedback
  |=  [key=@ta since=@da]
  ^-  (list card)
  =/  ref  ;;(feedback:w (cue (slav %uv key)))
  ?.  &((gth at.ref since) (running:roster %harness))  ~
  ::  The hand owns the inbox subscriptions. The head has a different
  ::  bowl, so it checks the sponsor, live roster and receipt separately.
  =/  to=destination:t  [%channel ch.ref parent.ref]
  ?~  post=(exact:history to (fall parent.ref id.ref) id.ref)  ~
  ?.  &(live.u.post ?=(^ author.u.post))  ~
  ?.  (active:roster ship.author.u.post)  ~
  ~[(head %feedback ref)]
++  feedback
  |=  ref=feedback:w
  ^-  (unit [moon=@p msg=message:w])
  ?.  ?&  =(our.bowl ship.ch.ref)  =(%chat kind.ch.ref)
          (lte at.ref now.bowl)  (lte now.bowl (add at.ref ~m10))
      ==
    ~
  =/  to=destination:t  [%channel ch.ref parent.ref]
  =/  top  (fall parent.ref id.ref)
  ?~  post=(exact:history to top id.ref)  ~
  ?.  &(live.u.post ?=(^ author.u.post))  ~
  =/  moon  ship.author.u.post
  ?.  (registered:roster moon)  ~
  ?~  current=(~(get by reacts.u.post) our.bowl)  ~
  ?.  =(digest.ref (sham u.current))  ~
  =/  hidden
    .^(hidden-posts:d %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v1/hidden-posts/noun)
  ?:  |((~(has in hidden) top) (~(has in hidden) id.ref))  ~
  =/  item=reaction:social  [our.bowl to [[moon id.ref] id.ref] top our.bowl u.current]
  ::  Repeated full-map updates must not replay the same emoji if
  ::  a teammate reacted too. Bind it to the original message identity.
  =/  event  (reaction-id:social item id.ref)
  =/  text  (reaction-text:social u.current (story-to-text:story content.u.post))
  `[moon event our.bowl text [parent.ref 0] |]
++  update
  |=  r=r-channels:v9:d
  ^-  (list card)
  =/  ch  nest.r
  ?.  ?=(?(%post %leave) -.r-channel.r)  ~
  ?.  &(=(%chat kind.ch) (running:roster %harness))  ~
  ?.  .^(? %gu /(scot %p our.bowl)/harness/(scot %da now.bowl)/v1/rooms/(scot %p ship.ch)/[name.ch])  ~
  ?:  ?=(%leave -.r-channel.r)  ~[(head %leave ch)]
  ?^  ref=(feedback:desk our.bowl r now.bowl)
    =/  key  (scot %uv (jam u.ref))
    ~[[%pass /rooms/feedback/[key] %arvo %b %wait (add now.bowl ~s2)]]
  ?~  data=(incoming:desk r)  ~
  ~[(defer u.data)]
++  send
  |=  [msg=delivery:w enabled=?]
  ^-  (list card)
  =*  slot  place.msg
  =/  id  (scot %uv token.slot)
  =/  stamp  (scot %da sent.msg)
  ::  The head rechecks the current seat and live channel permissions in
  ::  the same read that verifies this exact delivery, including the seat.
  ?.  ?&  enabled  (active:roster moon.slot)
          (running:roster %harness)
          .^(? %gu /(scot %p our.bowl)/harness/(scot %da now.bowl)/v1/seats/[id]/[stamp]/(scot %uv (sham msg)))
      ==
    ~[(head %miss token.slot sent.msg)]
  =/  blob  (pointer:roster moon.slot effect.msg)
  =/  memo=memo:v9:d  [body.msg (bot-author:authors moon.slot) sent.msg]
  =/  action=a-channels:v10:d
    ?~  parent.msg  [%channel ch.slot %post %add [memo chat+/ ~ blob]]
    [%channel ch.slot %post %reply u.parent.msg %add [memo blob]]
  :~  [%pass /rooms/post/[id]/[stamp] %agent [our.bowl %channels] %poke %channel-action-2 !>(action)]
      [%pass /rooms/timeout/[id]/[stamp] %arvo %b %wait (add now.bowl ~m2)]
  ==
++  miss
  |=  key=path
  ^-  card
  ?>  ?=([@ @ ~] key)
  (head %miss (slav %uv i.key) (slav %da i.t.key))
++  free
  |=  key=@tas
  ^-  ?
  ?.  .^(? %gu (channel:read-path %v4 [%chat our.bowl key]))  &
  |
++  available
  |=  key=@tas
  ^-  ?
  &(!(~(has by known) [our.bowl key]) (free key))
++  group
  |=  [key=@tas title=@t]
  ^-  card
  =/  args
    %-  pairs:enjs:format
    :~  ['name' %s key]
        ['title' %s title]
        ['privacy' %s 'secret']
    ==
  :*  %pass  /coord/group/[key]  %agent  [our.bowl %groups]  %poke  %group-command
      !>(`c-groups:v8:g`[%create (create:groups args our.bowl known)])
  ==
++  chat
  |=  key=@tas
  ^-  card
  =/  args
    %-  pairs:enjs:format
    :~  ['name' %s key]
        ['title' %s 'Coordination']
        ['description' %s 'Work together here. Address a bot by name with @ or reply to a bot post.']
    ==
  :*  %pass  /coord/chat/[key]  %agent  [our.bowl %channels]  %poke  %channel-action-2
      !>(`a-channels:v10:d`[%create (channel:groups args [our.bowl key])])
  ==
++  check
  |=  key=@tas
  ^-  card
  [%pass /coord/check/[key] %arvo %b %wait (add now.bowl ~s1)]
::  The initial setup still needs an empty group. Existing conversations
::  may also include other bots vouched by this owner.
++  alone
  |=  g=group:v9:g
  ^-  ?
  &(=(1 ~(wyt by seats.g)) (owner-team g))
++  owner-team
  |=  g=group:v9:g
  ^-  ?
  ?&  =(%secret privacy.admissions.g)
      (~(has by seats.g) our.bowl)
      =(~ invited.admissions.g)
      %+  levy  ~(tap in ~(key by seats.g))
      |=  who=@p
      |(=(who our.bowl) (owned:roster who))
  ==
--
