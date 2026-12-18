::  Sign a local channel action before it goes to the host. A peer's data
::  never selects the key, the domain or the author we attest to.
/-  c=channels
/+  proof=channel-proof, utils=channel-utils
|%
++  sign
  |=  [our=ship now=@da =nest:c edit=(unit @da) msg=message:proof]
  ^-  message:proof
  =/  who  ?:(?=(%post -.msg) author.essay.msg author.reply-essay.msg)
  ?.  =(our (get-author-ship:utils who))  msg
  =/  opened  (open:proof (blob-of:proof msg))
  ?~  opened  msg
  =/  data  (with-blob:proof msg raw.u.opened)
  =/  us  (scot %p our)
  =/  date  (scot %da now)
  =/  feed  ;;(feed:jael (cue .^(@ %j /[us]/vile/[date])))
  =/  seed=[who=ship lyf=life key=ring]
    ?-  feed
      [@ *]       [who.feed lyf.feed key.feed]
      [[%1 *] *]  [who.feed (rear kyz.feed)]
      [[%2 *] *]  [who.feed (rear kyz.feed)]
    ==
  ?>  =(our who.seed)
  =/  rif
    ?:  ?=([[%2 *] *] feed)  ryf.feed
    .^(rift %j /[us]/rift/[date]/[us])
  =/  bytes  (payload:proof our lyf.seed rif now nest edit data)
  =/  sig  (sigh:as:(nol:nu:cric:crypto key.seed) bytes)
  (with-blob:proof msg (append:proof raw.u.opened now sig))
::
::  Leave room for hosts enforcing the original essay size limit.
++  command
  |=  [our=ship now=@da =nest:c limit=@ud post=c-post:c]
  ^-  c-post:c
  =/  top
    |=  [edit=(unit @da) =essay:c]
    ^-  essay:c
    =/  signed  (sign our now nest edit [%post essay])
    ?>  ?=(%post -.signed)
    ?:((gth (met 3 (jam essay.signed)) limit) essay essay.signed)
  ?+  -.post  post
    %add   post(essay (top ~ essay.post))
    %edit  post(essay (top `id.post essay.post))
      %reply
    =/  child
      |=  [edit=(unit @da) =reply-essay:c]
      ^-  reply-essay:c
      =/  signed  (sign our now nest edit [%reply id.post reply-essay])
      ?>  ?=(%reply -.signed)
      ?:((gth (met 3 (jam reply-essay.signed)) limit) reply-essay reply-essay.signed)
    =*  reply  c-reply.post
    ?+  -.reply  post
      %add   post(reply-essay.c-reply (child ~ reply-essay.reply))
      %edit  post(reply-essay.c-reply (child `id.reply reply-essay.reply))
    ==
  ==
--
