::  One durable native Harness state for each moon. The bot cannot own
::  provider secrets or the separate store of owner-approved defaults.
/-  store=harness-store, mem=harness-memory, vb=harness-virtual, wr=harness-rooms
|%
+$  pointer  [shared=? name=@t revision=@ud]
+$  profile-1
  $:  moon=@p
      nickname=@t
      tools=(set @t)
      grants=(set @t)
      policy=@t
      files=(map @t @t)
      latest=(map @t pointer)
      contexts=(map @t @t)
  ==
+$  saved-1  [spec=profile-1 head=current-state:store]
+$  archive-1  [%fleet-1 primary=current-state:store bank=state:mem bots=(map @p saved-1)]
::  A DM, thread and focused item have distinct sessions. Event admission
::  is independent of the current selection to keep a re-watch idempotent.
+$  profile-2
  $:  epoch=@ud
      owner-fence=@ud
      viewed=(map @t [epoch=@ud subject=@t])
      seen=(set @t)
      profile-1
  ==
+$  saved-2  [spec=profile-2 head=current-state:store]
+$  archive-2  [%fleet-2 primary=current-state:store bank=state:mem bots=(map @p saved-2)]
::  Text approved in the owner's existing file viewer. Only the exact
::  object version can supply text. No bearer capability is stored.
+$  preview  [stamp=@uv body=@t]
+$  previews  (map @t preview)
+$  profile  [excerpts=previews profile-2]
+$  saved  [spec=profile head=current-state:store]
+$  archive  [%fleet-3 primary=current-state:store bank=state:mem bots=(map @p saved)]
+$  room-state  [lane=lane:wr bot=saved]
+$  archive-4
  $:  %fleet-4
      home=archive
      registry=registry:wr
      shared=(map @uv room-state)
  ==
+$  archive-5  [%fleet-5 previous=archive-4 projects=projects:wr]
+$  archive-6  [%fleet-6 previous=archive-5 members=membership:wr]
+$  archive-7  [%fleet-7 previous=archive-6 listening=listening:wr]
+$  offline  (map @p (set @t))
+$  archive-8  [%fleet-8 previous=archive-7 blocked=offline history=(map @p @da)]
::  Selection belongs to the owner, even when the fleet is empty.
+$  sharing
  $:  everyone=(set @t)
      destinations=(map @t (map @t @uv))
      accounts=(map @t @da)
  ==
+$  archive-9
  $:  %fleet-9
      previous=archive-8
      services=sharing
      rooms=(map @uv evidence:wr)
  ==
+$  job
  $%  [%message msg=input:vb]
      [%notice msg=input:vb reply=@t]
      [%reaction target=@t msg=input:vb]
      [%room msg=message:wr related=(unit citation:wr)]
      [%refresh-tasks ~]
      [%close sent=@da success=? external=@t]
      [%receipt id=@uv success=? external=@t]
      [%control args=json]
      [%revise grant=?]
      [%arvo =wire sign=sign-arvo]
      [%agent =wire =sign:agent:gall]
      [%internal =mark =vase]
      [%retry ~]
  ==
--
