::  Administrative provenance is identity, not a configurable tool grant.
::  Tickets are local correlation only; the head rechecks live authority.
/-  h=harness
|%
+$  ticket  [sid=session-id:h generation=@ud call-id=@t]
++  connection
  |=  request=ticket
  ^-  @t
  (cat 3 'admin--' (scot %uv (jam request)))
::  Connection names starting with admin-- are reserved for +connection;
::  one that does not decode is refused, never taken for a client.
++  reserved
  |=  name=@t
  ^-  ?
  =('admin--' (end [3 7] name))
++  decode
  |=  name=@t
  ^-  (unit ticket)
  ?.  &((reserved name) (lte (met 3 name) 4.096))  ~
  =/  raw  (slaw %uv (rsh [3 7] name))
  ?~  raw  ~
  =/  parsed  (mule |.(;;(ticket (cue u.raw))))
  ?:(?=(%& -.parsed) `p.parsed ~)
::  Input markers end the search; only received inputs carry provenance.
++  current-input
  |=  log=(list event:h)
  ^-  (unit admitted-input:h)
  ?~  log  ~
  ?:  ?=(%input-admitted -.i.log)  ~
  ?.  ?=(%input-received -.i.log)  $(log t.log)
  `input.i.log
++  origin
  |=  [log=(list event:h) our=@p owner=(unit @p)]
  ^-  (unit term)
  =/  input  (current-input log)
  ?~  input  ~
  =/  source  source.u.input
  ?+  -.source  ~
    %acp  ?:(&(!(reserved client.source) =(`our actor.u.input)) `%local ~)
      %poke
    ?.  &(=(ship.source our) =(`our actor.u.input))  ~
    `%local
      %peer
    ?.  &(!=(ship.source our) =(`ship.source owner) =(`ship.source actor.u.input))  ~
    `%peer
      %hand
    =/  actor  (slaw %p actor.source)
    ?.  &(?=(^ actor) =('tlon' hand.source) =(`u.actor owner))  ~
    ::  Public channels and schedules never inherit administrative access.
    ?.  =(`u.actor (dm-partner address.source))  ~
    `%tlon
  ==
++  dm-partner
  |=  address=@t
  ^-  (unit @p)
  ?.  =('dm/' (end [3 3] address))  ~
  =/  rest=tape  (trip (rsh [3 3] address))
  =/  slash  (find "/" rest)
  (slaw %p (crip ?~(slash rest (scag u.slash rest))))
++  peer-source
  |=  log=(list event:h)
  ^-  (unit @p)
  =/  input  (current-input log)
  ?~  input  ~
  =/  source  source.u.input
  ?:(?=(%peer -.source) `ship.source ~)
++  source-actor
  |=  log=(list event:h)
  ^-  (unit @p)
  =/  input  (current-input log)
  ?~  input  ~
  =/  source  source.u.input
  ?+  -.source  ~
    %peer  `ship.source
    %hand  (slaw %p actor.source)
  ==
++  help
  ^-  @t
  %+  rap  3
  :~  'Full Harness administration. Read current settings before changing them; '
      'only perform changes requested by the owner. Never reveal credentials '
      'or private transcripts in public conversations. Parameters are JSON objects '
      'encoded as a string. Empty reads use {}.\0a\0a'
      'Read methods: harness/defaults, harness/timezone, harness/proactive, harness/tools, harness/status (provider), '
      'harness/peers, harness/peers/remote, harness/mcp/servers, harness/search, '
      'harness/summary-models, harness/tlon, '
      'harness/tlon/profile, harness/tlon/contacts, harness/cron, '
      'harness/tlon/work (optional before: pass the returned next token as before until next is null), '
      'session/list, harness/session/config (sessionId), '
      'harness/session/snapshot (sessionId), harness/session/history (sessionId, before).\0a\0a'
      'Where settings return headers, each entry has its name and set true, not its value. '
      'An entry sent without a value keeps the matching saved value in that setting at the same URL; '
      'give a value or remove the entry when there is no match. '
      'Provider credentials are managed in the owner\'s Settings or client, not here.\0a\0a'
      'Configuration methods: harness/defaults/configure {config}; '
      'harness/timezone/set {timezone}; '
      'harness/proactive/configure {preferences} replaces what the owner wants from unprompted messages (what to bring, what never to raise, when), read by the hourly review only; read harness/proactive first and write it only when the owner asks, in their words; '
      'harness/session/configure {sessionId,config}; '
      'harness/session/use-default-model {sessionId}; '
      'harness/models/reset {dryRun} puts every conversation that may follow the default model back on it; dryRun true only counts; '
      'harness/mcp/configure {servers}; '
      'harness/search/configure {config}; harness/summary-models/configure {models}; '
      'harness/peers/configure {revision,grants,limits,config}; '
      'harness/peers/reset {ship,revision}; harness/peers/check {ship}; '
      'harness/tlon/configure {enabled,owner,response,allowed,channels,trusted} replaces the whole policy, except that dmGrants, channelGrants, inviteAllowed, ownerListen or ownerListenChannels left out keep their saved value; '
      'ownerListen (boolean) is whether the owner is heard without a mention in channels, and ownerListenChannels (object from channel address to boolean) is the owner\'s choice per channel; a channel without one hears the owner when the bot or the owner hosts it; neither changes the channel\'s own response rule; '
      'inviteAllowed (list of ships) is who besides the owner may make the bot join a group by inviting it; being allowed or trusted is not enough; '
      'harness/tlon/channel/configure {channel,rule,expectedRevision} sets the rule of one channel (chat/~host/name) '
      '(rule {response,everyone}) or removes it (rule null; rule is required) and keeps everything else, so prefer it '
      'for a single channel; expectedRevision is the revision harness/tlon returns; '
      'harness/tlon/owner/set {owner,expectedOwner,siblingMoonOwners,expectedSiblingMoonOwners}; '
      'harness/tlon/profile/set (read the profile first); '
      'harness/cron/add {id,binding,actor,kind,args}; '
      'harness/cron/edit {id,revision,args} replaces future timing/content, and args.enabled true or false also turns it on or leaves it paused ({"enabled":true} alone turns a paused or cancelled schedule back on as it is); harness/cron/retry {id,input} resumes the failed lastInput with current credentials; harness/cron/pause {id} pauses an active schedule; harness/cron/cancel {id}; harness/cron/delete {id}; harness/cron/clear {id}. Read schedules first; only retry on an explicit human request, never uncertain delivery.\0a\0a'
      'harness/skills lists saved shared skills. It can be empty even when your '
      'context lists built-in skills. Use read_skill for skills listed this turn. '
      'harness/skill {name} reads a saved skill and its revision. '
      'For harness/skill/save {name,desc,body,revision}, use "" to create or the '
      'current revision to update. A saved skill overrides a built-in of the same name. '
      'harness/skill/delete {name,revision} requires the current revision.\0a\0a'
      'Sessions: session/new {name,cwd:"/",mcpServers:[]}; session/delete {sessionId}; '
      'session/cancel {sessionId}; harness/session/rename {sessionId,name}; '
      'harness/session/fork {sessionId,name,eventCount}. '
      'Use help again whenever needed. Changing owner may end your own administrative access. '
      'This manages Harness, not the host operating system.'
  ==
--
