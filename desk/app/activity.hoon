::  activity: tracking what's happening and how we alert you
::
::    the main goal of the agent is to keep track of every event you are
::    aware of, and which ones you've read and interacted with. by doing
::    this, we have a centralized place to keep your read state and
::    notifications/alerts in sync.
::
::    at its core, activity is composed of a few key parts:
::      - events: things that happen in other agents
::      - sources: where the events happen or their parents
::      - streams: a collection of all events from a source and its
::           children. each stream represents a source's activity.
::      - reads: metadata about what's been read in this source and all
::           its children
::      - summaries: a summary of the activity in a source, used to
::             display badges, alerts, and counts about unread events
::      - volume settings: how should we badge/alert/notify you about
::         each event type
::
::    this means that the streams form a tree structure.
::      - base: the root of the tree, where all events are stored
::        - group
::          - channel
::            - thread
::        - dm
::          - dm-thread
::        - contact
::
::    with this structure that means that data flows upwards from the
::    leaves to the root, and that we can easily keep the read state
::    in sync by propagating read data up. similarly we can have a feed
::    of events at any point in the tree, because the children's events
::    are always included in the parent's stream.
::
::    to make sure we stay in sync, we always process sources in leaf-
::    first order, aka threads/dm-threads first, then channels, then
::    groups, then dms, and then finally the base. this way we can
::    always be sure that we have the most up-to-date information about
::    the children and save ourselves from having to do extra work.
::
::
/-  a=activity, av=activity-ver, c=channels, cv=channels-ver,
    ch=chat, gv=groups-ver, nv=notes
/+  *activity, ac=activity-conv, ch-utils=channel-utils, v=volume,
    aj=activity-json, imp=import-aid
/+  default-agent, verb, dbug, logs
::
=/  verbose  |
=>
  |%
  +$  card  card:agent:gall
  ::
  +$  current-state
    $:  %11
        allowed=notifications-allowed:v10:av
        =indices:v10:av
        =activity:v10:av
        =volume-settings:v10:av
    ==
  --
::
=|  current-state
=*  state  -
::
::NOTE  setting this to true causes some parts of state & update management to
::      take shortcuts, which we want to do during initial migration/import.
::      shouldn't be set to true outside of calls to +migrate.
=/  importing=?  |
::
%-  agent:dbug
%^  verb  |  %warn
^-  agent:gall
::
=<
  |_  =bowl:gall
  +*  this  .
      def   ~(. (default-agent this %|) bowl)
      log   ~(. logs [bowl /logs])
      cor   ~(. +> [bowl ~])
  ::
  ++  on-init
    =^  cards  state
      abet:init:cor
    [cards this]
  ::
  ++  on-save  !>(state)
  ::
  ++  on-load
    |=  =vase
    ^-  (quip card _this)
    =^  cards  state
      abet:(load:cor vase)
    [cards this]
  ::
  ++  on-poke
    |=  [=mark =vase]
    ^-  (quip card _this)
    =^  cards  state
      abet:(poke:cor mark vase)
    [cards this]
  ::
  ++  on-watch
    |=  =path
    ^-  (quip card _this)
    =^  cards  state
      abet:(watch:cor path)
    [cards this]
  ::
  ++  on-arvo    on-arvo:def
  ++  on-agent   on-agent:def
  ++  on-peek    peek:cor
  ++  on-leave   on-leave:def
  ++  on-fail
    |=  [=term =tang]
    ^-  (quip card _this)
    :_  this
    [(~(on-fail logs bowl /logs) term tang)]~
  --
|_  [=bowl:gall cards=(list card)]
+*  log   ~(. logs [bowl /logs])
++  abet  [(flop cards) state]
++  cor   .
++  emit  |=(=card cor(cards [card cards]))
++  emil  |=(caz=(list card) cor(cards (welp (flop caz) cards)))
++  give  |=(=gift:agent:gall (emit %give gift))
++  from-self  =(our src):bowl
::
++  init
  ^+  cor
  (emit %pass /migrate %agent [our.bowl dap.bowl] %poke noun+!>(%migrate))
::
++  load
  |^  |=  =vase
  ^+  cor
  ?:  ?=([%0 *] q.vase)  init
  =+  !<(old=versioned-state vase)
  =?  old  ?=(%1 -.old)  (state-1-to-2 old)
  =?  cor  ?=(%2 -.old)
    (emit %pass /clean-keys %agent [our.bowl dap.bowl] %poke noun+!>(%clean-keys))
  =?  old  ?=(%2 -.old)  (state-2-to-3 old)
  =?  old  ?=(%3 -.old)  (state-3-to-4 old)
  =?  old  ?=(%4 -.old)  (state-4-to-5 old)
  =?  old  ?=(%5 -.old)  (state-5-to-6 old)
  =?  cor  ?=(%6 -.old)
    (emit %pass /adjust-old-default %agent [our.bowl dap.bowl] %poke noun+!>(%adjust-old-default))
  =?  old  ?=(%6 -.old)  [%7 +.old]
  =?  cor  ?=(%7 -.old)
    (emit %pass /fix-init-unreads %agent [our.bowl dap.bowl] %poke noun+!>(%fix-init-unreads))
  =?  old  ?=(%7 -.old)
    ::  insert missing volume defaults to %base
    ::
    =/  base-volume=volume-map:v8:av
      (~(gut by volume-settings.old) [%base ~] *volume-map:v7:av)
    =/  =volume-settings:v8:av
      %+  ~(put by `volume-settings:v8:av`volume-settings.old)  [%base ~]
      (~(uni by *volume-map:v8:av) base-volume)
    =.  allowed.old  %all
    :*  %8
        allowed.old
        indices.old
        activity.old
        volume-settings
    ==
  =?  cor  ?=(%8 -.old)
    ::  kick all deprecated subscriptions
    %-  emil
    %+  roll  ~(tap by sup.bowl)
    |=  [[* [=ship =path]] caz=(list card)]
    ?~  path  caz
    ?:  ?=(%v4 i.path)  caz
    :_  caz
    [%give %kick ~[path] ~]
  =?  old  ?=(%8 -.old)
    old(- %9)
  =?  old  ?=(%9 -.old)
    ::  insert missing volume defaults to %base
    ::
    =/  base-volume=volume-map:v9:av
      (~(gut by volume-settings.old) [%base ~] default-volumes:v8:av)
    =/  =volume-settings:v9:av
      %+  ~(put by `volume-settings:v9:av`volume-settings.old)  [%base ~]
      (~(uni by default-volumes:v9:av) base-volume)
    =.  allowed.old  %all
    old(- %10, volume-settings volume-settings)
  =?  old  ?=(%10 -.old)
    ::  the note volume keys are deliberately NOT seeded into stored
    ::  maps: +get-volume mirrors a map's %post entry when they're
    ::  absent, which respects existing muted or boosted settings
    ::  (seeding the loud defaults would override a muted %base).
    ::  v10 drops the unused reads field from activity-summary, so the
    ::  stored summaries need reshaping.
    ::
    =/  =activity:v10:av
      %-  ~(run by activity.old)
      |=  sum=activity-summary:v9:av
      ^-  activity-summary:v10:av
      [newest.sum count.sum notify-count.sum notify.sum unread.sum children.sum]
    old(- %11, activity activity)
  ?>  ?=(%11 -.old)
  =.  state  old
  refresh-all-summaries
  ::
  +$  versioned-state
    $%  state-11
        state-10
        state-9
        state-8
        state-7
        state-6
        state-5
        state-4
        state-3
        state-2
        state-1
    ==
  +$  state-11  current-state
  +$  state-10
    $:  %10
        allowed=notifications-allowed:v9:av
        =indices:v9:av
        =activity:v9:av
        =volume-settings:v9:av
    ==
  +$  state-9
    $:  %9
        allowed=notifications-allowed:v8:av
        =indices:v8:av
        =activity:v8:av
        =volume-settings:v8:av
    ==
  +$  state-8
    $:  %8
        allowed=notifications-allowed:v8:av
        =indices:v8:av
        =activity:v8:av
        =volume-settings:v8:av
    ==
  +$  state-7
    $:  %7
        allowed=notifications-allowed:v7:av
        =indices:v7:av
        =activity:v7:av
        =volume-settings:v7:av
    ==
  +$  state-6  _%*(. *state-4 - %6)
  +$  state-5  _%*(. *state-4 - %5)
  +$  state-4
    $:  %4
        allowed=notifications-allowed:v4:av
        =indices:v4:av
        =activity:v4:av
        =volume-settings:v4:av
    ==
  +$  state-3
    $:  %3
        allowed=notifications-allowed:v3:av
        =indices:v3:av
        =activity:v3:av
        =volume-settings:v3:av
    ==
  +$  state-2
    $:  %2
        allowed=notifications-allowed:v2:av
        =indices:v2:av
        =activity:v2:av
        =volume-settings:v2:av
    ==
  +$  state-1
    [%1 =indices:v3:av =activity:v2:av =volume-settings:v3:av]
  ::
  ++  state-5-to-6
    |=  old=state-5
    ~>  %spin.['state-5-to-6']
    ^-  state-6
    =/  [=indices:v5:av =activity:v5:av]
      (sync-reads-5 indices.old activity.old volume-settings.old)
    :*  %6
        allowed.old
        indices
        activity
        volume-settings.old
    ==
  ++  state-4-to-5
    |=  old=state-4
    ~>  %spin.['state-4-to-5']
    ^-  state-5
    :*  %5
        allowed.old
        indices.old
        activity.old
        volume-settings.old
    ==
  ++  indices-4-to-5
    |=  =indices:v4:av
    ~>  %spin.['indices-4-to-5']
    ^-  indices:v4:av
    %+  ~(jab by indices)  [%base ~]
    |=  =index:v4:av
    =.  stream.index
      %+  run:on-event:a  stream.index
      |=  =event:v4:av
      event(child &)
    index
  ++  state-3-to-4
    |=  old=state-3
    ~>  %spin.['state-3-to-4']
    ^-  state-4
    =/  new-indices  (indices-3-to-4 indices.old)
    :*  %4
        allowed.old
        new-indices
        (activity-3-to-4 indices.old volume-settings.old)
        volume-settings.old
    ==
  ++  indices-3-to-4
    |=  =indices:v3:av
    ~>  %spin.['indices-3-to-4']
    ^-  indices:v4:av
    (~(run by indices) |=([=stream:v3:av =reads:v3:av] [stream reads *@da]))
  ++  activity-3-to-4
    |=  [=indices:v3:av vs=volume-settings:v3:av]
    ~>  %spin.['activity-3-to-4']
    ^-  activity:v4:av
    ::NOTE this used to perform a conversion using utility function
    ::     that only takes the current version types. we bunt here,
    ::     relying on summaries refresh performed during +on-load.
    *activity:v4:av
  ++  state-2-to-3
    |=  old=state-2
    ~>  %spin.['state-2-to-3']
    ^-  state-3
    :*  %3
        allowed.old
        indices.old
        ~  ::  this will just get re-derived when we do v3 -> v4
        volume-settings.old
    ==
  ++  state-1-to-2
    |=  old=state-1
    ~>  %spin.['state-1-to-2']
    ^-  state-2
    [%2 %all +.old]
  --
::
++  scry-path
  |=  [=dude:gall =path]
  ~>  %spin.['scry-path']
  %+  welp
  /(scot %p our.bowl)/[dude]/(scot %da now.bowl)
  path
++  get-seat
  |=  [=flag:gv =ship]
  ~>  %spin.['get-seat']
  ^-  (unit seat:v7:gv)
  =/  base-path
    (scry-path %groups /)
  =>  [flag=flag ship=ship base-path=base-path seat=seat:v7:gv ..zuse]  ~+
  =/  groups-running
    .^(? %gu (weld base-path /$))
  ?.  groups-running  ~
  =/  group-exists
    .^(? %gu (weld base-path /groups/(scot %p p.flag)/[q.flag]))
  ?.  group-exists  ~
  .^  (unit seat)  %gx
    %+  weld  base-path
    /groups/(scot %p p.flag)/[q.flag]/seats/(scot %p ship)/noun
  ==
++  poke
  |=  [=mark =vase]
  ~>  %spin.['poke']
  ^+  cor
  ?>  from-self
  ?+  mark  ~|(bad-poke+mark !!)
      %noun
    ?+  q.vase  ~|(bad-poke+mark !!)
      %refresh-activity  refresh-all-summaries
      %clean-keys  correct-dm-keys
      %fix-init-unreads  fix-init-unreads
      %show-orphans  (drop-orphans &)
      %drop-orphans  (drop-orphans |)
      %adjust-old-default  adjust-old-default
    ::
        %migrate
      =.  state  *current-state
      =.  allowed  %all
      migrate
    ==
  ::
      %activity-action-2
    =+  !<(=action:v10:av vase)
    ?-  -.action
      %add      (add-event +.action)
      %bump     (bump +.action)
      %clear-group-invites  clear-group-invites
      %del      (del-source +.action)
      %del-event  (del-event +.action)
      %read     (read ~[source.action] read-action.action)
      %adjust   (adjust +.action)
      %allow-notifications  (allow +.action)
    ==
  ::
      %activity-action-1
    =+  !<(=action:v9:av vase)
    $(+< activity-action-2+!>(`action:v10:av`action))
  ::
      %activity-action
    =+  !<(=action:v8:av vase)
    $(+< activity-action-1+!>(`action:v9:av`action))
  ::
      %egg-any
    =/  =egg:gall  (latest:egg-aid:gall !<(egg-any:gall vase))
    ?.  ?=(%live -.egg)
      ~&  [dap.bowl %egg-not-live]
      cor
    =/  bak
      (load -:!>(*versioned-state:load) +>.old-state.egg)
    ::  restore volume settings, but keep any we've explicitly set ourselves,
    ::  and restore activity summaries & read/bump status
    ::
    =.  allowed          allowed:bak
    =.  volume-settings  (~(uni by volume-settings:bak) volume-settings)
    =.  activity         (~(uni by activity:bak) activity)
    =.  indices
      %.  indices
      %~  uni  by
      %-  ~(run by indices:bak)
      |=  index:a
      ^-  index:a
      :_  [[floor.reads ~] bump]
      ?~  hed=(ram:on-event:a stream)
        *stream:a
      (put:on-event:a *stream:a u.hed)
    (emil (prod-next:imp [our dap]:bowl))
  ==
::
++  watch
  |=  =(pole knot)
  ~>  %spin.['watch']
  ^+  cor
  ?+  pole  ~|(bad-watch-path+pole !!)
    [?(%v4 %v5 %v6) ~]                 ?>(from-self cor)
    [?(%v4 %v5 %v6) %unreads ~]        ?>(from-self cor)
    [?(%v4 %v5 %v6) %reads ~]          ?>(from-self cor)
    [?(%v4 %v5 %v6) %notifications ~]  ?>(from-self cor)
  ==
::
++  peek
  |=  =(pole knot)
  ~>  %spin.['peek']
  ^-  (unit (unit cage))
  ?+    pole  [~ ~]
      [%x ver=?(%v4 %v5 %v6) ~]
    =/  =full-info:a
      [indices activity volume-settings]
    =/  legacy=full-info:a
      full-info(activity (deduct-notes-activity activity.full-info))
    ?-    ver.pole
        %v4
      ``activity-full-4+!>((v8:full-info:v9:ac (v9:full-info:v10:ac legacy)))
    ::
        %v5
      ``activity-full-5+!>((v9:full-info:v10:ac legacy))
    ::
        %v6
      ``activity-full-6+!>(`full-info:v10:av`full-info)
    ==
  ::
  ::  /all: unified feed (equality of opportunity)
  ::
      [%x ver=?(%v4 %v5 %v6) %all ~]
    =/  =stream:a  stream:base
    ?-    ver.pole
        %v4
      ``activity-stream+!>((v8:stream:v9:ac (v9:stream:v10:ac stream)))
    ::
        %v5
      ``activity-stream-1+!>((v9:stream:v10:ac stream))
    ::
        %v6
      ``activity-stream-2+!>(`stream:v10:av`stream)
    ==
  ::
      [%x ver=?(%v4 %v5 %v6) %all count=@ start=?(~ [u=@ ~])]
    =/  start
      ?~  start.pole  now.bowl
      ?^  tim=(slaw %ud u.start.pole)  u.tim
      (slav %da u.start.pole)
    =/  count  (slav %ud count.pole)
    =/  =stream:a
      (gas:on-event:a *stream:a (bat:ex-event:a stream:base `start count))
    ?-    ver.pole
        %v4
      ``activity-stream+!>((v8:stream:v9:ac (v9:stream:v10:ac stream)))
    ::
        %v5
      ``activity-stream-1+!>((v9:stream:v10:ac stream))
    ::
        %v6
      ``activity-stream-2+!>(`stream:v10:av`stream)
    ==
  ::
      [%x ver=?(%v5 %v6 %v7) %feed %init count=@ ~]
    =/  start  now.bowl
    =/  count  (slav %ud count.pole)
    =/  all  (feed %all start count)
    =/  mentions  (feed %mentions start count)
    =/  replies  (feed %replies start count)
    =/  =feed-init:a
      :*  feed.all
          feed.mentions
          feed.replies
        ::
          %-  ~(uni by summaries.all)
          %-  ~(uni by summaries.mentions)
          summaries.replies
      ==
    =/  legacy=feed-init:a
      feed-init(summaries (deduct-notes-activity summaries.feed-init))
    ?-    ver.pole
        %v5
      ``activity-feed-init-5+!>((v8:feed-init:v9:ac (v9:feed-init:v10:ac legacy)))
    ::
        %v6
      ``activity-feed-init-6+!>((v9:feed-init:v10:ac legacy))
    ::
        %v7
      ``activity-feed-init-7+!>(`feed-init:v10:av`feed-init)
    ==
  ::
      [%x ver=?(%v5 %v6 %v7) %feed type=?(%all %mentions %replies) count=@ start=?(~ [u=@ ~])]
    =/  start
      ?~  start.pole  now.bowl
      ?^  tim=(slaw %ud u.start.pole)  u.tim
      (slav %da u.start.pole)
    =/  count  (slav %ud count.pole)
    =/  =feed:a  (feed type.pole start count)
    =/  legacy=feed:a
      feed(summaries (deduct-notes-activity summaries.feed))
    ?-    ver.pole
        %v5
      ``activity-feed-5+!>((v8:feed:v9:ac (v9:feed:v10:ac legacy)))
    ::
        %v6
      ``activity-feed-6+!>((v9:feed:v10:ac legacy))
    ::
        %v7
      ``activity-feed-7+!>(`feed:v10:av`feed)
    ==
  ::
  ::  /each: unified feed (equality of outcome)
  ::TODO  want to be able to filter for specific events kind too, but that will
  ::      suffer from the "search range" "problem", where we want .count to
  ::      mean entries trawled, not entries returned...
  ::
      [%x ver=?(%v5 %v6 %v7) %each start=@ count=@ ~]
    =/  start  (slav %da start.pole)
    =/  count  (slav %ud count.pole)
    =/  filtered=stream:a
      %-  ~(rep by indices)
      |=  [[=source:a =stream:a *] out=stream:a]
      ^+  out
      (gas:on-event:a out (tab:on-event:a stream `start count))
    ?-    ver.pole
        %v5
      ``activity-stream+!>((v8:stream:v9:ac (v9:stream:v10:ac filtered)))
    ::
        %v6
      ``activity-stream-1+!>((v9:stream:v10:ac filtered))
    ::
        %v7
      ``activity-stream-2+!>(`stream:v10:av`filtered)
    ==
  ::
  ::  /indexed: per-index
  ::
      [%x ver=?(%v5 %v6 %v7) %indexed concern=?([%channel nk=kind:cv ns=@ nt=@ gs=@ gt=@ rest=*] [%dm whom=@ rest=*])]
    =/  =source:a
      ?-  -.concern.pole
          %dm
        :-  %dm
        ?^  ship=(slaw %p whom.concern.pole)
          [%ship u.ship]
        [%club (slav %uv whom.concern.pole)]
      ::
          %channel
        =,  concern.pole
        [%channel [nk (slav %p ns) nt] [(slav %p gs) gt]]
      ==
    =/  rest=(^pole knot)
      ?-  -.concern.pole
        %dm       rest.concern.pole
        %channel  rest.concern.pole
      ==
    ?~  dice=(~(get by indices) source)  [~ ~]
    ?+  rest  ~
        ~
      ?-    ver.pole
          %v5
        ``activity-stream+!>((v8:stream:v9:ac (v9:stream:v10:ac stream.u.dice)))
      ::
          %v6
        ``activity-stream-1+!>((v9:stream:v10:ac stream.u.dice))
      ::
          %v7
        ``activity-stream-2+!>(`stream:v10:av`stream.u.dice)
      ==
    ::
        [start=@ count=@ ~]
      =/  start  (slav %da start.rest)
      =/  count  (slav %ud count.rest)
      =/  ls  (tab:on-event:a stream.u.dice `start count)
      =/  =stream:a  (gas:on-event:a *stream:a ls)
      ?-    ver.pole
          %v5
        ``activity-stream+!>((v8:stream:v9:ac (v9:stream:v10:ac stream)))
      ::
          %v6
        ``activity-stream-1+!>((v9:stream:v10:ac stream))
      ::
          %v7
        ``activity-stream-2+!>(`stream:v10:av`stream)
      ==
    ==
  ::  /event: individual events
  ::
      [%u ver=?(%v4 %v5 %v6) %event id=@ ~]
    ``loob+!>((has:on-event:a stream:base (slav %da id.pole)))
  ::
      [%x ver=?(%v4 %v5 %v6) %event id=@ ~]
    =/  =time-event:a
      [id.pole (got:on-event:a stream:base (slav %da id.pole))]
    =/  time-event-9=(unit time-event:v9:av)
      (v9:time-event:v10:ac time-event)
    ?-    ver.pole
        %v4
      ?~  time-event-8=(biff time-event-9 v8:time-event:v9:ac)  ~
      ``activity-event+!>(u.time-event-8)
    ::
        %v5
      ?~  time-event-9  ~
      ``activity-event-1+!>(u.time-event-9)
    ::
        %v6
      ``activity-event-2+!>(`time-event:v10:av`time-event)
    ==
  ::
      [%x ver=?(%v4 %v5 %v6) %activity ~]
    =/  stripped=activity:a  (strip-threads activity)
    =/  legacy=activity:a  (deduct-notes-activity stripped)
    ?-    ver.pole
        %v4
      ``activity-summary-4+!>((v8:activity:v9:ac (v9:activity:v10:ac legacy)))
    ::
        %v5
      ``activity-summary-5+!>((v9:activity:v10:ac legacy))
    ::
        %v6
      ``activity-summary-6+!>(`activity:v10:av`stripped)
    ==
  ::
      [%x %v6 %activity %full ~]
    ``activity-summary-6+!>(`activity:v10:av`activity)
  ::
      [%x ver=?(%v4 %v5) %activity %full ~]
    =/  legacy=activity:a  (deduct-notes-activity activity)
    ?-    ver.pole
        %v4
      ``activity-summary-4+!>((v8:activity:v9:ac (v9:activity:v10:ac legacy)))
    ::
        %v5
      ``activity-summary-5+!>((v9:activity:v10:ac legacy))
    ==
  ::
      [%x ver=?(%v4 %v5 %v6) %activity %threads host=@ group=@ kind=?(%chat %heap %diary) ship=@ name=@ ~]
    =/  =flag:gv  [(slav %p host.pole) group.pole]
    =/  =nest:c  [kind.pole (slav %p ship.pole) name.pole]
    =/  =source:a  [%channel nest flag]
    =/  sum  (~(got by activity) source)
    =/  threads=activity:a
      %+  roll
        ~(tap in children.sum)
      |=  [=source:a out=activity:a]
      (~(put by out) source (~(got by activity) source))
    ?-    ver.pole
        %v4
      ``activity-summary-4+!>((v8:activity:v9:ac (v9:activity:v10:ac threads)))
    ::
        %v5
      ``activity-summary-5+!>((v9:activity:v10:ac threads))
    ::
        %v6
      ``activity-summary-6+!>(`activity:v10:av`threads)
    ==
  ::
  ::  /notes: per-note summaries for a notebook
  ::
      [%x %v6 %activity %notes host=@ name=@ ~]
    =/  =flag:nv  [(slav %p host.pole) name.pole]
    =/  notes=activity:a
      %-  ~(rep by activity)
      |=  [[=source:a sum=activity-summary:a] out=activity:a]
      ?.  ?=(%note -.source)  out
      ?.  =(flag notebook.source)  out
      (~(put by out) source sum)
    ``activity-summary-6+!>(`activity:v10:av`notes)
  ::
      [%x ver=?(%v4 %v5 %v6) %activity %dm-threads id=@ ~]
    =/  ship  (slaw %p id.pole)
    =/  club  (slaw %uv id.pole)
    =/  =source:a
      :-  %dm
      ?~  ship
        ?~  club  ~|("bad dm thread source: {<pole>}" !!)
        club/u.club
      ship/u.ship
    =/  sum  (~(got by activity) source)
    =/  threads=activity:a
      %+  roll
        ~(tap in children.sum)
      |=  [=source:a out=activity:a]
      (~(put by out) source (~(got by activity) source))
    ?-    ver.pole
        %v4
      ``activity-summary-4+!>((v8:activity:v9:ac (v9:activity:v10:ac threads)))
    ::
        %v5
      ``activity-summary-5+!>((v9:activity:v10:ac threads))
    ::
        %v6
      ``activity-summary-6+!>(`activity:v10:av`threads)
    ==
  ::
      [%x %v4 %activity %unreads ~]
    =/  unreads=(list [=source:a =activity-summary:a])
      %+  skim
        ~(tap by activity)
      |=  [=source:a as=activity-summary:a]
      ?.  |(?=(%thread -.source) ?=(%dm-thread -.source))
        (gth count.as 0)
      (gth notify-count.as 0)
    =/  pairs=(list [source:v8:av activity-summary:v8:av])
      %+  murn
        unreads
      |=  [=source:a =activity-summary:a]
      ^-  (unit [source:v8:av activity-summary:v8:av])
      ?~  src=(v9:source:v10:ac source)  ~
      `[u.src (v8:activity-summary:v9:ac (v9:activity-summary:v10:ac activity-summary))]
    ``activity-summary-pairs-4+!>(pairs)
  ::
      [%x %v4 %activity %notified ~]
    =/  notified=(list [source:a activity-summary:a])
      %+  skim
        ~(tap by activity)
      |=  [=source:a as=activity-summary:a]
      notify.as
    =/  pairs=(list [source:v8:av activity-summary:v8:av])
      %+  murn
        notified
      |=  [=source:a =activity-summary:a]
      ^-  (unit [source:v8:av activity-summary:v8:av])
      ?~  src=(v9:source:v10:ac source)  ~
      `[u.src (v8:activity-summary:v9:ac (v9:activity-summary:v10:ac activity-summary))]
    ``activity-summary-pairs-4+!>(pairs)
  ::
      [%x ver=?(%v4 %v5 %v6) %volume-settings ~]
    ?-    ver.pole
        %v4
      ``activity-settings+!>((v8:volume-settings:v9:ac (v9:volume-settings:v10:ac volume-settings)))
    ::
        %v5
      ``activity-settings-1+!>((v9:volume-settings:v10:ac volume-settings))
    ::
        %v6
      ``activity-settings-2+!>(`volume-settings:v10:av`volume-settings)
    ==
  ::
      [%x ?(%v4 %v5 %v6) %notifications-allowed ~]
    ``activity-allowed+!>(`notifications-allowed:v8:av`allowed)
  ::
      [%x ver=?(%v4 %v5 %v6) %activity %changes since=@ ~]
    =/  since=time  (slav %da since.pole)
    =/  summaries=activity:a
      %-  ~(gas by *activity:a)
      %+  skim
        ~(tap by activity)
      |=  [=source:a as=activity-summary:a]
      (gte newest.as since)
    =/  legacy=activity:a  (deduct-notes-activity summaries)
    ?-    ver.pole
        %v4
      ``activity-summary-4+!>((v8:activity:v9:ac (v9:activity:v10:ac legacy)))
    ::
        %v5
      ``activity-summary-5+!>((v9:activity:v10:ac legacy))
    ::
        %v6
      ``activity-summary-6+!>(`activity:v10:av`summaries)
    ==
  ::
      ::  deprecated
      [%x %volume-settings ~]
    $(+< [%x %v4 +.pole])
  ::
      ::  deprecated
      [%x %notifications-allowed ~]
    $(+< `path`[%x %v4 +.pole])

  ==
::
++  feed
  |=  [type=?(%all %mentions %replies) start=time-id:a count=@ud]
  ~>  %spin.['feed']
  |^
  ^-  feed:a
  =-
    :-  happenings
    %+  roll
      happenings
    |=  [bn=activity-bundle:a acc=activity:a]
    (~(put by acc) source.bn (~(gut by activity) source.bn *activity-summary:a))
  ::  if start is now, need to increment to make sure we include latest
  ::  event if that event somehow has now as its time
  =/  real-start  ?:(=(start now.bowl) +(start) start)
  %^  (dop:ex-event:a out)
      stream:base
    [~ count ~ ~]
  |=  [acc=out =time =event:a]
  ^-  [(unit event:a) ? out]
  ?:  =(limit.acc 0)  [~ & acc]
  ::  we only care about events older than start
  :+  ~  |
  ?:  (gth time real-start)  acc
  =/  =source:a  (source:evt -.event)
  ?.  (~(has by indices) source)  acc
  =/  src-info=[latest=time-id:a added=?]
    ?^  stored=(~(get by sources.acc) source)  u.stored
    :_  |
    ?~  new=(ram:on-event:a stream:(get-index source))
      ::  should never happen but -\_(ツ)_/-
      (sub start 1)
    -.u.new
  =.  sources.acc  (~(put by sources.acc) source src-info)
  ::  we only care about posts/replies events that are notified, and we
  ::  don't want to include events from sources whose latest event is
  ::  after the start so we always get "new" sources when paging
  ?.  ?&  ?|(notified.event ?=(%contact -<.event))
          (lth latest.src-info start)
          ?=  $?  %post  %reply  %react
                  %dm-post  %dm-reply  %dm-react
                  %flag-post  %flag-reply  %group-ask
                  %contact  %note-create  %note-edit
              ==
            -<.event
      ==
    acc
  =/  mention=(unit activity-bundle:a)
    ?.  |(?=(%all type) ?=(%mentions type))  ~
    =/  is-mention
      ?+  -<.event  |
        %post  mention.event
        %reply  mention.event
        %dm-post  mention.event
        %dm-reply  mention.event
      ==
    ?.  is-mention  ~
    `[source time ~[[time event]]]
  ?^  mention
    :-  sources.acc
    [(sub limit.acc 1) (snoc happenings.acc u.mention) collapsed.acc]
  =/  contact-bundle=(unit activity-bundle:a)
    ?.  ?=(%all type)  ~
    ?.  ?=(%contact -<.event)  ~
    `[source time ~[[time event]]]
  ?^  contact-bundle
    :-  sources.acc
    [(sub limit.acc 1) (snoc happenings.acc u.contact-bundle) collapsed.acc]
  =/  care
    ?|  ?=(%all type)
        &(?=(%replies type) ?=(?(%reply %dm-reply) -<.event))
    ==
  ::  make sure we care, haven't added this source, and haven't collapsed
  ::  this event already
  ?.  ?&  care
          ?!(added:(~(got by sources.acc) source))
          !(~(has in collapsed.acc) time)
      ==
    acc
  =/  top  (top-messages source stream:(get-index source))
  ::  collapsed is a set of event ids that we've already included in the feed
  ::  and so should be ignored
  =/  collapsed
    (~(gas in collapsed.acc) (turn top head))
  :-  (~(put by sources.acc) source src-info(added &))
  ?~  top  +.acc
  [(sub limit.acc 1) (snoc happenings.acc [source time.i.top top]) collapsed]
  ::
  +$  out
    $:  sources=(map source:a [latest=time-id:a added=?])
        limit=@ud
        happenings=(list activity-bundle:a)
        collapsed=(set time-id:a)
    ==
  --
++  recent-messages-amount  6
++  top-messages
  |=  [=source:a =stream:a]
  ~>  %spin.['top-messages']
  |^
  ^-  (list time-event:a)
  =-  msgs
  %^  (dop:ex-event:a out)  stream  [recent-messages-amount ~]
  |=  [acc=out [=time =event:a]]
  ?:  =(limit.acc 0)  [~ & acc]
  ?:  child.event  [~ | acc]
  ?.  ?=  $?  %post  %reply  %react
              %dm-post  %dm-reply  %dm-react
              %flag-post  %flag-reply  %group-ask
              %contact  %note-create  %note-edit
          ==
        -<.event
    [~ | acc]
  =/  is-mention
    ?+  -<.event  |
      %post  mention.event
      %reply  mention.event
      %dm-post  mention.event
      %dm-reply  mention.event
    ==
  ?:  is-mention  [~ | acc]
  [~ | [(sub limit.acc 1) (snoc msgs.acc [time event])]]
  ::
  +$  out
    $:  limit=@ud
        msgs=(list time-event:a)
    ==
  --
::
++  strip-threads
  |=  =activity:a
  ~>  %spin.['strip-threads']
  %-  ~(rep by activity)
  |=  [[=source:a as=activity-summary:a] out=activity:a]
  ?:  ?=(?(%thread %dm-thread) -.source)  out
  (~(put by out) source as)
++  base
  ~>  %spin.['base']
  ^-  index:a
  (~(got by indices) [%base ~])
++  get-index
  |=  =source:a
  ~>  %spin.['get-index']
  (~(gut by indices) source *index:a)
::  legacy (v4/v5) consumers never see note or notebook sources, but
::  note counts are rolled up into their group and base summaries.
::  Deduct them before down-converting so old clients don't show
::  badges they can't inspect or clear. Notebook sources have no
::  events of their own, so a notebook summary's counts are exactly
::  its notes' contribution to the rollup.
::
++  note-deductions
  ^-  (list [group=(unit flag:gv) count=@ud notify-count=@ud])
  %+  murn  ~(tap by activity)
  |=  [=source:a sum=activity-summary:a]
  ^-  (unit [(unit flag:gv) @ud @ud])
  ?.  ?=(%notebook -.source)  ~
  ?:  &(=(0 count.sum) =(0 notify-count.sum))  ~
  `[group.source count.sum notify-count.sum]
::
++  deduct-notes-summary
  |=  $:  deds=(list [group=(unit flag:gv) count=@ud notify-count=@ud])
          =source:a
          sum=activity-summary:a
      ==
  ^+  sum
  ?.  ?=(?(%base %group) -.source)  sum
  =/  adj=_sum
    %+  roll  deds
    |=  [[group=(unit flag:gv) count=@ud notify-count=@ud] out=_sum]
    ?.  ?|  ?=(%base -.source)
            =(`flag.source group)
        ==
      out
    %=  out
      count         (sub count.out (min count.out count))
      notify-count  (sub notify-count.out (min notify-count.out notify-count))
    ==
  ::  if the deduction removed the last notifying unread, clear the
  ::  notify flag too — legacy clients light dots off the boolean
  ?:  =(notify-count.adj notify-count.sum)  adj
  adj(notify &(notify.adj (gth notify-count.adj 0)))
::
++  deduct-notes-activity
  |=  ac=activity:a
  ^-  activity:a
  =/  deds  note-deductions
  ?:  =(~ deds)  ac
  %-  ~(urn by ac)
  |=  [=source:a sum=activity-summary:a]
  (deduct-notes-summary deds source sum)
::
++  deduct-notes-update
  |=  =update:a
  ^-  update:a
  ?+    -.update  update
      %activity
    update(activity (deduct-notes-activity activity.update))
  ::
      %read
    %=  update
      activity-summary
        (deduct-notes-summary note-deductions [source activity-summary]:update)
    ==
  ==
::
++  give-update
  |=  $:  =update:a
        $=  dist
        $%  [%hose path=~]
            [%both =path]
            [%only =path]
        ==
      ==
  ~>  %spin.['give-update']
  ^+  cor
  =/  [v4-paths=(list path) v5-paths=(list path) v6-paths=(list path)]
    =/  v4-hose=(list path)  ~[/v4]
    =/  v4-only=(list path)  ~[[%v4 path.dist]]
    =/  v5-hose=(list path)  ~[/v5]
    =/  v5-only=(list path)  ~[[%v5 path.dist]]
    =/  v6-hose=(list path)  ~[/v6]
    =/  v6-only=(list path)  ~[[%v6 path.dist]]
    ?-  -.dist
      %hose  [v4-hose v5-hose v6-hose]
      %only  [v4-only v5-only v6-only]
      %both
        :+  (weld v4-only v4-hose)
          (weld v5-only v5-hose)
        (weld v6-only v6-hose)
    ==
  =/  update-9=(unit update:v9:av)
    (v9:update:v10:ac (deduct-notes-update update))
  =/  update-8=(unit update:v8:av)
    (biff update-9 v8:update:v9:ac)
  =?  cor  ?=(^ update-8)
    (give %fact v4-paths activity-update-4+!>(u.update-8))
  =?  cor  ?=(^ update-9)
    (give %fact v5-paths activity-update-5+!>(u.update-9))
  (give %fact v6-paths activity-update-6+!>(`update:v10:av`update))
++  add-event
  =/  start-time=time  now.bowl
  |=  inc=incoming-event:a
  ^+  cor
  =/  =time-id:a
    =/  t  start-time
    |-
    ?.  (has:on-event:a stream:base t)  t
    $(t (add t ~s0..0001))
  =/  notify  notify:(get-volume:evt volume-settings inc)
  ::  standalone (group-less) notebooks aren't navigable from the app's
  ::  notification surfaces yet, so their note events track unreads but
  ::  never notify
  =?  notify  ?&  ?=(?(%note-create %note-edit) -.inc)
                  ?=(~ group.inc)
              ==
    |
  =/  =event:a  [inc notify |]
  =/  =source:a  (source:evt inc)
  =/  =update:a  [%add source time-id event]
  =.  cor
    %-  emit
    (tell:log %dbug ~[leaf+"activity: {<event>} from {<source>}"] ~)
  =?  cor  !importing
    (give-update update [%hose ~])
  =?  cor  &(!importing notify (is-allowed:evt allowed inc))
    =/  time-event-9=(unit time-event:v9:av)
      (v9:time-event:v10:ac [time-id event])
    =/  time-event-8=(unit time-event:v8:av)
      (biff time-event-9 v8:time-event:v9:ac)
    =?  cor  ?=(^ time-event-8)
      (give %fact ~[/v4/notifications] activity-event+!>(u.time-event-8))
    =?  cor  ?=(^ time-event-9)
      (give %fact ~[/v5/notifications] activity-event-1+!>(u.time-event-9))
    (give %fact ~[/v6/notifications] activity-event-2+!>(`time-event:v10:av`[time-id event]))
  ::  we always update sources in order, so make sure base is processed last
  =.  cor
    ?+  -<.event  (add-to-index source time-id event)
        %chan-init
      =/  group-src  [%group group.event]
      =.  cor  (add-to-index source time-id event)
      (add-to-index group-src time-id event(child &))
    ::
        %dm-reply
      =/  parent-src  [%dm whom.event]
      =.  cor  (add-to-index source time-id event)
      (add-to-index parent-src time-id event(child &))
    ::
        %dm-react
      =.  cor  (add-to-index source time-id event)
      =?  cor  ?=(^ parent.event)
        ::  reaction in a dm-thread, add event to parent
        (add-to-index [%dm whom.event] time-id event(child &))
      cor
    ::
        %post
      =/  parent-src  [%group group.event]
      =.  cor  (add-to-index source time-id event)
      (add-to-index parent-src time-id event(child &))
    ::
        %reply
      =/  chan-src  [%channel channel.event group.event]
      =/  group-src  [%group group.event]
      =.  cor  (add-to-index source time-id event)
      =.  cor  (add-to-index chan-src time-id event(child &))
      (add-to-index group-src time-id event(child &))
    ::
        %react
      =/  group-src  [%group group.event]
      =.  cor  (add-to-index source time-id event)
      =?  cor  ?=(^ parent.event)
        ::  reaction in a thread
        =/  chan-src  [%channel channel.event group.event]
        (add-to-index chan-src time-id event(child &))
      (add-to-index group-src time-id event(child &))
    ::
        ?(%note-create %note-edit)
      =/  notebook-src  [%notebook notebook.event group.event]
      =.  cor  (add-to-index source time-id event)
      =.  cor  (add-to-index notebook-src time-id event(child &))
      ?~  group.event  cor
      (add-to-index [%group u.group.event] time-id event(child &))
    ==
  =.  cor  (add-to-index [%base ~] time-id event(child &))
  =?  cor  !importing
    =/  new-activity=activity:a
      %+  roll
        (snoc (get-parents:src source) source)
      |=  [=source:a out=activity:a]
      (~(put by out) source (~(gut by activity) source *activity-summary:a))
    (give-update [%activity new-activity] [%hose ~])
  cor
::
++  del-source
  |=  =source:a
  ~>  %spin.['del-source']
  ^+  cor
  =.  cor  (del-source-tree source)
  ::  parent summaries aggregate their children's counts, so they go
  ::  stale when a subtree is removed — recompute and push the ones
  ::  that survive the deletion
  =/  parents=(list source:a)
    %+  skim  (get-parents:src source)
    |=(s=source:a (~(has by indices) s))
  ?:  =(~ parents)  cor
  =.  cor
    =/  todo=(list source:a)  parents
    |-
    ?~  todo  cor
    =.  cor  (refresh-summary i.todo)
    $(todo t.todo)
  =/  new-activity=activity:a
    %+  roll  parents
    |=  [=source:a out=activity:a]
    (~(put by out) source (~(gut by activity) source *activity-summary:a))
  (give-update [%activity new-activity] [%hose ~])
::
++  del-source-tree
  |=  =source:a
  ^+  cor
  =.  cor
    =/  children  (get-children:src indices source)
    |-
    ?~  children  cor
    =.  cor  (del-source-tree i.children)
    $(children t.children)
  =.  indices  (~(del by indices) source)
  =.  activity  (~(del by activity) source)
  =.  volume-settings  (~(del by volume-settings) source)
  =.  cor
    ::  send dummy read to clear any badges on mobile clients
    =/  summary  *activity-summary:a
    =/  =update:a  [%read source summary(newest now.bowl)]
    (give-update update [%both /reads])
  (give-update [%del source] [%hose ~])
::
++  del-event
  |=  [=source:a event=incoming-event:a]
  ~>  %spin.['del-event']
  ^+  cor
  =/  =index:a  (~(got by indices) source)
  =/  events=(list [=time-id:a =event:a])
    %+  murn
      (tap:on-event:a stream.index)
    |=  [=time e=event:a]
    ?.  =(-.e event)  ~
    `[time e]
  ?~  events  cor
  =/  new-index  index(stream +:(del:on-event:a stream.index time-id:(head events)))
  =.  indices
    (~(put by indices) source new-index)
  =.  cor  (refresh source)
  =/  new-activity=activity:a
    %+  roll
      (snoc (get-parents:src source) source)
    |=  [=source:a out=activity:a]
    (~(put by out) source (~(got by activity) source))
  (give-update [%activity new-activity] [%hose ~])
::
++  add-to-index
  |=  [=source:a =time-id:a =event:a]
  ~>  %spin.['add-to-index']
  ^+  cor
  =/  =index:a  (~(gut by indices) source *index:a)
  =/  new=_stream.index
    (put:on-event:a stream.index time-id event)
  (refresh-index source index(stream new))
::
++  refresh-index
  |=  [=source:a new=index:a]
  ~>  %spin.['refresh-index']
  =.  indices
    (~(put by indices) source new)
  ?:  importing  cor  ::NOTE  deferred until end of migration
  (refresh-summary source)
::
++  refresh-all-summaries
  ^+  cor
  =/  sources  (sort-sources:src ~(tap in ~(key by indices)))
  |-
  ?~  sources  cor
  =.  cor  (refresh-summary i.sources)
  $(sources t.sources)
::
++  refresh-summary
  |=  =source:a
  ~>  %spin.['refresh-summary']
  =/  summary  (summarize-unreads source (get-index source))
  cor(activity (~(put by activity) source summary))
::
++  refresh
  |=  =source:a
  ~>  %spin.['refresh']
  =.  cor  (refresh-summary source)
  =/  parents  (get-parents:src source)
  |-
  ?~  parents  cor
  =.  cor  (refresh-summary i.parents)
  $(parents t.parents)
++  bump
  |=  =source:a
  ~>  %spin.['bump']
  ^+  cor
  ::  we use get-index here because this source may not exist especially
  ::  if it was a post we created and then commented on w/o any other activity
  =/  =index:a  (get-index source)
  =/  new=index:a  index(bump now.bowl)
  =.  indices
    (~(put by indices) source new)
  =.  cor  (refresh source)
  =/  new-activity=activity:a
    %+  roll
      (snoc (get-parents:src source) source)
    |=  [=source:a out=activity:a]
    (~(put by out) source (~(gut by activity) source *activity-summary:a))
  (give-update [%activity new-activity] [%hose ~])
++  read
  |=  [sources=(list source:a) action=read-action:a]
  ~>  %spin.['read']
  ^+  cor
  =|  reads=(list source:a)
  =|  updates=(set source:a)
  =|  from-parent=_|
  =;  [[=_reads =_updates] nc=_cor]
    =.  cor  nc
    =.  cor
      ::NOTE  doesn't "compress" into a single fact w/o changing $update,
      ::      could do that in the future
      |-  ?~  reads  cor
      =.  cor  (give-reads i.reads)
      $(reads t.reads)
    =/  new-activity=activity:a
      %+  roll  ~(tap in updates)
      |=  [=source:a out=activity:a]
      (~(put by out) source (~(gut by activity) source *activity-summary:a))
    (give-update [%activity new-activity] [%hose ~])
  |-
  ?~  sources
    [[reads updates] cor]
  =*  source  i.sources
  =*  continue  $(sources t.sources)
  ::  avoid crashing if we don't have the source yet.
  ::  this can happen when messaging someone for the first time.
  ::
  ?~  dex=(~(get by indices) source)  continue
  =*  index  u.dex
  ?-  -.action
      %event  ~&("read %event unsupported" !!)
      %item   ~&("read %item unsupported" !!)
  ::
      %all
    =/  new=index:a
      ::  we can short circuit and just mark everything read, because
      ::  we're going to also mark all children read
      =-  index(reads [- ~])
      ?^  time.action  u.time.action
      =/  latest=(unit [=time event:a])
        (ram:on-event:a stream.index)
      ::  if we don't have an event, then this is read anyway so we can
      ::  just reuse the floor. likely if a recursive read is happening
      ::  from one of our parents
      ?~(latest floor.reads.index time.u.latest)
    ::  if we're marking deeply we need to recursively read all
    ::  children
    =/  children
      ?.  deep.action  ~
      (get-children:src indices source)
    =^  [nr=_reads nu=_updates]  cor
      ?:  =(~ children)  [[reads updates] cor]
      ::REVIEW  are we concerned about doing sources twice?
      $(sources children, from-parent &)
    =.  reads  nr
    =.  updates  nu
    ::  we need to refresh our own index to reflect new reads
    =.  indices  (~(put by indices) source new)
    ?:  from-parent
      =.  cor  (refresh-summary source)
      continue
    =/  old-summary  (~(gut by activity) source *activity-summary:a)
    =.  cor  (refresh source)
    =/  new-summary  (~(gut by activity) source *activity-summary:a)
    ::  ignore newest since that will always change on read
    ?.  !=(+.old-summary +.new-summary)  continue
    =.  reads  [source reads]
    =.  updates
      %-  ~(gas in updates)
      :(weld (get-parents:src source) ~[source] children)
    continue
  ==
::
++  give-reads
  |=  =source:a
  ~>  %spin.['give-reads']
  ^+  cor
  =/  summary  (~(got by activity) source)
  =/  =update:a  [%read source summary]
  (give-update update [%only /reads])
::
++  adjust
  |=  [=source:a volume-map=(unit volume-map:a)]
  ~>  %spin.['adjust']
  ^+  cor
  =.  cor  (give-update [%adjust source volume-map] [%hose ~])
  ?~  volume-map
    cor(volume-settings (~(del by volume-settings) source))
  =/  target  (~(gut by volume-settings) source *volume-map:a)
  =.  volume-settings
    (~(put by volume-settings) source (~(uni by target) u.volume-map))
  ::  recalculate activity summary with new settings
  (refresh source)
::
++  allow
  |=  na=notifications-allowed:a
  ~>  %spin.['allow']
  ^+  cor
  =.  allowed  na
  (give-update [%allow-notifications na] [%hose ~])
++  summarize-unreads
  ~(summarize-unreads urd indices activity volume-settings)
::
++  clear-group-invites
  =;  sources=(list source:a)
    (read sources [%all ~ |])
  %+  murn  ~(tap by indices)
  |=  [=source:a =index:a]
  ^-  (unit source:a)
  ?.  ?=(%group -.source)  ~
  =;  should-clear=?
    ?:(should-clear `source ~)
  %+  lien  (tap:on-stream:a stream.index)
  |=  [=time =event:a]
  =(%group-invite -<.event)
::
++  drop-orphans
  |=  dry-run=?
  ~>  %spin.['drop-orphans']
  =/  indexes  ~(tap by indices)
  =/  orphan-count=@ud  0
  |-
  ?~  indexes
    ~?  =(orphan-count 0)  "no orphans found"
    ?:  dry-run  cor
    ?:  =(orphan-count 0)  cor
    refresh-all-summaries
  =/  [=source:a =index:a]  i.indexes
  =/  parent  (get-parent:src indices source)
  =/  missing-parent  &(=(parent ~) ?!(?=(%base -.source)))
  =/  new-count  ?:(missing-parent +(orphan-count) orphan-count)
  ?:  dry-run
    ~?  missing-parent  "orphaned source: {<source>}"
    $(indexes t.indexes, orphan-count new-count)
  ?.  missing-parent  $(indexes t.indexes)
  =.  indices  (~(del by indices) source)
  =.  activity  (~(del by activity) source)
  =.  volume-settings  (~(del by volume-settings) source)
  $(indexes t.indexes, orphan-count new-count)

::
::  when we migrated from chat and channels, we always added an init event
::  so that we can mark what's been joined and have something affect the
::  recency so that it ends up in the correct place on the sidebar.
::  however, we forgot to mark these as read, so we need to do that now.
::  otherwise we end up with a bunch of dms/channels that are
::  incorrectly unread.
++  fix-init-unreads
  =+  .^(=unreads:c %gx (scry-path %channels /v1/unreads/noun))
  =.  indices  (fix-channel-init-unreads indices unreads)
  =+  .^(=unreads:ch %gx (scry-path %chat /unreads/noun))
  =.  indices  (fix-dm-init-unreads indices unreads)
  refresh-all-summaries
++  fix-channel-init-unreads
  |=  [=indices:a =unreads:c]
  ~>  %spin.['fix-channel-init-unreads']
  %-  ~(urn by indices)
  |=  [=source:a =index:a]
  ::  if we're a channel with only the %chan-init event, we need to set
  ::  the floor to the last-read time
  ?.  ?&  ?=(%channel -.source)
          ?=([[* [[%chan-init *] *]] ~ ~] stream.index)
      ==
    index
  ?~  channel=(~(get by unreads) nest.source)  index
  ?.  &(=(count.u.channel 0) =(~ unread.u.channel))  index
  ?~  last=(ram:on-event:a stream.index)  index
  index(floor.reads -.u.last)
++  fix-dm-init-unreads
  |=  [=indices:a =unreads:ch]
  ~>  %spin.['fix-dm-init-unreads']
  ^-  indices:a
  %-  ~(urn by indices)
  |=  [=source:a =index:a]
  ::  if we're a DM with only the %dm-invite event, we need to set
  ::  the floor to the last-read time
  ?.  ?&  ?=(%dm -.source)
          ?=([[* [[%dm-invite *] *]] ~ ~] stream.index)
      ==
    index
  ?~  dm=(~(get by unreads) whom.source)  index
  ?.  &(=(count.u.dm 0) =(~ unread.u.dm))  index
  ?~  last=(ram:on-event:a stream.index)  index
  index(floor.reads -.u.last)
::  previously we used items as a way to track individual reads because
::  floors were not local, but we have reverted to local floors and not
::  tracking individual reads
::
++  sync-reads-5
  |=  [=indices:v5:av =activity:v5:av vs=volume-settings:v5:av]
  ~>  %spin.['sync-reads']
  =/  sources  (sort-sources-5 ~(tap in ~(key by indices)))
  |-
  ?~  sources  [indices activity]
  =/  =source:v5:av  i.sources
  =/  =index:v5:av  (~(got by indices) source)
  =/  old-floor  floor.reads.index
  =/  old=(unit activity-summary:v5:av)  (~(get by activity) source)
  ::  get all our reads, removing children
  =/  new-floor=time
    =-  st
    %^  (dip:on-read-items:v5:av ,st=@da)  items.reads.index  floor.reads.index
    |=  [st=@da =time-id:v5:av *]
    =/  event=(unit event:v5:av)  (get:on-event:v5:av stream.index time-id)
    ?~  event  [~ %.n st]
    ?:  child.u.event  [~ %.n st]
    [~ %.n ?:((gth time-id st) time-id st)]
  =.  reads.index  [new-floor ~]
  ::  with new reads, update our index and summary
  =.  indices  (~(put by indices) source index)
  $(sources t.sources)
++  sort-sources-5
  |=  sources=(list source:v5:av)
  ::  sort children first in order so we only have to make one pass
  ::  of summarization aka not repeatedly updating the same source
  ::
  %+  sort
    sources
  |=  [asrc=source:v5:av bsrc=source:v5:av]
  (gth (get-order:src asrc) (get-order:src bsrc))
::
::  at some time in the past, for clubs activity, %dm-post and %dm-reply events
::  with bad message/parent identifiers (respectively) got pushed into our
::  streams. for the %dm-reply case, this made it impossible for clients (that
::  use and expect the correct identifiers) to work with the sources these
::  events got put into. for both cases, they were Wrong.
::
::  here, we iterate over all clubs and, for each of the known sources for a
::  club, re-constitute the contents of that source's stream from scratch. this
::  means _moving_ dm-thread streams to be under corrected source identifiers,
::  and updating top-level streams _in-place_. for both, we update the contents
::  of the stream by rewriting %dm-post and %dm-reply events to use corrected
::  message identifiers.
::
::  to correct the message identifiers, we simply do the reverse time-id lookup
::  in dex.pact, as is done across the chat codebase.
::
++  correct-dm-keys
  |^  ^+  cor
  =+  .^  [dms=(map ship dm:ch) clubs=(map id:club:ch club:ch)]
    %gx  (scry-path %chat /full/noun)
  ==
  =/  club-sources
    %~  tap  by
    %+  roll
      ~(tap by indices)
    |=  [[=source:a =index:a] dms=(jar whom:a [source:a index:a])]
    ?.  ?=(?(%dm %dm-thread) -.source)  dms
    =/  whom  ?-(-.source %dm whom.source, %dm-thread whom.source)
    ?.  ?=(%club -.whom)  dms
    (~(add ja dms) whom [source index])
  |-
  ?~  club-sources  cor
  =/  [=whom:a =indexes]  -.club-sources
  =*  next  $(club-sources +.club-sources)
  ?>  ?=(%club -.whom)
  =/  club  (~(get by clubs) p.whom)
  ?~  club  next
  =/  [threads=^indexes dms=^indexes]
    %+  skid
      indexes
    |=  [=source:a *]
    ?=(%dm-thread -.source)
  =;  idxs=^indexes
    |-
    ?~  idxs  next
    =*  source  source.i.idxs
    ::  cleanup old bad keys
    =?  cor  ?=(%dm-thread -.source)
      =/  old-source  source(key [id.key.source q.id.key.source])
      %=  cor
        indices  (~(del by indices) old-source)
        activity  (~(del by activity) old-source)
        volume-settings  (~(del by volume-settings) old-source)
      ==
    ::  update source + index, if new key create new index
    =.  cor  (refresh-index source index.i.idxs)
    $(idxs t.idxs)
  %+  weld
    (handle-dms u.club dms)
  (handle-threads u.club threads)
  ++  handle-dms
    |=  [=club:ch =indexes]
    ~>  %spin.['handle-dms']
    ^+  indexes
    %+  turn
      indexes
    |=  [=source:a =index:a]
    ?>  ?=(%dm -.source)
    :-  source
    index(stream (clean-stream-keys club stream.index))
  ++  handle-threads
    |=  [=club:ch =indexes]
    ~>  %spin.['handle-threads']
    ^+  indexes
    =/  collapsed
      %+  roll
        indexes
      |=  [[=source:a =index:a] acc=(jar message-id:a [=source:a =index:a])]
      ?>  ?=(%dm-thread -.source)
      (~(add ja acc) id.key.source [source index])
    =;  [=indices:a *]
      ~(tap by indices)
    %+  roll
      indexes
    |=  [[=source:a =index:a] acc=[=indices:a keys=(map message-id:a message-key:a)]]
    ?>  ?=(%dm-thread -.source)
    =*  id  id.key.source
    =/  key  (~(get by keys.acc) id)
    ?:  &(?=(^ key) (~(has by indices.acc) source(key u.key)))  acc
    ?~  srcs=(~(get by collapsed) id)  acc
    =/  post-time  (~(get by dex.pact.club) id)
    ?~  post-time  acc
    =/  new-key  [id u.post-time]
    :_  (~(put by keys.acc) id new-key)
    %-  ~(put by indices.acc)
    ::  new source
    :-  source(key new-key)
    %+  roll
      u.srcs
    |=  [[=source:a =index:a] acc=index:a]
    ?>  ?=(%dm-thread -.source)
    :-  (clean-stream-keys club (uni:on-event:a stream.acc stream.index))
    ::  rectify reads
    =/  floor  (max floor.reads.index floor.reads.acc)
    [[floor ~] bump.index]
  ++  clean-stream-keys
    |=  [=club:ch =stream:a]
    ~>  %spin.['clean-stream-keys']
    ^-  stream:a
    %+  gas:on-event:a  *stream:a
    %+  turn
      (tap:on-event:a stream)
    |=  [=time =event:a]
    =/  noop  [time event]
    ::  skip any non post or reply events
    ?.  ?=(?(%dm-post %dm-reply) -<.event)  noop
    =/  post-id  ?:(?=(%dm-post -<.event) id.key.event id.parent.event)
    =/  post-time  (~(get by dex.pact.club) post-id)
    ?~  post-time  noop
    =/  post-key  [post-id u.post-time]
    ?:  ?=(%dm-post -<.event)
      [time event(key post-key)]
    =/  reply-time  (~(get by dex.pact.club) id.key.event)
    ?~  reply-time  noop
    [time event(time.key u.reply-time, parent post-key)]
  +$  indexes  (list [=source:a =index:a])
  --
::
::  when we migrated from chat and channels, originally we didn't set the
::  correct new default. if someone is still on the old default, we need
::  to set the new default for them.
::
++  adjust-old-default
  =/  base-volume  (~(gut by volume-settings) [%base ~] *volume-map:a)
  =/  soft  (~(got by old-volumes:a) %soft)
  ::  bail early if we've set something other than the old default
  ?.  =(soft base-volume)  cor
  =+  .^(=groups:v7:gv %gx (scry-path %groups /v2/groups/noun))
  =+  groups=~(tap by groups)
  ::  iterate through all groups and set volume to old default
  |-
  ?~  groups
    ::  finally set the new default
    =.  volume-settings
      (~(put by volume-settings) [%base ~] default-volumes:a)
    cor
  =*  next  $(groups t.groups)
  =/  [=flag:gv *]  i.groups
  ?:  (~(has by volume-settings) [%group flag])  next
  =.  volume-settings  (~(put by volume-settings) [%group flag] soft)
  next
::
::  the original migration from old unreads and volume mgmt to %activity
::
++  migrate
  =.  importing  &
  =.  indices   (~(put by indices) [%base ~] *index:a)
  =.  cor  set-chat-reads
  =+  .^(=channels:v8:cv %gx (scry-path %channels /v3/channels/full/noun))
  =.  cor  (set-volumes channels)
  =.  cor  (set-channel-reads channels)
  =.  cor  refresh-all-summaries
  cor(importing |)
::
++  set-channel-reads
  |=  =channels:v8:cv
  ~>  %spin.['set-channel-reads']
  ^+  cor
  =+  .^(=unreads:c %gx (scry-path %channels /v1/unreads/noun))
  =/  entries  ~(tap by unreads)
  =;  events=(list [time incoming-event:a])
    |-
    ?~  events
      cor(indices (fix-channel-init-unreads indices unreads))
    =.  cor  (%*(. add-event start-time -.i.events) +.i.events)
    $(events t.events)
  |-  ^-  (list [time incoming-event:a])
  ?~  entries  ~
  =/  head  i.entries
  =*  next  $(entries t.entries)
  =/  [=nest:c =unread:c]  head
  =/  channel  (~(get by channels) nest)
  ?~  channel  next
  =/  group  group.perm.u.channel
  =;  events=(list [time incoming-event:a])
    (weld events next)
  =/  posts=(list [time incoming-event:a])
    ?~  unread.unread  ~
    %+  murn
      (tab:on-posts:v8:cv posts.u.channel `(sub id.u.unread.unread 1) count.u.unread.unread)
    |=  [=time post=(unit post:v8:cv)]
    ?~  post  ~
    =/  key=message-key:a
      :_  time
      [(get-author-ship:ch-utils author.u.post) time]
    =/  seat=(unit seat:v7:gv)  (get-seat group our.bowl)
    =/  mention
      (was-mentioned:ch-utils content.u.post our.bowl seat)
    `[time %post key nest group content.u.post mention]
  =/  replies=(list [time incoming-event:a])
    %-  zing
    %+  murn
      ~(tap by threads.unread)
    |=  [=id-post:c [id=id-reply:c count=@ud]]
    ^-  (unit (list [time incoming-event:a]))
    =/  post=(unit (unit post:v8:cv))  (get:on-posts:v8:cv posts.u.channel id-post)
    ?~  post  ~
    ?~  u.post  ~
    %-  some
    %+  murn
      (tab:on-replies:v8:cv replies.u.u.post `(sub id 1) count)
    |=  [=time reply=(unit reply:v8:cv)]
    ^-  (unit [^time incoming-event:a])
    ?~  reply  ~
    %-  some
    =/  key=message-key:a
      :_  time
      [(get-author-ship:ch-utils author.u.reply) time]
    =/  parent=message-key:a
      :_  id-post
      [(get-author-ship:ch-utils author.u.u.post) id-post]
    =/  seat=(unit seat:v7:gv)  (get-seat group our.bowl)
    =/  mention
      (was-mentioned:ch-utils content.u.reply our.bowl seat)
    [time %reply key parent nest group content.u.reply mention]
  =/  init-time
    ?:  &(=(posts ~) =(replies ~))  recency.unread
    *@da
  :-  [init-time %chan-init nest group]
  (welp posts replies)
++  set-chat-reads
  ^+  cor
  =+  .^(=unreads:ch %gx (scry-path %chat /unreads/noun))
  =+  .^  [dms=(map ship dm:ch) clubs=(map id:club:ch club:ch)]
      %gx  (scry-path %chat /full/noun)
    ==
  =/  entries  ~(tap by unreads)
  =;  events=(list [time incoming-event:a])
    |-
    ?~  events
      cor(indices (fix-dm-init-unreads indices unreads))
    =.  cor  (%*(. add-event start-time -.i.events) +.i.events)
    $(events t.events)
  |-  ^-  (list [time incoming-event:a])
  ?~  entries  ~
  =/  head  i.entries
  =*  next  $(entries t.entries)
  =/  [=whom:ch =unread:unreads:ch]  head
  =/  =pact:ch
    ?-  -.whom
      %ship  pact:(~(gut by dms) p.whom *dm:ch)
      %club  pact:(~(gut by clubs) p.whom *club:ch)
    ==
  =;  events=(list [time incoming-event:a])
    (weld events next)
  =/  writs=(list [time incoming-event:a])
    ?~  unread.unread  ~
    %+  murn
      (tab:on:writs:ch wit.pact `(sub time.u.unread.unread 1) count.u.unread.unread)
    |=  [=time writ=(may:ch writ:ch)]
    ?:  ?=(%| -.writ)  ~
    =/  key=message-key:a  [id time]:writ
    =/  mention
      (was-mentioned:ch-utils content.writ our.bowl ~)
    `[time %dm-post key whom content.writ mention]
  =/  replies=(list [time incoming-event:a])
    %-  zing
    %+  murn
      ~(tap by threads.unread)
    |=  [parent=message-key:ch [key=message-key:ch count=@ud]]
    ^-  (unit (list [time incoming-event:a]))
    =/  writ=(unit (may:ch writ:ch))
      (get:on:writs:ch wit.pact time.parent)
    ?~  writ  ~
    ?:  ?=(%| -.u.writ)  ~
    %-  some
    %+  murn
      (tab:on:replies:ch replies.u.writ `(sub time.key 1) count)
    |=  [=time reply=(may:ch reply:ch)]
    ?:  ?=(%| -.reply)  ~
    %-  some
    =/  mention
      (was-mentioned:ch-utils content.reply our.bowl ~)
    [time %dm-reply key parent whom content.reply mention]
  =/  init-time
    ?:  &(=(writs ~) =(replies ~))  recency.unread
    *@da
  :-  [init-time %dm-invite whom]
  (welp writs replies)
++  set-volumes
  |=  =channels:v8:cv
  ~>  %spin.['set-volumes']
  ::  set all existing channels to old default since new default is different
  =^  checkers  cor
    =/  checkers=(map flag:gv $-([ship nest:gv] ?))  ~
    =/  entries  ~(tap by channels)
    |-
    ?~  entries  [checkers cor]
    =/  [=nest:c =channel:v8:cv]  i.entries
    =*  group  group.perm.channel
    =+  .^(exists=? %gu (scry-path %groups /groups/(scot %p p.group)/[q.group]))
    ?.  exists  $(entries t.entries)
    =^  can-read  checkers
      ?^  gate=(~(get by checkers) group)  [u.gate checkers]
      =/  =path
        %+  scry-path  %groups
        /groups/(scot %p p.group)/[q.group]/channels/can-read/noun
      =/  test=$-([ship nest:gv] ?)
        =>  [path=path nest=nest:gv ..zuse]  ~+
        .^($-([ship nest] ?) %gx path)
      [test (~(put by checkers) group test)]
    =.  cor
      %+  adjust  [%channel nest group]
      ?:  (can-read our.bowl nest)  `(my [%post & |] ~)
      `mute:a
    $(entries t.entries)
  ::  set any overrides from previous volume settings
  =.  cor
    %+  adjust  [%base ~]
    `default-volumes:a
  cor
--
