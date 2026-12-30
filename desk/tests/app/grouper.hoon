/+  *test-agent, test
/=  grouper-agent  /app/grouper
|%
++  dap  %grouper-test
+$  state-2  [%2 enabled-groups=(set cord) outstanding-pokes=(set (pair ship cord))]
::  +test-load-imports: old state is handed to %reel
::
::  loading pre-retirement state pokes %reel with the enabled groups and
::  leaves the old bite subscription.
::
++  test-load-imports
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(=bowl bowl(our ~sampel-palnet)))
  ;<  *  bind:m  (do-init dap grouper-agent)
  ::  do-init starts a fresh bowl, so seed the subscription after it
  ;<  ~  bind:m
    %-  jab-bowl
    |=  =bowl
    bowl(wex (~(put by wex.bowl) [/bite-wire ~sampel-palnet %reel] [& /bites]))
  ;<  =bowl  bind:m  get-bowl
  =/  old=state-2  [%2 (sy 'sunrise' ~) (sy [~zod 'x'] ~)]
  ;<  caz=(list card)  bind:m  (do-load grouper-agent `!>(old))
  =/  imp  [%import-grouper (sy 'sunrise' ~)]
  %+  ex-cards  caz
  :~  (ex-poke /import [our.bowl %reel] %noun !>(imp))
      (ex-card [%pass /bite-wire %agent [our.bowl %reel] %leave ~])
  ==
::  +test-import-retry: a refused import is sent again on the next load
::
::  the refusal is logged and the import kept; the next load sends it
::  again, and once %reel acks, a load sends nothing.
::
++  test-import-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap grouper-agent)
  =/  old=state-2  [%2 (sy 'sunrise' ~) ~]
  ;<  *  bind:m  (do-load grouper-agent `!>(old))
  =/  imp  [%import-grouper (sy 'sunrise' ~)]
  ;<  caz=(list card)  bind:m
    (do-agent /import [our.bowl %reel] %poke-ack `~[leaf+"nope"])
  ;<  ~  bind:m
    %+  ex-equal  !>(&)
    !>((lien caz |=(c=card ?=([%pass [%logs ~] %agent [@ %logs] %poke *] c))))
  ;<  caz=(list card)  bind:m  (do-load grouper-agent ~)
  ;<  ~  bind:m
    (ex-cards caz ~[(ex-poke /import [our.bowl %reel] %noun !>(imp))])
  ;<  *  bind:m  (do-agent /import [our.bowl %reel] %poke-ack ~)
  ;<  caz=(list card)  bind:m  (do-load grouper-agent ~)
  (ex-cards caz ~)
::  +test-refuses: nothing reaches %grouper any more
::
++  test-refuses
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  =bowl  bind:m  get-bowl
  ;<  *  bind:m  (do-init dap grouper-agent)
  ;<  ~  bind:m  (set-src our.bowl)
  ;<  ~  bind:m  (ex-fail (do-poke grouper-enable+!>('sunrise')))
  (ex-fail (do-watch /group-enabled/~zod/sunrise))
--
