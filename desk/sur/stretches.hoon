::  stretches: a group's activity, grouped into bursts of talk
::
::    a stretch is a run of posts in one channel, or one thread, with
::    less than fifteen minutes between them. see
::    docs/backend/desk/app/stretches.md.
::
/-  av=activity-ver, gv=groups-ver, cv=channels-ver, s=story
|%
++  v1
  |%
  ::  $stream: a channel, or a thread in one
  ::
  +$  stream  [channel=nest:cv parent=(unit message-key:av)]
  ::  $stretch: posts in one stream with short gaps between them
  ::
  ::    .authors are distinct, most recent first. .preview is the last
  ::    post's content, as it was when it arrived.
  ::
  +$  stretch
    $:  =stream
        group=flag:gv
        first=message-key:av
        last=message-key:av
        count=@ud
        authors=(list ship)
        start=@da
        end=@da
        preview=story:s
    ==
  ::  $item: what a group's feed holds
  ::
  ::    a post that mentions us is an item of its own, never part of a
  ::    stretch.
  ::
  +$  item
    $%  [%stretch =stretch]
        [%mention key=message-key:av =stream group=flag:gv content=story:s]
    ==
  ::  $items: a group's feed, keyed by when each item was filed: a
  ::  stretch when it closed, a mention when it was sent
  ::
  +$  items  ((mop @da item) lte)
  ++  on-items  ((on @da item) lte)
  ::  $filed: items read from a feed, each with when it was filed
  ::
  +$  filed  (list [at=@da =item])
  ::  $update: what subscribers on /v1 hear
  ::
  ::    %open: a stretch grew; .at is when it will close if nothing
  ::    else arrives. %close: an item was filed. %ready: the backfill
  ::    finished, so feeds read before it may have been incomplete.
  ::
  +$  update
    $%  [%open at=@da =stretch]
        [%close at=@da =item]
        [%ready ~]
    ==
  --
--
