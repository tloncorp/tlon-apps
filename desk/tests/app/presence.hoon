::  tests for %presence
::
::    expiry timers on the subscriber's ship: every incoming %set fact
::    arms its own expiry timer without cancelling prior ones, so a wake
::    from a stale timer must not delete presence that fresher %sets have
::    kept alive.
::
::    subscription nacks on the subscriber's ship: we retry with backoff,
::    the retry wake drops a channel we can no longer read (deleted from
::    its group, or we lost access), and we give up after +max-tries.
::    a nack is a crash on the host's end, so it is reported with +fail
::    at a volume that says how much it matters: %info while retrying,
::    %warn on giving up. dropping a context is +tell; nothing crashed.
::
::    participant checks on the host's ship: a context watch by a ship
::    that cannot read the channel is rejected, with a hint saying why.
::
/-  p=presence, gv=groups-ver, cv=channels-ver, l=logs, pd=steward-presence
/+  *test-agent
/=  agent  /app/presence
|%
++  dap   %presence
++  t0    ~2024.1.1
++  host  ~ten
::  we are ~zod, in a dm with ~ten. the host (~ten) keys the dm context
::  by the subscriber, /dm/~zod; on receipt we translate it to /dm/~ten.
::
++  sub-wire     `wire`/context-2/dm/(scot %p ~zod)
++  expire-wire  `wire`/expire/(scot %p host)/computing/dm/(scot %p host)
++  key-theirs   `key:p`[/dm/(scot %p ~zod) host %computing]
++  key-ours     `key:p`[/dm/(scot %p host) host %computing]
++  display      `display:p`[~ `'Thinking...' ~]
::
++  setup
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~zod, src ~zod)))
  ;<  *  bind:m  (do-init dap agent)
  ::  register our outgoing subscription to the dm host,
  ::  so the harness accepts incoming %facts on the context wire
  ::
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(now t0, wex (~(put by wex.b) [sub-wire host dap] [& /v1/(scot %p ~zod)]))
  (pure:m ~)
::
::  an incoming %set fact from the host, timeout ~ (default %computing ~m1)
::
++  do-set-fact
  |=  since=@da
  =/  m  (mare ,(list card))
  ^-  form:m
  %+  do-agent  sub-wire
  :-  [host dap]
  [%fact %presence-update-1 !>(`update-1:p`[%set key-theirs [since ~] display])]
::
++  do-wake
  (do-arvo expire-wire [%behn %wake ~])
::
::  a %set fact stores the (translated) entry, gives %here, arms a timer
::
++  test-set-fact-stores-and-arms-timer
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-set-fact t0)
  %+  ex-cards  caz
  :~  (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here key-ours [t0 ~] display]))
      (ex-arvo expire-wire [%b %wait (add t0 ~m1)])
  ==
::
::  a stale timer's wake must not delete presence refreshed by a later %set;
::  once the entry has truly expired, the wake deletes it and gives %gone
::
++  test-stale-expire-preserves-fresh-presence
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  (do-set-fact t0)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~s30))))
  ;<  *  bind:m  (do-set-fact (add t0 ~s30))
  ::  first timer fires at t0+60s. the second %set keeps the entry
  ::  fresh until t0+90s, so this wake must be a no-op.
  ::
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~s61))))
  ;<  caz=(list card)  bind:m  do-wake
  ;<  ~  bind:m  (ex-cards caz ~)
  ::  second timer fires at t0+90s. the entry has truly expired,
  ::  so this wake deletes it and notifies subscribers.
  ::
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~s91))))
  ;<  caz=(list card)  bind:m  do-wake
  %+  ex-cards  caz
  [(ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%gone key-ours]))]~
::
::  a wake for an entry we no longer have (eg cleared early) is a no-op
::
++  test-expire-wake-without-entry-is-noop
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now (add t0 ~m5))))
  ;<  caz=(list card)  bind:m  do-wake
  (ex-cards caz ~)
::
++  tracked-text  `@t`'Reading the CSV'
++  tracked-display
  ^-  display:p
  :-  ~
  :-  `tracked-text
  `'{"protocol":"tlon.computing-status.v1","episodeId":"0v1","sequence":1}'
::
++  lens-scry
  |=  allowed=?
  ^-  scry
  |=  =path
  ^-  (unit vase)
  ?+  path  ~
    [%gu @ %steward @ %$ ~]  `!>(&)
    [%gd @ %steward @ %$ ~]  `!>(`desk`%groups)
    [%gu @ %harness-tlon @ %$ ~]  `!>(&)
    [%gd @ %harness-tlon @ %$ ~]  `!>(`desk`%harness)
    [%cu @ %harness @ %mar %harness %presence %owner %hoon ~]  `!>(&)
    [%gx @ %harness-tlon @ %presence-owner @ %dm @ %harness-presence-owner ~]
      ?>  =(/presence-owner/0v1/dm/~ten/harness-presence-owner (slag 4 `(list @ta)`path))
      `!>(`(unit @p)``~bus)
    [%gx @ %harness-tlon @ %presence-owner @ %channel @ @ @ %harness-presence-owner ~]
      ?>  =(/presence-owner/0v1/channel/chat/~ten/general/harness-presence-owner (slag 4 `(list @ta)`path))
      `!>(`(unit @p)``~bus)
    [%cu @ %groups @ %mar %steward %presence %event-1 %hoon ~]  `!>(&)
    [%gx @ %steward @ %v1 %lens %presence %trusted @ %json ~]
      `!>(`json`[%b allowed])
    [%gx @ %steward @ %v1 %lens %presence %json ~]  `!>(`json`[%b &])
  ==
::
++  do-tracked-fact
  (do-agent sub-wire [host dap] %fact %presence-update-1 !>(`update-1:p`[%set key-theirs [t0 ~] tracked-display]))
::
++  ex-receipt
  |=  [=key:p source=origin:v1:pd step=@tas at=@da shown=(unit @t) sequence=@ud]
  =/  fields=(list [@t json])
    :~  ['context' %s (spat context.key)]
        ['sequence' %n (scot %ud sequence)]
        ['text' ?~(shown ~ [%s u.shown])]
    ==
  =?  fields  =(%transport source)  [['recipient' %s '~bus'] fields]
  =/  detail  (pairs:enjs:format fields)
  %^  ex-poke  /lens/receipt  [?:(=(%transport source) ~bus ~zod) %steward]
  [%steward-presence-event-1 !>(`event:v1:pd`[ship.key '0v1' ~ source step at detail])]
::
++  test-subscriber-records-applied-and-expiration
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (lens-scry &))
  ;<  caz=(list card)  bind:m  do-tracked-fact
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-receipt key-ours %host %applied t0 `tracked-text 1)
        (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here key-ours [t0 ~] tracked-display]))
        (ex-arvo expire-wire [%b %wait (add t0 ~m1)])
    ==
  =/  late  (add t0 ~m2)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now late)))
  ;<  caz=(list card)  bind:m  do-wake
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%gone key-ours]))
        (ex-receipt key-ours %host %expired late `tracked-text 1)
    ==
  ;<  caz=(list card)  bind:m  do-tracked-fact
  (ex-cards caz ~[(ex-receipt key-ours %host %expired-on-arrival late `tracked-text 1)])
::
++  test-subscriber-requires-trust-to-record
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (lens-scry |))
  ;<  caz=(list card)  bind:m  do-tracked-fact
  %+  ex-cards  caz
  :~  (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here key-ours [t0 ~] tracked-display]))
      (ex-arvo expire-wire [%b %wait (add t0 ~m1)])
  ==
::
::  Every public command for a channel must share its host wire, even
::  while private dispatch receipts distinguish individual publications.
::
++  test-remote-channel-command-wire-order
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (lens-scry &))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(sap /gall/harness-tlon)))
  =/  k=key:p  [chan-context ~zod %computing]
  =/  updates=(list [sequence=@ud label=@t])
    :~  [0 'Thinking...']
        [1 tracked-text]
        [2 'Checking the PDF']
        [0 'Thinking...']
        [3 'Checking the PDF']
    ==
  |-
  ?~  updates
    ;<  caz=(list card)  bind:m  (do-poke %presence-action-1 !>(`action-1:p`[%clear k]))
    ;<  ~  bind:m
      (ex-cards caz ~[(ex-poke chan-wire [host dap] %presence-command-1 !>(`command-1:p`[%clear k]))])
    ::  The context wire also carries earlier, untraced commands.  Gall
    ::  returns only a result, so neither result can identify a publication.
    ::
    ;<  caz=(list card)  bind:m  (do-agent chan-wire [host dap] %poke-ack ~)
    ;<  ~  bind:m  (ex-cards-with-logs caz ~[(ex-log %tell %dbug 'context poke acked')])
    ;<  caz=(list card)  bind:m
      (do-agent chan-wire [host dap] %poke-ack `~[leaf+"private publication text"])
    =/  failure=a-log:l
      :+  %log
        [%fail %warn ~['context poke nacked' >[src=host context=chan-context]<] ~]
      ~[['src' %s (scot %p host)]]
    (ex-cards-with-logs caz ~[(ex-poke /logs [~zod %logs] %log-action-1 !>(failure))])
  =/  blob=(unit @t)
    ?:  =(0 sequence.i.updates)  ~
    %-  some
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['protocol' %s 'tlon.computing-status.v1']
        ['episodeId' %s '0v1']
        ['sequence' %n (scot %ud sequence.i.updates)]
    ==
  ;<  =bowl  bind:m  get-bowl
  =/  d=display:p  [~ `label.i.updates blob]
  ;<  caz=(list card)  bind:m
    (do-poke %presence-action-1 !>(`action-1:p`[%set ~ k ~ d]))
  =/  command  (ex-poke chan-wire [host dap] %presence-command-1 !>(`command-1:p`[%set ~ k [now.bowl ~] d]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    ?~  blob  ~[command]
    ~[command (ex-receipt k %transport %dispatched now.bowl `label.i.updates sequence.i.updates)]
  ;<  ~  bind:m  (wait ~s10)
  $(updates t.updates)
::
++  test-harness-dm-dispatch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (lens-scry &))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(sap /gall/harness-tlon)))
  =/  k=key:p  [/dm/(scot %p host) ~zod %computing]
  =/  w=wire  [%context-2 context.k]
  ;<  caz=(list card)  bind:m
    (do-poke %presence-action-1 !>(`action-1:p`[%set ~ k ~ tracked-display]))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  (ex-poke w [~zod dap] %presence-command-1 !>(`command-1:p`[%set ~ k [t0 ~] tracked-display]))
        (ex-receipt k %transport %dispatched t0 `tracked-text 1)
    ==
  ;<  caz=(list card)  bind:m  (do-agent w [~zod dap] %poke-ack ~)
  (ex-cards-with-logs caz ~[(ex-log %tell %dbug 'context poke acked')])
::
++  test-owner-receipt-ack-and-nack
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-agent /lens/receipt [~bus %steward] %poke-ack ~)
  ;<  ~  bind:m  (ex-cards-with-logs caz ~)
  ;<  caz=(list card)  bind:m
    (do-agent /lens/receipt [~bus %steward] %poke-ack `~[leaf+"Reading the CSV"])
  =/  failure=a-log:l
    :+  %log
      [%fail %warn ~['Steward presence receipt rejected'] ~]
    ~[['src' %s '~bus'] ['event' %s 'Lens Presence Receipt Nacked']]
  %+  ex-cards-with-logs  caz
  ~[(ex-poke /logs [~zod %logs] %log-action-1 !>(failure))]
::
++  test-unbound-transport-preserves-public-dispatch
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(sap /gall/harness-tlon)))
  =/  k=key:p  [/dm/~ten ~zod %computing]
  =/  poke  (do-poke %presence-action-1 !>(`action-1:p`[%set ~ k ~ tracked-display]))
  =/  plain  (ex-poke /context-2/dm/~ten [~zod dap] %presence-command-1 !>(`command-1:p`[%set ~ k [t0 ~] tracked-display]))
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%cu @ %harness @ %mar %harness %presence %owner %hoon ~] path)  `!>(|)
    ((lens-scry &) path)
  ;<  caz=(list card)  bind:m  poke
  ;<  ~  bind:m  (ex-cards caz ~[plain])
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gx @ %harness-tlon @ %presence-owner *] path)  `!>(`(unit @p)`~)
    ((lens-scry &) path)
  ;<  caz=(list card)  bind:m  poke
  ;<  ~  bind:m  (ex-cards caz ~[plain])
  ;<  ~  bind:m  (set-scry-gate (lens-scry &))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(sap /gall/other)))
  ;<  caz=(list card)  bind:m  poke
  (ex-cards caz ~[plain])
::
++  test-dm-fact-emission-follows-peer-subscription
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (lens-scry &))
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(sap /gall/presence)))
  =/  k=key:p  [/dm/~ten ~zod %computing]
  =/  timing=timing:p  [t0 `~s30]
  =/  command  !>(`command-1:p`[%set ~ k timing tracked-display])
  =/  local=(list $-(card tang))
    :~  (ex-receipt k %host %applied t0 `tracked-text 1)
        (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here k timing tracked-display]))
        (ex-arvo /expire/~zod/computing/dm/~ten [%b %wait (add t0 ~s30)])
    ==
  ;<  caz=(list card)  bind:m  (do-poke %presence-command-1 command)
  ;<  ~  bind:m
    (ex-cards caz (snoc local (ex-receipt k %transport %dm-no-fact t0 `tracked-text 1)))
  ;<  ~  bind:m  (set-src ~ten)
  ;<  *  bind:m  (do-watch /context/~ten/dm/~ten)
  ;<  ~  bind:m  (set-src ~zod)
  ;<  caz=(list card)  bind:m  (do-poke %presence-command-1 command)
  %+  ex-cards  caz
  %+  weld  local
  ^-  (list $-(card tang))
  :~  (ex-fact ~[/context/~ten/dm/~ten] %presence-update-1 !>(`update-1:p`[%set k timing tracked-display]))
      (ex-receipt k %transport %dm-fact-emitted t0 `tracked-text 1)
  ==
::
++  test-state-2-resub
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    =-  b(wex (~(gas by wex.b) -))
    :~  [[/context/dm/~zod ~fus dap] [| /context/~zod/dm/~zod]]
        [[/context/dm/~zod ~fun dap] [& /context/~zod/dm/~zod]]
    ==
  ;<  caz=(list card)  bind:m
    %+  do-load  agent
    %-  some  !>
    [%1 *places:p want=*(set [ship context:p]) subs=*(jug context:p ship) tries=*(map [ship context:p] @ud)]
  %+  ex-cards  caz
  :~  (ex-arvo /setup %b %wait t0)
      (ex-task /context/dm/~zod [~fus dap] %leave ~)
      (ex-task /context-2/dm/~zod [~fus dap] %watch-as %presence-update-1 /context/~zod/dm/~zod)
  ==
::
::  channel contexts. the channel /channel/chat/~ten/general belongs to
::  group ~ten/grp. the agent consults its local %channels (for the
::  channel's group) and %groups (for readability), which we mock.
::
++  group-flag    `flag:gv`[host %grp]
++  chan-context  `context:p`/channel/chat/(scot %p host)/general
++  chan-wire     `wire`[%context-2 chan-context]
++  chan-setup    `wire`[%setup (scot %p host) chan-context]
++  chan-watch    `path`[%context (scot %p ~zod) chan-context]
::  the same shape of channel, hosted by us
::
++  host-context  `context:p`/channel/chat/(scot %p ~zod)/general
::
::  mocked %channels and %groups: every channel is in .group-flag, the
::  seats are .seats, and readability is whatever the test's gate says
::
++  seats  (sy ~[~zod host ~fun])
++  gate-scry
  |=  [seats=(set ship) can-read=$-([ship nest:gv] ?)]
  ^-  scry
  |=  =path
  ^-  (unit vase)
  ?+  path  ~
    [%gu @ %channels @ %$ ~]           `!>(&)
    [%gu @ %channels @ %v4 @ @ @ ~]    `!>(&)
    [%gu @ %groups @ %$ ~]             `!>(&)
    [%gu @ %groups @ %groups @ @ ~]    `!>(&)
  ::
      [%gx @ %channels @ %v4 @ @ @ %perm %channel-perm ~]
    `!>(`perm:v9:cv`[~ group-flag])
  ::
      [%gx @ %groups @ %v2 %groups @ @ %seats %ships %ships ~]
    `!>(seats)
  ::
      [%gx @ %groups @ %groups @ @ %seats @ %noun ~]
    =/  who  (slav %p (snag 8 `(list @ta)`path))
    `!>(`(unit seat:v7:gv)`?:((~(has in seats) who) `*seat:v7:gv ~))
  ::
      [%gx @ %groups @ %v2 %groups @ @ %channels %can-read %noun ~]
    `!>(can-read)
  ==
::
++  chan-scry
  |=  readable=?
  ^-  scry
  (gate-scry seats |=([ship nest:gv] readable))
::
::  we (~zod) want ~ten's channel, our subscription to it is pending,
::  and we have been nacked .tries times before
::
++  setup-chan
  |=  [readable=? tries=@ud]
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (chan-scry readable))
  ;<  ~  bind:m
    %-  jab-bowl
    |=  b=bowl
    b(wex (~(put by wex.b) [chan-wire host dap] [| chan-watch]))
  ;<  *  bind:m
    %+  do-load  agent
    %-  some  !>
    :*  %2  *places:p
        want=(sy ~[[host chan-context]])
        subs=*(jug context:p ship)
        tries=(~(put by *(map [ship context:p] @ud)) [host chan-context] tries)
    ==
  (pure:m ~)
::
++  do-chan-nack
  (do-agent chan-wire [host dap] %watch-ack `~[leaf+"nope"])
::
++  do-chan-wake
  (do-arvo chan-setup [%behn %wake ~])
::
::  +ex-cards, but keeping the cards going to the %logs agent
::
++  ex-cards-with-logs
  =/  ex  ex-cards
  ex(drop-logs |)
::
::  a log poke of the given kind, volume, and leading message
::
++  ex-log
  |=  [kind=?(%tell %fail) vol=volume:l msg=@t]
  |=  =card
  ^-  tang
  ?.  ?=([%pass [%logs ~] %agent [@ %logs] %poke %log-action-1 *] card)
    ['expected a log poke' >card< ~]
  =+  !<(act=a-log:l q.cage.task.q.card)
  ?.  ?=(%log -.act)  ['expected a %log action' >act< ~]
  ?.  =(kind -.event.act)  ['log kind mismatch' >-.event.act< ~]
  ?.  =(vol vol.event.act)  ['log volume mismatch' >vol.event.act< ~]
  =/  =echo:l  ?-(-.event.act %fail echo.event.act, %tell echo.event.act)
  ?.  ?&(?=(^ echo) =(msg i.echo))
    ['log message mismatch' >echo< ~]
  ~
::
::  a nack for a channel we can still read is retried with backoff,
::  and reported as a %fail at %info
::
++  test-chan-nack-readable-retries
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup-chan & 0)
  ;<  caz=(list card)  bind:m  do-chan-nack
  ;<  ~  bind:m
    %+  ex-cards-with-logs  caz
    :~  (ex-arvo chan-setup %b %wait (add t0 ~m5))
        (ex-log %fail %info 'context sub nacked, will retry')
    ==
  ::  when the retry timer fires, we resubscribe
  ::
  ;<  ~  bind:m  (wait ~m5)
  ;<  caz=(list card)  bind:m  do-chan-wake
  %+  ex-cards  caz
  [(ex-task chan-wire [host dap] %watch-as %presence-update-1 chan-watch)]~
::
::  a nack for a channel we can no longer read is still retried once (our
::  %groups may simply not have caught up yet), but the retry wake drops
::  the desire instead of resubscribing, and a later wake is a no-op
::
++  test-chan-nack-unreadable-drops-at-retry
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup-chan | 0)
  ;<  caz=(list card)  bind:m  do-chan-nack
  ;<  ~  bind:m
    %+  ex-cards-with-logs  caz
    :~  (ex-arvo chan-setup %b %wait (add t0 ~m5))
        (ex-log %fail %info 'context sub nacked, will retry')
    ==
  ;<  ~  bind:m  (wait ~m5)
  ;<  caz=(list card)  bind:m  do-chan-wake
  ;<  ~  bind:m
    %+  ex-cards-with-logs  caz
    [(ex-log %tell %info 'context sub no longer readable, dropping')]~
  ;<  caz=(list card)  bind:m  do-chan-wake
  (ex-cards caz ~)
::
::  after +max-tries consecutive nacks we give up, with a single %warn
::
++  test-chan-nack-gives-up-after-max-tries
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (setup-chan & 5)
  ;<  caz=(list card)  bind:m  do-chan-nack
  ;<  ~  bind:m
    %+  ex-cards-with-logs  caz
    [(ex-log %fail %warn 'context sub nacked, giving up')]~
  ;<  caz=(list card)  bind:m  do-chan-wake
  (ex-cards caz ~)
::
::  a full setup only wants the channels we can read. our %channels
::  has two of ~ten's channels, but only /general is still readable.
::
++  setup-scry
  |=  =path
  ^-  (unit vase)
  ?+  path  ((gate-scry seats |=([* n=nest:gv] =(%general q.q.n))) path)
      [%gx @ %chat @ %dm %ships ~]
    `!>(`(set ship)`(sy ~[host]))
  ::
      [%gx @ %channels @ %v4 %channels %channels-4 ~]
    =/  chan=channel:v9:cv  *channel:v9:cv
    =.  perm.chan  [~ group-flag]
    :-  ~  !>  ^-  channels:v9:cv
    (my ~[[[%chat host %general] chan] [[%chat host %old] chan]])
  ==
::
++  test-setup-skips-unreadable-channels
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate setup-scry)
  ;<  caz=(list card)  bind:m  (do-arvo /setup [%behn %wake ~])
  %+  ex-cards  caz
  :~  (ex-task chan-wire [host dap] %watch-as %presence-update-1 chan-watch)
      (ex-task /activity/all [~zod %activity] %watch /v4)
  ==
::
::  as a host, we reject context watches from ships that cannot read
::  the channel, and from ships watching someone else's path
::
++  test-watch-rejects-unreadable
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (chan-scry |))
  ;<  ~  bind:m  (set-src host)
  (ex-fail (do-watch [%context (scot %p host) host-context]))
::
++  test-watch-rejects-impersonation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (chan-scry &))
  ;<  ~  bind:m  (set-src host)
  (ex-fail (do-watch [%context (scot %p ~fun) host-context]))
::
::  a watch for a context we don't host, or with a shape we don't know,
::  is rejected before any membership check
::
++  test-watch-rejects-foreign-context
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (chan-scry &))
  ;<  ~  bind:m  (set-src host)
  ;<  ~  bind:m  (ex-fail (do-watch [%context (scot %p host) chan-context]))
  (ex-fail (do-watch [%context (scot %p host) %bogus ~]))
::
::  the read gate alone admits anyone to a public group's open channels,
::  so a ship without a seat is rejected even when the gate says yes
::
++  test-watch-rejects-seatless
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (gate-scry (sy ~[~zod]) |=([ship nest:gv] &)))
  ;<  ~  bind:m  (set-src host)
  (ex-fail (do-watch [%context (scot %p host) host-context]))
::
::  with %groups not running, a watch is rejected with a clear reason
::  rather than crashing on a blocked scry
::
++  test-watch-rejects-when-groups-down
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m
    %-  set-scry-gate
    |=  =path
    ?:  ?=([%gu @ %groups @ %$ ~] path)  `!>(|)
    ((chan-scry &) path)
  ;<  ~  bind:m  (set-src host)
  (ex-fail (do-watch [%context (scot %p host) host-context]))
::
++  test-watch-accepts-readable
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (chan-scry &))
  ;<  ~  bind:m  (set-src host)
  ;<  caz=(list card)  bind:m  (do-watch [%context (scot %p host) host-context])
  (ex-cards caz ~)
::
::  as a host, when fanning out we kick and forget subscribers that can no
::  longer read the channel. ~ten can still read, ~fun cannot.
::
++  who-scry  (gate-scry seats |=([who=ship nest:gv] =(who host)))
::
++  test-set-kicks-subscribers-that-lost-access
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate who-scry)
  ;<  *  bind:m
    %+  do-load  agent
    %-  some  !>
    :*  %2  *places:p
        want=*(set [ship context:p])
        subs=(~(put ju (~(put ju *(jug context:p ship)) host-context host)) host-context ~fun)
        tries=*(map [ship context:p] @ud)
    ==
  ;<  ~  bind:m  (set-src host)
  =/  =key:p  [host-context host %typing]
  ;<  caz=(list card)  bind:m
    %+  do-poke  %presence-command-1
    !>(`command-1:p`[%set ~ key [t0 ~] display])
  %+  ex-cards  caz
  :~  (ex-card [%give %kick ~[[%context (scot %p ~fun) host-context]] ~])
      (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here key [t0 ~] display]))
      (ex-arvo [%expire (scot %p host) %typing host-context] [%b %wait (add t0 ~s30)])
  ==
::
::  the channel host can set presence in its own channel even when its
::  group roles would not let it read it. ~zod hosts; who-scry says only
::  ~ten can read.
::
++  test-host-sets-presence-without-reader-role
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate who-scry)
  =/  =key:p  [host-context ~zod %typing]
  ;<  caz=(list card)  bind:m
    %+  do-poke  %presence-command-1
    !>(`command-1:p`[%set ~ key [t0 ~] display])
  %+  ex-cards  caz
  :~  (ex-fact ~[/v1] %presence-response-1 !>(`response-1:p`[%here key [t0 ~] display]))
      (ex-arvo [%expire (scot %p ~zod) %typing host-context] [%b %wait (add t0 ~s30)])
  ==
--
