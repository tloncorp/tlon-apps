::  Pure social boundary: authentic source nouns -> allowed, addressed input.
::  Nicknames are presentation, never identity or authority. Sessions separate
::  destination and grant epoch; a channel's speakers share its session, and
::  each speaker's authority is decided per turn.
/-  t=harness-tlon, h=harness, a=activity-ver,
    cr=harness-cron, hh=harness-hand, c=channels
/+  ht=harness-tools, hj=harness-json, hd=harness-hand,
    story=harness-tlon-story, input=harness-tlon-input,
    hp=harness-tlon-history-page, authors=harness-tlon-author
|%
::  $reaction: who reacted to which message of ours, with what, and the
::  conversation its turn goes to
::
::    .top is the time key of the reacted message's top-level message.
::
+$  reaction
  $:  actor=@p
      to=destination:t
      key=message-key:a
      top=@da
      =author:c
      =react:c
  ==
::
++  cron-clearable
  |=  [job=job:cr hands=state:hh admitting=?]
  ^-  ?
  ?:  admitting  |
  ?.  |(=(%cancelled state.job) &(=(%complete state.job) =(`0 remaining.job)))  |
  ?:  %+  lien  ~(val by observations.hands)
      |=  observation=observation:hh
      ?&  =(run-sid.job binding.observation)
          ?=(?(%queued %running) phase.observation)
      ==
    |
  ?:  %+  lien  ~(val by outbox.hands)
      |=  publication=publication:hh
      ?&  =(run-sid.job sid.publication)
          ?=(?(%pending %claimed %uncertain) status.publication)
      ==
    |
  ::  A schedule cancelled before its first admission has no execution receipt.
  ::  Remaining runs are an unused budget, not work that must be performed.
  ?~  last.job  =(%cancelled state.job)
  =/  last  (~(get by observations.hands) u.last.job)
  ?~  last  |
  =(run-sid.job binding.u.last)
::
++  grants
  |=  [policy=policy:t actor=@p owner-tools=(list tool-grant:h)]
  ^-  (unit (list tool-grant:h))
  (grants-owned policy actor owner-tools =(`actor owner.policy))
::
++  grants-owned
  |=  [policy=policy:t actor=@p owner-tools=(list tool-grant:h) owner=?]
  ^-  (unit (list tool-grant:h))
  ?.  enabled.policy  ~
  ?:  owner  `owner-tools
  =/  explicit  (~(get by trusted.policy) actor)
  ?^  explicit  explicit
  ?:  (~(has in allowed.policy) actor)  `~[%web]
  ~
::
++  channel-rule
  |=  [policy=policy:t nest=nest:c]
  ^-  channel-rule:t
  (fall (~(get by channels.policy) nest) [response.policy |])
::
++  place
  |=  to=destination:t
  ^-  place:t
  ?:(?=(%channel -.to) `nest.to ~)
::  +place-to: a ship's destination in a place
::
++  place-to
  |=  [who=@p =place:t]
  ^-  destination:t
  ?~(place [%dm who ~] [%channel u.place ~])
::  +event-place: the place of a message or DM invitation, if it has one
::
++  event-place
  |=  event=incoming-event:v8:a
  ^-  (unit place:t)
  ?+  -.event  ~
    %dm-post  `~
    %dm-reply  `~
    %dm-invite  `~
    %post  ``channel.event
    %reply  ``channel.event
  ==
::
++  placed
  |=  [policy=policy:t actor=@p =place:t]
  ^-  ?
  ?~  place  (~(has in dm-grants.policy) actor)
  (~(has in (fall (~(get by channel-grants.policy) u.place) ~)) actor)
::  +place-grants: ship-wide grants, or an allowed ship's for a granted place
::
::    A per-place grant never carries named tools.
::
++  place-grants
  |=  $:  policy=policy:t  actor=@p  =place:t
          owner-tools=(list tool-grant:h)  owner=?
      ==
  ^-  (unit (list tool-grant:h))
  =/  grant  (grants-owned policy actor owner-tools owner)
  ?^  grant  grant
  ?.  enabled.policy  ~
  ?:((placed policy actor place) `~[%web] ~)
::
::  +destination-grants: what .actor is granted at .to, given the bot .our
::  and who owns the ship
::
::    An %off channel answers an owner alone, and only as +owner-answered
::    says; trust and per-place grants pass nobody else there.
::
++  destination-grants
  |=  $:  our=@p  policy=policy:t  actor=@p  to=destination:t
          owner-tools=(list tool-grant:h)  owner-test=$-(@p ?)
      ==
  ^-  (unit (list tool-grant:h))
  ?.  enabled.policy  ~
  =/  owner  (owner-test actor)
  =/  grant  (place-grants policy actor (place to) owner-tools owner)
  ?:  ?=(%dm -.to)  grant
  ?:  ?=(%notes -.to)  ?:(owner grant ~)
  =/  rule  (channel-rule policy nest.to)
  ?:  =(%off response.rule)
    ?:(&(owner (owner-answered our policy nest.to owner-test)) grant ~)
  ?^  grant  grant
  ?:(everyone.rule `~[%web] ~)
::
++  peer-grants
  |=  policy=policy:t
  ^-  (map @p peer-grant:h)
  ::  Disabling Tlon replies does not remove trust. No token cap or shared
  ::  skills are inherited; resource grants remain sender-specific.
  =/  peers=(map @p peer-grant:h)
    %-  malt
    %+  turn  ~(tap by trusted.policy)
    |=  [ship=@p tools=(list tool-grant:h)]
    [ship tools ~ 0 ~]
  ?~  owner.policy  peers
  ::  The peer binding replaces this membership placeholder with the owner's
  ::  default resources; administrative authority is checked from live origin.
  (~(put by peers) u.owner.policy [~ ~ 0 ~])
::
++  address
  |=  to=destination:t
  ^-  @t
  ?-  -.to
      %dm
    %+  rap  3
    :~  'dm/'
        (scot %p who.to)
        ?~  parent.to  ''
        (rap 3 '/' (scot %p p.u.parent.to) '/' (scot %da q.u.parent.to) ~)
    ==
      %channel
    %+  rap  3
    :~  kind.nest.to
        '/'
        (scot %p ship.nest.to)
        '/'
        name.nest.to
        ?~(parent.to '' (cat 3 '/' (scot %da u.parent.to)))
    ==
      %notes
    (rap 3 'notes/' (scot %p ship.flag.to) '/' name.flag.to ~)
  ==
::
++  session-id
  |=  [epoch=@ud to=destination:t]
  ^-  @t
  ::  Human-readable identity with a 128-bit scope suffix. Stable for this
  ::  destination and epoch, so later messages continue the same session. A
  ::  DM's hash keeps its partner, as before, so its id is unchanged; a
  ::  channel's omits any speaker, so it never equals an earlier per-speaker
  ::  channel id.
  ?-  -.to
      %dm
    =/  surface=@t  ?~(parent.to 'dm' 'dm-thread')
    =/  scope  (scot %uv (end 7^1 (sham [epoch who.to to])))
    (rap 3 (rsh 3^1 (scot %p who.to)) '-' surface '-' scope ~)
  ::
      %channel
    =/  surface=@t  (cat 3 (end 3^24 name.nest.to) ?~(parent.to '' '-thread'))
    =/  scope  (scot %uv (end 7^1 (sham [epoch to])))
    (rap 3 (rsh 3^1 (scot %p ship.nest.to)) '-' surface '-' scope ~)
  ::
      %notes
    =/  surface=@t  (cat 3 (end 3^24 name.flag.to) '-notes')
    =/  scope  (scot %uv (end 7^1 (sham [epoch to])))
    (rap 3 (rsh 3^1 (scot %p ship.flag.to)) '-' surface '-' scope ~)
  ==
::
++  normalize
  |=  [our=@p now=@da policy=policy:t event=incoming-event:v8:a]
  ^-  (unit input:t)
  (normalize-owned our now policy event |=(actor=@p =(`actor owner.policy)))
::
++  normalize-owned
  |=  [our=@p now=@da policy=policy:t event=incoming-event:v8:a owner-test=$-(@p ?)]
  ^-  (unit input:t)
  (bind (normalize-heard our now policy event owner-test |=(* |) |=(* `@t`'')) head)
::  +hosted: whether the bot or an owner hosts .nest
::
++  hosted
  |=  [our=@p =nest:c owner-test=$-(@p ?)]
  ^-  ?
  |(=(our ship.nest) (owner-test ship.nest))
::  +owner-channel: whether an owner is heard without a mention in .nest
::
::    The switch decides it, then the owner's choice for the channel, then
::    the host: another ship's channel needs the owner's choice, since its
::    host reports who wrote each post and could pass one off as the
::    owner's. The channel's rule does not decide it: it decides whether the
::    bot answers there at all and whom else it answers.
::
++  owner-channel
  |=  [our=@p policy=policy:t nest=nest:c owner-test=$-(@p ?)]
  ^-  ?
  ?&  owner-listen.policy
      (fall (~(get by heard.policy) nest) (hosted our nest owner-test))
  ==
::  +owner-answered: whether an %off channel answers an owner in .nest
::
::    It does where the bot or an owner hosts the channel, and in another
::    ship's channel only while the owner is heard there without a mention.
::
++  owner-answered
  |=  [our=@p policy=policy:t nest=nest:c owner-test=$-(@p ?)]
  ^-  ?
  |((hosted our nest owner-test) (owner-channel our policy nest owner-test))
::  The admitted input, and whether only the owner rule admitted it.
::  .alone-test says whether a speaker and our ship are a group's only
::  members; it is asked only about a speaker the channel admits.
::  .attached is the message's attachment lines; it reads the message, so
::  it is asked only about a message that is heard.
::
++  normalize-heard
  |=  $:  our=@p
          now=@da
          policy=policy:t
          event=incoming-event:v8:a
          owner-test=$-(@p ?)
          alone-test=$-([[@p @tas] @p] ?)
          attached=$-(incoming-event:v8:a @t)
      ==
  ^-  (unit [input=input:t owner-only=?])
  =/  item
    ^-  %-  unit
        $:  actor=@p  key=message-key:a  to=destination:t  text=@t
            addressed=?  plain=?  group=(unit [@p @tas])
        ==
    ?+  -.event  ~
        %dm-post
      ?.  ?=(%ship -.whom.event)  ~
      `[p.id.key.event key.event [%dm p.whom.event ~] (story-to-text:story content.event) & & ~]
        %dm-reply
      ?.  ?=(%ship -.whom.event)  ~
      :-  ~
      :*  p.id.key.event  key.event  [%dm p.whom.event `id.parent.event]
          (story-to-text:story content.event)  &  &  ~
      ==
        %post
      :-  ~
      :*  p.id.key.event  key.event  [%channel channel.event ~]  (text:input our content.event)
          mention.event  (plain:input our content.event)  `group.event
      ==
        %reply
      :-  ~
      :*  p.id.key.event  key.event  [%channel channel.event `time.parent.event]
          (text:input our content.event)  |(mention.event =(our p.id.parent.event))
          (plain:input our content.event)  `group.event
      ==
    ==
  ?~  item  ~
  ?:  =(actor.u.item our)  ~
  ?~  (destination-grants our policy actor.u.item to.u.item ~ owner-test)  ~
  ::  A DM is always addressed, so no response mode applies to it.
  =/  response=response:t
    ?.(?=(%channel -.to.u.item) %all response:(channel-rule policy nest.to.u.item))
  ::  The host's stamp bounds replay: posts from before an upgrade, from
  ::  downtime, from before a rule was removed or from before a group emptied
  ::  are not answered late, and a far-future stamp does not pass.
  =/  recent=?
    &((lte time.key.u.item (add now ~m10)) (lte now (add time.key.u.item ~m10)))
  ::  Where the speaker and our ship are a group's only members nobody else
  ::  can be meant, so a recent message in a chat channel there is addressed.
  ::  A notebook or gallery is left out: its answer would be a new note or
  ::  item. Only a channel turned %off stops this: a %mentions rule of the
  ::  channel's own does not, since nobody else is there to mention.
  =?  addressed.u.item
      ?&  !addressed.u.item
          !=(%off response)
          ?=([%channel [%chat *] *] to.u.item)
          ?=(^ group.u.item)
          recent
          (alone-test u.group.u.item actor.u.item)
      ==
    &
  =/  unaddressed=?  &(!=(%all response) !addressed.u.item)
  =/  owner-heard=?
    ?&  ?=(%channel -.to.u.item)
        (owner-test actor.u.item)
        (owner-channel our policy nest.to.u.item owner-test)
        recent
    ==
  ?:  &(unaddressed !owner-heard)  ~
  ::  A DM's partner must be its source author, not an asserted third party.
  ?:  &(?=(%dm -.to.u.item) !=(who.to.u.item actor.u.item))  ~
  ::  Attachments follow the text. A channel message with any is stored
  ::  attributed, as formatted text is, so it is never a command.
  =/  lines=@t  (attached event)
  =?  u.item  !=('' lines)
    %=  u.item
      plain  |
      text  ?:(=('' text.u.item) lines (rap 3 text.u.item '\0a' lines ~))
    ==
  ::  A channel message is observed with its speaker's prefix, which must
  ::  still fit the hand's limit.
  =/  limit
    ?:(?=(%dm -.to.u.item) 65.536 (sub 65.536 attribution-limit:input))
  ?:  |(=('' text.u.item) (gth (met 3 text.u.item) limit))  ~
  ::  Formatted channel text is never a command: it is stored attributed, so
  ::  the head reads it as the speaker's words.
  =/  text
    ?:  plain.u.item  text.u.item
    (attribute:input actor.u.item ~ to.u.item text.u.item)
  ::  The adapter may leave a channel message heard without a mention
  ::  unanswered; its event id is how the adapter and the head tell, and
  ::  how Context Lens tells one the owner rule alone let in.
  =/  id=@t  (event-id to.u.item key.u.item)
  =?  id  &(?=(%channel -.to.u.item) !addressed.u.item)
    (cat 3 ?:(unaddressed owner-prefix:hd unaddressed-prefix:hd) id)
  `[[actor.u.item id to.u.item text] unaddressed]
::  +heard-reaction: a reaction to a message of ours, if the reactor has
::  access where the message is
::
::    Only a chat channel's post or reply and a 1:1 DM's message or reply
::    count. Ours is tested on the reacted message's own key: a reply of
::    ours can sit under another ship's post. Its turn goes to the reacted
::    message's own conversation.
::
++  heard-reaction
  |=  $:  our=@p
          policy=policy:t
          event=incoming-event:v10:a
          owner-test=$-(@p ?)
      ==
  ^-  (unit reaction)
  =/  item=(unit reaction)
    ?+  -.event  ~
        %react
      ?.  ?=(%chat kind.channel.event)  ~
      =/  top  (fall parent.event key.event)
      :-  ~
      :*  (author-ship:authors author.event)
          [%channel channel.event ?~(parent.event ~ `time.u.parent.event)]
          key.event  time.top  author.event  react.event
      ==
        %dm-react
      ?.  ?=(%ship -.whom.event)  ~
      =/  top  (fall parent.event key.event)
      :-  ~
      :*  (author-ship:authors author.event)
          [%dm p.whom.event ?~(parent.event ~ `id.u.parent.event)]
          key.event  time.top  author.event  react.event
      ==
    ==
  ?~  item  ~
  ?.  =(our p.id.key.u.item)  ~
  ?:  =(our actor.u.item)  ~
  ::  A DM's partner must be the reactor, not an asserted third party.
  ?:  &(?=(%dm -.to.u.item) !=(who.to.u.item actor.u.item))  ~
  ?~  (destination-grants our policy actor.u.item to.u.item ~ owner-test)  ~
  ::  A reaction is no mention, so in an %off channel it is heard only from
  ::  an owner heard there without one.
  ?:  ?&  ?=(%channel -.to.u.item)
          =(%off response:(channel-rule policy nest.to.u.item))
          !(owner-channel our policy nest.to.u.item owner-test)
      ==
    ~
  item
::  +reaction-id: the hand's name for one reaction, added at .at
::
::    It starts with the unaddressed prefix, which the head and the hand
::    recognize only at the start: the bot may leave a reaction unanswered.
::
++  reaction-id
  |=  [=reaction at=@da]
  ^-  @t
  %^  cat  3  reaction-prefix:hd
  (scot %uv (sham [to.reaction key.reaction author.reaction react.reaction at]))
::  +reaction-text: a reaction as the model reads it, the emoji and the
::  reacted message each on one line as a client shows it
::
::    Both come from another ship. Their quote marks and backslashes are
::    escaped, so neither can close the quote or pass for a speaker's line,
::    and both are clipped far inside the hand's limit.
::
++  reaction-text
  |=  [=react:c text=@t]
  ^-  @t
  =/  quoted
    |=  [raw=@t cap=@ud]
    ^-  @t
    =/  line  (clip-text:hp (crip (tufa (shown:input raw))) cap)
    %-  crip
    %-  zing
    %+  turn  (trip line)
    |=(char=@t ?:(|(=('"' char) =('\\' char)) ~['\\' char] ~[char]))
  %+  rap  3
  :~  'reacted '
      (quoted ?@(react react p.react) 64)
      ' to your message: "'
      (quoted text 2.000)
      '"'
  ==
::  +event-id: the hand's name for one native message at one destination
::
++  event-id
  |=  [to=destination:t key=message-key:a]
  ^-  @t
  (scot %uv (sham [to key]))
::
++  policy-json
  |=  policy=policy:t
  ^-  json
  %-  pairs:enjs:format
  :~  ['enabled' %b enabled.policy]
      ['owner' ?~(owner.policy ~ [%s (scot %p u.owner.policy)])]
      ['response' %s response.policy]
      ['allowed' (ships-json allowed.policy)]
      ['channels' (channels-json channels.policy)]
      ['dmGrants' (ships-json dm-grants.policy)]
      ['inviteAllowed' (ships-json invite-allowed.policy)]
      ['ownerListen' %b owner-listen.policy]
      :-  'ownerListenChannels'
      :-  %o
      %-  malt
      %+  turn  ~(tap by heard.policy)
      |=([=nest:c on=?] [(address [%channel nest ~]) %b on])
      :-  'channelGrants'
      :-  %a
      %+  turn  ~(tap by channel-grants.policy)
      |=  [nest=nest:c ships=(set @p)]
      %-  pairs:enjs:format
      :~  ['channel' %s (address [%channel nest ~])]
          ['ships' (ships-json ships)]
      ==
      :-  'trusted'
      :-  %a
      %+  turn  ~(tap by trusted.policy)
      |=  [who=@p tools=(list tool-grant:h)]
      %-  pairs:enjs:format
      :~  ['ship' %s (scot %p who)]
          ['tools' %a (turn tools grant-json:hj)]
      ==
  ==
::
++  ships-json
  |=  ships=(set @p)
  ^-  json
  [%a (turn ~(tap in ships) |=(who=@p [%s (scot %p who)]))]
::
++  channels-json
  |=  channels=(map nest:c channel-rule:t)
  ^-  json
  :-  %a
  %+  turn  ~(tap by channels)
  |=  [nest=nest:c rule=channel-rule:t]
  %-  pairs:enjs:format
  :~  ['channel' %s (address [%channel nest ~])]
      ['response' %s response.rule]
      ['everyone' %b everyone.rule]
  ==
::
++  json-channels
  |=  encoded=json
  ^-  (map nest:c channel-rule:t)
  =,  dejs:format
  =/  rows=(list [channel=@t mode=@t everyone=?])
    ((ar (ot ~[channel+so response+so everyone+bo])) encoded)
  ?>  (lte (lent rows) 256)
  =/  channels=(map nest:c channel-rule:t)
    %-  my
    %+  turn  rows
    |=  [channel=@t mode=@t everyone=?]
    ^-  [p=nest:c q=channel-rule:t]
    ?>  ?=(?(%off %mentions %all) mode)
    [(json-nest channel) [mode everyone]]
  ?>  =(~(wyt by channels) (lent rows))
  channels
::
++  json-nest
  |=  channel=@t
  ^-  nest:c
  =/  path  (need (rush (cat 3 '/' channel) stap))
  ?>  ?=([@ @ @ ~] path)
  ?>  ?=(?(%chat %diary %heap) i.path)
  [i.path (slav %p i.t.path) i.t.t.path]
::
++  json-ships
  |=  encoded=json
  ^-  (set @p)
  =/  ships  ((ar:dejs:format (se:dejs:format %p)) encoded)
  ?>  =(~(wyt in (silt ships)) (lent ships))
  (silt ships)
::  +json-channel-grants: per-channel ship sets; a channel with none is omitted
::
++  json-channel-grants
  |=  encoded=json
  ^-  (map nest:c (set @p))
  =,  dejs:format
  =/  rows=(list [channel=@t ships=(set @p)])
    ((ar (ot ~[channel+so ships+json-ships])) encoded)
  =/  grants=(map nest:c (set @p))
    (malt (turn rows |=([channel=@t ships=(set @p)] [(json-nest channel) ships])))
  ?>  =(~(wyt by grants) (lent rows))
  %-  ~(gas by *(map nest:c (set @p)))
  %+  murn  ~(tap by grants)
  |=  [nest=nest:c ships=(set @p)]
  ?:(=(~ ships) ~ `[nest ships])
::  +json-heard: owner-listen per channel address, each channel once
::
++  json-heard
  |=  encoded=json
  ^-  (map nest:c ?)
  =/  rows  ~(tap by ((om:dejs:format bo:dejs:format) encoded))
  =/  heard  (malt (turn rows |=([channel=@t on=?] [(json-nest channel) on])))
  ?>  =(~(wyt by heard) (lent rows))
  heard
::
::  +json-policy: a saved policy; omitted per-place grants, owner-listen
::  settings and invite list keep their prior value
::
::    An owner needs no place on the invite list, so it is never stored there.
::
++  json-policy
  |=  [prior=policy:t encoded=json]
  ^-  policy:t
  =,  dejs:format
  =/  fields
    :~  ['enabled' bo]
        ['owner' (mu (se %p))]
        ['response' so]
        ['allowed' (ar (se %p))]
        ['channels' json-channels]
        ['trusted' (ar (ot ~[ship+(se %p) tools+(ar json-grant:hj)]))]
    ==
  =/  parsed
    ^-  $:  enabled=?
            owner=(unit @p)
            response=@t
            allowed=(list @p)
            channels=(map nest:c channel-rule:t)
            trusted=(list [p=@p q=(list tool-grant:h)])
        ==
    ((ot fields) encoded)
  ?>  ?=(?(%off %mentions %all) response.parsed)
  ?>  =(~(wyt in (silt allowed.parsed)) (lent allowed.parsed))
  ?>  ?=(%o -.encoded)
  =/  dm-grants  (~(get by p.encoded) 'dmGrants')
  =/  channel-grants  (~(get by p.encoded) 'channelGrants')
  =/  owner-listen  (~(get by p.encoded) 'ownerListen')
  =/  heard  (~(get by p.encoded) 'ownerListenChannels')
  =/  inviters  (~(get by p.encoded) 'inviteAllowed')
  =/  =policy:t
    :*  enabled.parsed
        owner.parsed
        (my trusted.parsed)
        response.parsed
        (silt allowed.parsed)
        channels.parsed
        ?~(dm-grants dm-grants.prior (json-ships u.dm-grants))
        ?~(channel-grants channel-grants.prior (json-channel-grants u.channel-grants))
        ?~(owner-listen owner-listen.prior (bo:dejs:format u.owner-listen))
        ?~(heard heard.prior (json-heard u.heard))
        ?~(inviters invite-allowed.prior (json-ships u.inviters))
    ==
  =?  invite-allowed.policy  ?=(^ owner.policy)
    (~(del in invite-allowed.policy) u.owner.policy)
  ?>  (lte ~(wyt by trusted.policy) 64)
  ?>  =(~(wyt by trusted.policy) (lent trusted.parsed))
  ?>  %+  levy  ~(val by trusted.policy)
      |=  tools=(list tool-grant:h)
      %+  levy  tools
      |=  grant=tool-grant:h
      ?:  ?=(^ grant)  &
      (lien all-tools:ht |=(known=term =(grant known)))
  policy
::
++  next-message-stamp
  |=  [now=@da previous=@da]
  ^-  @da
  ::  Native Gall cascades can share one +now. Distinct publications must
  ::  still have distinct Messenger identities; this schedules no wake.
  (max now +(previous))
--
