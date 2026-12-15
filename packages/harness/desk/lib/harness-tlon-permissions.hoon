::  One revision-checked conversation policy for native and hosted settings.
/-  t=harness-tlon, g=groups-ver, c=channels, d=channels-ver, n=notes
/+  p=harness-tlon-policy, j=harness-workspace-json, paths=harness-tlon-paths,
    membership=harness-tlon-membership
|%
::
++  revision
  |=  [policy=policy:t epoch=@ud]
  (scot %uv (sham [policy epoch]))
::
++  view
  |=  [policy=policy:t epoch=@ud]
  ^-  json
  =/  ships  (~(uni in allowed.policy) ~(key by trusted.policy))
  %-  pairs:enjs:format
  :~  ['revision' %s (revision policy epoch)]
      ['enabled' %b enabled.policy]
      ['owner' ?~(owner.policy ~ [%s (scot %p u.owner.policy)])]
      ['allowedShips' %a (turn ~(tap in ships) |=(who=@p [%s (scot %p who)]))]
      ['response' %s response.policy]
      ['channels' (channels-json:p channels.policy)]
  ==
::
++  apply
  |=  [policy=policy:t epoch=@ud args=json]
  ^-  (each policy:t [status=@ud error=@t])
  ?.  ?=(%o -.args)  [%| 400 'Expected permission settings.']
  =/  fields  (silt ~['revision' 'enabled' 'allowedShips' 'response' 'channels'])
  ?.  %+  levy  ~(tap by p.args)
      |=  [key=@t value=json]
      (~(has in fields) key)
    [%| 400 'Unknown permission setting.']
  ?.  =(`[%s (revision policy epoch)] (get:j args 'revision'))
    [%| 409 'Permissions changed. Reload before saving.']
  =/  parsed
    %-  mole
    |.
    =,  dejs:format
    =/  value=[enabled=? ships=(list @p) response=@t channels=(map nest:c channel-rule:t)]
      %-  %-  ot
          :~  ['enabled' bo]  ['allowedShips' (ar (se %p))]  ['response' so]
              ['channels' json-channels:p]
          ==
      args
    =/  ships  (silt ships.value)
    ?>  =(~(wyt in ships) (lent ships.value))
    ?>  ?=(?(%off %mentions %all) response.value)
    ::  Retain explicit resource grants; adding a ship grants no peer access.
    =/  trusted
      %-  my
      %+  skim  ~(tap by trusted.policy)
      |=  [who=@p tools=*]
      (~(has in ships) who)
    %*  .  policy
      enabled  enabled.value
      allowed  (~(dif in ships) ~(key by trusted))
      trusted  trusted
      response  response.value
      channels  channels.value
    ==
  ?~  parsed  [%| 400 'Use unique ship names and valid channel response rules.']
  [%& u.parsed]
::
++  envelope
  |=  [status=@ud body=json]
  (pairs:enjs:format ~[['status' (numb:enjs:format status)] ['body' body]])
::
++  chat-ships
  |=  policy=policy:t
  =/  ships  (~(uni in allowed.policy) ~(key by trusted.policy))
  ?~(owner.policy ships (~(put in ships) u.owner.policy))
::  +chat-inviters: the invite list as the app shows it, with the owner, whose
::  invites join without being listed
::
++  chat-inviters
  |=  policy=policy:t
  ^-  (set @p)
  =*  listed  invite-allowed.policy
  ?~(owner.policy listed (~(put in listed) u.owner.policy))
::
++  chat-view
  |=  policy=policy:t
  ^-  json
  =/  ships  [%a (turn ~(tap in (chat-ships policy)) |=(who=@p [%s (scot %p who)]))]
  =/  rules
    %+  murn  ~(tap by channels.policy)
    |=  [nest=nest:c rule=channel-rule:t]
    ?:  =(%off response.rule)  ~
    :-  ~
    :-  (address:p [%channel nest ~])
    %-  pairs:enjs:format
    :~  ['mode' %s ?:(everyone.rule 'open' 'allowlist')]
        ['allowedShips' ?:(everyone.rule [%a ~] ships)]
    ==
  %-  pairs:enjs:format
  :~  ['dmAllowlist' ships]
      ['defaultAuthorizedShips' ships]
      ['groupInviteAllowlist' (ships-json:p (chat-inviters policy))]
      ['autoAcceptDmInvites' %b &]
      ['autoDiscoverChannels' %b &]
      ['fromDefaults' %b |]
      ['channelRules' (pairs:enjs:format rules)]
      ['groupChannels' %a (turn rules |=([name=@t value=json] [%s name]))]
  ==
::
++  chat-apply
  |=  [policy=policy:t args=json]
  ^-  (each policy:t [status=@ud error=@t])
  ::  The mobile wire format describes the same native policy. Unsupported
  ::  distinctions fail closed instead of silently granting broader access.
  =/  parsed
    %-  mole
    |.
    ?>  ?=(%o -.args)
    =/  fields
      %-  silt
      :~  'dmAllowlist'
          'defaultAuthorizedShips'
          'groupInviteAllowlist'
          'autoAcceptDmInvites'
          'autoDiscoverChannels'
          'channelRules'
          'groupChannels'
      ==
    ?>  %+  levy  ~(tap by p.args)
        |=  [key=@t value=json]
        (~(has in fields) key)
    =/  original  (chat-ships policy)
    =/  selected  (get:j args 'dmAllowlist')
    =/  ships=(set @p)
      ?~  selected  original
      (silt ((ar:dejs:format (se:dejs:format %p)) u.selected))
    ::  The DM and default lists describe the same ship-wide set. The invite
    ::  list is its own; the owner needs no place on it.
    =/  default  (get:j args 'defaultAuthorizedShips')
    ?>  |(?=(~ default) =(ships (silt ((ar:dejs:format (se:dejs:format %p)) u.default))))
    =/  inviters  (get:j args 'groupInviteAllowlist')
    =/  invite-allowed=(set @p)
      ?~  inviters  invite-allowed.policy
      =/  listed  (silt ((ar:dejs:format (se:dejs:format %p)) u.inviters))
      ?~(owner.policy listed (~(del in listed) u.owner.policy))
    ?>  %+  levy  `(list @t)`~['autoAcceptDmInvites' 'autoDiscoverChannels']
        |=  key=@t
        =/  value  (get:j args key)
        ?~  value  &
        =(u.value [%b &])
    =/  rules  (get:j args 'channelRules')
    =/  channels  channels.policy
    =?  channels  ?=(^ rules)
      (chat-channels channels original ships u.rules)
    =/  trusted
      %-  my
      %+  skim  ~(tap by trusted.policy)
      |=  [who=@p tools=*]
      (~(has in ships) who)
    %*  .  policy
      allowed  ?:(=(ships original) allowed.policy (~(dif in ships) ~(key by trusted)))
      trusted  trusted
      channels  channels
      invite-allowed  invite-allowed
    ==
  ?~  parsed
    :*  %|  400
        'Harness uses one allowed-ships list for DMs and default authorization, and a list of its own for group invitations, with automatic channel discovery. Channel rules allow the allowed ships or everyone; separate DM and default lists and other channel models are unavailable.'
    ==
  [%& u.parsed]
::
++  chat-channels
  |=  [channels=(map nest:c channel-rule:t) original=(set @p) ships=(set @p) rules=json]
  ^-  (map nest:c channel-rule:t)
  ?>  ?=(%o -.rules)
  =/  rows
    %+  turn  ~(tap by p.rules)
    |=  [name=@t value=json]
    =/  mode  (string:j value 'mode')
    ?>  |(=('open' mode) =('allowlist' mode))
    ::  An allowlist rule holds no ships of its own: it answers the ship-wide
    ::  list. The app sends a rule it did not touch with the list it loaded,
    ::  so the list before this save stands for the ship-wide list as well.
    ?>  ?|  =('open' mode)
            =/  listed
              (silt ((ar:dejs:format (se:dejs:format %p)) (need (get:j value 'allowedShips'))))
            |(=(original listed) =(ships listed))
        ==
    %-  pairs:enjs:format
    :~  ['channel' %s name]
        ['response' %s 'mentions']
        ['everyone' %b =('open' mode)]
    ==
  =/  wanted  (json-channels:p [%a rows])
  ::  Omitted channels turn off; retained channels keep their all mode.
  =/  kept=(list [p=nest:c q=channel-rule:t])
    %+  turn  ~(tap by channels)
    |=  [nest=nest:c rule=channel-rule:t]
    =/  replacement  (~(get by wanted) nest)
    ?~  replacement  [nest rule(response %off)]
    [nest u.replacement(response ?:(=(%all response.rule) %all %mentions))]
  (~(uni by wanted) (my kept))
::
++  error
  |=  [status=@ud message=@t]
  (envelope status (pairs:enjs:format ~[['error' %s message]]))
::  +writable: whether a ship may post in a channel whose writers are
::  .writers, given groups' can-write answer for it: nothing for a ship
::  without a seat or a banned one, else whether it is an admin and its
::  roles. This is +can-write in channel-utils.
::
++  writable
  |=  [writers=(set @tas) write=(unit [admin=? roles=(set @tas)])]
  ^-  ?
  ?~  write  |
  ?|  admin.u.write
      =(~ writers)
      !=(~ (~(int in writers) roles.u.write))
  ==
::
++  directory
  |_  bowl=bowl:gall
  ++  groups
    ^-  groups:v9:g
    .^(groups:v9:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun)
  ++  channels
    ^-  json
    =/  rows=(list json)
      %-  zing
      %+  turn  ~(tap by groups)
      |=  [flag=flag:g group=group:v9:g]
      ?~  seat=(~(get by seats.group) our.bowl)  ~
      ?:  =(0 joined.u.seat)  ~
      %+  murn  ~(tap in active-channels.group)
      |=  nest=nest:g
      ?.  ?=(?(%chat %diary %heap) p.nest)  ~
      =/  channel  (~(get by channels.group) nest)
      :-  ~
      %-  pairs:enjs:format
      :~  ['channel' %s (address:p [%channel nest ~])]
          ['title' %s ?~(channel q.q.nest title.meta.u.channel)]
          ['group' %s title.meta.group]
      ==
    [%a rows]
  ::  +can-read: whether .who may read .nest, as the channel's own group
  ::  answers: the group %channels names in the channel's permissions, which
  ::  must list the channel and give .who a joined seat. The group is asked
  ::  only once the channel has loaded its first checkpoint; until then its
  ::  permissions may name a group that does not govern it. Each read is
  ::  asked for only once the check before it says its source has it: a read
  ::  of an agent that is not running blocks rather than crashes, and a read
  ::  of a channel we do not hold crashes.
  ::
  ++  can-read
    |=  [who=@p nest=nest:g]
    ^-  ?
    ?.  ?=(?(%chat %diary %heap) p.nest)  |
    ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  |
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)  |
    ?.  .^(? %gu (channel:~(. paths [our now]:bowl) %v0 nest))  |
    ?.  %+  loaded:membership  nest
        .^(v-channels:v10:d %gx v-channels:~(. paths [our now]:bowl))
      |
    =/  =perm:v9:d
      .^(perm:v9:d %gx (channel-permissions:~(. paths [our now]:bowl) nest))
    ?~  group=(~(get by groups) group.perm)  |
    ?.  (~(has by channels.u.group) nest)  |
    ?~  seat=(~(get by seats.u.group) who)  |
    ?:  =(0 joined.u.seat)  |
    =/  native=$-([@p nest:g] ?)
      .^  $-([@p nest:g] ?)  %gx
        (group-can-read:~(. paths [our now]:bowl) group.perm)
      ==
    (native who nest)
  ::  +can-write: whether our ship may post in .nest. Writers come from our
  ::  copy of the channel, which exists only once we have joined it, and
  ::  groups answers for our seat, bans and roles from our copy of the group.
  ::  A read of a channel we have not joined crashes the event, so it is
  ::  asked for only once %channels says it has the channel. The reads
  ::  assume %groups and %channels run: Steward, which asks, runs from
  ::  their desk, and every release with Steward's automation module serves
  ::  these paths.
  ::
  ++  can-write
    |=  nest=nest:g
    ^-  ?
    ?.  ?=(?(%chat %diary %heap) p.nest)  |
    ?.  .^(? %gu (channel:~(. paths [our now]:bowl) %v0 nest))  |
    ?:  =(our.bowl p.q.nest)  &
    %+  lien  ~(tap by groups)
    |=  [flag=flag:g group=group:v9:g]
    ?.  (~(has by channels.group) nest)  |
    ?~  seat=(~(get by seats.group) our.bowl)  |
    ?:  =(0 joined.u.seat)  |
    =/  perm=(unit perm:v9:d)
      %-  mole  |.
      .^(perm:v9:d %gx (channel-permissions:~(. paths [our now]:bowl) nest))
    ?~  perm  |
    =/  write=(unit (unit [admin=? roles=(set @tas)]))
      %-  mole  |.
      .^  (unit [admin=? roles=(set @tas)])  %gx
        (group-can-write:~(. paths [our now]:bowl) flag nest our.bowl)
      ==
    ?~  write  |
    (writable writers.u.perm u.write)
  ::  +can-write-note: whether our ship may create notes in notebook .flag.
  ::  Requires %notes running, live view access (which rechecks group access
  ::  for group-mode notebooks), and an %owner or %editor role.
  ::
  ++  can-write-note
    |=  =flag:n
    ^-  ?
    ?.  .^(? %gu /(scot %p our.bowl)/notes/(scot %da now.bowl)/$)  |
    ?.  .^(? %gu /(scot %p our.bowl)/notes/(scot %da now.bowl)/joined/(scot %p ship.flag)/[name.flag])
      |
    =/  prefix=path  /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0
    =/  books=(list notebook-summary:n)
      .^((list notebook-summary:n) %gx (weld prefix /notebooks/noun))
    ?.  (lien books |=(item=notebook-summary:n =(flag flag.item)))  |
    =/  suffix=path  /(scot %p ship.flag)/[name.flag]
    =/  members=(list member-record:n)
      .^((list member-record:n) %gx (weld prefix (weld /members (weld suffix /noun))))
    %+  lien  members
    |=  item=member-record:n
    &(=(our.bowl ship.item) ?=(?(%owner %editor) role.item))
  --
--
