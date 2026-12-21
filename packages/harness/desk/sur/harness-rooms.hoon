::  A channel grant and an owner DM have independent capabilities and ledgers.
/-  d=channels-ver, g=groups-ver, s=story
|%
+$  mode  ?(%mentions %all)
::  The owner switch and the guest response rule are independent.
+$  listener  [enabled=$~(& ?) channels=(map nest:d ?)]
+$  listening  (map @p listener)
+$  rule  [accept=? create=? role=@t brief=@t]
+$  seat
  $:  token=@uv
      moon=@p
      ch=nest:d
      group=flag:g
      since=@da
      =mode
      guests=?
  ==
::  Bind default participation to a specific, live Groups membership.
::  An explicit Off must outlive rescans, restarts and role changes.
+$  address  [moon=@p ch=nest:d]
+$  link  [group=flag:g joined=@da]
+$  links  (map address link)
+$  membership  [active=links muted=(set address)]
+$  route  [parent=(unit @da) left=@ud]
+$  confirmation  [effect=@uv digest=@uv]
+$  lane
  $:  place=seat
      routes=(map @uv route)
      awaiting=(map @da confirmation)
  ==
::  No post bodies are retained for attribution. The digest identifies
::  the unedited snippet supplied at the first dispatch of this input.
+$  citation  [stamp=@da author=@p name=@t digest=@uv]
+$  quote  [source=citation words=@t]
+$  service-scope  [audience=@uv connections=(set @uv)]
+$  evidence
  $:  scope=(unit service-scope)
      pending=(map @uv citation)
      cited=(map @uv (list citation))
  ==
+$  proposal
  $:  lead=@p
      peer=@p
      title=@t
      brief=@t
      created=@da
      step=?(%group %chat %failed)
      automatic=?
  ==
+$  registry
  $:  rules=(map @p rule)
      seats=(map @uv seat)
      openings=(map @tas proposal)
      used=(set @uv)
  ==
+$  post
  $:  ch=nest:d
      parent=(unit @da)
      id=@da
      who=author:v9:d
      sent=@da
      body=story:s
  ==
+$  delivery
  $:  place=seat
      parent=(unit @da)
      effect=@uv
      sent=@da
      body=story:s
  ==
+$  message
  $:  event=@t
      actor=@p
      body=@t
      =route
      announce=?
  ==
::  A standing grant selects one local project chat. Never persist a
::  snapshot of the source or an owner-provider request in this registry.
+$  project  [source=@t since=@da]
+$  projects  [feeds=(map @p project) claims=(map @tas @uv)]
+$  opportunity  [turn=@uv brief=@t]
+$  request  [lead=@p peer=@p brief=@t turn=@uv]
::  The reaction itself is read on demand. Never place channel text,
::  reactions or untrusted authors on a wake wire.
+$  feedback  [ch=nest:d parent=(unit @da) id=@da digest=@uv at=@da]
+$  input
  $%  [%post =post]
      [%feedback ref=feedback]
      [%leave ch=nest:d]
      [%miss token=@uv sent=@da]
  ==
--
