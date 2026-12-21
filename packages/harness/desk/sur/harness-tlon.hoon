::  Tlon-specific state belongs to a hand, never to the semantic head.
/-  c=channels, g=groups, a=activity-ver, h=harness, ad=harness-adapter, cr=harness-cron, n=notes
/-  sa=steward-automation
|%
+$  response  ?(%off %mentions %all)
+$  channel-rule  [response=response everyone=?]
+$  policy
  $:  enabled=?
      owner=(unit @p)
      trusted=(map @p (list tool-grant:h))
      response=$~(%mentions response)
      allowed=(set @p)
      channels=(map nest:c channel-rule)
      dm-grants=(set @p)
      channel-grants=(map nest:c (set @p))
      ::  whether an owner is heard without a mention in channels, and the
      ::  owner's own choice per channel; without one, an owner is heard
      ::  where the bot or an owner hosts the channel
      owner-listen=$~(& ?)
      heard=(map nest:c ?)
      ::  ships besides an owner whose invite to a group the bot accepts
      ::  without asking the owner; access elsewhere does not count
      invite-allowed=(set @p)
  ==
::  $place: where a per-place grant applies; ~ is the ship's DM with the bot
::
+$  place  (unit nest:c)
::  $topic: what a request asks for: a ship's access in a place, or that the
::  bot join a group the ship invited it to
::
+$  topic  $%([%place =place] [%group =flag:g])
::  $approval: an open request from a ship without access in a place, or
::  from a ship without ship-wide access that invited the bot to a group
::
::    Nothing of the message that opened it is kept.
::
+$  approval  [who=@p =topic at=@da]
::  $approvals: open requests by id, the id open for a ship and topic, and
::  the requests whose answer %groups has yet to acknowledge
::
+$  approvals
  [by-id=(map @t approval) by-topic=(map [@p topic] @t) busy=(set @t)]
+$  peer-trust  [policy=policy siblings=?]
+$  destination
  $%  [%dm who=@p parent=(unit message-id:a)]
      [%channel nest=nest:c parent=(unit @da)]
      [%notes flag=flag:n]
  ==
+$  input  [actor=@p event=@t to=destination text=@t]
+$  lane  [to=destination epoch=@ud tools=(list tool-grant:h)]
+$  job  [input=input sid=@t stage=?(%create %bind %observe %error) error=@t]
+$  delivery  $:  attempt=@ud
                  stage=?(%claim %send %receipt)
                  status=?(%delivered %failed %uncertain)
                  external=@t
                  target=(unit destination)
              ==
+$  publication-proof  [to=destination sent=@da id=@da]
+$  notice  [sequence=@ud at=@da kind=@t actor=@p address=@t event=@t]
+$  presence-lease  [at=@da tools=(set @t)]
+$  tool-receipt
  [request=tool-request:ad stage=?(%sending %done %uncertain) body=@t at=@da]
+$  browser-result  $%([%form url=@t] [%payment id=@t])
+$  browser-phase
  $%  [%authorize ~]  [%prepare local=?]  [%payment ~]
      [%post result=browser-result]  [%wait result=browser-result]  [%check result=browser-result]
      [%revoke ~]
  ==
+$  browser-entry  [next=@da phase=browser-phase]
+$  upload-stage
  $?  %fetch  %put  %put-no-acl  %grant  %hosted-put  %delete
      %bucket-grant  %bucket-put  %bucket-finish
  ==
+$  upload
  $:  stage=upload-stage  storage=@uv  key=@t  mime=@t
      public-url=@t  bytes=octs
  ==
+$  route  [binding=@t phase=?(%ready %create %fence %config)]
+$  lens-record
  $:  sid=@t
      signature=@uvH
      publication=@uvH
      payload=json
      final=?
      stage=?(%sending %sent %failed)
      attempts=@ud
      next=(unit @da)
  ==
+$  lens-sync
  [enabled=$~(| ?) owner=(unit @p) after=@da records=(map input-id:h lens-record) error=@t]
::  What a schedule took from a Steward edit: the IANA zone of a job the
::  head holds at a fixed offset of that zone, which projection shows in
::  the offset's place, the every schedule it was made from, the name and
::  description Harness jobs do not have, and any separate destination for
::  failure and cancellation notices.
+$  task-names
  $:  zone=(unit @t)
      every=(unit cadence)
      name=(unit @t)
      description=(unit @t)
      failure=(unit destination)
  ==
::  An every schedule as Steward gave it, and the cron expression the hand
::  made of it. A job whose expression has since changed is shown as cron.
+$  cadence  [interval=@dr anchor=@da expression=@t]
::  A Steward edit still applying at the head: the unconfirmed head
::  actions in order, the answer once all succeed, and the names to keep then.
::  A create for a destination where the bot has no conversation yet waits
::  in .open while the hand opens one, under the owner it was planned for.
+$  task-edit
  $:  steps=(list action:cr)
      answer=response-body:v1:sa
      names=(unit [id=@uv =task-names])
      open=(unit destination)
      owner=@p
  ==
::  The head's last schedule snapshot, so the Steward projection is rebuilt
::  without reading the head, Steward-given names by schedule, edits in
::  flight by Steward request id, and whether this hand has projected to
::  Steward: until it has, it does not replace tasks it did not write.
+$  automation
  $:  =schedules:cr
      names=(map @uv task-names)
      edits=(map @uv task-edit)
      projected=$~(| ?)
  ==
+$  state-14
  $:  %14
      post-proofs=(map @uv @da)
      deferred=(map destination [after=@da until=@da])
      =approvals
      automation=automation
      browser-entries=(map @uv browser-entry)
      lens=lens-sync
      owner-initialized=@ud
      sibling-moon-owners=$~(| ?)
      sibling-owner-after=@da
      activity-through=@da
      catching-up=$~(| ?)
      identities=(map destination @t)
      routes=(map @t route)
      cuts=(map @p @da)
      place-cuts=(map [@p place] @da)
      channel-after=@da
      channel-cuts=(map nest:c @da)
      uploads=(map @uv upload)
      last-sent=@da
      tool-receipts=(map @uv tool-receipt)
      computing=(map path presence-lease)
      policy=policy
      epoch=@ud
      after=@da
      lanes=(map @t lane)  ::  admitted authorization generations; head keeps history
      jobs=(map @uv job)
      deliveries=(map @uv delivery)
      notices=(list notice)
      next-notice=@ud
      listeners=(set @t)
      watching=?
      wake=(unit @da)
      error=@t
  ==
--
