::  Bounded corpus projections shared by ACP, the GUI and model-side recall.
::  The caller supplies current authority. Neither cursors nor source IDs
::  grant access, and search never obtains source content from another app.
/-  h=harness, c=harness-corpus
/+  idx=harness-corpus-index, hj=harness-json, reminder=harness-reminder, corpus=harness-corpus
|%
::
++  stamp
  |=  at=@da
  ^-  json
  ?:  (lth at ~1970.1.1)  ~
  (numb:enjs:format (div (mul 1.000 (sub at ~1970.1.1)) ~s1))
::
++  parse-time
  |=  [text=@t end-of-day=?]
  ^-  (unit @da)
  %-  mole
  |.
  =/  full=@t
    ?:  =(10 (met 3 text))
      (cat 3 text ?:(end-of-day 'T23:59:59.999999999Z' 'T00:00:00Z'))
    text
  at:(parse-rfc3339:reminder full)
::
++  parse-kind
  |=  raw=@t
  ^-  (unit record-kind:c)
  ?+  raw  ~
    %'message'  `%message
    %'context'  `%context
    %'tool'  `%tool
    %'summary'  `%summary
    %'note'  `%note
  ==
::
++  status
  |=  [db=state:c allowed=(set scope:c)]
  ^-  json
  =/  total
    %+  roll  ~(tap in allowed)
    |=  [scope=scope:c total=@ud]
    =/  source  (~(get by scopes.db) scope)
    ?~(source total (add total count.u.source))
  %-  pairs:enjs:format
  :~  ['indexed' (numb:enjs:format total)]
      ['conversations' (numb:enjs:format ~(wyt in (~(int in allowed) ~(key by scopes.db))))]
      ['indexing' %b !=(~ (~(int in allowed) queued.db))]
      ['epoch' %s ?~(built-at.index.db '' (scot %da u.built-at.index.db))]
  ==
::
++  cursor-json
  |=  [fence=@t next=cursor:c]
  ^-  @t
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['fence' %s fence]
      ['sent' %s (scot %da sent.next)]
      ['id' (numb:enjs:format id.next)]
  ==
::
++  parse-cursor
  |=  [raw=@t fence=@t]
  ^-  (unit cursor:c)
  ?.  (lte (met 3 raw) 2.048)  ~
  %-  mole
  |.
  =/  value  (need (de:json:html raw))
  =,  dejs:format
  =/  saved=[fence=@t sent=@t id=@ud]
    ((ot ~[fence+so sent+so id+ni]) value)
  ?>  =(fence fence.saved)
  [(need (slaw %da sent.saved)) id.saved]
::
++  search
  |=  [db=state:c allowed=(set scope:c) query=@t cursor=(unit @t) limit=@ud]
  ^-  (each json @t)
  (search-filtered db allowed query *search-filter:c ~ cursor limit)
::
++  search-filtered
  |=  $:  db=state:c
          allowed=(set scope:c)
          query=@t
          filter=search-filter:c
          scope=(unit scope:c)
          cursor=(unit @t)
          limit=@ud
      ==
  ^-  (each json @t)
  ?.  ?&  (lte (met 3 query) 512)
          (lte limit 64)
          (gth limit 0)
      ==
    [%| 'Search accepts at most 512 query bytes and 1–64 results per page.']
  ?:  ?|  &(?=(^ actor.filter) (gth (met 3 u.actor.filter) 128))
          &(?=(^ tool.filter) (gth (met 3 u.tool.filter) 128))
      ==
    [%| 'Filter values accept at most 128 bytes.']
  =/  has-filter=?
    ?|  ?=(^ scope)  ?=(^ after.filter)  ?=(^ before.filter)
        ?=(^ actor.filter)  ?=(^ kind.filter)  ?=(^ tool.filter)
    ==
  ?:  &(=('' query) !has-filter)
    [%| 'Expected a search query or at least one filter.']
  ?:  &(?=(^ scope) !(~(has in allowed) u.scope))
    [%| 'Scope is not available in this recall scope.']
  =/  effective-allowed=(set scope:c)
    ?~(scope allowed (silt ~[u.scope]))
  =/  idx-filter=search-filter:c
    ?:  ?&  =('' query)  ?=(^ scope)
            ?=(~ after.filter)  ?=(~ before.filter)
            ?=(~ actor.filter)  ?=(~ kind.filter)  ?=(~ tool.filter)
        ==
      filter(after ``@da`0)
    filter
  =/  fence  (scot %uv (sham [query filter effective-allowed built-at.index.db]))
  =/  after  ?~(cursor ~ (parse-cursor u.cursor fence))
  ?:  &(?=(^ cursor) ?=(~ after))
    [%| 'Search changed or the index was rebuilt. Restart from the first page.']
  =/  found  (search-ranked:idx index.db query idx-filter after limit `effective-allowed)
  =/  page  page.found
  =/  terms  (query-terms:idx index.db query)
  =/  rank
    ?:  =('' query)  0
    ?:  relaxed.found  1
    (match-rank:idx query terms)
  =/  hits
    %+  turn  hits.page
    |=  hit=hit:c
    (search-record db scope.ref.hit at.ref.hit terms rank)
  :-  %&
  %-  pairs:enjs:format
  :~  ['hits' %a hits]
      ['cursor' ?~(next.page ~ [%s (cursor-json fence u.next.page)])]
      ['complete' %b complete.page]
      ['status' (status db allowed)]
  ==
::
++  search-record
  |=  [db=state:c scope=scope:c at=@ud terms=(set @t) rank=@ud]
  ^-  json
  =/  value  (record-json db scope at)
  ?>  ?=(%o -.value)
  =/  source  (~(got by scopes.db) scope)
  =/  record  (~(got by records.source) at)
  ?:  =(~ terms)
    =.  p.value  (~(put by p.value) 'snippetOffset' (numb:enjs:format 0))
    =.  p.value  (~(put by p.value) 'matchedTerms' [%a ~])
    =.  p.value  (~(put by p.value) 'matchType' [%s 'exact'])
    value
  =/  preview  (match-preview:idx ~[body.record] terms)
  =.  p.value  (~(put by p.value) 'snippet' [%s snippet.preview])
  =.  p.value  (~(put by p.value) 'snippetOffset' (numb:enjs:format offset.preview))
  =.  p.value  (~(put by p.value) 'matchedTerms' [%a (turn matched.preview |=(word=@t [%s word]))])
  =.  p.value  (~(put by p.value) 'matchType' [%s ?:(=(0 rank) 'exact' 'approximate')])
  value
::
++  record-json
  |=  [db=state:c scope=scope:c at=@ud]
  ^-  json
  =/  source  (~(get by scopes.db) scope)
  ?~  source  ~
  =/  record  (~(get by records.u.source) at)
  ?~  record  ~
  =/  entry  u.record
  =/  hand=@t
    ?~  source.entry  'legacy'
    ?:  ?=(%hand -.u.source.entry)  hand.u.source.entry
    (scot %tas -.u.source.entry)
  %-  pairs:enjs:format
  :~  ['scope' %s (scot %uv scope)]
      ['sessionId' %s sid.u.source]
      ['eventCount' (numb:enjs:format at)]
      ['kind' %s kind.entry]
      ['role' %s role.entry]
      ['tool' ?~(tool.entry ~ [%s u.tool.entry])]
      ['hand' %s hand]
      ['author' %s author.entry]
      ['source' ?~(source.entry ~ (input-source-json:hj u.source.entry))]
      ['sent' (stamp sent.entry)]
      ['snippet' %s (make-snippet:idx ~[body.entry])]
  ==
::  Slice only at UTF-8 boundaries. Clients use the returned byte offset;
::  arbitrary offsets inside a codepoint are rejected instead of corrupted.
::
++  chunk
  |=  [body=@t offset=@ud]
  ^-  (unit [text=@t next=(unit @ud)])
  =/  length  (met 3 body)
  ?.  (lte offset length)  ~
  =/  byte  (cut 3 [offset 1] body)
  ?:  &((gte byte 128) (lte byte 191))  ~
  =/  end  (min length (add offset 12.000))
  |-
  ^-  (unit [text=@t next=(unit @ud)])
  =/  next  (cut 3 [end 1] body)
  ?:  &((gte next 128) (lte next 191))  $(end (dec end))
  `[(cut 3 [offset (sub end offset)] body) ?:(=(end length) ~ `end)]
::
++  read
  |=  [db=state:c allowed=(set scope:c) scope=scope:c at=@ud offset=@ud]
  ^-  (each json @t)
  (read-point db allowed scope at offset ~)
::  Model-side recall can follow a result reference before indexing catches
::  up, only in its own conversation. The scope check still applies.
::
++  read-point
  |=  $:  db=state:c  allowed=(set scope:c)  scope=scope:c
          at=@ud  offset=@ud  current=(unit scope:c)
      ==
  ^-  (each json @t)
  ?.  (~(has in allowed) scope)  [%| 'Source is not available in this recall scope.']
  =/  source  (~(get by scopes.db) scope)
  ?~  source  [%| 'Source is no longer available.']
  =/  record  (~(get by records.u.source) at)
  ?^  record  (read-page (record-json db scope at) body.u.record offset)
  =/  pending  ?:(=(current `scope) (pending-tool:corpus u.source at) ~)
  ?~  pending  [%| 'Source is not indexed yet or does not contain searchable content.']
  (read-page ~ u.pending offset)
::
++  read-page
  |=  [record=json body=@t offset=@ud]
  ^-  (each json @t)
  =/  part  (chunk body offset)
  ?~  part  [%| 'Invalid source byte offset.']
  :-  %&
  %-  pairs:enjs:format
  :~  ['record' record]
      ['body' %s text.u.part]
      ['offset' (numb:enjs:format offset)]
      ['nextOffset' ?~(next.u.part ~ (numb:enjs:format u.next.u.part))]
      ['referenceOnly' %b &]
  ==
::  Bounded consecutive range read: at most 32 event addresses and 12,000
::  UTF-8 bytes per call. Non-indexed addresses in the span are skipped.
::
++  read-range
  |=  [db=state:c allowed=(set scope:c) scope=scope:c start=@ud end=@ud]
  ^-  (each json @t)
  ?.  (~(has in allowed) scope)  [%| 'Source is not available in this recall scope.']
  ?.  &((gth start 0) (gte end start) (lte (sub end start) 31))
    [%| 'Range read requires 1 <= eventCount <= endEventCount and at most 32 consecutive events.']
  =/  source  (~(get by scopes.db) scope)
  ?~  source  [%| 'Source is no longer available.']
  =/  at=@ud  start
  =/  bytes=@ud  0
  =|  entries=(list json)
  =|  next=(unit @ud)
  |-  ^-  (each json @t)
      ?:  (gth at end)
        :-  %&
        %-  pairs:enjs:format
        :~  ['scope' %s (scot %uv scope)]
            ['sessionId' %s sid.u.source]
            ['startEventCount' (numb:enjs:format start)]
            ['endEventCount' (numb:enjs:format end)]
            ['entries' %a (flop entries)]
            ['nextEventCount' ?~(next ~ (numb:enjs:format u.next))]
            ['referenceOnly' %b &]
        ==
      =/  record  (~(get by records.u.source) at)
      ?~  record  $(at +(at))
      =/  size=@ud  (met 3 body.u.record)
      ?:  &(?=(^ entries) (gth (add bytes size) 12.000))
        $(at +(end), next `at)
      =/  part  (need (chunk body.u.record 0))
      =/  entry=json
        %-  pairs:enjs:format
        :~  ['record' (record-json db scope at)]
            ['body' %s text.part]
            ['truncated' %b ?=(^ next.part)]
        ==
      =/  used=@ud  (add bytes (met 3 text.part))
      ?:  &(?=(^ next.part) (lth at end))
        $(at +(end), entries [entry entries], next `+(at))
      $(at +(at), entries [entry entries], bytes used)
::
++  conversations
  |=  $:  db=state:c
          allowed=(set scope:c)
          after=(unit @da)
          before=(unit @da)
          offset=@ud
          limit=@ud
      ==
  ^-  (each json @t)
  ?.  &((gth limit 0) (lte limit 64))
    [%| 'Conversation list accepts 1–64 results per page.']
  ?:  &(?=(^ after) ?=(^ before) (gth u.after u.before))
    :-  %&
    %-  pairs:enjs:format
    :~  ['conversations' %a ~]
        ['total' (numb:enjs:format 0)]
        ['nextOffset' ~]
        ['status' (status db allowed)]
    ==
  =/  matched=(list [scope=scope:c source=conversation:c])
    %+  murn  ~(tap in allowed)
    |=  scope=scope:c
    ^-  (unit [scope=scope:c source=conversation:c])
    =/  found  (~(get by scopes.db) scope)
    ?~  found  ~
    =/  src  u.found
    =/  earliest=@da
      ?~(first-sent.stats.src sent.src u.first-sent.stats.src)
    ?:  &(?=(^ after) (lth sent.src u.after))  ~
    ?:  &(?=(^ before) |(=(0 earliest) (gth earliest u.before)))  ~
    `[scope src]
  =/  sorted
    %+  sort  matched
    |=  [a=[scope=scope:c source=conversation:c] b=[scope=scope:c source=conversation:c]]
    ?:  =(sent.source.a sent.source.b)  (gth scope.a scope.b)
    (gth sent.source.a sent.source.b)
  =/  total=@ud  (lent sorted)
  ?.  (lte offset total)  [%| 'Invalid conversation list offset.']
  =/  page  (scag limit (slag offset sorted))
  =/  through=@ud  (add offset (lent page))
  =/  rows=(list json)
    %+  turn  page
    |=  [scope=scope:c src=conversation:c]
    %-  pairs:enjs:format
    :~  ['scope' %s (scot %uv scope)]
        ['sessionId' %s sid.src]
        ['eventCount' (numb:enjs:format count.src)]
        ['firstSent' ?~(first-sent.stats.src ~ (stamp u.first-sent.stats.src))]
        ['lastSent' (stamp sent.src)]
        ['indexing' %b (~(has in queued.db) scope)]
    ==
  :-  %&
  %-  pairs:enjs:format
  :~  ['conversations' %a rows]
      ['total' (numb:enjs:format total)]
      ['nextOffset' ?:((gte through total) ~ (numb:enjs:format through))]
      ['status' (status db allowed)]
  ==
::  Bounded schema summary: reads only maintained per-scope stats from at most
::  256 permitted scopes and caps actor/tool lists at 64 entries each.
::
++  merge-counts
  |=  [into=(map @t @ud) from=(map @t @ud)]
  ^-  (map @t @ud)
  %+  roll  ~(tap by from)
  |=  [[key=@t val=@ud] out=_into]
  (~(put by out) key (add val (fall (~(get by out) key) 0)))
::
++  top-counts
  |=  [counts=(map @t @ud) limit=@ud]
  ^-  [rows=(list json) truncated=?]
  =/  sorted=(list [key=@t val=@ud])
    %+  sort  ~(tap by counts)
    |=  [a=[key=@t val=@ud] b=[key=@t val=@ud]]
    ?:  =(val.a val.b)  (aor key.a key.b)
    (gth val.a val.b)
  =/  page  (scag limit sorted)
  :-  %+  turn  page
      |=  [key=@t val=@ud]
      (pairs:enjs:format ~[['name' %s key] ['count' (numb:enjs:format val)]])
  (gth (lent sorted) limit)
::
++  schema
  |=  [db=state:c allowed=(set scope:c) target=(unit scope:c)]
  ^-  (each json @t)
  ?:  &(?=(^ target) !(~(has in allowed) u.target))
    [%| 'Scope is not available in this recall scope.']
  =/  permitted=(list scope:c)
    ?^  target
      ?:((~(has by scopes.db) u.target) ~[u.target] ~)
    ~(tap in (~(int in allowed) ~(key by scopes.db)))
  =/  total-scopes=@ud  (lent permitted)
  =/  selected=(list scope:c)  (scag 256 permitted)
  =/  truncated=?  (gth total-scopes 256)
  =/  agg
    %+  roll  selected
    |=  $:  scope=scope:c
            $=  acc
            $:  events=@ud
                first=(unit @da)
                last=@da
                kinds=(map @t @ud)
                roles=(map @t @ud)
                actors=(map @t @ud)
                tools=(map @t @ud)
            ==
        ==
    =/  src  (~(got by scopes.db) scope)
    =/  kind-map=(map @t @ud)
      %+  roll  ~(tap by kinds.stats.src)
      |=  [[k=record-kind:c v=@ud] out=(map @t @ud)]
      (~(put by out) k v)
    =/  first=(unit @da)
      ?~  first-sent.stats.src  first.acc
      ?~  first.acc  first-sent.stats.src
      `(min u.first.acc u.first-sent.stats.src)
    :*  (add events.acc count.src)
        first
        (max last.acc sent.src)
        (merge-counts kinds.acc kind-map)
        (merge-counts roles.acc roles.stats.src)
        (merge-counts actors.acc actors.stats.src)
        (merge-counts tools.acc tools.stats.src)
    ==
  =/  actors-top  (top-counts actors.agg 64)
  =/  tools-top  (top-counts tools.agg 64)
  =/  map-json
    |=  counts=(map @t @ud)
    ^-  json
    %-  pairs:enjs:format
    (turn ~(tap by counts) |=([k=@t v=@ud] [k (numb:enjs:format v)]))
  :-  %&
  %-  pairs:enjs:format
  :~  ['scope' ?~(target ~ [%s (scot %uv u.target)])]
      ['scopes' (numb:enjs:format (lent selected))]
      ['totalScopes' (numb:enjs:format total-scopes)]
      ['truncated' %b truncated]
      ['eventCount' (numb:enjs:format events.agg)]
      ['firstSent' ?~(first.agg ~ (stamp u.first.agg))]
      ['lastSent' (stamp last.agg)]
      ['kinds' (map-json kinds.agg)]
      ['roles' (map-json roles.agg)]
      ['actors' %a rows.actors-top]
      ['actorsTruncated' %b truncated.actors-top]
      ['tools' %a rows.tools-top]
      ['toolsTruncated' %b truncated.tools-top]
      :-  'fields'
      :-  %a
      :~  [%s 'query']  [%s 'scope']  [%s 'after']  [%s 'before']
          [%s 'actor']  [%s 'kind']  [%s 'tool']
      ==
      ['status' (status db allowed)]
  ==
::
++  expand
  |=  [db=state:c allowed=(set scope:c) scope=scope:c at=@ud offset=@ud]
  ^-  (each json @t)
  ?.  (~(has in allowed) scope)  [%| 'Source is not available in this recall scope.']
  =/  source  (~(get by scopes.db) scope)
  ?~  source  [%| 'Source is no longer available.']
  =/  node  (~(get by nodes.lcm.view.u.source) at)
  ?~  node  [%| 'Summary is not indexed yet or this address is not a summary.']
  =/  edges  (weld children.u.node sources.u.node)
  ?.  (lte offset (lent edges))  [%| 'Invalid expansion offset.']
  =/  page  (scag 16 (slag offset edges))
  =/  through  (add offset (lent page))
  :-  %&
  %-  pairs:enjs:format
  :~  ['record' (record-json db scope at)]
      ['depth' (numb:enjs:format depth.u.node)]
      ['sources' %a (turn page |=(id=@ud (record-json db scope id)))]
      ['nextOffset' ?:((gte through (lent edges)) ~ (numb:enjs:format through))]
      ['referenceOnly' %b &]
  ==
::
++  models-json
  |=  models=summary-models:h
  ^-  json
  %-  pairs:enjs:format
  =/  note=(list [@t json])
    ?:  &(?=(^ compaction.models) ?=(^ lcm.models))  ~
    :~  :*  'note'  %s
            'Unset overrides use the session model for summaries and the default model for dreaming. LCM indexing is independent of these overrides.'
        ==
    ==
  %+  weld  note
  :~  ['compaction' ?~(compaction.models ~ (config-json:hj u.compaction.models))]
      ['lcm' ?~(lcm.models ~ (config-json:hj u.lcm.models))]
  ==
::
++  json-models
  |=  value=json
  ^-  summary-models:h
  ?>  ?=(%o -.value)
  =/  decode
    |=  key=@t
    ^-  (unit config:h)
    =/  raw  (~(get by p.value) key)
    ?>  ?=(^ raw)
    ?~  u.raw  ~
    ?>  ?=(%o -.u.raw)
    ::  Reads deliberately omit credentials. Accept that redacted projection
    ::  unchanged on save/restore, and never import a caller-supplied key.
    =/  config  (json-config:hj [%o (~(put by p.u.raw) 'key' [%s ''])])
    `config(key '', system '', tools ~)
  [(decode 'compaction') (decode 'lcm')]
--
