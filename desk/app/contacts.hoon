::  contacts: user profile and contact book
::
::  the contacts agent manages the user's public profile, as well
::  as track profiles of network peers, creating an implicit social graph.
::  it also manages the contact book, which contains the profiles of
::  network peers marked as contacts, together with user-defined
::  metadata and profile data overlays.
::
::
/-  activity-ver
/+  default-agent, dbug, verb, neg=negotiate,
    guard
/+  *contacts, kol
::
::  performance, keep warm
/+  j0=contacts-json-0, j1=contacts-json-1
::
|%
::  conventions
::
::    .con: a contact
::    .rof: our profile
::    .rol: our full rolodex (legacy)
::    .far: foreign peer
::    .for: foreign profile
::    .sag: foreign subscription state
::
+|  %types
+$  card  card:guard
+$  rail  rail:guard
+$  state-4
  $:  %4
      rof=profile
      =book
      =peers
      last-updated=(list [=kip =time])
      retry=(map ship @da)  ::  retry sub at time
  ==
--
%-  %^  agent:neg
        notify=|
      [~.contacts^%1 ~ ~]
    [~.contacts^[~.contacts^%1 ~ ~] ~ ~]
%-  agent:dbug
%^  verb  |  %warn
^-  agent:gall
=|  state-4
=*  state  -
=<  |_  =bowl:gall
    +*  this  .
        def   ~(. (default-agent this %|) bowl)
        cor   ~(. raw bowl)
    ::
    ++  on-init
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:init:cor
      [cards this]
    ::
    ++  on-save  !>([state ~])
    ::
    ++  on-load
      |=  old=vase
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:(load:cor old)
      [cards this]
    ::
    ++  on-watch
      |=  =path
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:(peer:cor path)
      [cards this]
    ::
    ++  on-poke
      |=  [=mark =vase]
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:(poke:cor mark vase)
      [cards this]
    ::
    ++  on-peek   peek:cor
    ++  on-leave  on-leave:def
    ::
    ++  on-agent
      |=  [=wire =sign:agent:gall]
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:(agent:cor wire sign)
      [cards this]
    ::
    ++  on-arvo
      |=  [=wire sign=sign-arvo]
      %-  step:un:guard
      ^-  (quip card _this)
      =^  cards  state  abet:(arvo:cor wire sign)
      [cards this]
    ::
    ++  on-fail   on-fail:def
    --

|%
::
+|  %state
::
::  namespaced to avoid accidental direct reference
::
++  raw
  =|  out=(list card)
  |_  =bowl:gall
  +*  ol  (kol gte)
  ::
  +|  %generic
  ::
  ++  abet  [(flop out) state]
  ++  cor   .
  ++  emit  |=(c=card cor(out [c out]))
  ++  emil  |=(c=(list card) cor(out (weld (flop c) out)))
  ++  give  |=(=gift:guard (emit %give gift))
  ++  pass  |=([=wire =note:guard] (emit %pass wire note))
  ::  +vouch-status: ask the %vouch store what we believe .who is. degrades
  ::  to %unknown when %vouch isn't installed or the scry otherwise fails.
  ::
  ++  vouch-status
    |=  who=@p
    ^-  ?(%unknown %real %bot)
    =/  res
      %-  mule
      |.  .^(?(%unknown %real %bot) %gx /(scot %p our.bowl)/vouch/(scot %da now.bowl)/status/(scot %p who)/noun)
    ?:(?=(%& -.res) p.res %unknown)
  ::  +bot-moon: is .who a moon we sponsor that %vouch classifies as a bot?
  ::  bots never boot, so we must never network-subscribe to them.
  ::
  ++  bot-moon
    |=  who=@p
    ^-  ?
    ?&  ?=(%earl (clan:title who))
        =(our.bowl (^sein:title who))
        =(%bot (vouch-status who))
    ==
  ::  +learn-real: "any traffic from a moon is real" -- a bot moon never
  ::  boots, so a moon that just watched us directly must actually be
  ::  booted. record it locally if we don't already believe so. cheap and
  ::  idempotent: no-ops once %vouch already says %real.
  ::
  ++  learn-real
    |=  who=ship
    ^+  cor
    ?.  ?=(%earl (clan:title who))
      cor
    ?:  =(%real (vouch-status who))
      cor
    =.  cor
      %+  pass  /vouch-learn
      [%agent [our.bowl %vouch] %poke unsafe+vouch-learn+!>([who %real])]
    ::  a formerly-%bot moon of ours may have live resolver subscribers
    ::  still being served its bot profile: redirect them the same way a
    ::  fresh resolver watch would (a %vouch-real fact, then a kick), so
    ::  they switch to a direct subscription instead of staying stale.
    ::
    =/  vouch-path=path  /v1/vouch/(scot %p who)
    ?.  ?&  =(our.bowl (^sein:title who))
            %+  lien  ~(tap by sup.bowl)
            |=([duct ship pat=path] =(vouch-path pat))
        ==
      cor
    =.  cor  (give %fact ~[vouch-path] unsafe+vouch-real+!>(who))
    (give %kick ~[vouch-path] ~)
  ::
  +|  %operations
  ::
  ++  pass-activity
    |=  [who=ship field=(pair @tas value)]
    ~>  %spin.['pass-activity']
    ^-  card
    =/  =rail  activity-action+`action:v8:activity-ver`[%add %contact who field]
    [%pass /activity %agent [our.bowl %activity] %poke rail]
  ::
  ::  +pub: publication management
  ::
  ::    - /v1/news: local updates to our profile and rolodex
  ::    - /v1/contact: updates to our profile
  ::
  ::    as these publications are trivial, |pub does *not*
  ::    make use of the +abet pattern. the only behavior of note
  ::    is wrt the /contact/at/$date path, which exists to minimize
  ::    redundant network traffic.
  ::
  ::    /epic protocol versions are even more trivial,
  ::    published ad-hoc, elsewhere.
  ::
  ::    Facts are always send in the following order:
  ::    1. [legacy] /news
  ::    2. /v1/news
  ::    3. /v1/contact
  ::
  ++  pub
    =>  |%
        ::  if this proves to be too slow, the set of paths
        ::  should be maintained statefully: put on +p-init:pub,
        ::  filtered at some interval (on +load?) to avoid a space leak.
        ::
        ::  XX number of peers is usually around 5.000.
        ::  this means that the number of subscribers is about the
        ::  same. Thus on each contact update we need to filter
        ::  over 5.000 elements: do some benchmarking.
        ::
        ++  subs
          ~>  %spin.['subs']
          ^-  (set path)
          %-  ~(rep by sup.bowl)
          ::  default .acc prevents invalid empty fact path in the case
          ::  of no subscribers
          ::
          |=  [[duct ship pat=path] acc=_(sy `path`/v1/contact ~)]
          ?.(?=([%v1 %contact *] pat) acc (~(put in acc) pat))
        ++  fact
          |=  [pat=(set path) u=update]
          ~>  %spin.['fact']
          ^-  gift:guard
          [%fact ~(tap in pat) contact-update-1+u]
        --
    ::
    |%
    ::  +p-anon: delete our profile
    ::
    ++  p-anon  ?.(?=([@ ^] rof) cor (p-commit-self ~))
    ::  +p-self: edit our profile
    ::
    ++  p-self
      |=  con=(map @tas value)
      ~>  %spin.['p-self']
      =/  old=contact
        ?.(?=([@ ^] rof) *contact con.rof)
      =/  new=contact
        (do-edit old con)
      ?:  =(old new)
        cor
      ?>  (sane-contact `our.bowl new)
      (p-commit-self new)
    ::  +p-page-spot: add ship as a contact
    ::
    ++  p-page-spot
      |=  [who=ship mod=contact]
      ~>  %spin.['p-page-spot']
      ?:  (~(has by book) who)
        ~|  "peer {<who>} is already a contact"  !!
      =/  con=contact
        ~|  "peer {<who>} not found"
        =/  far=foreign
          (~(got by peers) who)
        ?~  for.far  *contact
        con.for.far
      ?>  (sane-contact ~ mod)
      (p-commit-page who con mod)
    ::  +p-page: create new contact page
    ::
    ++  p-page
      |=  [=kip mod=contact]
      ~>  %spin.['p-page']
      ?@  kip
        (p-page-spot kip mod)
      ?:  (~(has by book) kip)
        ~|  "contact page {<cid>} already exists"  !!
      ?>  (sane-contact ~ mod)
      (p-commit-page kip ~ mod)
    ::  +p-edit: edit contact page overlay
    ::
    ++  p-edit
      |=  [=kip mod=contact]
      ~>  %spin.['p-edit']
      =/  =page
        ~|  "contact page {<kip>} does not exist"
        (~(got by book) kip)
      =/  old=contact
        mod.page
      =/  new=contact
        (do-edit old mod)
      ?:  =(old new)
        cor
      ?>  (sane-contact ?@(kip `kip ~) new)
      (p-commit-edit kip con.page new)
    ::  +p-wipe: delete a contact page
    ::
    ++  p-wipe
      |=  wip=(list kip)
      ~>  %spin.['p-wipe']
      %+  roll  wip
      |=  [=kip acc=_cor]
      (p-commit-wipe kip)
    ::  +p-commit-self: publish modified profile
    ::
    ++  p-commit-self
      |=  con=contact
      ~>  %spin.['p-commit-self']
      =/  p=profile  [(mono wen.rof now.bowl) con]
      =.  rof  p
      =.  cor
        (p-news-0 our.bowl (contact:to-0 con))
      =.  cor
        (p-response [%self con])
      (give (fact subs [%full p]))
    ::  +p-commit-page: publish new contact page
    ::
    ++  p-commit-page
      |=  [=kip =page]
      ~>  %spin.['p-commit-page']
      =.  book  (~(put by book) kip page)
      (p-response [%page kip page])
    ::  +p-commit-edit: publish contact page update
    ::
    ++  p-commit-edit
      |=  [=kip =page]
      ~>  %spin.['p-commit-edit']
      =.  book
        (~(put by book) kip page)
      (p-response [%page kip page])
    ::  +p-commit-wipe: publish contact page wipe
    ::
    ++  p-commit-wipe
      |=  =kip
      ~>  %spin.['p-commit-wipe']
      =.  book
        (~(del by book) kip)
      (p-response [%wipe kip])
    ::  +p-init: publish our profile
    ::
    ++  p-init
      |=  wen=(unit @da)
      ~>  %spin.['p-init']
      ?~  wen  (give (fact ~ full+rof))
      ?:  =(u.wen wen.rof)  cor
      ::
      ::  no future subs
      ?>((lth u.wen wen.rof) (give (fact ~ full+rof)))
    ::  +p-news-0: [legacy] publish news
    ::
    ++  p-news-0
      |=  n=news-0:c0
      ~>  %spin.['p-news-0']
      (give %fact ~[/news] contact-news+n)
    ::  +p-response: publish response
    ::
    ++  p-response
      |=  r=response
      ~>  %spin.['p-response']
      (give %fact ~[/v1/news] contact-response-0+r)
    --
  ::
  ::  +sub: subscription mgmt
  ::
  ::    /contact/*: foreign profiles, _s-impl
  ::
  ::    subscription state is tracked per peer in .sag
  ::
  ::    ~:     no subscription
  ::    %want: /contact/* requested
  ::
  ::    for a given peer, we always have at most one subscription,
  ::    to /contact/*
  ::
  ++  sub
    |^  |=  who=ship
        ^+  s-impl
        ?<  =(our.bowl who)
        =/  old  (~(get by peers) who)
        ~(. s-impl who %live ?=(~ old) (fall old *foreign))
    ::
    ++  s-many
      |=  [l=(list ship) f=$-(_s-impl _s-impl)]
      ~>  %spin.['s-many']
      ^+  cor
      %+  roll  l
      |=  [who=@p acc=_cor]
      ?:  =(our.bowl who)  acc
      si-abet:(f (sub:acc who))
    ::
    ++  s-impl
      |_  [who=ship sas=?(%dead %live) new=? foreign]
      ::
      ++  si-cor  .
      ::
      ++  si-abet
        ^+  cor
        ?-  sas
          %live  =.  peers  (~(put by peers) who [for sag])
                 ?.  new  cor
                 ::  NB: this assumes con.for is only set in +si-hear
                 ::
                 =.  cor  (p-news-0:pub who ~)
                 (p-response:pub [%peer who ~])
          ::
          %dead  ?:  new  cor
                 =.  peers  (~(del by peers) who)
                 ::
                 ::  this is not quite right, reflecting *total* deletion
                 ::  as *contact* deletion. but it's close, and keeps /news simpler
                 ::
                 =.  cor  (p-news-0:pub who ~)
                 (p-response:pub [%peer who ~])
        ==
      ::
      ++  si-take
        |=  [=wire =sign:agent:gall]
        ~>  %spin.['si-take']
        ^+  si-cor
        ?-  -.sign
          %poke-ack   ~|(strange-poke-ack+wire !!)
        ::
          %watch-ack  ~|  strange-watch-ack+wire
                      ?>  ?=(%want sag)
                      ?~  p.sign  si-cor
                      %-  (slog 'contact-fail' u.p.sign)
                      =/  wake=@da  (add now.bowl ~m30)
                      =.  retry  (~(put by retry) who wake)
                      %_  si-cor  cor
                        (pass /retry/(scot %p who) %arvo %b %wait wake)
                      ==
        ::
          %kick       si-meet(sag ~)
        ::
          %fact       ?+    p.cage.sign  ~|(strange-fact+wire !!)
                          %contact-update-1
                        (si-hear !<(update q.cage.sign))
        ==            ==
      ::
      ++  si-hear
        |=  u=update
        ~>  %spin.['si-hear']
        ^+  si-cor
        ?.  (sane-contact `src.bowl con.u)
          si-cor
        ?:  &(?=(^ for) (lte wen.u wen.for))
          si-cor
        =.  last-updated  (~(put ol last-updated) who now.bowl)
        %_  si-cor
          for  +.u
          cor  =.  cor
               (p-news-0:pub who (contact:to-0 con.u))
               =/  page=(unit page)  (~(get by book) who)
               ::  update contact book and send notification
               ::
               =?  cor  ?=(^ page)
                 ?:  =(con.u.page con.u)  cor
                 =.  book  (~(put by book) who u.page(con con.u))
                 =?  cor  ?=(^ for)  (emil (send-activity u con.u.page))
                 (p-response:pub %page who con.u mod.u.page)
               (p-response:pub %peer who con.u)
        ==
      ::
      ++  send-activity
        |=  [u=update con=contact]
        ~>  %spin.['send-activity']
        ^-  (list card)
        ?.  .^(? %gu /(scot %p our.bowl)/activity/(scot %da now.bowl)/$)
          ~
        %-  ~(rep by con.u)
        |=  [field=(pair @tas value) cards=(list card)]
        ?>  ?=(^ q.field)
        ::  do not broadcast empty changes
        ::
        ?:  (is-value-empty q.field)
          cards
        ::
        =/  val=(unit value)  (~(get by con) p.field)
        ?~  val
          [(pass-activity who field) cards]
        ?<  ?=(~ u.val)
        ::NOTE  currently shouldn't happen in practice
        ?.  =(-.q.field -.u.val)  cards
        ?:  =(p.q.field p.u.val)  cards
        ?.  ?=(%set -.q.field)
          [(pass-activity who field) cards]
        =/  diff=(set value)
          (~(dif in p.q.field) ?>(?=(%set -.u.val) p.u.val))
        ?~  diff  cards
        [(pass-activity who p.field set+diff) cards]
      ::
      ++  si-meet
        ^+  si-cor
        ::
        ::  any subscription already active, direct or via resolver
        ::
        ?.  =(~ sag)
          si-cor
        ::  never network-subscribe to our own bot moons -- they never boot,
        ::  so this would retry-loop forever. their profile, if any, comes
        ::  from a %contact-bot-0 poke instead.
        ::
        ?:  (bot-moon who)
          si-cor
        =/  pat  [%v1 %contact ?~(for / /at/(scot:h136 %da wen.for))]
        ::  a foreign moon our vouch store doesn't yet believe is real:
        ::  resolve its profile through its host's /v1/vouch instead of
        ::  watching it directly -- it may never boot.
        ::
        =/  foreign-bot=?
          ?&  ?=(%earl (clan:title who))
              !=(our.bowl (^sein:title who))
              !=(%real (vouch-status who))
          ==
        ?.  foreign-bot
          %_  si-cor
            cor  (pass /contact %agent [who dap.bowl] %watch pat)
            sag  %want
          ==
        =/  host  (^sein:title who)
        %_  si-cor
          cor  %+  pass  /contact/vouch/(scot %p who)
               [%agent [host dap.bowl] %watch /v1/vouch/(scot %p who)]
          sag  %vouch
        ==
      ::
      ++  si-retry
        ^+  si-cor
        ::
        ::XX  this works around a gall/behn bug:
        ::    the timer is identified by the duct.
        ::    it needn't be the same when gall passes our
        ::    card to behn.
        ::
        ?.  (~(has by retry) who)
          si-cor
        =.  retry  (~(del by retry) who)
        si-meet(sag ~)
      ::
      ++  si-drop  si-snub(sas %dead)
      ::
      ++  si-snub
        %_  si-cor
          sag  ~
          cor   ?:  =(~ sag)  cor
                ::  retry is scheduled, cancel the timer
                ::
                ?^  when=(~(get by retry) who)
                  =.  retry  (~(del by retry) who)
                  (pass /retry/(scot %p who)/cancel %arvo %b %rest u.when)
                ::  a live subscription: leave on the wire/dock we
                ::  actually subscribed through
                ::
                ?:  ?=(%vouch sag)
                  %+  pass  /contact/vouch/(scot %p who)
                  [%agent [(^sein:title who) dap.bowl] %leave ~]
                (pass /contact %agent [who dap.bowl] %leave ~)
        ==
      ::
      ++  si-take-vouch
        |=  [=wire =sign:agent:gall]
        ~>  %spin.['si-take-vouch']
        ^+  si-cor
        ?-  -.sign
          %poke-ack   ~|(strange-poke-ack+wire !!)
        ::
          %watch-ack  ~|  strange-watch-ack+wire
                      ?>  ?=(%vouch sag)
                      ?~  p.sign  si-cor
                      %-  (slog 'contact-fail' u.p.sign)
                      =/  wake=@da  (add now.bowl ~m30)
                      =.  retry  (~(put by retry) who wake)
                      %_  si-cor  cor
                        (pass /retry/(scot %p who) %arvo %b %wait wake)
                      ==
        ::
          %kick       ?.  ?=(%vouch sag)  si-cor
                      si-meet(sag ~)
        ::
          %fact       ?+    p.cage.sign  ~|(strange-fact+wire !!)
                          %contact-update-1
                        ::  only the moon's sponsor may speak for it
                        ::
                        ?>  =(src.bowl (^sein:title who))
                        =.  si-cor  (si-hear !<(update q.cage.sign))
                        ::  organic classification: we now have a live
                        ::  answer from the host, so learn it if we
                        ::  didn't already know
                        ::
                        ?.  =(%unknown (vouch-status who))
                          si-cor
                        %_  si-cor  cor
                          %+  pass  /vouch-learn
                          [%agent [our.bowl %vouch] %poke unsafe+vouch-learn+!>([who %bot])]
                        ==
                      ::
                          %vouch-real
                        ?>  =(src.bowl (^sein:title who))
                        =.  cor
                          %+  pass  /vouch-learn
                          [%agent [our.bowl %vouch] %poke unsafe+vouch-learn+!>([who %real])]
                        =/  pat  [%v1 %contact ?~(for / /at/(scot:h136 %da wen.for))]
                        %_  si-cor
                          sag  %want
                          cor  (pass /contact %agent [who dap.bowl] %watch pat)
                        ==
                      ==
        ==
      --
    --
  ::
  ::  +migrate: from :contact-store
  ::
  ::    all known ships, non-default profiles, no subscriptions
  ::
  ++  migrate
    =>  |%
        ++  legacy
          |%
          +$  rolodex   (map ship contact)
          +$  resource  [=entity name=term]
          +$  entity    ship
          +$  contact
            $:  nickname=@t
                bio=@t
                status=@t
                color=@ux
                avatar=(unit @t)
                cover=(unit @t)
                groups=(set resource)
                last-updated=@da
            ==
          --
        --
    ::
    ^+  cor
    =/  bas  /(scot %p our.bowl)/contact-store/(scot %da now.bowl)
    ?.  .^(? gu+(weld bas /$))  cor
    =/  ful  .^(rolodex:legacy gx+(weld bas /all/noun))
    ::
    |^
    cor(rof us, peers them)
    ++  us
      %+  fall
        (bind (~(get by ful) our.bowl) convert)
      *profile
    ::
    ++  them
      ~>  %spin.['them']
      ^-  ^peers
      %-  ~(rep by (~(del by ful) our.bowl))
      |=  [[who=ship con=contact:legacy] =^peers]
      (~(put by peers) who (convert con) ~)
    ::
    ++  convert
      |=  con=contact:legacy
      ~>  %spin.['convert']
      ^-  profile
      %-  profile:from-0
      [last-updated.con con(|6 groups.con)]
    --
  ::
  +|  %implementation
  ::
  ++  init
    =.  wen.rof  now.bowl
    (emit %pass /migrate %agent [our dap]:bowl %poke unsafe+noun+!>(%migrate))
  ::
  ++  load
    |=  old-vase=vase
    ~>  %spin.['load']
    ^+  cor
    |^  =+  !<([old=versioned-state *] old-vase)
        =^  caz-0=(list card)  old
          ?.  ?=(%0 -.old)  [~ old]
          (state-0-to-1 old)
        =.  cor  (emil caz-0)
        =?  old  ?=(%1 -.old)  (state-1-to-2 old)
        =?  cor  ?=(%2 -.old)
          ::  fix incorrectly bunted timestamp for an empty profile
          ::  migrated from v0.
          ::
          ?:  &(=(*@da wen.rof) ?=(~ con.rof))
            (p-commit-self:pub ~)
          cor
        =?  old  ?=(%2 -.old)  (state-2-to-3 old)
        =?  old  ?=(%3 -.old)  (state-3-to-4 old)
        ?>  ?=(%4 -.old)
        =.  state  old
        inflate-io
    ::
    +$  state-0  [%0 rof=$@(~ profile-0:c0) rol=rolodex:c0]
    +$  state-1
      $:  %1
          rof=profile
          =^book
          =^peers
          retry=(map ship @da)  ::  retry sub at time
      ==
    +$  state-2
      $:  %2
          rof=profile
          =^book
          =^peers
          retry=(map ship @da)  ::  retry sub at time
      ==
    +$  state-3
      $:  %3
          rof=profile
          =^book
          =^peers
          last-updated=(list [=kip =time])
          retry=(map ship @da)  ::  retry sub at time
      ==
    +$  versioned-state
      $%  state-4
          state-3
          state-2
          state-1
          state-0
      ==
    ::
    ++  state-3-to-4
      |=  state-3
      ~>  %spin.['state-3-to-4']
      ^-  state-4
      =*  state  +<
      ::  sanitize our nickname
      ::
      =+  nick=(~(get cy con.rof) %nickname %text)
      =?  con.rof  &(?=(^ nick) !(sane-nickname `our.bowl u.nick))
        %+  ~(put by con.rof)  %nickname
        text+(sani-nickname u.nick)
      ::  sanitize peer nicknames
      ::
      =.  state
        %+  roll  ~(tap in ~(key by peers))
        |=  [her=ship =_state]
        =+  far=(~(got by peers) her)
        ::  examine peer nickname and sanitize it if needed
        ::
        ?~  for.far  state
        =+  nick=(~(get cy con.for.far) %nickname %text)
        ?~  nick  state
        ?:  (sane-nickname `her u.nick)  state
        =.  u.nick  (sani-nickname u.nick)
        =.  con.for.far
          %+  ~(put by con.for.far)  %nickname
          text+u.nick
        =.  peers.state
          (~(put by peers.state) her far)
        ::  update the corresponding entry in the contact book, if any.
        ::
        ?~  page=(~(get by book) her)  state
        =.  con.u.page
          %+  ~(put by con.u.page)  %nickname
          text+u.nick
        =.  book.state
          (~(put by book.state) her u.page)
        state
      state(- %4)
    ::
    ++  state-2-to-3
      |=  =state-2
      ~>  %spin.['state-2-to-3']
      ^-  state-3
      [%3 rof book peers ~ retry]:state-2
    ::
    ++  state-1-to-2
      |=  =state-1
      ~>  %spin.['state-1-to-2']
      ^-  state-2
      state-1(- %2)
    ::
    ++  state-0-to-1
      |=  state-0
      ~>  %spin.['state-0-to-1']
      ^-  [(list card) state-1]
      =|  =state-1
      =.  rof.state-1
        ?~(rof *profile (profile:from-0 rof))
      ::  migrate peers. for each peer
      ::  1. leave /epic, if any
      ::  2. subscribe if desired
      ::  3. put into peers
      ::
      =^  caz=(list card)  peers.state-1
        %+  roll  ~(tap by rol)
        |=  [[who=ship foreign-0:c0] caz=(list card) =_peers.state-1]
        ::  leave /epic if any
        ::
        =?  caz  (~(has by wex.bowl) [/epic who dap.bowl])
          :_  caz
          [%pass /epic %agent [who dap.bowl] %leave ~]
        =/  fir=$@(~ profile)
          ?~  for  ~
          (profile:from-0 for)
        ::  no intent to connect
        ::
        ?:  =(~ sag)
          :-  caz
          (~(put by peers) who fir ~)
        :_  (~(put by peers) who fir %want)
        ?:  (~(has by wex.bowl) [/contact who dap.bowl])
          caz
        =/  =path  [%v1 %contact ?~(fir / /at/(scot:h136 %da wen.fir))]
        :_  caz
        [%pass /contact %agent [who dap.bowl] %watch path]
      [caz state-1]
    ::
    ++  inflate-io
      ^+  cor
      =/  cards
        %+  roll  ~(tap by peers)
        |=  [[who=ship foreign] caz=(list card)]
        ::  intent to connect, resubscribe
        ::
        ?:  ?&  =(%want sag)
                !(~(has by wex.bowl) [/contact who dap.bowl])
            ==
          =/  =path  [%v1 %contact ?~(for / /at/(scot:h136 %da wen.for))]
          :_  caz
          [%pass /contact %agent [who dap.bowl] %watch path]
        ::  resolver subscription: re-watch the moon's host
        ::
        =/  =wire  /contact/vouch/(scot %p who)
        ?:  ?&  =(%vouch sag)
                !(~(has by wex.bowl) [wire (^sein:title who) dap.bowl])
            ==
          :_  caz
          :*  %pass  wire  %agent  [(^sein:title who) dap.bowl]  %watch
              /v1/vouch/(scot %p who)
          ==
        caz
      (emil cards)
    --
  ::
  ++  poke
    |=  [=mark =vase]
    ~>  %spin.['poke']
    ^+  cor
    ?+    mark  ~|(bad-mark+mark !!)
        %noun
      ?+  q.vase  !!
        %migrate  migrate
      ==
        $?  %contact-action
            %contact-action-0
            %contact-action-1
        ==
      ?>  =(our src):bowl
      =/  act=action
        ?-  mark
          ::
            %contact-action-1
          !<(action vase)
          ::  upconvert legacy %contact-action
          ::
            ?(%contact-action %contact-action-0)
          =/  act-0  !<(action-0:c0 vase)
          ?.  ?=(%edit -.act-0)
            (to-action act-0)
          ::  v0 %edit needs special handling to evaluate
          ::  groups edit
          ::
          =/  groups=(set $>(%flag value))
            ?~  con.rof  ~
            =+  set=(~(ges cy con.rof) groups+%flag)
            (fall set ~)
          [%self (to-self-edit p.act-0 groups)]
        ==
      =^  kis=(list kip)  cor
        ?-  -.act
          %anon  [[our.bowl]~ p-anon:pub]
          %self  [[our.bowl]~ (p-self:pub p.act)]
          ::  if we add a page for someone who is not a peer,
          ::  we meet them first
          ::
          %page  :-  [p.act]~
                 =?  cor  &(?=(ship p.act) !(~(has by peers) p.act))
                   si-abet:si-meet:(sub p.act)
                 (p-page:pub p.act q.act)
          %edit  [[p.act]~ (p-edit:pub p.act q.act)]
          %wipe  [p.act (p-wipe:pub p.act)]
          %meet  [~ (s-many:sub p.act |=(s=_s-impl:sub si-meet:s))]
          %drop  [~ (s-many:sub p.act |=(s=_s-impl:sub si-drop:s))]
          %snub  [~ (s-many:sub p.act |=(s=_s-impl:sub si-snub:s))]
        ==
      =-  cor(last-updated -)
      %+  roll  kis
      |=  [=kip =_last-updated]
      (~(put ol last-updated) kip now.bowl)
      ::  local: edit a bot moon's contact profile so our own frontend
      ::  renders it, and push it to any foreign resolver subscribers
      ::  watching this moon at /v1/vouch -- see docs/vouch.md.
      ::
      ::  the edit is a merge (+do-edit, same semantics as %self): ~
      ::  deletes a field, absent fields are untouched -- so writers send
      ::  only the fields they mean to change and can never wipe the rest.
      ::  %steward is the only intended writer (its roster %profile action
      ::  is the arbiter of bot data); that can't be enforced here, since
      ::  every local poker arrives as src=our.
      ::
        %contact-bot-0
      ?>  =(our src):bowl
      =+  !<([who=ship mod=contact] vase)
      =/  far=(unit foreign)  (~(get by peers) who)
      =/  old=contact
        ?~  far  *contact
        ?~  for.u.far  *contact
        con.for.u.far
      =/  con=contact  (do-edit old mod)
      ?>  (sane-contact ~ con)
      ::  Like +si-hear, refresh an existing contact page while preserving
      ::  the owner's local overlay. No remote watch will update our own
      ::  bot. An idempotent edit also repairs a pre-upgrade stale page.
      =/  saved=(unit page)  (~(get by book) who)
      =?  cor  ?=(^ saved)
        ?:  =(con.u.saved con)  cor
        (p-commit-edit:pub who con mod.u.saved)
      ?:  =(old con)  cor
      =.  peers
        (~(put by peers) who [`profile`[now.bowl con] ?~(far ~ sag.u.far)])
      =.  last-updated  (~(put ol last-updated) who now.bowl)
      =.  cor  (p-news-0:pub who (contact:to-0 con))
      =.  cor
        (give %fact ~[/v1/vouch/(scot %p who)] contact-update-1+[%full now.bowl con])
      (p-response:pub %peer who con)
    ==
  ::  +peek: scry
  ::
  ::  v0 scries
  ::
  ::  /x/all -> $rolodex:c0
  ::  /x/contact/her=@ -> $@(~ contact-0:c0)
  ::
  ::  v1 scries
  ::
  ::  /x/v1/self -> $contact
  ::  /x/v1/book -> $book
  ::  /x/v1/book/her=@p -> $page
  ::  /x/v1/book/id/cid=@uv -> $page
  ::  /x/v1/all -> $directory
  ::  /x/v1/contact/her=@p -> $contact
  ::  /x/v1/peer/her=@p -> $contact
  ::
  ++  peek
    |=  pat=(pole knot)
    ~>  %spin.['peek']
    %-  peek:un:guard
    ^-  (unit (unit rail))
    ?+    pat  [~ ~]
      ::
        [%x %all ~]
      =/  rol-0=rolodex:c0
        %-  ~(urn by peers)
        |=  [who=ship far=foreign]
        ^-  foreign-0:c0
        =/  mod=contact
          ?~  page=(~(get by book) who)
            ~
          mod.u.page
        (foreign:to-0 (foreign-mod far mod))
      =/  lor-0=rolodex:c0
        ?:  ?=(~ con.rof)  rol-0
        (~(put by rol-0) our.bowl (profile:to-0 rof) ~)
      ``contact-rolodex+lor-0
      ::
        [%x %contact her=@ ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      =/  tac=?(~ contact-0:c0)
        ?:  =(our.bowl u.who)
          ?~(con.rof ~ (contact:to-0 con.rof))
        =+  far=(~(get by peers) u.who)
        ?:  |(?=(~ far) ?=(~ for.u.far))  ~
        (contact:to-0 con.for.u.far)
      ?~  tac  [~ ~]
      ``contact+`contact-0:c0`tac
      ::
        [%x %v1 %self ~]
      ``contact-1+`contact`con.rof
      ::
        [%x %v1 %book ~]
      ``contact-book-0+book
      ::
        [%u %v1 %book her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      ``loob+(~(has by book) u.who)
      ::
        [%x %v1 %book her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      =/  page=(unit page)
        (~(get by book) u.who)
      ``contact-page-0+`^page`(fall page *^page)
      ::
        [%u %v1 %book %id =cid ~]
      ?~  id=(slaw %uv cid.pat)
        [~ ~]
      ``loob+(~(has by book) id+u.id)
      ::
        [%x %v1 %book %id =cid ~]
      ?~  id=(slaw %uv cid.pat)
        [~ ~]
      =/  page=(unit page)
        (~(get by book) id+u.id)
      ``contact-page-0+`^page`(fall page *^page)
      ::
        [%x %v1 %directory ~]
      =|  dir=directory
      ::  export self
      ::
      =.  dir  (~(put by dir) our.bowl [& con.rof ~])
      ::  export all ship contacts
      ::
      =.  dir
        %-  ~(rep by book)
        |=  [[=kip =page] =_dir]
        ?^  kip  dir
        =*  who  kip
        (~(put by dir) who [& page])
      ::  export all peers skipping contacts
      ::
      =.  dir
        %-  ~(rep by peers)
        |=  [[who=ship far=foreign] =_dir]
        ?~  for.far  dir
        ?:  (~(has by dir) who)  dir
        (~(put by dir) who [| con.for.far ~])
      ``contact-directory-0+dir
      ::
        [%x %v1 %changes since=@ ~]
      =+  since=(slav %da since.pat)
      :^  ~  ~
        %contact-changed-contacts
      ^-  (map ship profile)
      %-  ~(rep by peers)
      |=  [[who=ship foreign] out=(map ship profile)]
      ?~  for                  out
      ?:  (lte wen.for since)  out
      (~(put by out) who for)
      ::
        [%x %v2 %changes since=@ ~]
      =+  since=(slav %da since.pat)
      :^  ~  ~
        %contact-changed-pages
      %-  ~(gas by *(map kip [(unit contact) (unit contact)]))
      %+  turn  (~(top ol last-updated) since)
      |=  [=kip @da]
      ^-  [_kip con=(unit contact) mod=(unit contact)]
      :-  kip
      ?:  =(our.bowl kip)  [`con.rof ~]
      :_  (bind (~(get by book) kip) tail)
      ?^  kip  ~
      =+  per=(~(get by peers) kip)
      ?:(?=([~ ^ *] per) `con.for.u.per ~)
      ::
        [%u %v1 %contact her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      ?:  (~(has by book) u.who)
        ``loob+&
      =-  ``loob+-
      ?~  far=(~(get by peers) u.who)
        |
      ?~  for.u.far
        |
      &
      ::
        [%x %v1 %contact her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      ?^  page=(~(get by book) u.who)
        ``contact-1+(contact-uni u.page)
      ?~  far=(~(get by peers) u.who)
        [~ ~]
      ?~  for.u.far
        [~ ~]
      ``contact-1+con.for.u.far
      ::
        [%u %v1 %peer her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      ``loob+(~(has by peers) u.who)
      ::
        [%x %v1 %peer her=@p ~]
      ?~  who=(slaw %p her.pat)
        [~ ~]
      ?~  far=(~(get by peers) u.who)
        [~ ~]
      ``[%unsafe %contact-foreign-0 !>(`foreign`u.far)]
    ==
  ::
  ++  peer
    |=  pat=(pole knot)
    ~>  %spin.['peer']
    ^+  cor
    ?+  pat  ~|(bad-watch-path+pat !!)
      ::
      ::  v0
      [%news ~]  ~|(local-news+src.bowl ?>(=(our src):bowl cor))
      ::
      ::  v1
      ::  a direct watch from .src.bowl is genuine network traffic -- learn
      ::  it real before serving, per +learn-real.
      ::
      [%v1 %contact ~]
      =.  cor  (learn-real src.bowl)
      (p-init:pub ~)
      ::
      [%v1 %contact %at wen=@ ~]
      =.  cor  (learn-real src.bowl)
      (p-init:pub `(slav %da wen.pat))
      [%v1 %news ~]  ~|(local-news+src.bowl ?>(=(our src):bowl cor))
      ::
      ::  bot-moon resolver: a foreign ship asking us (the sponsor) to
      ::  serve, or redirect them off of, one of our moons' profiles.
      ::  see docs/vouch.md.
      ::
      [%v1 %vouch her=@ ~]
      =/  moon  (slav %p her.pat)
      ~|  bad-vouch-watch+moon
      ?>  ?=(%earl (clan:title moon))
      ?>  =(our.bowl (^sein:title moon))
      ?-  (vouch-status moon)
          %bot
        =/  pro=profile
          =/  far  (~(get by peers) moon)
          ?~  far  [now.bowl ~]
          ?~  for.u.far  [now.bowl ~]
          for.u.far
        (give %fact ~ contact-update-1+[%full pro])
      ::
          %real
        =.  cor  (give %fact ~ unsafe+vouch-real+!>(moon))
        (give %kick ~ ~)
      ::
          %unknown
        ~|(%vouch-unknown-moon !!)
      ==
      ::
      [%epic ~]  (give %fact ~ epic+okay)
    ==
  ::
  ++  agent
    |=  [=wire =sign:agent:gall]
    ~>  %spin.['agent']
    ^+  cor
    ?+    wire  ~|(evil-agent+wire !!)
        [%contact ~]
      si-abet:(si-take:(sub src.bowl) wire sign)
      ::
        [%contact %vouch her=@ ~]
      si-abet:(si-take-vouch:(sub (slav %p i.t.t.wire)) wire sign)
      ::
        [%vouch-learn ~]
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  cor
      %-  (slog leaf/"{<wire>} failed" u.p.sign)
      cor
      ::
        [%migrate ~]
      ?>  ?=(%poke-ack -.sign)
      ?~  p.sign  cor
      %-  (slog leaf/"{<wire>} failed" u.p.sign)
      cor
      ::
        [%activity ~]
      cor
      ::
        [%epic ~]
      cor
    ==
  ::
  ++  arvo
    |=  [=wire sign=sign-arvo]
    ~>  %spin.['arvo']
    ^+  cor
    ?+  wire  ~|(evil-vane+wire !!)
      ::
        [%retry her=@p ~]
      ::  XX technically, the timer could fail.
      ::  it should be ok to still retry.
      ::
      ?>  ?=([%behn %wake *] sign)
      =+  who=(slav %p i.t.wire)
      si-abet:si-retry:(sub who)
    ==
  --
--
