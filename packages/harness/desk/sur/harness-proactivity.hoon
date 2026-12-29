::  Owner proactivity: an hourly review of the owner's DM. The head keeps
::  its decisions for the owner to read with /proactive.
|%
::  +hold: an item the reviewer wants to see again at .check, with what it
::  is in the reviewer's words, so it stands on its own once its item has
::  left the packet.
+$  hold  [item=@t what=@t reason=@t check=@da]
::  +select: the one message a review sends, the packet items it relies
::  on and why now.
+$  select  [text=@t cites=(list @t) timing=@t]
+$  outcome  ?(%selected %quiet %invalid %failed)
+$  decision
  $:  at=@da
      =outcome
      wording=@uvH
      select=(unit select)
      reason=@t
      dropped=@ud
  ==
::  +origin: the owner message in their private conversation that created a
::  task, kept with a clip of its text so a later result can be tied to it.
+$  origin  [input=@uv sent=@da text=@t]
::  +pending: the one review in flight and what it was built from.
+$  pending
  $:  owner=@p
      hash=@uvH
      ids=(set @t)
      wording=@uvH
      at=@da
  ==
+$  counts
  $:  messages=@ud
      tasks=@ud
      checks=@ud
      skips=(map @tas @ud)
      decisions=(map @tas @ud)
  ==
+$  state
  $:  on=$~(& ?)
      owner=(unit @p)
      ::  No override follows the desk. An explicitly empty one disarms it.
      wording=(unit @t)
      preferences=@t
      decisions=(list decision)
      holds=(list hold)
      reviewed=(unit [hash=@uvH at=@da])
      running=$~(| ?)
      pending=(unit pending)
      due=@da
      next=@ud
      origins=(map @t origin)
      last-task=(unit @uv)
      waiting=(list waiting)
      =counts
  ==
::  Posts that may be waiting on the owner are noted by the Tlon hand as
::  Activity brings them, and read again when a packet is built.
::
::  +key: a native message's author, its own ID time and its server time,
::  as Activity names it.
+$  key  [id=[p=@p q=@da] time=@da]
+$  place
  $%  [%channel nest=[kind=@tas ship=@p name=@tas]]
      [%club id=@uv]
  ==
::  +waiting: where a post that may be waiting on the owner is. No text.
+$  waiting
  $:  owner=@p
      =place
      =key
      parent=(unit key)
      at=@da
      kind=?(%mention %reply)
  ==
::  +note: what the Tlon hand tells the head. The owner answered in a
::  .thread, or at the top level of a place when it is ~.
+$  note
  $%  [%waiting =waiting]
      [%answered owner=@p =place thread=(unit key)]
  ==
+$  message  [id=@t author=@p sent=@da text=@t]
--
