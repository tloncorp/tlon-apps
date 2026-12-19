::  Exact native message reads and edits; preserve metadata and original identity.
/-  t=harness-tlon, cv=chat-ver, dv=channels-ver
/+  spec=harness-tlon-tool, hp=harness-tlon-history-page,
    hist=harness-tlon-history, story=harness-tlon-story,
    conversation=harness-tlon-conversation-tool, paths=harness-tlon-paths,
    authors=harness-tlon-author
|_  bowl=bowl:gall
+*  read-path  ~(. paths [our now]:bowl)
::
++  dm-post
  |=  [who=@p id=[@p @da]]
  ^-  writ:v7:cv
  =/  value=(may:v7:cv writ:v7:cv)
    .^  (may:v7:cv writ:v7:cv)  %gx
      (dm-post:read-path who id)
    ==
  ?>  ?=(%& -.value)
  +.value
::
++  dm-reply
  |=  [post=writ:v7:cv id=[@p @da]]
  ^-  reply:v7:cv
  (need (find-dm-reply post id))
::
++  find-dm-reply
  |=  [post=writ:v7:cv id=[@p @da]]
  ^-  (unit reply:v7:cv)
  =/  found=(list [at=@da value=(may:v7:cv reply:v7:cv)])
    %+  skim  (tap:on:dm-replies:hist replies.post)
    |=  [at=@da value=(may:v7:cv reply:v7:cv)]
    ?:(?=(%| -.value) | =(id id.+.value))
  ?~  found  ~
  ?>  ?=(%& -.value.i.found)
  `+.value.i.found
::
++  channel-post
  |=  [nest=[kind=@tas ship=@p name=@tas] id=@da]
  ^-  post:v10:dv
  (need (find-post nest id))
::
::  +find-post: a joined channel's post, unless it is missing or deleted
::
++  find-post
  |=  [nest=[kind=@tas ship=@p name=@tas] id=@da]
  ^-  (unit post:v10:dv)
  =/  page=paged-posts:v10:dv
    .^  paged-posts:v10:dv  %gx
      %+  weld  (channel-posts:read-path %v5 nest)
      /older/(scot %ud +(id))/1/outline/channel-posts-5
    ==
  =/  value  (get:on-posts:v10:dv posts.page id)
  ?.  ?=([~ %& *] value)  ~
  `+.u.value
::
++  channel-reply
  |=  [nest=[kind=@tas ship=@p name=@tas] parent=@da id=@da]
  ^-  reply:v10:dv
  (need (find-reply nest parent id))
::
::  +find-reply: a reply, unless it is missing or deleted. The replies read
::  crashes when the parent post is missing or deleted.
::
++  find-reply
  |=  [nest=[kind=@tas ship=@p name=@tas] parent=@da id=@da]
  ^-  (unit reply:v10:dv)
  =/  =replies:v10:dv
    .^  replies:v10:dv  %gx
      %+  weld  (channel-replies:read-path %v5 nest parent)
      /older/(scot %ud +(id))/1/channel-replies-5
    ==
  =/  value  (get:on-replies:v10:dv replies id)
  ?.  ?=([~ %& *] value)  ~
  `+.u.value
::
::  The DM id includes the sender's time, which can differ from the local
::  time key. %gu checks the id, including tombstones. A zero-radius page
::  around that id returns the tombstone where an exact scry would fail.
::
++  find-dm-post
  |=  [who=@p id=[@p @da]]
  ^-  (unit writ:v7:cv)
  =/  base=path  /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/(scot %p who)
  =/  key=path  /(scot %p -.id)/(scot %ud +.id)
  ?.  .^(? %gu (weld base (weld /writs/writ/id key)))  ~
  =/  page=paged-writs:v7:cv
    .^  paged-writs:v7:cv  %gx
      %+  weld  (dm-writs:read-path who)
      (weld /around (weld key /0/heavy/chat-paged-writs-4))
    ==
  =/  rows  (tap:on:writs:v7:cv writs.page)
  ?.  ?=([[@ %& *] ~] rows)  ~
  `+.+.i.rows
::
::  +lookup: a live message in .to. A reaction can also target the
::  thread's own parent, which history returns alongside its replies.
::
++  lookup
  |=  [allow-parent=? args=json to=destination:t]
  ^-  (each message:hp @t)
  ?:  ?=(%notes -.to)  !!
  =/  raw  (required:spec args 'message_id' 256)
  =/  absent
    |=  parent=(unit *)
    ?~(parent 'that post' 'the post that reply belongs to')
  ?-  -.to
      %dm
    =/  id  (dm-id:spec raw)
    =?  parent.to  &(allow-parent =(`id parent.to))  ~
    =/  post  (find-dm-post who.to (fall parent.to id))
    ?~  post  [%| (absent parent.to)]
    ?~  parent.to  [%& (dm-post:hp u.post)]
    =/  reply  (find-dm-reply u.post id)
    ?~  reply  [%| 'that reply']
    [%& (dm-reply:hp u.reply)]
      %channel
    =/  id  (timestamp:spec raw)
    =?  parent.to  &(allow-parent =(`id parent.to))  ~
    =/  post  (find-post nest.to (fall parent.to id))
    ?~  post  [%| (absent parent.to)]
    ?~  parent.to
      :-  %&
      %:  make-message-blob:hp
        (scot %da id)
        author:+.+.u.post
        sent:+.+.u.post
        content:+.+.u.post
        blob:+.+.u.post
      ==
    =/  reply  (find-reply nest.to u.parent.to id)
    ?~  reply  [%| 'that reply']
    :-  %&
    %:  make-message-blob:hp
      (scot %da id)
      author:+.+.u.reply
      sent:+.+.u.reply
      content:+.+.u.reply
      blob:+.+.u.reply
    ==
  ==
::
++  get
  |=  args=json
  ^-  message:hp
  =/  to  (destination:spec args)
  ?>  (available:~(. conversation bowl) to)
  =/  found  (lookup | args to)
  ?>  ?=(%& -.found)
  p.found
::
++  render
  |=  [args=json message=message:hp]
  ^-  json
  =/  offset  (offset:spec args)
  =/  total  (met 3 text.message)
  ?>  (lte offset total)
  ::  Offsets returned here always land on a UTF-8 boundary.
  ?>  (boundary:spec text.message offset)
  =/  rest  (rsh [3 offset] text.message)
  =/  chunk  (clip-text:hp rest 2.000)
  =/  next-offset  (add offset (met 3 chunk))
  %-  pairs:enjs:format
  :~  ['message_id' %s id.message]
      ['author' %s (scot %p author.message)]
      ['sent' %s (scot %da sent.message)]
      ['text' %s chunk]
      ['total_bytes' (numb:enjs:format total)]
      ['next_offset' ?:((lth next-offset total) [%s (scot %ud next-offset)] ~)]
  ==
::
++  around
  |=  [to=destination:t focus=message:hp]
  ^-  json
  (around-with to focus |=(message:hp &))
::  The reader of a virtual conversation must filter every neighbor before
::  any snippet, attachment or metadata is projected.
++  around-with
  |=  [to=destination:t focus=message:hp visible=$-(message:hp ?)]
  ^-  json
  =/  rows=(list message:hp)
    ?-  -.to
        %dm
      =/  id  (dm-id:spec id.focus)
      =/  post  (dm-post who.to ?~(parent.to id u.parent.to))
      ?^  parent.to
        =/  reply  (dm-reply post id)
        =/  at  time.reply
        =/  rows
          %+  weld
            (bat:dm-replies:hist replies.post `+(at) 6)
          (tab:on:dm-replies:hist replies.post `at 5)
        %+  murn  rows
        |=  [at=@da value=(may:v7:cv reply:v7:cv)]
        ?:  ?=(%| -.value)  ~
        `(dm-reply:hp +.value)
      =/  page=paged-writs:v7:cv
        .^  paged-writs:v7:cv  %gx
          %+  weld  (dm-writs:read-path who.to)
          /around/(scot %ud time.post)/5/light/chat-paged-writs-4
        ==
      %+  murn  (tap:on:writs:v7:cv writs.page)
      |=  [at=@da value=(may:v7:cv writ:v7:cv)]
      ?:  ?=(%| -.value)  ~
      `(dm-post:hp +.value)
        %channel
      =/  id  (timestamp:spec id.focus)
      ?^  parent.to
        =/  prefix=path
          (channel-replies:read-path %v5 nest.to u.parent.to)
        =/  older=replies:v10:dv
          .^(replies:v10:dv %gx (weld prefix /older/(scot %ud +(id))/6/channel-replies-5))
        =/  newer=replies:v10:dv
          .^(replies:v10:dv %gx (weld prefix /newer/(scot %ud id)/5/channel-replies-5))
        =/  rows  (weld (tap:on-replies:v10:dv older) (tap:on-replies:v10:dv newer))
        %+  murn  rows
        |=  [at=@da value=(may:v10:dv reply:v10:dv)]
        ?:  ?=(%| -.value)  ~
        `(channel-reply:hp +.value)
      =/  page=paged-posts:v9:dv
        .^  paged-posts:v9:dv  %gx
          %+  weld  (channel-posts:read-path %v4 nest.to)
          /around/(scot %ud id)/5/outline/channel-posts-4
        ==
      %+  murn  (tap:on-posts:v9:dv posts.page)
      |=  [at=@da value=(may:v9:dv post:v9:dv)]
      ?:  ?=(%| -.value)  ~
      `(channel-post:hp +.value)
        %notes
      !!
    ==
  =.  rows  (skim rows visible)
  ::  Shorter previews leave room for escaped text in eleven context rows.
  =/  rows
    %+  turn  rows
    |=  message=message:hp
    %*  .  message
      text  (clip-text:hp text.message 200)
      clipped  |(clipped.message (gth (met 3 text.message) 200))
    ==
  %-  pairs:enjs:format
  :~  ['focus' %s id.focus]
      ['messages' %a (turn rows message-json:hp)]
      ['context_each_side' %n '5']
  ==
::
++  change
  |=  [args=json wire=wire]
  ^-  card:agent:gall
  card:(change-with-target args wire)
::
++  change-with-target
  |=  [args=json wire=wire]
  ^-  [target=message:hp =card:agent:gall]
  =/  action  (required:spec args 'action' 32)
  =/  delete  =('delete_message' action)
  =/  to  (destination:spec args)
  ?>  (available:~(. conversation bowl) to)
  =/  id  (required:spec args 'message_id' 256)
  ?:  &(delete !=(id (required:spec args 'confirm' 256)))  !!
  =/  content  (text-to-story:story ?:(delete '' (required:spec args 'text' 16.384)))
  ?-  -.to
      %dm
    ?>  delete
    =/  id  (dm-id:spec id)
    ?>  =(our.bowl -.id)
    =/  post  (dm-post who.to ?~(parent.to id u.parent.to))
    =/  [target=message:hp delta=diff:dm:v7:cv]
      ?~  parent.to  [(dm-post:hp post) [id %del ~]]
      =/  reply  (dm-reply post id)
      ?>  =(id id.reply)
      [(dm-reply:hp reply) [u.parent.to %reply id ~ %del ~]]
    [target [%pass wire %agent [our.bowl %chat] %poke %chat-dm-action-2 !>(`action:dm:v7:cv`[who.to delta])]]
      %channel
    =/  id  (timestamp:spec id)
    =/  post  (channel-post nest.to ?~(parent.to id u.parent.to))
    =/  [target=message:hp command=a-channels:v10:dv]
      ?~  parent.to
        =/  orig  (make-message-blob:hp (scot %da id) author:+.+.post sent:+.+.post content:+.+.post blob:+.+.post)
        :-  orig
        ?:  delete  [%channel nest.to %post %del id]
        ::  The bot's messages carry a bare ship or the bot profile. An edit
        ::  replaces only the content, so each keeps the author it had.
        ?>  =(our.bowl (author-ship:authors author:+.+.post))
        [%channel nest.to %post %edit id +.+.post(content content)]
      =/  reply  (channel-reply nest.to u.parent.to id)
      =/  orig  (make-message-blob:hp (scot %da id) author:+.+.reply sent:+.+.reply content:+.+.reply blob:+.+.reply)
      :-  orig
      ?:  delete  [%channel nest.to %post %reply u.parent.to %del id]
      ?>  =(our.bowl (author-ship:authors author:+.+.reply))
      [%channel nest.to %post %reply u.parent.to %edit id +.+.reply(content content)]
    [target [%pass wire %agent [our.bowl %channels] %poke %channel-action-2 !>(command)]]
      %notes
    !!
  ==
--
