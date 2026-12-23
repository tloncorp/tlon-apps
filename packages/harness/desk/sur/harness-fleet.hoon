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
+$  saved-1  [spec=profile-1 head=state-10:store]
+$  archive-1  [%fleet-1 primary=state-10:store bank=state:mem bots=(map @p saved-1)]
::  A DM, thread and focused item have distinct sessions. Event admission
::  is independent of the current selection to keep a re-watch idempotent.
+$  profile-2
  $:  epoch=@ud
      owner-fence=@ud
      viewed=(map @t [epoch=@ud subject=@t])
      seen=(set @t)
      profile-1
  ==
+$  saved-2  [spec=profile-2 head=state-10:store]
+$  archive-2  [%fleet-2 primary=state-10:store bank=state:mem bots=(map @p saved-2)]
::  Text approved in the owner's existing file viewer. Only the exact
::  object version can supply text. No bearer capability is stored.
+$  preview  [stamp=@uv body=@t]
+$  previews  (map @t preview)
+$  profile  [excerpts=previews profile-2]
+$  offline  (map @p (set @t))
::  Selection belongs to the owner, even when the fleet is empty.
+$  sharing
  $:  everyone=(set @t)
      destinations=(map @t (map @t @uv))
      accounts=(map @t @da)
  ==
::  A fleet can hold an older Harness head at every level. Decode
::  each through +load in lib/harness-store, including workspace lanes.
::  Write only the current head so its saved vase stays precise.
::
++  layout
  |*  engine=mold
  |%
  +$  saved  [spec=profile head=engine]
  +$  archive  [%fleet-3 primary=engine bank=state:mem bots=(map @p saved)]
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
  +$  archive-8  [%fleet-8 previous=archive-7 blocked=offline history=(map @p @da)]
  +$  archive-9
    $:  %fleet-9
        previous=archive-8
        services=sharing
        rooms=(map @uv evidence:wr)
    ==
  --
++  readable  (layout $%(state-10:store state-11:store current-state:store))
++  latest  (layout current-state:store)
+$  saved  saved:latest
+$  archive  archive:latest
+$  room-state  room-state:latest
+$  archive-4  archive-4:latest
+$  archive-5  archive-5:latest
+$  archive-6  archive-6:latest
+$  archive-7  archive-7:latest
+$  archive-8  archive-8:latest
+$  archive-9  archive-9:latest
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
