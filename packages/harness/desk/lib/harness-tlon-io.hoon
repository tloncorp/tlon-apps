::  Messenger effects and contact projection. Only this module knows which
::  public Gall marks a DM, channel post, or invitation needs.
/-  t=harness-tlon, dv=channels-ver, cv=chat-ver,
    ct=contacts, a=activity-ver, mt=meta, d=story
/+  proof=channel-proof, story=harness-tlon-story, profile=harness-tlon-profile,
    ht=harness-tools, publication=harness-tlon-publication,
    hist=harness-tlon-history, onboarding=harness-tlon-onboarding,
    paths=harness-tlon-paths, authors=harness-tlon-author,
    message=harness-tlon-message-tool, history-read=harness-tlon-history-read,
    attachment=harness-tlon-attachment
|_  bowl=bowl:gall
+*  read-path  ~(. paths [our now]:bowl)
+$  card  card:agent:gall
::
++  chat-running
  ^-  ?
  .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/$)
::
++  granted-invitations
  |=  granted=$-(@p ?)
  ^-  (list @p)
  ?.  chat-running  ~
  =/  invited=(set @p)
    .^((set @p) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/invited/ships)
  (skim ~(tap in invited) granted)
::
::  +blocked: whether this ship blocks .who on Tlon
::
++  blocked
  |=  who=@p
  ^-  ?
  (~(has in blocked-ships) who)
::
::  +blocked-ships: the ships this ship blocks on Tlon
::
++  blocked-ships
  ^-  (set @p)
  ?.  chat-running  ~
  .^((set @p) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/blocked/ships)
::
::  +block: add .who to Tlon's native block list, as the app's Block does
::
::    %chat crashes on a ship it already blocks, so check +blocked first.
::
++  block
  |=  [=wire who=@p]
  ^-  card
  [%pass wire %agent [our.bowl %chat] %poke %chat-block-ship !>(who)]
::
::  +unblock: take .who off Tlon's native block list, as the app's Unblock
::  does
::
::    %chat crashes on a ship it does not block, so check +blocked first.
::
++  unblock
  |=  [=wire who=@p]
  ^-  card
  [%pass wire %agent [our.bowl %chat] %poke %chat-unblock-ship !>(who)]
::
++  accept-invitation
  |=  who=@p
  ^-  card
  (rsvp /invite/dm/(scot %p who) who &)
::
::  +decline-invitation: %chat deletes a pending invitation it is told to
::  decline, but leaves an accepted DM it is told the same, so only a pending
::  one may be declined
::
++  decline-invitation
  |=  who=@p
  ^-  card
  (rsvp /invite/decline/(scot %p who) who |)
::
::  +rsvp: answer .who's DM invitation
::
++  rsvp
  |=  [=wire who=@p ok=?]
  ^-  card
  [%pass wire %agent [our.bowl %chat] %poke %chat-dm-rsvp !>([who ok])]
::
++  publish
  |=  [wire=wire to=destination:t text=@t sent=@da blob=(unit @t)]
  ^-  card
  (publish-story wire to (text-to-story:story text) sent ~ blob)
::
::  +publish-story: post content; channel posts also take metadata
::
++  publish-story
  |=  $:  wire=wire  to=destination:t  content=story:v9:dv  sent=@da
          meta=(unit data:mt)  blob=(unit @t)
      ==
  ^-  card
  =/  =memo:v9:dv  [content (bot-author:authors our.bowl) sent]
  ?-  -.to
      %dm
    =/  =diff:dm:v7:cv
      ?~  parent.to  [[our.bowl sent] %add [memo chat+/ ~ blob] `sent]
      ::  Parent is the author's durable writ id, not activity's local time.
      [u.parent.to %reply [our.bowl sent] ~ %add [memo blob] `sent]
    [%pass wire %agent [our.bowl %chat] %poke %chat-dm-action-2 !>(`action:dm:v7:cv`[who.to diff])]
      %channel
    ::  Use the versioned client action: Groups owns host negotiation. Its
    ::  later channel-response confirms the host-assigned post/reply identity.
    =/  action=a-channels:v10:dv
      ?~  parent.to  [%channel nest.to %post %add [memo [kind.nest.to ~] meta blob]]
      [%channel nest.to %post %reply u.parent.to %add [memo blob]]
    [%pass wire %agent [our.bowl %channels] %poke %channel-action-2 !>(action)]
      %notes
    !!
  ==
::
++  published
  |=  [to=destination:t external=@t]
  ^-  (unit publication-proof:t)
  ?.  ?=(%channel -.to)  ~
  ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  ~
  ::  Read the versioned native cache once on recovery, never poll it. Missing
  ::  channels/parents are ordinary map misses, not uncatchable failed scries.
  =/  channels=v-channels:v9:dv
    .^(v-channels:v9:dv %gx /(scot %p our.bowl)/channels/(scot %da now.bowl)/v4/v-channels/noun)
  =/  channel  (~(get by channels) nest.to)
  ?~  channel  ~
  =/  candidates=(list publication-proof:t)
    ?~  parent.to
      %+  murn  (top:mo-v-posts:v9:dv posts.u.channel 64)
      |=  [id=@da value=(may:v9:dv v-post:v9:dv)]
      ?:  ?=(%| -.value)  ~
      =/  post  +.value
      (proof:publication our.bowl to author:+.+.post sent:+.+.post id)
    =/  parent  (get:on-v-posts:v9:dv posts.u.channel u.parent.to)
    ?.  ?=([~ %& *] parent)  ~
    %+  murn  (top:mo-v-replies:v9:dv replies.u.parent 64)
    |=  [id=@da value=(may:v9:dv v-reply:v9:dv)]
    ?:  ?=(%| -.value)  ~
    =/  reply  +.value
    (proof:publication our.bowl to author:+.+.reply sent:+.+.reply id)
  =/  found
    %+  skim  candidates
    |=  proof=publication-proof:t
    =(external (rap 3 (scot %p our.bowl) '/' (scot %da sent.proof) ~))
  ?~(found ~ `i.found)
::
++  invitation-posts
  |=  [who=@p since=@da]
  ^-  (list incoming-event:v8:a)
  ::  The first DM arrives as an invitation, not a post notification. After
  ::  accepting, project a bounded page through the usual admission gate.
  ::  Original writ ids make overlap with live activity idempotent.
  (murn (their-writs who since) dm-post)
::
::  +newest-post: .who's newest DM post after .since, as +invitation-posts
::  projects it; ~ when it was deleted
::
++  newest-post
  |=  [who=@p since=@da]
  ^-  (unit incoming-event:v8:a)
  =/  theirs  (flop (their-writs who since))
  ?~  theirs  ~
  (dm-post i.theirs)
::
::  +their-writs: .who's posts in its DM after .since, live or deleted, from
::  the newest page, oldest first
::
++  their-writs
  |=  [who=@p since=@da]
  ^-  (list [time=@da item=(may:v7:cv writ:v7:cv)])
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      (weld (dm-writs:read-path who) /newest/64/light/chat-paged-writs-4)
    ==
  %+  skim  (tap:on:writs:v7:cv writs.page)
  |=  [time=@da item=(may:v7:cv writ:v7:cv)]
  ?.  (gth time since)  |
  ?:  ?=(%| -.item)  =(who p.id.item)
  =/  post  +.item
  &(=(who p.id:-.post) =(chat+/ kind:+.post))
::
::  +dm-post: a live DM writ as admission reads a DM post; ~ when deleted
::
++  dm-post
  |=  [time=@da item=(may:v7:cv writ:v7:cv)]
  ^-  (unit incoming-event:v8:a)
  ?:  ?=(%| -.item)  ~
  =/  post  +.item
  `[%dm-post [id:-.post time] [%ship p.id:-.post] content:+.post |]
::
::  +dm-recent: the newest posts of a DM, oldest first, with their blobs.
::  Workspace cards and taps are read from here; nothing else records them.
::
++  dm-recent
  |=  who=@p
  ^-  (list [at=@da author=@p content=story:d blob=(unit @t)])
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      (weld (dm-writs:read-path who) /newest/100/light/chat-paged-writs-4)
    ==
  =/  rows
    %+  murn  (tap:on:writs:v7:cv writs.page)
    |=  [time=@da item=(may:v7:cv writ:v7:cv)]
    ^-  (unit [at=@da author=@p content=story:d blob=(unit @t)])
    ?.  ?=(%& -.item)  ~
    =/  post  +.item
    :-  ~
    :^  time  (author-ship:authors author:+.post)
      content:+.post
    blob:+.post
  (sort rows |=([a=[at=@da *] b=[at=@da *]] (lth at.a at.b)))
::
::  Only read replies while their parent is live. A missing parent's
::  replies scry fails rather than returning an empty page.
++  channel-message
  |=  event=incoming-event:v8:a
  ^-  (unit message:proof)
  =/  read  ~(. message bowl)
  ?+  -.event  ~
      %post
    ?.  (joined channel.event)  ~
    =/  post  (find-post:read channel.event time.key.event)
    ?~  post  ~
    ?.  =(p.id.key.event (author-ship:authors author:+.+.u.post))  ~
    `[%post +.+.u.post]
  ::
      %reply
    ?.  (joined channel.event)  ~
    ?~  (find-post:read channel.event time.parent.event)  ~
    =/  reply  (find-reply:read channel.event time.parent.event time.key.event)
    ?~  reply  ~
    ?.  =(p.id.key.event (author-ship:authors author:+.+.u.reply))  ~
    `[%reply time.parent.event +.+.u.reply]
  ==
::
::  +owner-proof: authenticate exactly the message the hand will admit.
::  activity carries the story separately. An edit, deletion or a different
::  host copy between the event and this read must not authorize that story.
::
++  owner-proof
  |=  event=incoming-event:v8:a
  ^-  (unit [id=@uv at=@da])
  ?.  ?=(?(%post %reply) -.event)  ~
  =/  who  p.id.key.event
  =/  [nest=nest:dv story=story:v10:dv]
    ?:  ?=(%post -.event)  [channel.event content.event]
    [channel.event content.event]
  =/  found  (channel-message event)
  ?~  found  ~
  (verified-message who nest story u.found)
::  The room hand already read the exact original at v5. Both paths
::  verify the same native payload and use the sender's stable proof id.
++  verified-message
  |=  [who=@p nest=nest:dv story=story:v10:dv msg=message:proof]
  ^-  (unit [id=@uv at=@da])
  =/  memo=memo:v10:dv
    ?:(?=(%post -.msg) -.essay.msg -.reply-essay.msg)
  ?.  =(story content.memo)  ~
  =/  signed  (verify:proof our.bowl now.bowl who nest ~ msg)
  ?~  signed  ~
  ::  The host assigns ids and can resend under a new one. Deduplicate by
  ::  the sender's client id in this channel or thread, including retries.
  =/  parent=(unit @da)  ?:(?=(%post -.msg) ~ `parent.msg)
  `[(sham [who nest parent sent.memo]) u.signed]
::
::  +event-blob: the blob of the exact message an activity event names
::
::    Activity does not carry blobs. Read only the exact native message,
::    never a conversation-wide search that could attach somebody else's
::    data, and a channel message only while it is live and by the event's
::    author: a missing, deleted or unreadable message has no blob. A DM's
::    id names its author.
::
++  event-blob
  |=  event=incoming-event:v8:a
  ^-  (unit @t)
  =/  read  ~(. message bowl)
  ?+  -.event  ~
      %dm-post
    ?.  ?=(%ship -.whom.event)  ~
    =/  writ  (dm-writ p.whom.event key.event %light)
    ?~  writ  ~
    blob:+.u.writ
  ::
      %dm-reply
    ?.  ?=(%ship -.whom.event)  ~
    =/  parent  (dm-writ p.whom.event parent.event %heavy)
    ?~  parent  ~
    =/  reply  (dm-reply:read u.parent id.key.event)
    blob:+.reply
  ::
      ?(%post %reply)
    =/  found  (channel-message event)
    ?~  found  ~
    ?:(?=(%post -.u.found) blob.essay.u.found blob.reply-essay.u.found)
  ==
::  +dm-writ: .who's live DM post at .key, with its replies when .mode is
::  %heavy; ~ when it is missing or deleted
::
++  dm-writ
  |=  [who=@p key=message-key:a mode=?(%light %heavy)]
  ^-  (unit writ:v7:cv)
  =/  found  (dm-at:~(. history-read bowl) who time.key mode)
  ?.  ?=([~ %& *] found)  ~
  ?.  =(id.key id.+.u.found)  ~
  `+.u.found
::  +joined: whether local %channels has .nest; its exact-message scries
::  crash on a channel it lacks
::
++  joined
  |=  nest=[kind=@tas ship=@p name=@tas]
  ^-  ?
  ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  |
  .^(? %gu (channel:read-path %v4 nest))
::
++  onboarding-request
  |=  event=incoming-event:v8:a
  ^-  (unit @t)
  (bind (onboarding-data event) head)
++  onboarding-data
  |=  event=incoming-event:v8:a
  ^-  (unit [prompt=@t timezone=(unit @t)])
  ?.  ?=(?(%dm-post %post) -.event)  ~
  (parse:onboarding p.id.key.event (event-blob event))
::
++  history
  |=  to=destination:t
  ^-  (list [id=@t author=@p sent=@da text=@t])
  ?-  -.to
      %dm
    ?^  parent.to
      =/  post=(may:v7:cv writ:v7:cv)
        .^  (may:v7:cv writ:v7:cv)  %gx
          (dm-post:read-path who.to u.parent.to)
        ==
      ?:  ?=(%| -.post)  ~
      (dm-thread:hist +.post)
    =/  page=paged-writs:v7:cv
      .^  paged-writs:v7:cv  %gx
        (weld (dm-writs:read-path who.to) /newest/20/light/chat-paged-writs-4)
      ==
    %+  murn  (tap:on:writs:v7:cv writs.page)
    |=  [time=@da item=(may:v7:cv writ:v7:cv)]
    ^-  (unit [id=@t author=@p sent=@da text=@t])
    ?.  ?=(%& -.item)  ~
    =/  post  +.item
    =/  author  author:+.post
    :-  ~
    :*  (rap 3 (scot %p p.id:-.post) '/' (scot %da q.id:-.post) ~)
        (author-ship:authors author)
        sent:+.post
        (clip:ht (text-with-blob:attachment content:+.post blob:+.post) 800)
    ==
      %channel
    ?^  parent.to
      ::  Fetch one outline around the exact parent, never all thread replies.
      ::  Replies carry their blob only from %v5 on.
      =/  page=paged-posts:v10:dv
        .^  paged-posts:v10:dv  %gx
          %+  weld  (channel-posts:read-path %v5 nest.to)
          /older/(scot %ud +(u.parent.to))/1/outline/channel-posts-5
        ==
      =/  post  (get:on-posts:v10:dv posts.page u.parent.to)
      ?>  ?=([~ %& *] post)
      =/  =replies:v10:dv
        .^  replies:v10:dv  %gx
          %+  weld  (channel-replies:read-path %v5 nest.to u.parent.to)
          /newest/19/channel-replies-5
        ==
      (channel-thread:hist +.u.post replies)
    =/  page=paged-posts:v9:dv
      .^  paged-posts:v9:dv  %gx
        (weld (channel-posts:read-path %v4 nest.to) /newest/20/outline/channel-posts-4)
      ==
    %+  murn  (tap:on-posts:v9:dv posts.page)
    |=  [time=@da item=(may:v9:dv post:v9:dv)]
    ^-  (unit [id=@t author=@p sent=@da text=@t])
    ?.  ?=(%& -.item)  ~
    =/  post  +.item
    =/  author  author:+.+.post
    :-  ~
    :*  (scot %da id:-.post)
        (author-ship:authors author)
        sent:+.+.post
        (clip:ht (text-with-blob:attachment content:+.+.post blob:+.+.post) 800)
    ==
      %notes
    ~
  ==
::
::  +dm-review: a DM's newest 50 top-level messages and the newest five
::  replies in each of their threads, both sides. A reply's ID follows its
::  parent's.
::
++  dm-review
  |=  who=@p
  ^-  (list [id=@t author=@p sent=@da text=@t])
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      (weld (dm-writs:read-path who) /newest/50/heavy/chat-paged-writs-4)
    ==
  =/  message
    |=  [id=@t author=author:v7:cv sent=@da content=story:d]
    [id (author-ship:authors author) sent (clip:ht (story-to-text:story content) 800)]
  %-  zing
  %+  turn  (tap:on:writs:v7:cv writs.page)
  |=  [time=@da item=(may:v7:cv writ:v7:cv)]
  ^-  (list [id=@t author=@p sent=@da text=@t])
  ?.  ?=(%& -.item)  ~
  =/  post  +.item
  =/  parent  (dm-id:hist id:-.post)
  :-  (message parent author:+.post sent:+.post content:+.post)
  %+  murn  (top:dm-replies:hist replies:-.post 5)
  |=  [at=@da value=(may:v7:cv reply:v7:cv)]
  ?:  ?=(%| -.value)  ~
  =/  reply  +.value
  :-  ~
  %:  message
    (rap 3 parent '/' (dm-id:hist id:-.reply) ~)
    author:+.reply
    sent:+.reply
    content:+.reply
  ==
++  history-json
  |=  to=destination:t
  ^-  json
  :-  %a
  %+  turn  (history to)
  |=  [id=@t author=@p sent=@da text=@t]
  %-  pairs:enjs:format
  :~  ['message_id' %s id]
      ['author' %s (scot %p author)]
      ['sent' %s (scot %da sent)]
      ['text' %s text]
  ==
::
++  react-to
  |=  [wire=wire to=destination:t message=@t emoji=(unit @t)]
  ^-  card
  ?-  -.to
      %dm
    =/  parts  (need (rush (cat 3 '/' message) stap))
    ?>  ?=([@ @ ~] parts)
    =/  =id:v7:cv  [(slav %p i.parts) (slav %da i.t.parts)]
    =/  =delta:writs:v7:cv
      ?:  |(?=(~ parent.to) =(id u.parent.to))
        ?~(emoji [%del-react our.bowl] [%add-react our.bowl u.emoji])
      [%reply id ~ ?~(emoji [%del-react our.bowl] [%add-react our.bowl u.emoji])]
    =/  root
      ?:  |(?=(~ parent.to) =(id u.parent.to))  id
      u.parent.to
    :*  %pass  wire  %agent  [our.bowl %chat]  %poke  %chat-dm-action-2
        !>(`action:dm:v7:cv`[who.to root delta])
    ==
      %channel
    =/  id=@da  (slav %da message)
    =/  action=a-channels:v9:dv
      ?:  |(?=(~ parent.to) =(id u.parent.to))
        [%channel nest.to %post ?~(emoji [%del-react id our.bowl] [%add-react id our.bowl u.emoji])]
      :*  %channel  nest.to  %post  %reply  u.parent.to
          ?~(emoji [%del-react id our.bowl] [%add-react id our.bowl u.emoji])
      ==
    [%pass wire %agent [our.bowl %channels] %poke %channel-action-1 !>(action)]
      %notes
    !!
  ==
::
++  self-profile
  ^-  json
  %-  encode:profile
  .^(contact:ct %gx /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/self/contact-1)
::
++  claims
  |=  [advertise=? online=?]
  ^-  (unit card)
  ?.  .^(? %gu /(scot %p our.bowl)/contacts/(scot %da now.bowl)/$)  ~
  =/  con
    .^(contact:ct %gx /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/self/contact-1)
  =/  patch
    ?.  advertise  (withdraw:profile con)
    (~(uni by (liveness:profile online con)) (bot-info:profile con))
  ?~  patch  ~
  `(edit-profile /claims patch)
::
++  edit-profile
  |=  [wire=wire fields=contact:ct]
  ^-  card
  [%pass wire %agent [our.bowl %contacts] %poke %contact-action-1 !>(`action:ct`[%self fields])]
::
::  +nickname: the display name a ship published in Contacts, if any
::
::    a name set for the ship on this one is private, and a channel's other
::    members would see it, so only the ship's own profile is read.
::    the existence checks come first: a scry for a ship Contacts does not
::    know fails, and nothing catches a failed scry.
++  nickname
  |=  who=@p
  ^-  (unit @t)
  =/  base=path  /(scot %p our.bowl)/contacts/(scot %da now.bowl)
  ?.  .^(? %gu (snoc base %$))  ~
  =/  known=path  (weld base /v1/peer/(scot %p who))
  ?.  .^(? %gu known)  ~
  =/  far  .^(foreign:ct %gx (snoc known %contact-foreign-0))
  ?~  for.far  ~
  =/  nick  (~(get by con.for.far) %nickname)
  ?.  ?=([~ %text *] nick)  ~
  ?:  =('' p.u.nick)  ~
  `p.u.nick
++  contacts
  ^-  json
  =/  =directory:ct
    .^  directory:ct  %gx
      /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/directory/contact-directory-0
    ==
  :-  %a
  %+  turn  ~(tap by directory)
  |=  [who=@p leaf=leaf:ct]
  ::  Remote fields take priority; local fields fill gaps in the profile.
  =/  merged  (~(uni by mod.leaf) con.leaf)
  =/  nick  (~(get by merged) %nickname)
  %-  pairs:enjs:format
  :~  ['ship' %s (scot %p who)]
      ['nickname' %s ?:(?=([~ %text *] nick) p.u.nick '')]
      ['contact' %b contact.leaf]
  ==
--
