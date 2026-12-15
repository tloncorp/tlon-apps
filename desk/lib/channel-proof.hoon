::  Sender proofs for channel posts and replies. Only the final metadata
::  entry belongs to us. Preserve the rest of the array byte for byte.
/-  c=channels
|%
+$  message  $%([%post =essay:c] [%reply parent=@da =reply-essay:c])
+$  proof  [at=@da sig=@]
+$  opened  [raw=@t stamp=(unit proof)]
::
++  namespace  'tlon.signature'
++  entry
  |=  =proof
  ^-  @t
  =,  enjs:format
  %-  en:json:html
  %-  pairs
  :~  ['type' %s 'metadata']
      ['version' %n '1']
      :-  'data'
      %+  frond  namespace
      %-  pairs
      :~  ['version' %n '1']
          ['at' %s (scot %uv at.proof)]
          ['sig' %s (scot %uw `@uw`sig.proof)]
      ==
  ==
::
++  reserved
  |=  item=json
  ^-  (unit json)
  ?.  ?=([%o *] item)  ~
  ?.  =(`[%s 'metadata'] (~(get by p.item) 'type'))  ~
  =/  data  (~(get by p.item) 'data')
  ?.  ?=([~ %o *] data)  ~
  (~(get by p.u.data) namespace)
::
::  +split: the bytes on either side of the array's closing bracket
::
++  split
  |=  raw=@t
  ^-  [left=@t right=@t]
  =/  n  (met 3 raw)
  |-
  ?.  =(0x5d (cut 3 [(dec n) 1] raw))  $(n (dec n))
  [(end [3 (dec n)] raw) (rsh [3 (dec n)] raw)]
::
++  open
  |=  blob=(unit @t)
  ^-  (unit opened)
  =/  raw  (fall blob '[]')
  =/  parsed  (de:json:html raw)
  ?.  ?=([~ %a *] parsed)  ~
  =/  entries  (flop p.u.parsed)
  ?~  entries  `[raw ~]
  ::  Reject duplicate or displaced signatures, including on an edit.
  ?:  (lien t.entries |=(j=json ?=(^ (reserved j))))  ~
  =/  field  (reserved i.entries)
  ?~  field  `[raw ~]
  ?.  ?=([%o *] u.field)  ~
  =/  time  (~(get by p.u.field) 'at')
  =/  bits  (~(get by p.u.field) 'sig')
  ?.  ?&  ?=([~ %s *] time)
          ?=([~ %s *] bits)
          (lte (met 3 p.u.time) 40)
          (lte (met 3 p.u.bits) 128)
      ==
    ~
  =/  at  (slaw %uv p.u.time)
  =/  sig  (slaw %uw p.u.bits)
  ?~  at  ~
  ?~  sig  ~
  ?:  |((gth (met 3 u.sig) 64) (gth (met 3 u.at) 16))  ~
  =/  stamp=proof  [`@da`u.at u.sig]
  =/  tail  (cat 3 ?~(t.entries '' ',') (entry stamp))
  =/  [left=@t right=@t]  (split raw)
  =/  len  (met 3 left)
  ?:  (lth len (met 3 tail))  ~
  =/  pos  (sub len (met 3 tail))
  ?.  =(tail (rsh [3 pos] left))  ~
  `[(cat 3 (end [3 pos] left) right) `stamp]
::
++  append
  |=  [raw=@t stamp=proof]
  ^-  @t
  =/  [left=@t right=@t]  (split raw)
  =/  empty  (levy (trip left) |=(b=@t ?=(?(%91 %9 %10 %13 %32) b)))
  (rap 3 left ?:(empty '' ',') (entry stamp) right ~)
::
++  blob-of
  |=  msg=message
  ^-  (unit @t)
  ?:(?=(%post -.msg) blob.essay.msg blob.reply-essay.msg)
::
++  with-blob
  |=  [msg=message raw=@t]
  ^-  message
  ?-  -.msg
    %post   msg(blob.essay `raw)
    %reply  msg(blob.reply-essay `raw)
  ==
::
::  +payload: domain-separated, independent of host-assigned ids on add.
::  an edit is bound to the id it replaces and cannot authorize a new post.
::
++  payload
  |=  [who=ship lyf=life rif=rift at=@da =nest:c edit=(unit @da) msg=message]
  ^-  @
  (jam [%tlon-channel-post %1 who lyf rif at nest edit msg])
::
++  verify
  |=  [our=ship now=@da who=ship =nest:c edit=(unit @da) msg=message]
  ^-  (unit @da)
  =/  found  (open (blob-of msg))
  ?~  found  ~
  ?~  stamp.u.found  ~
  =*  stamp  u.stamp.u.found
  =/  us  (scot %p our)
  =/  him  (scot %p who)
  =/  date  (scot %da now)
  =/  lyf  .^((unit life) %j /[us]/lyfe/[date]/[him])
  ?~  lyf  ~
  =/  rif  .^((unit rift) %j /[us]/ryft/[date]/[him])
  ?~  rif  ~
  =/  ver  (scot %ud u.lyf)
  =/  key=(unit pass)
    =/  pub  .^((unit [suite=@ud =pass]) %j /[us]/puby/[date]/[him]/[ver])
    ?^  pub  `pass.u.pub
    ::  Fake Jael derives peer deeds without storing their public keys.
    ?.  .^(? %j /[us]/fake/[date])  ~
    =/  ded  .^([rev=life =pass *] %j /[us]/deed/[date]/[him]/[ver])
    ?:(=(rev.ded u.lyf) `pass.ded ~)
  ?~  key  ~
  =/  data  (payload who u.lyf u.rif at.stamp nest edit (with-blob msg raw.u.found))
  ?.  (safe:as:(com:nu:cric:crypto u.key) sig.stamp data)  ~
  `at.stamp
--
