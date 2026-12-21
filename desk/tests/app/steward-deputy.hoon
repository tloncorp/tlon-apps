::  steward deputy: a trusted bot's commands, relayed to its owner and
::  run there as the owner
::
/-  s=steward, d=steward-deputy, lg=logs
/-  av=activity-ver, gv=groups-ver, chv=channels-ver, n=notes, b=buckets
/+  *test-agent
/=  agent  /app/steward
|%
::  the other ship in every two-party test: the bot when ~dev is the
::  owner, and the owner when ~dev is the bot
::
++  peer  ^-  ship  ~bus
++  setup
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(our ~dev, src ~dev)))
  ;<  *  bind:m  (do-init %steward agent)
  ;<  ~  bind:m  (jab-bowl |=(b=bowl b(now ~2024.1.1)))
  ;<  *  bind:m  (do-load agent ~)
  (pure:m ~)
++  configure
  |=  owner=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%configure owner]))
  (pure:m ~)
++  trust
  |=  bot=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%trust-bot bot]))
  (pure:m ~)
++  untrust
  |=  bot=ship
  =/  m  (mare ,~)
  ^-  form:m
  ;<  *  bind:m
    (do-poke %steward-action-1 !>(`action:v1:s`[%untrust-bot bot]))
  (pure:m ~)
::  a bot whose owner is +peer
::
++  setup-bot
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  (configure peer)
::  an owner that trusts +peer
::
++  setup-owner
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  (trust peer)
::
++  cid  ^-  id:v1:d  `@uv`0x1234.5678
++  why  ^-  tang  ~[leaf+"refused"]
++  chat  ^-  source:v10:av  [%group ~dev %club]
++  read  ^-  command:v1:d  [%read chat]
++  new-group
  ^-  create-group:v8:gv
  :*  %club
      ['Club' 'A group the bot made' '' '']
      %secret
      [~ ~]
      (~(put ju *(jug ship role-id:gv)) peer %admin)
  ==
++  new-channel
  ^-  create-channel:v10:chv
  [%chat %general [~dev %club] 'General' '' ~ ~ ~]
++  notebook  ^-  command:v1:d  [%create-notebook 'Plans' [~dev %club] ~]
++  bucket
  ^-  command:v1:d
  [%create-bucket %files 'Files' [~dev %club] ~ (sy %admin ~)]
::  %groups as the owner's ship sees it: running or not, with .known
::  groups. a stopped agent answers no scry but the one that asks whether
::  it runs. no channel name is taken.
::
++  scry-groups
  |=  [running=? known=(set flag:gv)]
  |=  =path
  ^-  (unit vase)
  ?+  path  ~
    [%gu @ %groups @ %$ ~]  `!>(running)
    [%gu @ ?(%channels %channels-server) @ %$ ~]  `!>(&)
    [%gu @ %channels @ %v1 @ @ @ ~]  `!>(|)
    [%gu @ %channels-server @ %v0 %v-channels @ @ @ ~]  `!>(|)
  ::
      [%gu @ %groups @ %groups @ @ ~]
    ?.  running  ~
    =/  [* * * * * host=@ta name=@ta ~]  path
    `!>((~(has in known) [(slav %p host) name]))
  ==
::  +scry-taken: the owner's ship, where .dap has a channel of every name
::
++  scry-taken
  |=  dap=?(%channels %channels-server)
  |=  =path
  ^-  (unit vase)
  ?:  ?&(?=([%gu @ @ *] path) =(dap i.t.t.path))  `!>(&)
  ((scry-groups & clubs) path)
++  clubs  ^-  (set flag:gv)  (sy [~dev %club] ~)
::  +got-logs: the [volume event] of every report sent to %logs. ex-cards
::  drops these cards, so a report is asserted on its own.
::
++  got-logs
  |=  caz=(list card)
  ^-  (list [volume:v1:lg @t])
  %+  murn  caz
  |=  =card
  ^-  (unit [volume:v1:lg @t])
  ?.  ?=([%pass [%logs ~] %agent [@ %logs] %poke %log-action-1 *] card)
    ~
  =+  !<(=a-log:v1:lg q.cage.task.q.card)
  ?.  ?=(%log -.a-log)  ~
  =/  vol=volume:v1:lg
    ?-  -.event.a-log
      %fail  vol.event.a-log
      %tell  vol.event.a-log
    ==
  =/  named  (skim data.a-log |=([k=@t *] =('event' k)))
  ?~  named  ~
  ?.  ?=([%s *] q.i.named)  ~
  `[vol p.q.i.named]
++  command-wire  ^-  wire  /deputy/command/(scot %uv cid)
++  run-wire  ^-  wire  /deputy/run/(scot %p peer)/(scot %uv cid)
++  book-wire  ^-  wire  /deputy/notebook/(scot %p peer)/(scot %uv cid)
++  bucket-wire  ^-  wire  /deputy/bucket/(scot %p peer)/(scot %uv cid)
++  answer-path  ^-  path  /v1/deputy/(scot %uv cid)
++  receipt-path  ^-  path  /v1/deputy/(scot %uv cid)/notebook
::
++  do-action
  |=  [owner=ship =command:v1:d]
  (do-poke %steward-deputy-action-1 !>(`action:v1:d`[%run cid owner command]))
++  do-command
  |=  =command:v1:d
  (do-command-sent ~2024.1.1 command)
++  do-command-sent
  |=  [sent=@da =command:v1:d]
  (do-poke %steward-deputy-command-1 !>(`request:v1:d`[cid sent command]))
++  do-response
  |=  =result:v1:d
  (do-poke %steward-deputy-response-1 !>(`response:v1:d`[cid result]))
::  the harness is handed its answer, and the path is closed
::
++  ex-answer
  |=  =result:v1:d
  ^-  (list $-(card tang))
  :~  %^  ex-fact  ~[answer-path]  %steward-deputy-response-1
      !>(`response:v1:d`[cid result])
      (ex-card %give %kick ~[answer-path receipt-path] ~)
  ==
::  a command reaches exactly one local agent, as one poke
::
++  ex-run
  |=  [dap=term =mark =vase]
  ^-  (list $-(card tang))
  ~[(ex-poke run-wire [~dev dap] mark vase)]
::  why the owner's steward refuses a command before any agent is poked
::
++  foreign  ^-  tang  ~['~dev does not host that group']
++  taken  ^-  tang  ~['~dev already has a channel named general']
++  missing  ^-  tang  ~['~dev has no such group']
::  a ship that is not a trusted bot is told so, on a wire of its own
::
++  ex-denial  (ex-denied peer '~dev does not trust ~bus as its bot')
++  ex-denied
  |=  [who=ship reason=@t]
  ^-  (list $-(card tang))
  :~  %^  ex-poke  /deputy/denial  [who %steward]
      [%steward-deputy-response-1 !>(`response:v1:d`[cid %refused ~[reason]])]
  ==
::  the bot is sent the answer to its command
::
++  ex-reply
  |=  =result:v1:d
  ^-  (list $-(card tang))
  :~  %^  ex-poke  /deputy/response  [peer %steward]
      [%steward-deputy-response-1 !>(`response:v1:d`[cid result])]
  ==
::  %buckets answers one request on the path every local request shares
::
++  do-bucket-answer
  |=  [rid=request-id:b body=response-body:b]
  %^  do-agent  bucket-wire  [~dev %buckets]
  [%fact %buckets-req-response-1 !>(`req-response:b`[rid body])]
++  ex-leave
  ^-  $-(card tang)
  (ex-task bucket-wire [~dev %buckets] %leave ~)
::
::  bot side
::
++  test-deputy-action-relays-the-command-to-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (do-action peer read)
  %+  ex-cards  caz
  :~  %^  ex-poke  command-wire  [peer %steward]
      [%steward-deputy-command-1 !>(`request:v1:d`[cid ~2024.1.1 read])]
  ==
::
++  test-deputy-action-from-another-ship-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  %-  ex-fail
  %-  (do-as ~zod)
  (do-action peer read)
::  the configured owner is no more entitled to the local action than
::  any other ship
::
++  test-deputy-action-from-the-owner-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  %-  ex-fail
  %-  (do-as peer)
  (do-action peer read)
::
::  the harness names the owner it built the command for, and a steward
::  configured for another ship must not run it there
::
++  test-deputy-action-for-another-owner-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  (ex-fail (do-action ~zod read))
::
++  test-deputy-action-without-an-owner-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  (ex-fail (do-action peer read))
::  the owner's steward taking the command is not the command's answer
::
++  test-deputy-relay-ack-answers-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-action peer read)
  ;<  caz=(list card)  bind:m
    (do-agent command-wire [peer %steward] %poke-ack ~)
  (ex-cards caz ~)
::
++  test-deputy-relay-nack-answers-unsupported
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-action peer read)
  ;<  caz=(list card)  bind:m
    (do-agent command-wire [peer %steward] %poke-ack `why)
  (ex-cards caz (ex-answer %unsupported why))
::
++  test-deputy-owner-response-reaches-the-harness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-response %done ~))
  (ex-cards caz (ex-answer %done ~))
::
++  test-only-the-owner-can-forward-a-notebook-receipt
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  =/  res=response:v1:n  [cid %notebook [peer %plans] *notebook:n %private]
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-poke %notes-response-1 !>(res)))
  ;<  ~  bind:m  (ex-cards caz ~[(ex-fact ~[receipt-path] %notes-response-1 !>(res))])
  %-  ex-fail
  %-  (do-as ~zod)
  (do-poke %notes-response-1 !>(res))
::
++  test-notebook-v1-gets-only-the-deputy-result-and-kick
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  *  bind:m  (do-watch answer-path)
  ;<  *  bind:m  (do-watch receipt-path)
  =/  res=response:v1:n  [cid %notebook [peer %plans] *notebook:n %private]
  ;<  receipt=(list card)  bind:m
    ((do-as peer) (do-poke %notes-response-1 !>(res)))
  ;<  result=(list card)  bind:m  ((do-as peer) (do-response %done ~))
  %+  ex-cards  (weld receipt result)
  :-  (ex-fact ~[receipt-path] %notes-response-1 !>(res))
  (ex-answer %done ~)
::
++  test-deputy-owner-failure-reaches-the-harness
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-response %failed why))
  (ex-cards caz (ex-answer %failed why))
::
++  test-deputy-response-from-a-ship-other-than-the-owner-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  %-  ex-fail
  %-  (do-as ~zod)
  (do-response %done ~)
::
++  test-deputy-response-without-an-owner-is-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  %-  ex-fail
  %-  (do-as peer)
  (do-response %done ~)
::
++  test-deputy-answer-path-is-local-only
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (do-watch answer-path)
  ;<  ~  bind:m  (ex-cards caz ~)
  ;<  ~  bind:m  (ex-fail ((do-as peer) (do-watch receipt-path)))
  %-  ex-fail
  %-  (do-as peer)
  (do-watch answer-path)
::
::  owner side
::
++  test-deputy-command-from-an-untrusted-ship-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command read))
  (ex-cards caz ex-denial)
::
++  test-deputy-command-after-untrust-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (untrust peer)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command read))
  (ex-cards caz ex-denial)
::
::  the trust check comes before the group check, or the two refusals
::  would tell any ship which groups this one hosts
::
++  test-deputy-untrusted-ship-is-denied-whatever-group-it-names
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  has=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~dev %club))
  ;<  ~  bind:m  (ex-cards has ex-denial)
  ;<  lacks=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~dev %other))
  ;<  ~  bind:m  (ex-cards lacks ex-denial)
  ;<  elsewhere=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~zod %club))
  (ex-cards elsewhere ex-denial)
::  any ship can earn a denial, so its nack is neither resent nor logged
::
++  test-deputy-nack-of-a-denial-is-not-followed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  *  bind:m  ((do-as peer) (do-command read))
  ;<  caz=(list card)  bind:m
    (do-agent /deputy/denial [peer %steward] %poke-ack `why)
  ;<  ~  bind:m  (ex-cards caz ~)
  (ex-equal !>((got-logs caz)) !>(`(list [volume:v1:lg @t])`~))
::  a trusted bot that nacks its answer is reported, and nothing is resent
::
++  test-deputy-nack-of-an-answer-is-logged-and-not-resent
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    (do-agent /deputy/response [peer %steward] %poke-ack `why)
  ;<  ~  bind:m  (ex-cards caz ~)
  (ex-equal !>((got-logs caz)) !>(`(list [volume:v1:lg @t])`~[[%error 'Response Nacked']]))
::
++  test-deputy-command-that-arrives-late-is-answered-expired-and-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command-sent (sub ~2024.1.1 ~s46) read))
  (ex-cards caz (ex-reply %expired ~))
::
++  test-deputy-command-that-arrives-within-the-shelf-is-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command-sent (sub ~2024.1.1 ~s45) read))
  %+  ex-cards  caz
  %^  ex-run  %activity  %activity-action-2
  !>(`action:v10:av`[%read chat %all ~ &])
::
++  test-deputy-late-command-from-an-untrusted-ship-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command-sent (sub ~2024.1.1 ~m5) read))
  (ex-cards caz ex-denial)
::
++  test-deputy-read-marks-the-source-read-as-the-owner
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command read))
  %+  ex-cards  caz
  %^  ex-run  %activity  %activity-action-2
  !>(`action:v10:av`[%read chat %all ~ &])
::
++  test-deputy-adjust-sets-the-owners-notification-levels
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  =/  volume=(unit volume-map:v10:av)  `mute:v10:av
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command %adjust chat volume))
  %+  ex-cards  caz
  %^  ex-run  %activity  %activity-action-2
  !>(`action:v10:av`[%adjust chat volume])
::
++  test-deputy-create-group-makes-a-group-the-owner-hosts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %create-group new-group))
  %+  ex-cards  caz
  %^  ex-run  %groups  %group-command
  !>(`c-groups:v11:gv`[%create new-group])
::
++  test-deputy-delete-group-deletes-a-group-the-owner-hosts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~dev %club))
  %+  ex-cards  caz
  %^  ex-run  %groups  %group-command
  !>(`c-groups:v11:gv`[%group [~dev %club] %delete ~])
::
++  test-deputy-delete-group-hosted-elsewhere-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~zod %club))
  (ex-cards caz (ex-reply %refused foreign))
::
::  the group is looked up by its own name, and not at all on a ship
::  whose %groups is not running
::
++  test-deputy-a-group-is-had-only-by-its-name-on-a-running-groups
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  other=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~dev %other))
  ;<  ~  bind:m  (ex-cards other (ex-reply %refused missing))
  ;<  ~  bind:m  (set-scry-gate (scry-groups | clubs))
  ;<  stopped=(list card)  bind:m
    ((do-as peer) (do-command %delete-group ~dev %club))
  (ex-cards stopped (ex-reply %refused missing))
::
++  test-deputy-create-channel-makes-a-channel-the-owner-hosts
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %create-channel new-channel))
  %+  ex-cards  caz
  %^  ex-run  %channels  %channel-action-2
  !>(`a-channels:v10:chv`[%create new-channel])
::
++  test-deputy-create-channel-in-an-unknown-group-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & ~))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %create-channel new-channel))
  (ex-cards caz (ex-reply %refused missing))
::
++  test-deputy-create-channel-in-a-group-hosted-elsewhere-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  =/  channel  new-channel
  ;<  caz=(list card)  bind:m
    %-  (do-as peer)
    (do-command %create-channel channel(group [~zod %club]))
  (ex-cards caz (ex-reply %refused foreign))
::
++  test-deputy-create-channel-with-a-taken-name-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-taken %channels))
  ;<  joined=(list card)  bind:m
    ((do-as peer) (do-command %create-channel new-channel))
  ;<  ~  bind:m  (ex-cards joined (ex-reply %refused taken))
  ;<  ~  bind:m  (set-scry-gate (scry-taken %channels-server))
  ;<  hosted=(list card)  bind:m
    ((do-as peer) (do-command %create-channel new-channel))
  (ex-cards hosted (ex-reply %refused taken))
::
++  test-deputy-create-notebook-makes-a-notebook-in-the-owners-group
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command notebook))
  ;<  ack=(list card)  bind:m
    (do-agent book-wire [~dev %notes] %poke-ack ~)
  =/  res=response:v1:n  [cid %notebook [~dev %plans] *notebook:n %private]
  ;<  got=(list card)  bind:m
    (do-agent book-wire [~dev %notes] %fact %notes-response-1 !>(res))
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %^  ex-poke  book-wire  [~dev %notes]
        :-  %notes-action-1
        !>(`action:v1:n`[cid %create-group-notebook 'Plans' [~dev %club] ~])
    ==
  ;<  ~  bind:m
    %+  ex-cards  ack
    :~  (ex-task book-wire [~dev %notes] %watch /v1/request/(scot %uv cid))
        (ex-card %pass book-wire %arvo %b %wait (add ~2024.1.1 ~s5))
    ==
  ;<  ~  bind:m  (wait ~s5)
  ;<  late=(list card)  bind:m  (do-arvo book-wire %behn %wake ~)
  ;<  ~  bind:m  (ex-cards late ~)
  %+  ex-cards  got
  :-  (ex-task book-wire [~dev %notes] %leave ~)
  :-  (ex-poke /deputy/response [peer %steward] %notes-response-1 !>(res))
  (ex-reply %done ~)
::
++  test-deputy-logs-a-notebook-watch-nack-and-confirms-creation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command notebook))
  ;<  *  bind:m  (do-agent book-wire [~dev %notes] %poke-ack ~)
  ;<  caz=(list card)  bind:m  (do-agent book-wire [~dev %notes] %watch-ack `why)
  ;<  ~  bind:m  (ex-cards caz (ex-reply %done ~))
  (ex-equal !>((got-logs caz)) !>(`(list [volume:v1:lg @t])`~[[%warn 'Notebook Watch Nacked']]))
::
++  test-deputy-closes-a-silent-notebook-watch-after-creation
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command notebook))
  ;<  *  bind:m  (do-agent book-wire [~dev %notes] %poke-ack ~)
  ;<  *  bind:m  (do-agent book-wire [~dev %notes] %watch-ack ~)
  ;<  ~  bind:m  (wait ~s5)
  ;<  caz=(list card)  bind:m  (do-arvo book-wire %behn %wake ~)
  %+  ex-cards  caz
  :-  (ex-task book-wire [~dev %notes] %leave ~)
  (ex-reply %done ~)
::
++  test-deputy-create-notebook-in-an-unknown-group-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & ~))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command notebook))
  (ex-cards caz (ex-reply %refused missing))
::
++  test-deputy-create-notebook-in-a-group-hosted-elsewhere-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m
    ((do-as peer) (do-command %create-notebook 'Plans' [~zod %club] ~))
  (ex-cards caz (ex-reply %refused foreign))
::
++  test-deputy-create-bucket-listens-then-asks-buckets
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command bucket))
  %+  ex-cards  caz
  :~  (ex-task bucket-wire [~dev %buckets] %watch /v1/requests)
      %^  ex-poke  bucket-wire  [~dev %buckets]
      :-  %buckets-action-1
      !>  ^-  command:b
      [cid %create %files 'Files' [~dev %club] ~ (sy %admin ~)]
  ==
::
++  test-deputy-create-bucket-in-a-group-hosted-elsewhere-is-answered-refused
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  caz=(list card)  bind:m
    %-  (do-as peer)
    (do-command %create-bucket %files 'Files' [~zod %club] ~ ~)
  (ex-cards caz (ex-reply %refused foreign))
::
::  %buckets refusing the watch leaves the bot without an answer, which
::  only the report shows
::
++  test-deputy-bucket-watch-nack-is-logged
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m
    (do-agent bucket-wire [~dev %buckets] %watch-ack `why)
  ;<  ~  bind:m  (ex-cards caz ~)
  (ex-equal !>((got-logs caz)) !>(`(list [volume:v1:lg @t])`~[[%warn 'Bucket Watch Nacked']]))
::
++  test-deputy-bucket-ack-answers-nothing
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m
    (do-agent bucket-wire [~dev %buckets] %poke-ack ~)
  (ex-cards caz ~)
::
++  test-deputy-bucket-nack-is-answered-failed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m
    (do-agent bucket-wire [~dev %buckets] %poke-ack `why)
  (ex-cards caz [ex-leave (ex-reply %failed why)])
::
++  test-deputy-bucket-made-is-answered-done
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m  (do-bucket-answer cid %ok ~)
  (ex-cards caz [ex-leave (ex-reply %done ~)])
::
++  test-deputy-bucket-refused-is-answered-failed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m
    (do-bucket-answer cid %error %invalid-input 'that bucket name is taken')
  %+  ex-cards  caz
  [ex-leave (ex-reply %failed ~['that bucket name is taken'])]
::
++  test-deputy-bucket-answer-to-another-request-is-ignored
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m  (do-bucket-answer `@uv`0x99 %ok ~)
  (ex-cards caz ~)
::
++  test-deputy-bucket-pending-answer-is-not-the-last
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  ~  bind:m  (set-scry-gate (scry-groups & clubs))
  ;<  *  bind:m  ((do-as peer) (do-command bucket))
  ;<  caz=(list card)  bind:m  (do-bucket-answer cid %pending ~)
  (ex-cards caz ~)
::
++  test-deputy-agent-ack-is-answered-done
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  ((do-as peer) (do-command read))
  ;<  caz=(list card)  bind:m
    (do-agent run-wire [~dev %activity] %poke-ack ~)
  (ex-cards caz (ex-reply %done ~))
::
++  test-deputy-agent-nack-is-answered-failed
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-owner
  ;<  *  bind:m  ((do-as peer) (do-command read))
  ;<  caz=(list card)  bind:m
    (do-agent run-wire [~dev %groups] %poke-ack `why)
  (ex-cards caz (ex-reply %failed why))
::
::  a ship that is its own bot
::
::  the relay and its answer loop back through gall: the command arrives
::  from this ship, which needs no trust in itself, and so does the answer
::
++  test-deputy-self-owned-bot-commands-itself
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  caz=(list card)  bind:m  (do-action ~dev read)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %^  ex-poke  command-wire  [~dev %steward]
        [%steward-deputy-command-1 !>(`request:v1:d`[cid ~2024.1.1 read])]
    ==
  ;<  caz=(list card)  bind:m  (do-command read)
  ;<  ~  bind:m
    %+  ex-cards  caz
    :~  %^  ex-poke  /deputy/run/(scot %p ~dev)/(scot %uv cid)  [~dev %activity]
        [%activity-action-2 !>(`action:v10:av`[%read chat %all ~ &])]
    ==
  ;<  caz=(list card)  bind:m  (do-response %done ~)
  (ex-cards caz (ex-answer %done ~))
::  a ship that owns itself obeys itself and no other ship
::
++  test-deputy-command-from-another-ship-to-a-self-owned-ship-is-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  ~  bind:m  (configure ~dev)
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command read))
  (ex-cards caz ex-denial)
::  an owner is not its bot's bot: a bot runs nothing for its owner
::
++  test-deputy-command-from-the-owner-to-its-bot-is-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  ((do-as peer) (do-command read))
  (ex-cards caz ex-denial)
::  a ship owned by another is not its own bot, and has nobody to answer
::
++  test-deputy-local-command-on-a-ship-with-another-owner-is-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup-bot
  ;<  caz=(list card)  bind:m  (do-command read)
  (ex-cards caz (ex-denied ~dev '~dev does not trust ~dev as its bot'))
::
++  test-deputy-local-command-on-a-ship-with-no-owner-is-not-run
  %-  eval-mare
  =/  m  (mare ,~)
  ^-  form:m
  ;<  ~  bind:m  setup
  ;<  caz=(list card)  bind:m  (do-command read)
  (ex-cards caz (ex-denied ~dev '~dev does not trust ~dev as its bot'))
--
