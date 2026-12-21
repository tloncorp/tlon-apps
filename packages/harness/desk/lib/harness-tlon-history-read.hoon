::  Versioned, bounded native reads for one already-authorized destination.
/-  t=harness-tlon, cv=chat-ver, dv=channels-ver
/+  hp=harness-tlon-history-page, hist=harness-tlon-history,
    paths=harness-tlon-paths, story=harness-tlon-story
|_  bowl=bowl:gall
+*  read-path  ~(. paths [our now]:bowl)
++  load
  |=  [to=destination:t before=(unit @da) count=@ud]
  ^-  [parent=(unit message:hp) rows=(list row:hp)]
  ?>  &((gth count 0) (lte count 65))
  =/  window=path
    ?~  before  /newest/(scot %ud count)
    /older/(scot %ud u.before)/(scot %ud count)
  ?-  -.to
      %dm
    ?^  parent.to
      =/  post=(may:v7:cv writ:v7:cv)
        .^  (may:v7:cv writ:v7:cv)  %gx
          (dm-post:read-path who.to u.parent.to)
        ==
      ?>  ?=(%& -.post)
      =/  rows
        ?~  before  (top:dm-replies:hist replies:+.post count)
        (bat:dm-replies:hist replies:+.post before count)
      :-  `(dm-post:hp +.post)
      %+  turn  rows
      |=  [at=@da value=(may:v7:cv reply:v7:cv)]
      ^-  row:hp
      [at ?:(?=(%| -.value) ~ `(dm-reply:hp +.value))]
    =/  target=path
      %+  weld
        (dm-writs:read-path who.to)
      (weld window /light/chat-paged-writs-4)
    =/  page=paged-writs:v7:cv  .^(paged-writs:v7:cv %gx target)
    :-  ~
    %+  turn  (tap:on:writs:v7:cv writs.page)
    |=  [at=@da value=(may:v7:cv writ:v7:cv)]
    ^-  row:hp
    [at ?:(?=(%| -.value) ~ `(dm-post:hp +.value))]
      %channel
    ?^  parent.to
      ::  A thread reads at %v5, the first version whose replies carry
      ::  their blob, its parent with them.
      =/  page=paged-posts:v10:dv
        .^  paged-posts:v10:dv  %gx
          %+  weld  (channel-posts:read-path %v5 nest.to)
          /older/(scot %ud +(u.parent.to))/1/outline/channel-posts-5
        ==
      ::  The exclusive upper bound selects the parent at its exact post ID.
      =/  parent  (get:on-posts:v10:dv posts.page u.parent.to)
      ?>  ?=([~ %& *] parent)
      =/  post  +.u.parent
      =/  target=path
        %+  weld
          (channel-replies:read-path %v5 nest.to u.parent.to)
        (weld window /channel-replies-5)
      =/  =replies:v10:dv  .^(replies:v10:dv %gx target)
      :-  %-  some
          %:  make-message-blob:hp
            (scot %da id:-.post)
            author:+.+.post
            sent:+.+.post
            content:+.+.post
            blob:+.+.post
          ==
      %+  turn  (tap:on-replies:v10:dv replies)
      |=  [at=@da value=(may:v10:dv reply:v10:dv)]
      ^-  row:hp
      [at ?:(?=(%| -.value) ~ `(channel-reply:hp +.value))]
    =/  target=path
      %+  weld
        (channel-posts:read-path %v4 nest.to)
      (weld window /outline/channel-posts-4)
    =/  page=paged-posts:v9:dv  .^(paged-posts:v9:dv %gx target)
    :-  ~
    %+  turn  (tap:on-posts:v9:dv posts.page)
    |=  [at=@da value=(may:v9:dv post:v9:dv)]
    ^-  row:hp
    [at ?:(?=(%| -.value) ~ `(channel-post:hp +.value))]
      %notes
    [~ ~]
  ==
::  Whether a channel message's own author has a bot profile.
++  bot-author
  |=  [to=destination:t id=@da]
  ^-  (unit ?)
  (bind (written to id) |=([* =author:v9:dv] ?=(^ author)))
::  A channel message's author, and whether it is still there or deleted.
++  written
  |=  [to=destination:t id=@da]
  ^-  (unit [live=? =author:v9:dv])
  ?.  ?=(%channel -.to)  ~
  (bind (exact to (fall parent.to id) id) |=([live=? =author:v9:dv *] [live author]))
::  +exact: one message's author, whether it is still there or deleted, and
::  while it is there, its content and reactions
::
::    .top is the time key of the top-level message, .id that of the message
::    itself. ~ when local %channels or %chat lacks the channel, DM, post,
::    parent or reply: Activity rows outlive a left channel, a declined DM
::    or a deletion, and the exact-message scries crash on a miss. A DM
::    reply is read from its live parent.
++  exact
  |=  [to=destination:t top=@da id=@da]
  ^-  (unit [live=? =author:v9:dv content=story:v9:dv =reacts:v9:dv])
  ?-  -.to
      %dm
    =/  writ  (dm-at who.to top ?~(parent.to %light %heavy))
    ?~  writ  ~
    ?~  parent.to
      ?:  ?=(%| -.u.writ)  `[| author.u.writ ~ ~]
      `[& author content reacts]:+.u.writ
    ?:  ?=(%| -.u.writ)  ~
    =/  reply  (get:on:dm-replies:hist replies:+.u.writ id)
    ?~  reply  ~
    ?:  ?=(%| -.u.reply)  `[| author.u.reply ~ ~]
    `[& author content reacts]:+.u.reply
  ::
      %channel
    ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  ~
    ?.  .^(? %gu (channel:read-path %v4 nest.to))  ~
    =/  page=paged-posts:v9:dv
      .^  paged-posts:v9:dv  %gx
        %+  weld  (channel-posts:read-path %v4 nest.to)
        /older/(scot %ud +(top))/1/outline/channel-posts-4
      ==
    ::  The exclusive upper bound selects the post at its exact ID, if present.
    =/  post  (get:on-posts:v9:dv posts.page top)
    ?~  post  ~
    ?~  parent.to
      ?:  ?=(%| -.u.post)  `[| author.u.post ~ ~]
      `[& author content reacts]:+.u.post
    ::  A deleted parent's replies cannot be read without crashing.
    ?:  ?=(%| -.u.post)  ~
    =/  =replies:v9:dv
      .^  replies:v9:dv  %gx
        %+  weld  (channel-replies:read-path %v4 nest.to u.parent.to)
        /older/(scot %ud +(id))/1/channel-replies-4
      ==
    =/  reply  (get:on-replies:v9:dv replies id)
    ?~  reply  ~
    ?:  ?=(%| -.u.reply)  `[| author.u.reply ~ ~]
    `[& author content reacts]:+.u.reply
      %notes
    ~
  ==
::  +dm-at: the DM message with .who stored at .at, with its replies when
::  .mode is %heavy; ~ when %chat lacks the DM or the message
::
::    The exact-post scry crashes on a miss, a deleted post or a DM %chat
::    lacks, so the post is read as a one-post page bounded just above .at.
::
++  dm-at
  |=  [who=@p at=@da mode=?(%light %heavy)]
  ^-  (unit (may:v7:cv writ:v7:cv))
  =/  base=path  /(scot %p our.bowl)/chat/(scot %da now.bowl)
  ?.  .^(? %gu (snoc base %$))  ~
  ?.  .^(? %gu (weld base /dm/(scot %p who)))  ~
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      %+  weld  (dm-writs:read-path who)
      /older/(scot %ud +(at))/1/[mode]/chat-paged-writs-4
    ==
  (get:on:writs:v7:cv writs.page at)
::  +dm-live: whether %chat holds a live DM message with .who whose durable
::  id is .id, wherever it stored it
::
::    The existence scry finds the message by that id without crashing on a
::    miss, but answers for a deleted message too. The page around the
::    message, with no neighbors, tells the two apart; for an id %chat
::    lacks it comes under another mark, so it is read only after the
::    existence scry.
::
++  dm-live
  |=  [who=@p id=[@p @da]]
  ^-  ?
  =/  base=path  /(scot %p our.bowl)/chat/(scot %da now.bowl)
  ?.  .^(? %gu (snoc base %$))  |
  ?.  .^(? %gu (weld base /dm/(scot %p who)))  |
  =/  key=path  /(scot %p -.id)/(scot %ud +.id)
  ?.  .^(? %gu :(weld base /dm/(scot %p who)/writs/writ/id key))  |
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      ;:  weld
        (dm-writs:read-path who)
        /around
        key
        /0/light/chat-paged-writs-4
      ==
    ==
  ?=([[@ %& *] ~] (tap:on:writs:v7:cv writs.page))
::  The current text of one channel post or reply, or ~ when local
::  %channels lacks it or it was deleted. Reads as +bot-author does.
++  channel-text
  |=  [nest=nest:dv id=@da parent=(unit @da)]
  ^-  (unit @t)
  ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  ~
  ?.  .^(? %gu (channel:read-path %v4 nest))  ~
  =/  top=@da  (fall parent id)
  =/  page=paged-posts:v9:dv
    .^  paged-posts:v9:dv  %gx
      %+  weld  (channel-posts:read-path %v4 nest)
      /older/(scot %ud +(top))/1/outline/channel-posts-4
    ==
  =/  post  (get:on-posts:v9:dv posts.page top)
  ?.  ?=([~ %& *] post)  ~
  ?~  parent  `(story-to-text:story content:+.+.+.u.post)
  =/  =replies:v9:dv
    .^  replies:v9:dv  %gx
      %+  weld  (channel-replies:read-path %v4 nest u.parent)
      /older/(scot %ud +(id))/1/channel-replies-4
    ==
  =/  reply  (get:on-replies:v9:dv replies id)
  ?.  ?=([~ %& *] reply)  ~
  `(story-to-text:story content:+.+.+.u.reply)
::  The current text of one group DM post or reply, or ~ when deleted. A
::  reply is found by its server time in its parent's thread.
++  club-text
  |=  [club=@uv id=[@p @da] parent=(unit [@p @da]) at=@da]
  ^-  (unit @t)
  =/  post=(may:v7:cv writ:v7:cv)
    .^((may:v7:cv writ:v7:cv) %gx (club-post:read-path club (fall parent id)))
  ?:  ?=(%| -.post)  ~
  ?~  parent  `(story-to-text:story content:+.+.post)
  =/  thread  ((on @da (may:v7:cv reply:v7:cv)) lte)
  =/  reply  (get:thread replies:+.post at)
  ?.  ?=([~ %& *] reply)  ~
  `(story-to-text:story content:+.+.u.reply)
--
