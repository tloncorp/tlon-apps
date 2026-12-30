/-  reel
/+  *test-agent, test
/=  bait-agent  /app/bait
|%
++  dap  %bait-test
+$  state-2
  $:  %2
      token-metadata=(map token:reel metadata:v0:reel)
  ==
+$  state-3
  $:  %3
      token-metadata=(map token:reel metadata:v1:reel)
      stable-id=(jug cord token:reel)
      branch-secret=@t
  ==
+$  state-4
  $:  %4
      pending=(unit [tokens=(map token:reel metadata:v1:reel) ids=(jug cord token:reel) secret=@t])
  ==
++  group-invite-meta
  ^~
  ^-  metadata:v1:reel
  :-  %group-0
  %-  my
  :~  [%'inviterUserId' '~sampel-palnet']
      [%'invitedGroupTitle' 'Sunrise']
      [%'invitedGroupId' '~sampel-palnet/sunrise']
      [%'bite-type' '2']
  ==
::  +test-load-migrates-and-imports: older state is migrated first
::
::  the v2 -> v3 migration still runs, so the pending import holds the
::  stable-id index: a group with two links, and no index entry for
::  the personal link. the 0v2 link's old 'group' field is migrated.
::
++  test-load-migrates-and-imports
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  old=state-2
    :-  %2
    %-  my
    :~  :-  ~.0v1
        :-  %group-0
        %-  my
        :~  'invitedGroupTitle'^'Sunrise'
            'invitedGroupId'^'~sampel-palnet/sunrise'
        ==
      ::
        :-  ~.0v2
        :-  %group-0
        %-  my
        :~  'title'^'Sunrise'
            'group'^'~sampel-palnet/sunrise'
        ==
      ::
        :-  ~.0v3
        :-  %group-0
        %-  my
        :~  'inviterUserId'^'~sampel-palnet'
            'invitedGroupId'^'~zod/personal-invite-link'
            'inviteType'^'user'
        ==
    ==
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap bait-agent)
  ;<  caz=(list card)  bind:m  (do-load bait-agent `!>(old))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-poke-wire /import)])
  ;<  save=vase  bind:m  get-save
  =+  !<(new=state-4 save)
  ?>  ?=(^ pending.new)
  =*  imp  u.pending.new
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by ids.imp) '~sampel-palnet/sunrise'))
    !>(`(unit (set token:reel))`[~ (sy ~.0v1 ~.0v2 ~)])
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by ids.imp) '~zod/personal-invite-link'))
    !>(`(unit (set token:reel))`~)
  ;<  ~  bind:m
    %+  ex-equal  !>((~(get by fields:(~(got by tokens.imp) ~.0v2)) %'invitedGroupId'))
    !>(`(unit @t)``'~sampel-palnet/sunrise')
  ;<  *  bind:m  (do-agent /import [our.bowl %reel] %poke-ack ~)
  ;<  save=vase  bind:m  get-save
  (ex-equal save !>([%4 ~]))
::  +test-import-retry: the provider's registry and secret reach %reel
::
::  a state-3 provider sends its tokens, stable-id index and branch.io
::  secret. a refused import is logged and sent again on the next load;
::  once %reel acks, a load sends nothing.
::
++  test-import-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  tokens  (my [~.0v1 group-invite-meta] ~)
  =/  ids  (my ['~sampel-palnet/sunrise' (sy ~.0v1 ~)] ~)
  =/  old=state-3  [%3 tokens ids 'secret']
  =/  imp  [%import-bait tokens ids 'secret']
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap bait-agent)
  ;<  caz=(list card)  bind:m  (do-load bait-agent `!>(old))
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-poke /import [our.bowl %reel] %noun !>(imp))])
  ;<  caz=(list card)  bind:m
    (do-agent /import [our.bowl %reel] %poke-ack `~[leaf+"nope"])
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien caz |=(c=card ?=([%pass [%logs ~] %agent [@ %logs] %poke *] c))))
  ;<  caz=(list card)  bind:m  (do-load bait-agent ~)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-poke /import [our.bowl %reel] %noun !>(imp))])
  ;<  *  bind:m  (do-agent /import [our.bowl %reel] %poke-ack ~)
  ;<  caz=(list card)  bind:m  (do-load bait-agent ~)
  (ex-cards caz ~)
::  +test-refuses: ships poke the provider's %reel now
::
++  test-refuses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m  (do-init dap bait-agent)
  ;<  ~  bind:m  (set-src ~dev)
  (ex-fail (do-poke bait-describe+!>([~.n1 group-invite-meta])))
--
