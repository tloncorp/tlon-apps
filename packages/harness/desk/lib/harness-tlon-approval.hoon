::  Requests from ships without access, and the card that tells the owner.
::  The card is the OpenClaw plugin's approval card, with the app's hints
::  for what it shows once answered; its buttons send ordinary owner
::  commands and approve nothing themselves.
/-  t=harness-tlon, g=groups, c=channels, d=story
/+  p=harness-tlon-policy, work-card=harness-tlon-work-card,
    command=harness-command, cj=channel-json, spec=harness-tlon-tool,
    story=harness-tlon-story, input=harness-tlon-input
|%
::  $named: what a card calls a request's place: nothing for a DM, a
::  channel's title and its group's, or the title of the group a ship
::  invited the bot to
::
+$  named
  $%  [%dm ~]
      [%channel channel=@t group=(unit @t)]
      [%group =flag:g title=(unit @t)]
  ==
::  $order: an owner command: an answer to a request, typed or sent by a
::  card's button, a listing of the open requests or of the blocked ships,
::  an unblock, taking back a ship's grant in one place, or reading or
::  setting owner-listen
::
::    A button also sends its request's +button-token, so that a stale
::    card's id, reused by a later request, acts on nothing. An unban holds
::    its ship, and a revoke its ship and the place it names, if it names
::    one; either holds ~ when they cannot be read from the text. An
::    owner-listen holds the switch (%all) or a channel, and the value to
::    set, if any; ~ when the text is not its grammar.
::
+$  answer  [id=(unit @t) token=(unit @uv)]
+$  order
  $%  [%allow answer]
      [%reject answer]
      [%ban answer]
      [%pending ~]
      [%banned ~]
      [%unban who=(unit @p)]
      [%revoke target=(unit [who=@p where=(unit place:t)])]
      [%owner-listen act=(unit listen)]
  ==
+$  listen  [what=$@(%all nest:c) set=(unit ?)]
::  +find: the id of the request open for a ship in a place
::
++  find
  |=  [=approvals:t who=@p =place:t]
  ^-  (unit @t)
  (~(get by by-topic.approvals) [who %place place])
::  +find-group: the id of the request open for .flag, whoever invited the
::  bot to it
::
++  find-group
  |=  [=approvals:t =flag:g]
  ^-  (unit @t)
  =/  found
    %+  skim  ~(tap by by-id.approvals)
    |=([* =approval:t] =([%group flag] topic.approval))
  ?~(found ~ `-.i.found)
::
++  open
  |=  [=approvals:t id=@t =approval:t]
  ^-  approvals:t
  %=  approvals
    by-id  (~(put by by-id.approvals) id approval)
    by-topic  (~(put by by-topic.approvals) [who topic]:approval id)
  ==
::
++  close
  |=  [=approvals:t id=@t]
  ^-  approvals:t
  =/  found  (~(get by by-id.approvals) id)
  ?~  found  approvals
  :+  (~(del by by-id.approvals) id)
    (~(del by by-topic.approvals) [who topic]:u.found)
  (~(del in busy.approvals) id)
::  +settle: no longer wait on %groups for request .id, if it is still
::  .approval
::
++  settle
  |=  [=approvals:t id=@t =approval:t]
  ^-  approvals:t
  ?.  =(`approval (~(get by by-id.approvals) id))  approvals
  approvals(busy (~(del in busy.approvals) id))
::  +address: a request's place as the activity feed and a listing name it,
::  or the flag of the group it is for
::
++  address
  |=  =approval:t
  ^-  @t
  ?-  -.topic.approval
    %place  (address:p (place-to:p who.approval place.topic.approval))
    %group  (flag-id:spec flag.topic.approval)
  ==
::  +address-inlines: +address as a reply shows it, cut by +squeezed
::
++  address-inlines
  |=  =approval:t
  ^-  (list inline:d)
  ?-  -.topic.approval
    %place  (place-inlines who.approval place.topic.approval)
    %group  (id-text '' [p q]:flag.topic.approval)
  ==
::  +group-label: a group as OpenClaw names it, by its title and its flag
::
++  group-label
  |=  [=flag:g title=(unit @t)]
  ^-  (list inline:d)
  ::  The host names the group and sets its title, as a channel's.
  =/  id  (id-text '' p.flag q.flag)
  ?~  title  id
  ?:  =((squeezed (flag-id:spec flag)) u.title)  id
  [u.title ' (' (snoc id ')')]
::  +button-token: what a card's buttons send after the id
::
::    Ids are unique only among open requests, but no two requests have the
::    same ship and opening time: the denial limit lets a ship open at most
::    one request per five minutes. A DM or channel request hashes the noun
::    state %7 stored for it, [who place at], so the buttons of a card sent
::    before the upgrade to %8 still name their request; a group request
::    hashes its own.
::
++  button-token
  |=  [id=@t =approval:t]
  ^-  @uv
  ?-  -.topic.approval
    %place  (sham id [who.approval place.topic.approval at.approval])
    %group  (sham id approval)
  ==
::  +keep: only the requests .keep accepts
::
++  keep
  |=  [=approvals:t keep=$-(approval:t ?)]
  ^-  approvals:t
  %+  roll  ~(tap by by-id.approvals)
  |=  [[id=@t =approval:t] kept=_approvals]
  ?:  (keep approval)  kept
  (close kept id)
::  +read-order: the owner command .text is, if it is one
::
::    A listing takes nothing after its name; text with more is not one.
::
++  read-order
  |=  text=@t
  ^-  (unit order)
  =/  parsed  (parse:command text)
  ?~  parsed  ~
  =*  arg  arg.u.parsed
  ?+  name.u.parsed  ~
    %allow  `[%allow (read-answer arg)]
    %reject  `[%reject (read-answer arg)]
    %ban  `[%ban (read-answer arg)]
    %pending  ?.(=('' arg) ~ `[%pending ~])
    %banned  ?.(=('' arg) ~ `[%banned ~])
    %unban  `[%unban (read-ship arg)]
    %revoke  `[%revoke (read-revoke arg)]
    %owner-listen  `[%owner-listen (read-listen arg)]
  ==
::  +orders: the commands +read-order reads, each with its arguments and
::  what it does, as the bot tells people about them
::
++  orders
  ^-  (list [name=@tas args=@t does=@t])
  :~  [%allow '<id>' 'approve a request, giving access where the ship asked']
      [%reject '<id>' 'decline a request; the ship may ask again']
      [%ban '<id>' 'decline a request and block the ship that sent it']
      [%pending '' 'list the open requests and their ids']
      [%banned '' 'list blocked ships']
      [%unban '<ship>' 'unblock a ship']
      [%revoke '<ship> [place]' 'take back a ship\'s access in one place, dm or a channel']
      :+  %owner-listen  '<channel-nest|all> [on|off]'
      'show or set whether the owner is heard without a mention, in one channel or in all'
  ==
::  +read-answer: the request an answer's .arg names
::
::    As OpenClaw reads it: the id is the rest of the text, trimmed, and
::    none when nothing follows the command; but a token after the id and
::    one space, as the card's buttons send, is the request's token.
::
++  read-answer
  |=  arg=@t
  ^-  answer
  =/  chars  (trip arg)
  =/  gap  (^find " " chars)
  =/  token=(unit @uv)  ?~(gap ~ (slaw %uv (crip (slag +(u.gap) chars))))
  :_  token
  ?:  =('' arg)  ~
  ?~  gap  `arg
  ?~  token  `arg
  `(crip (scag u.gap chars))
::  +read-ship: the ship an unban or a revoke names, with or without its sig
::  and in any case, as OpenClaw reads it
::
++  read-ship
  |=  arg=@t
  ^-  (unit @p)
  =/  chars  (cass (trip arg))
  (slaw %p (crip ?:(=("~" (scag 1 chars)) chars ['~' chars])))
::  +read-revoke: the ship a revoke names, and the place after it and one
::  space, if any, as +place-text prints it
::
++  read-revoke
  |=  arg=@t
  ^-  (unit [who=@p where=(unit place:t)])
  =/  chars  (trip arg)
  =/  gap  (^find " " chars)
  ?~  gap
    =/  who  (read-ship arg)
    ?~(who ~ `[u.who ~])
  =/  who  (read-ship (crip (scag u.gap chars)))
  ?~  who  ~
  =/  where  (read-place (crip (slag +(u.gap) chars)))
  ?~  where  ~
  `[u.who where]
::  +read-listen: what an owner-listen's .arg names, the switch or a
::  channel and then on or off, if anything
::
::    The target always comes first, unlike OpenClaw's grammar. `all`, `on`
::    and `off` are read in any case, as OpenClaw reads them.
::
++  read-listen
  |=  arg=@t
  ^-  (unit listen)
  =/  chars  (trip arg)
  =/  gap  (^find " " chars)
  =/  target  ?~(gap arg (crip (scag u.gap chars)))
  =/  set=(unit (unit ?))
    ?~  gap  `~
    =/  action  (crip (cass (slag +(u.gap) chars)))
    ?:  =('on' action)  ``&
    ?:  =('off' action)  ``|
    ~
  ?~  set  ~
  ?:  =('all' (crip (cass (trip target))))  `[%all u.set]
  ::  +read-place reads `dm` as a place, but it is no channel.
  =/  where  (read-place target)
  ?.  ?=([~ ^] where)  ~
  `[u.u.where u.set]
::  +read-place: the place .text names, as +place-text prints it
::
++  read-place
  |=  text=@t
  ^-  (unit place:t)
  ?:  =('dm' text)  `~
  =/  parsed  (rush text nest-rule:dejs:cj)
  ?~  parsed  ~
  =/  [kind=@tas host=@p name=@tas]  u.parsed
  ?.  ?=(?(%chat %diary %heap) kind)  ~
  ``[kind host name]
::  +place-text: a grant's place as /revoke takes it, `dm` or the channel's
::  nest
::
++  place-text
  |=  =place:t
  ^-  @t
  ?~  place  'dm'
  (address:p [%channel u.place ~])
::  +pick: the request an order names
::
::    As OpenClaw finds it, the exact id, else the one id it begins. With no
::    id, the only open request; unlike OpenClaw, never one of several. With
::    a token, only the exact id, and only if the token is that request's.
::
++  pick
  |=  [=approvals:t id=(unit @t) token=(unit @uv)]
  ^-  (unit [id=@t =approval:t])
  =/  all  ~(tap by by-id.approvals)
  ?~  id
    ?.  ?=([* ~] all)  ~
    `i.all
  =/  exact  (~(get by by-id.approvals) u.id)
  ?^  token
    ?.  &(?=(^ exact) =(u.token (button-token u.id u.exact)))  ~
    `[u.id u.exact]
  ?^  exact  `[u.id u.exact]
  =/  begun
    (skim all |=([key=@t *] =(u.id (end [3 (met 3 u.id)] key))))
  ?.  ?=([* ~] begun)  ~
  `i.begun
::  +confirmation: OpenClaw's reply to the owner once an order is carried out
::
::    .where names the request's channel, or is ~ for a DM. OpenClaw has no
::    revoke; its reply is worded as an allow's.
::
++  confirmation
  |=  [action=?(%allow %reject %ban %revoke) who=@p where=(unit (list inline:d))]
  ^-  story:d
  =/  ship=inline:d  [%ship who]
  %-  paragraphs:story
  :_  ~
  ^-  (list inline:d)
  ?-  action
    %ban  ~['Blocked ' ship '. They will no longer be able to contact the bot.']
  ::
      %allow
    ?~  where
      ~['Approved DM access for ' ship '. They will be able to message the bot.']
    ['Approved ' ship ' for ' (snoc u.where '. They will be able to interact in this channel.')]
  ::
      %reject
    ?~  where  ~['Denied DM request from ' ship '.']
    ['Denied ' ship ' for ' (snoc u.where '.')]
  ::
      %revoke
    ?~  where
      ~['Revoked DM access for ' ship '. They will no longer be able to message the bot.']
    ['Revoked ' ship ' for ' (snoc u.where '. They will no longer be able to interact in this channel.')]
  ==
::  +group-confirmation: OpenClaw's reply once an allow or a reject of
::  .who's invite to .group, as +group-label names it, is carried out
::
++  group-confirmation
  |=  [action=?(%allow %reject) who=@p group=(list inline:d)]
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :+  ?:(?=(%allow action) 'Approved group invite from ' 'Denied group invite from ')
    [%ship who]
  :-  ' to '
  (snoc group ?:(?=(%allow action) '. Joining group...' '.'))
::  +decline-failed: OpenClaw's reply when the decline a reject of a group
::  request needs is refused
::
++  decline-failed
  |=  =flag:g
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :-  'Could not decline '
  (snoc (id-text '' p.flag q.flag) ': invite decline failed. Request stays pending, try again.')
::  +invite-gone: the reply to an allow of a group request whose invite is
::  no longer on the ship, as its inviter withdrew it
::
++  invite-gone
  |=  [who=@p group=(list inline:d)]
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :*  'The group invite from '  [%ship who]  ' to '
      (snoc group ' is no longer on the ship; nothing to join.')
  ==
::  +join-failed: OpenClaw's reply when the join an allow of a group
::  request needs is refused
::
++  join-failed
  |=  =flag:g
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :-  'Could not join '
  (snoc (id-text '' p.flag q.flag) ': invite accept failed. Request stays pending, try again.')
::  +ban-decline-failed: OpenClaw's reply when .who is blocked but the
::  decline a ban of its group request needs is refused
::
++  ban-decline-failed
  |=  [who=@p =flag:g]
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :*  'Blocked '  [%ship who]  ', but could not submit the decline for '
      (snoc (id-text '' p.flag q.flag) '. Request stays pending, try again.')
  ==
::  +expiry-decline-failed: the owner's notice that the decline an expired
::  group request needs was refused, so its invite stays on the ship
::
++  expiry-decline-failed
  |=  =flag:g
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :-  'Could not decline '
  %+  snoc  (id-text '' p.flag q.flag)
  ' after its request expired: invite decline failed. The invite stays on the ship.'
::  +in-flight: the reply to an answer to a request whose earlier answer
::  %groups has yet to acknowledge
::
++  in-flight
  |=  id=@t
  ^-  @t
  (rap 3 'Request #' id ' is already being answered; wait for its result.' ~)
::  +choices: the reply to an order without an id while several requests
::  are open, oldest first
::
++  choices
  |=  =approvals:t
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :-  'More than one approval is pending. Send the command again with an ID:'
  %-  zing
  %+  turn  (oldest approvals)
  |=  [id=@t =approval:t]
  ^-  (list inline:d)
  [[%break ~] (cat 3 id ' ') [%ship who.approval] ' ' (address-inlines approval)]
::  +oldest: the open requests, oldest first
::
++  oldest
  |=  =approvals:t
  ^-  (list [id=@t =approval:t])
  %+  sort  ~(tap by by-id.approvals)
  |=([a=[@t =approval:t] b=[@t =approval:t]] (lth at.approval.a at.approval.b))
::  +listed: the most requests /pending names, past which it counts the rest
::
++  listed  25
::  +carded: the most requests /pending also shows as a card, as OpenClaw's
::
++  carded  4
::  +pending-text: OpenClaw's reply to /pending, naming .shown, the oldest
::  requests with the channel or group each is for (~ for a DM), of .total
::  open
::
++  pending-text
  |=  [shown=(list [id=@t =approval:t where=(unit (list inline:d))]) total=@ud]
  ^-  story:d
  ?:  =(0 total)  (paragraphs:story ~[~['No pending approval requests.']])
  =/  more  (sub total (lent shown))
  =/  rows=(list (list inline:d))
    %+  weld
      %+  turn  shown
      |=  [id=@t =approval:t where=(unit (list inline:d))]
      ^-  (list inline:d)
      =/  ship=inline:d  [%ship who.approval]
      ?~  where  ~[(rap 3 '  #' id ' - DM from ' ~) ship]
      ?:  ?=(%group -.topic.approval)
        [(rap 3 '  #' id ' - Group invite from ' ~) ship ' to ' u.where]
      [(rap 3 '  #' id ' - Mention in ' ~) (weld u.where `(list inline:d)`~[' by ' ship])]
    ?:  =(0 more)  ~
    `(list (list inline:d))`~[~[(rap 3 '  and ' (crip (a-co:co more)) ' more.' ~)]]
  =/  lines=(list inline:d)
    (zing (turn rows |=(row=(list inline:d) [[%break ~] row])))
  %-  paragraphs:story
  ^-  (list (list inline:d))
  :~  ~[(rap 3 'Pending requests (' (crip (a-co:co total)) '):' ~)]
      ?~(lines ~ t.lines)
      ~['Use /allow, /reject, or /ban with the ID.']
  ==
::  +divider: a card's Divider component
::
++  divider
  |=  id=@t
  ^-  json
  (pairs:enjs:format ~[['id' %s id] ['component' %s 'Divider']])
::  +column: a card's container .component, a Column or a Row, of .children
::
++  column
  |=  [id=@t component=@t children=(list @t)]
  ^-  json
  %-  pairs:enjs:format
  :~  ['id' %s id]
      ['component' %s component]
      ['children' %a (turn children |=(c=@t [%s c]))]
  ==
::  +results: what the app says in place of a request's buttons once the
::  owner answers Allow, Reject or Block, naming .ship and, on a request's
::  own card for a channel or a group, .name as its title names it
::
::    A /pending row (%listed) names only the ship: its own lines say what
::    was asked and where.
::
++  results
  |=  [ship=@t kind=?(%listed %dm %channel %group) name=@t]
  ^-  [allow=@t reject=@t block=@t]
  :+  ?-  kind
        %listed  (rap 3 'You allowed ' ship '.' ~)
        %dm  (rap 3 'You allowed ' ship ' to DM the bot.' ~)
        %channel  (rap 3 'You let the bot reply to ' ship ' in ' name '.' ~)
        %group  (rap 3 'You let the bot join ' name '.' ~)
      ==
    ?:  ?=(%group kind)  (rap 3 'You declined the invite to ' name '.' ~)
    (rap 3 'You rejected ' ship '\'s request.' ~)
  (rap 3 'You blocked ' ship '.' ~)
::  +answered: the button for answer .act, as +labelled:work-card makes
::  it, with what the app shows once it is used: .result in place of the
::  buttons, the answer's status, and for Block a red label
::
++  answered
  |=  [parts=(list json) result=@t act=?(%allow %reject %ban)]
  ^-  (list json)
  =/  status  ?-(act %allow 'Allowed', %reject 'Rejected', %ban 'Blocked')
  =/  hints=(list [@t json])  ~[['resultLabel' %s result] ['statusLabel' %s status]]
  %+  hinted:work-card  parts
  ?.  ?=(%ban act)  hints
  [['tone' %s 'destructive'] hints]
::  +pending-card: OpenClaw's card for /pending, a row with Allow, Reject
::  and Block buttons for each of .shown, hinted as +answered
::
::    The buttons send each request's token, as its own card's do. The
::    labels are shared, which keeps four rows within the app's limit on a
::    card's components. Each row is a card of its own, so that answering
::    one replaces only its buttons; the cards' borders part the rows.
::
++  pending-card
  |=  shown=(list [id=@t =approval:t where=(unit (list inline:d))])
  ^-  @t
  =*  words  text:work-card
  =/  count  (lent shown)
  =/  button
    |=  [id=@t label=@t variant=(unit @t) command=@t result=@t act=?(%allow %reject %ban)]
    ^-  json
    (snag 0 (answered (labelled:work-card id label '' command variant) result act))
  =/  rows=(list [prefix=@t id=@t =approval:t where=(unit (list inline:d))])
    %+  turn  (gulf 1 count)
    |=  n=@ud
    [(cat 3 'item' (crip (a-co:co (dec n)))) (snag (dec n) shown)]
  =/  children=(list @t)
    :+  'eyebrow'  'title'
    :-  'titleDivider'
    %+  roll  (flop rows)
    |=([[prefix=@t *] kids=(list @t)] [(cat 3 prefix 'Card') kids])
  =/  head-parts=(list json)
    :~  (pairs:enjs:format ~[['id' %s 'root'] ['component' %s 'Card'] ['child' %s 'body']])
        (column 'body' 'Column' children)
        (words 'eyebrow' 'Pending requests' `'caption')
        %^  words  'title'
          (cat 3 (crip (a-co:co count)) ?:(=(1 count) ' approval request' ' approval requests'))
        `'h3'
        (divider 'titleDivider')
        (words 'allowLabel' 'Allow' ~)
        (words 'rejectLabel' 'Reject' ~)
        (words 'blockLabel' 'Block' ~)
    ==
  =/  row-parts=(list json)
    %+  roll  (flop rows)
    |=  [[prefix=@t id=@t =approval:t where=(unit (list inline:d))] parts=(list json)]
    ^-  (list json)
    =/  ship  (scot %p who.approval)
    =/  token  (scot %uv (button-token id approval))
    =/  part  |=(name=@t (cat 3 prefix name))
    =/  label  ?~(where '' (inlines-to-text:story u.where))
    =/  said  (results ship %listed '')
    =/  own=(list json)
      :~  (pairs:enjs:format ~[['id' %s (part 'Card')] ['component' %s 'Card'] ['child' %s prefix]])
          (column prefix 'Column' (turn `(list @t)`~['Title' 'Context' 'Actions'] part))
          %^  words  (part 'Title')
            ?~  where  (cat 3 'DM from ' ship)
            ?:  ?=(%group -.topic.approval)  (cat 3 'Group invite from ' ship)
            (cat 3 'Channel access for ' ship)
          `'h4'
          %^  words  (part 'Context')
            ?~  where  (cat 3 'Sender: ' ship)
            ?:  ?=(%group -.topic.approval)  (cat 3 'Group: ' label)
            (cat 3 'Channel: ' label)
          `'caption'
          (column (part 'Actions') 'Row' (turn `(list @t)`~['Allow' 'Reject' 'Block'] part))
          %:  button  (part 'Allow')  'allowLabel'  `'primary'
            (rap 3 '/allow ' id ' ' token ~)  allow.said  %allow
          ==
          %:  button  (part 'Reject')  'rejectLabel'  ~
            (rap 3 '/reject ' id ' ' token ~)  reject.said  %reject
          ==
          %:  button  (part 'Block')  'blockLabel'  `'borderless'
            (rap 3 '/ban ' id ' ' token ~)  block.said  %ban
          ==
      ==
    (weld own parts)
  (surface:work-card 'pending-approvals' (weld head-parts row-parts) |)
::  +blocked-text: OpenClaw's reply to /banned
::
++  blocked-text
  |=  ships=(set @p)
  ^-  @t
  ?:  =(~ ships)  'No users are currently blocked.'
  %+  rap  3
  ;:  weld
    `(list @t)`~['Blocked users (' (crip (a-co:co ~(wyt in ships))) '):']
    (turn (sort ~(tap in ships) lth) |=(who=@p (cat 3 '\0a  ' (scot %p who))))
    `(list @t)`~['\0a\0aTo unban: `/unban ~sampel-palnet`']
  ==
::  +unban-usage: OpenClaw's reply to /unban without a ship
::
++  unban-usage  'Usage: /unban ~ship-name'
::  +revoke-usage: the reply to /revoke without a ship, or with text after
::  it that names no place, as /unban's
::
++  revoke-usage  'Usage: /revoke ~ship-name'
::  +unrevoked: the reply to /revoke of .who that takes nothing back, as
::  .who has access everywhere from settings, no grant in .where (~ for a
::  DM), or no grant anywhere
::
++  unrevoked
  |=  [who=@p where=(unit (list inline:d)) why=?(%everywhere %ungranted %nowhere)]
  ^-  story:d
  =/  ship=inline:d  [%ship who]
  %-  paragraphs:story
  :_  ~
  ^-  (list inline:d)
  ?-  why
    %everywhere  ~[ship ' has access everywhere from settings; change it there.']
    %nowhere  ~[ship ' has no access to revoke.']
  ::
      %ungranted
    ?~  where  ~[ship ' has no DM access to revoke.']
    [ship ' has no access to revoke in ' (snoc u.where '.')]
  ==
::  +revoke-choices: the reply to /revoke of .who without a place while it
::  holds a grant in each of .places, as a bare answer's among several
::  requests
::
::    Each command is plain text: a mention could show the ship by its
::    nickname, which the owner could not type back. A nest named by a term
::    is whole, as /revoke reads it back; another could not be typed back
::    anyway, so it is cut to one line.
::
++  revoke-choices
  |=  [who=@p places=(list place:t)]
  ^-  story:d
  =/  ship  (scot %p who)
  %-  paragraphs:story
  :_  ~
  :+  [%ship who]
    ' has access in more than one place. Send the command again with one:'
  %-  zing
  %+  turn  places
  |=  =place:t
  ^-  (list inline:d)
  =/  text  (place-text place)
  =?  text  ?&(?=(^ place) !((sane %tas) name.u.place))  (squeezed text)
  ~[[%break ~] (rap 3 '/revoke ' ship ' ' text ~)]
::  +still-answered: the reply to /revoke of .who in channel .where once its
::  grant is gone, when the channel's settings still answer it there
::
++  still-answered
  |=  [who=@p where=(list inline:d)]
  ^-  story:d
  %-  paragraphs:story
  :_  ~
  :*  'Removed '  [%ship who]  '\'s grant for '
      (snoc where ', but they still have access there from settings; change it there.')
  ==
::  +dm-only: the hand commands that a channel post, read as one, only
::  points to the owner's DM
::
++  dm-only  (silt `(list @t)`~['owner-listen'])
::  +dm-pointer: the reply to command .name in a channel
::
++  dm-pointer
  |=  name=@t
  ^-  story:d
  (paragraphs:story ~[~[(rap 3 'Send /' name ' in a DM with me.' ~)]])
::  +listen-usage: the reply to /owner-listen with text it does not read
::
++  listen-usage  'Usage: /owner-listen <channel-nest|all> [on|off]'
::  +listening: OpenClaw's reply to /owner-listen all, then the channels
::  the owner chose off and those it chose on, each by its nest
::
::    Only the owner's choices are listed: a channel without one follows
::    its host. Each nest is plain text, as /owner-listen reads it back.
::
++  listening
  |=  [on=? heard=(map nest:c ?)]
  ^-  story:d
  =/  switch  (rap 3 'Global owner-listen: ' ?:(on 'on' 'off') '.' ~)
  =/  section
    |=  [title=@t chosen=?]
    ^-  (list inline:d)
    =/  nests=(list @t)
      %+  sort
        %+  murn  ~(tap by heard)
        |=([=nest:c choice=?] ?.(=(chosen choice) ~ `(place-text `nest)))
      aor
    ?~  nests  ~
    :+  [%break ~]  title
    %-  zing
    %+  turn  `(list @t)`nests
    |=  nest=@t
    ^-  (list inline:d)
    ~[[%break ~] (cat 3 '• ' nest)]
  %-  paragraphs:story
  :_  ~
  ^-  (list inline:d)
  [switch (weld (section 'Off in:' |) (section 'On in:' &))]
::  +listen-set: OpenClaw's reply once /owner-listen all on or off is
::  carried out
::
++  listen-set
  |=  on=?
  ^-  @t
  (rap 3 'Global owner-listen is now ' ?:(on 'on' 'off') '.' ~)
::  +channel-listening: the reply to /owner-listen of .nest, the change
::  .set, if any, carried out, under the switch .global: whether the owner
::  is .heard there
::
::    It never says off after on: with the switch off, `on` is stored and
::    the reply says what turns the switch on.
::
++  channel-listening
  |=  [=nest:c set=(unit ?) global=? heard=?]
  ^-  story:d
  =/  at  |=([state=@t end=@t] (rap 3 'Owner-listen is ' state ' in ' (place-text `nest) end ~))
  =/  line=@t
    ?:  =(`| set)  (at 'off' '.')
    ?:  heard  (at 'on' '.')
    ?:  global  (at 'off' '.')
    ?.  =(`& set)  'Owner-listen is off for all channels.'
    (at 'on' ', but off for all channels. Send /owner-listen all on.')
  (paragraphs:story ~[~[line]])
::  +unbanned: OpenClaw's replies to /unban of .who: once %chat has the
::  unblock, when .who was not blocked, and when %chat refuses the unblock
::
++  unbanned
  |=  [who=@p outcome=?(%unblocked %free %failed)]
  ^-  @t
  =/  ship  (scot %p who)
  ?-  outcome
    %unblocked  (rap 3 'Unblocked ' ship '.' ~)
    %free  (cat 3 ship ' is not blocked.')
    %failed  (rap 3 'Failed to unblock ' ship '.' ~)
  ==
::  +unknown: OpenClaw's reply to an order that names no open request
::
++  unknown
  |=  id=(unit @t)
  ^-  @t
  ?~  id  'No pending approval found.'
  (cat 3 'No pending approval found for ID: #' u.id)
::  +block-failed: OpenClaw's reply when the block a ban needs is refused
::
++  block-failed
  |=  who=@p
  ^-  @t
  (rap 3 'Could not block ' (scot %p who) ': block failed. Request stays pending, try again.' ~)
::  +waiting-text: OpenClaw's reply in a channel to the mention that opened
::  a request, after the ship's mention; .sent is whether the owner's card
::  went out
::
++  waiting-text
  |=  [owner=@p sent=?]
  ^-  @t
  =/  lead
    (rap 3 ': I need approval from my owner, ' (scot %p owner) ', before I can respond in this channel' ~)
  ?.  sent  (cat 3 lead '. I couldn\'t reach them just now — please mention me again later.')
  (cat 3 lead ' — I\'ve sent them the request.')
::  +channel-label: a channel as OpenClaw names it in a reply
::
::    .named is the channel's title, or its name when untitled, and its
::    group's title, as the adapter's +approval-channel reads them.
::
++  channel-label
  |=  [=nest:c named=(unit [channel=@t group=(unit @t)])]
  ^-  (list inline:d)
  =/  id  (id-text (cat 3 kind.nest '/') ship.nest name.nest)
  ?~  named  id
  =/  titled  !=((squeezed name.nest) channel.u.named)
  =/  shown=(list inline:d)  [' (' (snoc id ')')]
  ?~  group.u.named
    ?.  titled  id
    [channel.u.named shown]
  ?.  titled  [u.group.u.named shown]
  [channel.u.named ' in ' u.group.u.named shown]
::  +place-inlines: .who's place as a reply names it, a DM by its ship
::
++  place-inlines
  |=  [who=@p =place:t]
  ^-  (list inline:d)
  ?~  place  ~['dm/' [%ship who]]
  (id-text (cat 3 kind.u.place '/') ship.u.place name.u.place)
::  +id-text: the id .prefix, then .host and .name, as a reply shows it,
::  cut by +squeezed
::
::    The host is mentioned, as +text-to-story would mention it, while the
::    cut keeps it whole.
::
++  id-text
  |=  [prefix=@t host=@p name=@t]
  ^-  (list inline:d)
  =/  head  (rap 3 prefix (scot %p host) '/' ~)
  =/  shown  (squeezed (cat 3 head name))
  ?.  =(head (end [3 (met 3 head)] shown))  ~[shown]
  ~[prefix [%ship host] (cat 3 '/' (rsh [3 (met 3 head)] shown))]
::  +bounded: a title another ship set, on one line of at most eighty
::  characters, the last three an ellipsis when cut, as OpenClaw bounds a
::  group's title
::
++  bounded
  |=  text=@t
  ^-  @t
  =/  chars  (shown:input text)
  ?:  (lte (lent chars) 80)  (crip (tufa chars))
  (cat 3 (crip (tufa (scag 77 chars))) '...')
::  +shown-title: a title another ship set, as +bounded shows it, or ~ when
::  that shows nothing but spaces, as a title of direction controls would
::
++  shown-title
  |=  text=@t
  ^-  (unit @t)
  =/  shown  (bounded text)
  ?:  (levy (trip shown) |=(c=@t =(' ' c)))  ~
  `shown
::  +squeezed: a name or an id another ship set, on one line of at most
::  eighty characters, its start and its end around an ellipsis when cut
::
::    A host names its channels, often alike at the start: two that differ
::    only at the end still read apart.
::
++  squeezed
  |=  text=@t
  ^-  @t
  =/  chars  (shown:input text)
  =/  count  (lent chars)
  ?:  (lte count 80)  (crip (tufa chars))
  (rap 3 (crip (tufa (scag 38 chars))) '...' (crip (tufa (slag (sub count 39) chars))) ~)
::  +lifetime: how long a request stays open unanswered, as OpenClaw's
::
++  lifetime  ~h48
::  +limit: the most requests open at once, as OpenClaw's
::
++  limit  100
::  +ship-limit: the most requests one ship has open, across its places
::
++  ship-limit  5
::  +held: how many requests .who has open
::
++  held
  |=  [=approvals:t who=@p]
  ^-  @ud
  (lent (skim ~(val by by-id.approvals) |=(=approval:t =(who who.approval))))
::  +expired: the requests open for .lifetime or longer at .now
::
++  expired
  |=  [=approvals:t now=@da]
  ^-  (list [id=@t =approval:t])
  %+  skim  ~(tap by by-id.approvals)
  |=  [id=@t =approval:t]
  (lte (add at.approval lifetime) now)
::  +live: the requests open for less than .lifetime at .now
::
++  live
  |=  [=approvals:t now=@da]
  ^-  approvals:t
  (keep approvals |=(=approval:t (gth (add at.approval lifetime) now)))
::  +next-expiry: when the oldest open request expires
::
++  next-expiry
  |=  =approvals:t
  ^-  (unit @da)
  %+  roll  ~(val by by-id.approvals)
  |=  [=approval:t next=(unit @da)]
  =/  at  (add at.approval lifetime)
  ?~(next `at `(min at u.next))
::  +full-text: the owner's notice that no more requests open, as OpenClaw's
::
++  full-text
  |=  open=@ud
  ^-  @t
  %+  rap  3
  :~  'Pending approval queue is full ('
      (crip (a-co:co open))
      '). New requests are dropped until existing ones are approved, denied, or blocked.'
  ==
::  +full-allowed: one notice of a full queue per ten minutes, as OpenClaw's,
::  for as long as the feed keeps the earlier one
::
++  full-allowed
  |=  [now=@da notices=(list notice:t)]
  ^-  ?
  !(lien notices |=(n=notice:t &(=('approval-cap' kind.n) (gth (add at.n ~m10) now))))
::  +fresh-id: a short id unique among open requests
::
::    As OpenClaw's: the initial of a DM, a channel or a group and four hex
::    digits, or eight after ten collisions, since the owner may type it.
::
++  fresh-id
  |=  [=approvals:t =topic:t eny=@uvJ]
  ^-  @t
  =/  prefix  ?:(?=(%group -.topic) 'g' ?~(place.topic 'd' 'c'))
  =/  attempt=@ud  0
  |-
  =/  digits  ?:((lth attempt 10) 4 8)
  =/  id
    (cat 3 prefix (crip ((x-co:co digits) (end [2 digits] (sham eny attempt)))))
  ?.  (~(has by by-id.approvals) id)  id
  $(attempt +(attempt))
::  +preview: the first hundred characters of a message, as OpenClaw shows,
::  on one line as +shown:input shows a host's text
::
::    The sender wrote it, and the card shows it beside the bot's words.
::
++  preview
  |=  text=@t
  ^-  @t
  (crip (tufa (scag 100 (shown:input text))))
::  +card: the notice text and the card for a request
::
++  card
  |=  [id=@t =approval:t =named preview=(unit @t)]
  ^-  [notice=story:d blob=@t]
  =/  ship  (scot %p who.approval)
  =/  token  (scot %uv (button-token id approval))
  =*  words  text:work-card
  =/  [notice=(list inline:d) eyebrow=@t title=@t lines=(list @t) note=@t said=[allow=@t reject=@t block=@t]]
    ?-    -.named
        %dm
      :*  `(list inline:d)`~['DM request from ' [%ship who.approval]]
          'DM access'
          (rap 3 'Allow ' ship ' to DM the bot?' ~)
          ~[(cat 3 'Sender: ' ship)]
          'The bot will be able to read and reply to future DMs from this user.'
          (results ship %dm '')
      ==
    ::
        %channel
      :*  `(list inline:d)`~['Channel mention request from ' [%ship who.approval]]
          'Channel access'
          (rap 3 'Let the bot reply to ' ship ' in ' channel.named '?' ~)
          %+  weld
            ~[(cat 3 'Sender: ' ship) (cat 3 'Channel: ' channel.named)]
          ?~(group.named ~ ~[(cat 3 'Group: ' u.group.named)])
          'The bot will be able to read and reply to this user in this channel.'
          (results ship %channel channel.named)
      ==
    ::
        %group
      =/  label  (group-label [flag title]:named)
      =/  shown  (inlines-to-text:story label)
      :*  ['Group invite request from ' [%ship who.approval] ' for ' label]
          'Group invite'
          (rap 3 'Let the bot join ' (fall title.named shown) '?' ~)
          ~[(cat 3 'Inviter: ' ship) (cat 3 'Group: ' shown)]
          'The bot will be able to read and respond in channels it joins.'
          (results ship %group (fall title.named shown))
      ==
    ==
  =/  context-ids=(list @t)
    (turn (gulf 0 (dec (lent lines))) |=(n=@ud (cat 3 'context' (crip (a-co:co n)))))
  =/  copy=(unit @t)
    ?~  preview  ~
    `(rap 3 'Message: "' u.preview '"' ~)
  =/  button
    |=  [id=@t label=@t variant=(unit @t) command=@t result=@t act=?(%allow %reject %ban)]
    (answered (labelled:work-card id (cat 3 id 'Label') label command variant) result act)
  =/  children=(list @t)
    ;:  weld
      `(list @t)`~['eyebrow' 'title' 'titleDivider']
      context-ids
      ?~(copy ~ ~['copy'])
      `(list @t)`~['divider' 'details' 'actions']
    ==
  =/  components=(list json)
    ;:  weld
      :~  (pairs:enjs:format ~[['id' %s 'root'] ['component' %s 'Card'] ['child' %s 'body']])
          (column 'body' 'Column' children)
          ::  The app shows the answer's status beside a kicker; an app
          ::  without the role draws a caption.
          =/  kicker  (words 'eyebrow' eyebrow `'caption')
          ?>  ?=(%o -.kicker)
          [%o (~(put by p.kicker) 'role' [%s 'kicker'])]
          (words 'title' title `'h3')
          (divider 'titleDivider')
      ==
      %+  turn  (gulf 0 (dec (lent lines)))
      |=(n=@ud (words (snag n context-ids) (snag n lines) `'caption'))
      ?~(copy ~ ~[(words 'copy' u.copy `'caption')])
      :~  (divider 'divider')
          (column 'details' 'Column' ~['allowNote'])
          (words 'allowNote' note `'caption')
          (column 'actions' 'Row' ~['allow' 'reject' 'ban'])
      ==
      (button 'allow' 'Allow' `'primary' (rap 3 '/allow ' id ' ' token ~) allow.said %allow)
      (button 'reject' 'Reject' ~ (rap 3 '/reject ' id ' ' token ~) reject.said %reject)
      (button 'ban' 'Block' `'borderless' (rap 3 '/ban ' id ' ' token ~) block.said %ban)
    ==
  [(paragraphs:story ~[notice]) (surface:work-card (cat 3 'approval-' id) components |)]
::
++  approvals-json
  |=  =approvals:t
  ^-  json
  :-  %a
  %+  turn  ~(tap by by-id.approvals)
  |=  [id=@t =approval:t]
  %-  pairs:enjs:format
  :~  ['id' %s id]
      ['ship' %s (scot %p who.approval)]
      ['address' %s (address approval)]
      ['at' %s (scot %da at.approval)]
  ==
--
