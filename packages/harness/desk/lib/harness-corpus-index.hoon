::  Adapted from tlon-apps reid/global-search, commit 95dee1d91.
::  Keep the standard map/set nouns and ordered mop/on posting trees: their
::  native operations, bounded segments, and exact directory are deliberate.
/-  gs=harness-corpus
|%
::  A posting tree is ordered oldest-to-newest.  Queries traverse it in
::  reverse and can stop as soon as one segment has supplied a page.
::
++  cursor-lte
  cursor-lte:gs
+$  posting  posting:gs
++  on-posting  ((on cursor:gs @ud) cursor-lte)
::
+$  document  document:gs
+$  thread  event-key:gs
::  Segments bound the size of every posting tree.  The exact global
::  directory maps each term to the segments that contain it; set
::  intersection is jetted in Vere and avoids probing unrelated segments.
::
+$  segment  segment:gs
+$  index  index:gs
++  segment-size  4.096
++  fuzzy-limit  32
++  fuzzy-scan-limit  4.096
++  fuzzy-prefix-size  2
++  max-term-bytes  64
++  soft-and-max-terms  6
++  stopwords
  ^-  (set @t)
  %-  silt
  ^-  (list @t)
  :~  'the'  'and'  'for'  'that'  'this'  'with'  'from'  'have'  'has'
      'had'  'are'  'was'  'were'  'will'  'would'  'should'  'could'
      'can'  'not'  'but'  'what'  'when'  'where'  'which'  'how'
      'into'  'about'  'then'  'than'  'also'  'just'  'only'  'your'
      'they'  'their'  'them'  'our'  'its'  'you'  'did'  'does'
      'been'  'being'  'each'  'more'  'most'  'some'  'such'  'very'
  ==
::  Split hyphen/underscore-joined tokens into sub-parts so compound IDs like
::  canary-rollback-drill match both the whole token and individual parts.
++  split-compound
  |=  word=@t
  ^-  (list @t)
  =/  chars=tape  (trip word)
  =|  cur=tape
  =|  parts=(list @t)
  |-  ^-  (list @t)
      ?~  chars
        ?~  cur  parts
        =/  part=@t  (crip (flop cur))
        ?:(=(part word) parts [part parts])
      ?:  |(=('-' i.chars) =('_' i.chars))
        ?~  cur  $(chars t.chars)
        =/  part=@t  (crip (flop cur))
        $(chars t.chars, cur ~, parts ?:(=(part word) parts [part parts]))
      $(chars t.chars, cur [i.chars cur])
::  Single-pass corpus indexer: drops stopwords and >64-byte tokens and splits
::  non-@p hyphen/underscore compounds into sub-parts (without storing both
::  the compound and its parts). +tokenize stays unchanged for shared callers.
++  index-terms
  |=  texts=(list @t)
  ^-  (set @t)
  %+  roll  texts
  |=  [text=@t terms=(set @t)]
  (index-text text terms)
++  index-text
  |=  [text=@t terms=(set @t)]
  ^-  (set @t)
  =/  put-term
    |=  [rev=tape acc=(set @t)]
    ^-  (set @t)
    ?~  rev  acc
    =/  w=@t  (crip (flop rev))
    ?:  |((gth (met 3 w) max-term-bytes) (~(has in stopwords) w))
      acc
    (~(put in acc) w)
  =/  chars=tape  (trip (lower-text text))
  =|  word=tape
  =/  patp=?  |
  |-  ^-  (set @t)
      ?~  chars  (put-term word terms)
      =/  c=@  i.chars
      ?:  &(!patp |(=('-' c) =('_' c)))
        $(chars t.chars, word ~, terms (put-term word terms))
      ?:  (term-char c)
        =/  next-patp=?  |(patp &(?=(~ word) =('~' c)))
        $(chars t.chars, word [c word], patp next-patp)
      $(chars t.chars, word ~, patp |, terms (put-term word terms))
++  query-needles
  |=  query=@t
  ^-  (list @t)
  =/  kept=(list @t)  ~(tap in (index-terms ~[query]))
  ?^  kept  kept
  ~(tap in (tokenize-text query))
::  Lowercase ASCII and split text into useful search terms.  Non-ASCII bytes
::  are retained as term bytes, so literal UTF-8 searches work even though
::  full Unicode case folding is intentionally out of scope for this index.
::
++  tokenize
  |=  texts=(list @t)
  ^-  (set @t)
  %+  roll  texts
  |=  [text=@t terms=(set @t)]
  (~(uni in terms) (tokenize-text text))
::
++  tokenize-text
  |=  text=@t
  ^-  (set @t)
  =/  chars=tape  (trip (lower-text text))
  =/  parsed=[reversed-word=tape terms=(set @t)]
    %+  roll  chars
    |=  [char=@ reversed-word=tape terms=(set @t)]
    ?:  (term-char char)
      [[char reversed-word] terms]
    ?~  reversed-word  [~ terms]
    [~ (~(put in terms) (crip (flop reversed-word)))]
  ?~  reversed-word.parsed  terms.parsed
  (~(put in terms.parsed) (crip (flop reversed-word.parsed)))
::
++  term-char
  |=  char=@
  ^-  ?
  ?|  &((gte char 'a') (lte char 'z'))
      &((gte char '0') (lte char '9'))
      (gte char 128)
      =('-' char)
      =('_' char)
      =('~' char)
  ==
::
++  lower-text
  |=  text=@t
  ^-  @t
  %^  run
    3
    text
  |=  byte=@
  ^-  @
  ?.  &((gth byte 64) (lth byte 91))
    byte
  (add byte 32)
::
::  Add a document to the active bounded segment.  Document ids remain global
::  so cursors are unambiguous even though document maps are segmented.
::
++  put-document
  |=  [idx=index =ref:gs sent=@da author=@t texts=(list @t)]
  ^-  index
  (put-document-faceted idx ref sent author texts ~)
::
++  put-document-faceted
  |=  [idx=index =ref:gs sent=@da author=@t texts=(list @t) facets=(list @t)]
  ^-  index
  =/  indexed=(set @t)  (index-terms texts)
  =/  doc-terms=(set @t)
    ?^  indexed  indexed
    (tokenize texts)
  ?:  &(?=(~ doc-terms) ?=(~ facets))  (remove-document idx ref)
  =/  =thread  [scope.ref at.ref]
  =/  thread-live=(map (unit @ud) @ud)
    (fall (~(get by live.idx) thread) *(map (unit @ud) @ud))
  =/  replacing=?  (~(has by thread-live) part.ref)
  =/  id=@ud  +(count.idx)
  =/  segment-id=@ud  (div count.idx segment-size)
  =/  active=segment
    (fall (~(get by segments.idx) segment-id) *segment)
  =/  document-data=document  [ref author]
  =.  docs.active  (~(put by docs.active) id document-data)
  =.  count.active  +(count.active)
  ::  Fill this segment's postings and the global term directories together.
  =^  active  idx
    =/  remaining=(list @t)  ~(tap in doc-terms)
    |-  ^-  [segment index]
        ?~  remaining  [active idx]
        =/  term=@t  i.remaining
        =/  posting-tree=posting  (fall (~(get by postings.active) term) *posting)
        =.  postings.active
          (~(put by postings.active) term (put:on-posting posting-tree [sent id] 0))
        =/  term-segments=(set @ud)
          (fall (~(get by directory.idx) term) *(set @ud))
        =/  new-term=?  =(~ term-segments)
        =?  directory.idx  !(~(has in term-segments) segment-id)
          (~(put by directory.idx) term (~(put in term-segments) segment-id))
        =?  prefixes.idx  new-term
          =/  prefix=@t  (term-prefix term)
          =/  prefix-terms=(set @t)
            (fall (~(get by prefixes.idx) prefix) *(set @t))
          (~(put by prefixes.idx) prefix (~(put in prefix-terms) term))
        $(remaining t.remaining)
  ::  Structured facet keys use a leading ':' that +tokenize never emits, and
  ::  stay out of +prefixes so fuzzy text expansion never matches metadata.
  =^  active  idx
    =/  remaining=(list @t)
      [(cat 3 ':s:' (scot %uv scope.ref)) facets]
    |-  ^-  [segment index]
        ?~  remaining  [active idx]
        =/  facet=@t  i.remaining
        =/  posting-tree=posting  (fall (~(get by postings.active) facet) *posting)
        =.  postings.active
          (~(put by postings.active) facet (put:on-posting posting-tree [sent id] 0))
        =/  facet-segments=(set @ud)
          (fall (~(get by directory.idx) facet) *(set @ud))
        =?  directory.idx  !(~(has in facet-segments) segment-id)
          (~(put by directory.idx) facet (~(put in facet-segments) segment-id))
        $(remaining t.remaining)
  ::  Publish the new document ID as the live version of this source part.
  =.  segments.idx  (~(put by segments.idx) segment-id active)
  =.  thread-live  (~(put by thread-live) part.ref id)
  =.  live.idx  (~(put by live.idx) thread thread-live)
  =?  live-count.idx  !replacing  +(live-count.idx)
  idx(count id)
::
::  Posting entries are immutable.  Replacement and deletion update the small
::  live-document map; queries ignore superseded postings.  A later rebuild
::  compacts the unreachable entries without making ordinary edits expensive.
::
++  remove-document
  |=  [idx=index =ref:gs]
  ^-  index
  =/  =thread  [scope.ref at.ref]
  =/  thread-live=(unit (map (unit @ud) @ud))
    (~(get by live.idx) thread)
  ?~  thread-live  idx
  ?.  (~(has by u.thread-live) part.ref)  idx
  =/  remaining=(map (unit @ud) @ud)
    (~(del by u.thread-live) part.ref)
  =.  live.idx
    ?~  remaining  (~(del by live.idx) thread)
    (~(put by live.idx) thread remaining)
  =.  live-count.idx  (dec live-count.idx)
  idx
::
++  remove-thread
  |=  [idx=index =thread]
  ^-  index
  =/  thread-live=(unit (map (unit @ud) @ud))
    (~(get by live.idx) thread)
  ?~  thread-live  idx
  =/  removed=@ud  ~(wyt by u.thread-live)
  =.  live.idx  (~(del by live.idx) thread)
  =.  live-count.idx  (sub live-count.idx removed)
  idx
::
++  remove-source
  |=  [idx=index scope=scope:gs]
  ^-  index
  =/  threads=(list thread)  ~(tap in ~(key by live.idx))
  |-  ^-  index
      ?~  threads  idx
      =?  idx  =(scope scope.i.threads)
        (remove-thread idx i.threads)
      $(threads t.threads)
::
::  Exact AND search over normalized terms.  The global directory first
::  intersects the candidate segment sets in native code.  Each candidate
::  segment then drives from its least-frequent posting and returns only a
::  bounded number of hits.  Finally those small lists are merged by cursor.
::
++  search
  |=  [idx=index query=@t after=(unit cursor:gs) limit=@ud]
  (search-scoped idx query after limit ~)
++  search-scoped
  |=  $:  idx=index
          query=@t
          after=(unit cursor:gs)
          limit=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  page:gs
  (search-filtered idx query *search-filter:gs after limit allowed)
++  search-filtered
  |=  $:  idx=index
          query=@t
          filter=search-filter:gs
          after=(unit cursor:gs)
          limit=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  page:gs
  page:(search-ranked idx query filter after limit allowed)
++  search-ranked
  |=  $:  idx=index
          query=@t
          filter=search-filter:gs
          after=(unit cursor:gs)
          limit=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  [page=page:gs relaxed=?]
  ?>  &((lte limit 64) (lte (met 3 query) 512))
  ?:  =(0 limit)  [[~ ~ & live-count.idx built-at.idx] |]
  ?:  &(?=(^ allowed) =(~ u.allowed))  [[~ ~ & live-count.idx built-at.idx] |]
  ?:  &(?=(^ after.filter) ?=(^ before.filter) (gth u.after.filter u.before.filter))
    [[~ ~ & live-count.idx built-at.idx] |]
  =/  needles=(list @t)  (query-needles query)
  =/  has-filter=?
    ?|  ?=(^ after.filter)  ?=(^ before.filter)
        ?=(^ actor.filter)  ?=(^ kind.filter)  ?=(^ tool.filter)
    ==
  ?:  &(?=(~ needles) !has-filter)  [[~ ~ & live-count.idx built-at.idx] |]
  =/  term-groups=(list (list @t))
    %+  turn  needles
    |=(needle=@t (candidate-terms idx needle))
  =/  facet-groups=(list (list @t))  ~
  =?  facet-groups  ?=(^ kind.filter)
    [~[(cat 3 ':k:' u.kind.filter)] facet-groups]
  =?  facet-groups  ?=(^ actor.filter)
    [~[(cat 3 ':a:' (lower-text u.actor.filter))] facet-groups]
  =?  facet-groups  ?=(^ tool.filter)
    [~[(cat 3 ':t:' (lower-text u.tool.filter))] facet-groups]
  =?  facet-groups  &(?=(^ allowed) =(1 ~(wyt in u.allowed)))
    =/  only=(list scope:gs)  ~(tap in u.allowed)
    ?~  only  facet-groups
    [~[(cat 3 ':s:' (scot %uv i.only))] facet-groups]
  =/  groups=(list (list @t))  (weld term-groups facet-groups)
  =?  groups  ?=(~ groups)
    ~[~[':k:message' ':k:context' ':k:tool' ':k:summary' ':k:note']]
  =/  strict=page:gs  (run-groups idx groups filter after limit allowed)
  ?:  ?=(^ hits.strict)  [strict |]
  ::  Bounded soft-AND fallback: when strict AND yields no matches globally for
  ::  2..6 query terms, try dropping one query term at a time while keeping all
  ::  structured filters (actor, kind, tool, time, scope) strictly enforced.
  =/  term-count=@ud  (lent term-groups)
  ?.  &((gte term-count 2) (lte term-count soft-and-max-terms))  [strict |]
  =/  strict-empty=?
    ?~  after  &
    =/  probe=page:gs  (run-groups idx groups filter ~ 1 allowed)
    ?=(~ hits.probe)
  ?.  strict-empty  [strict |]
  =/  soft=page:gs  (search-soft idx term-groups facet-groups filter after limit allowed)
  [soft ?=(^ hits.soft)]
++  is-relaxed
  |=  [idx=index query=@t filter=search-filter:gs allowed=(unit (set scope:gs))]
  ^-  ?
  relaxed:(search-ranked idx query filter ~ 1 allowed)
++  run-groups
  |=  $:  idx=index
          groups=(list (list @t))
          filter=search-filter:gs
          after=(unit cursor:gs)
          limit=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  page:gs
  ?:  (lien groups |=(terms=(list @t) =(~ terms)))
    [~ ~ & live-count.idx built-at.idx]
  =/  candidates=(unit (set @ud))  (candidate-segments idx groups)
  ?~  candidates  [~ ~ & live-count.idx built-at.idx]
  ::  Visit newest segments first. Once a full lookahead page is collected,
  ::  its oldest cursor becomes a strict lower bound so older segments exit
  ::  in O(log segment-size) via lot:on-posting without walking any nodes.
  =/  lookahead=@ud  +(limit)
  =/  ordered=(list @ud)  (sort ~(tap in u.candidates) gth)
  =/  found=(list hit:gs)
    %+  roll  ordered
    |=  [segment-id=@ud hits=(list hit:gs)]
    =/  segment-data=(unit segment)  (~(get by segments.idx) segment-id)
    ?~  segment-data  hits
    =/  floor=(unit cursor:gs)
      ?:  (lth (lent hits) lookahead)  ~
      `cursor:(rear hits)
    =/  page
      %-  search-segment
      :*  u.segment-data
          live.idx
          groups
          after
          after.filter
          before.filter
          floor
          lookahead
          allowed
      ==
    (merge page hits lookahead)
  (finish-page idx found limit)
++  search-soft
  |=  $:  idx=index
          term-groups=(list (list @t))
          facet-groups=(list (list @t))
          filter=search-filter:gs
          after=(unit cursor:gs)
          limit=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  page:gs
  =/  lookahead=@ud  +(limit)
  =/  total=@ud  (lent term-groups)
  =/  drop=@ud  0
  =|  found=(list hit:gs)
  |-  ^-  page:gs
      ?:  =(drop total)  (finish-page idx found limit)
      =/  sub-terms=(list (list @t))
        (weld (scag drop term-groups) (slag +(drop) term-groups))
      =/  sub-groups=(list (list @t))  (weld sub-terms facet-groups)
      =/  sub-page=page:gs  (run-groups idx sub-groups filter after lookahead allowed)
      $(drop +(drop), found (merge-unique hits.sub-page found lookahead))
++  finish-page
  |=  [idx=index found=(list hit:gs) limit=@ud]
  ^-  page:gs
  =/  more=?  (gth (lent found) limit)
  =/  hits=(list hit:gs)  (scag limit found)
  =/  next=(unit cursor:gs)
    ?.  more  ~
    =/  last=hit:gs  (rear hits)
    `cursor.last
  [hits next ?:(more | &) live-count.idx built-at.idx]
::  Each segment returns sorted hits. Retain only one page while merging,
::  rather than accumulating and sorting page-size times every segment.
++  merge
  |=  [a=(list hit:gs) b=(list hit:gs) left=@ud]
  ^-  (list hit:gs)
  ?:  =(0 left)  ~
  ?~  a  (scag left `(list hit:gs)`b)
  ?~  b  (scag left `(list hit:gs)`a)
  ?:  (cursor-gth cursor.i.a cursor.i.b)
    [i.a $(a t.a, left (dec left))]
  [i.b $(b t.b, left (dec left))]
++  merge-unique
  |=  [a=(list hit:gs) b=(list hit:gs) left=@ud]
  ^-  (list hit:gs)
  ?:  =(0 left)  ~
  ?~  a  (scag left `(list hit:gs)`b)
  ?~  b  (scag left `(list hit:gs)`a)
  ?:  =(cursor.i.a cursor.i.b)
    [i.a $(a t.a, b t.b, left (dec left))]
  ?:  (cursor-gth cursor.i.a cursor.i.b)
    [i.a $(a t.a, left (dec left))]
  [i.b $(b t.b, left (dec left))]
::
++  candidate-segments
  |=  [idx=index groups=(list (list @t))]
  ^-  (unit (set @ud))
  ?~  groups  ~
  =/  result=(set @ud)  (segments-for-terms idx i.groups)
  ?:  =(~ result)  ~
  =/  rest=(list (list @t))  t.groups
  |-  ^-  (unit (set @ud))
      ?~  rest  `result
      =/  next=(set @ud)  (segments-for-terms idx i.rest)
      ?:  =(~ next)  ~
      =.  result  (~(int in result) next)
      ?:  =(~ result)  ~
      $(rest t.rest)
::
++  segments-for-terms
  |=  [idx=index terms=(list @t)]
  ^-  (set @ud)
  %+  roll  terms
  |=  [term=@t out=(set @ud)]
  =/  segments=(unit (set @ud))  (~(get by directory.idx) term)
  ?~(segments out (~(uni in out) u.segments))
::
++  search-segment
  |=  $:  seg=segment
          live=(map thread (map (unit @ud) @ud))
          groups=(list (list @t))
          after=(unit cursor:gs)
          since=(unit @da)
          until=(unit @da)
          floor=(unit cursor:gs)
          max=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  (list hit:gs)
  =/  posting-groups=(list posting)
    %+  turn  groups
    |=  terms=(list @t)
    ?:  &(?=(^ terms) ?=(~ t.terms))
      (fall (~(get by postings.seg) i.terms) *posting)
    %+  roll  terms
    |=  [term=@t out=posting]
    =/  posting=(unit posting)  (~(get by postings.seg) term)
    ?~(posting out (uni:on-posting out u.posting))
  ?:  (lien posting-groups |=(posting=posting =(~ posting)))  ~
  =/  picked=[base=posting others=(list posting)]  (pick-least posting-groups)
  =/  lo=(unit cursor:gs)
    =/  since-bound=(unit cursor:gs)  ?~(since ~ `[u.since 0])
    ?~  since-bound  floor
    ?~  floor  since-bound
    ?:((cursor-gth u.floor u.since-bound) floor since-bound)
  =/  hi=(unit cursor:gs)
    =/  cap=(unit cursor:gs)  ?~(until ~ `[+(u.until) 0])
    ?~  after  cap
    ?~  cap  after
    ?:((cursor-lte u.after u.cap) after cap)
  ?:  &(?=(^ lo) ?=(^ hi) (cursor-lte u.hi u.lo))  ~
  =/  base=posting
    ?:  |(?=(^ lo) ?=(^ hi))  (lot:on-posting base.picked lo hi)
    base.picked
  (collect base others.picked docs.seg live max allowed)
::
::  Exact terms never expand.  A missing term may expand only inside a small
::  two-byte prefix bucket, and only to prefix matches or edit distance one.
::  This gives useful typo completion without a vocabulary-wide query scan.
::
++  candidate-terms
  |=  [idx=index needle=@t]
  ^-  (list @t)
  ?:  (~(has by directory.idx) needle)  [needle ~]
  ?:  (lth (met 3 needle) fuzzy-prefix-size)  ~
  =/  bucket=(unit (set @t))
    (~(get by prefixes.idx) (term-prefix needle))
  ?~  bucket  ~
  =/  matches=(list @t)
    %+  skim  (take-terms u.bucket fuzzy-scan-limit)
    |=  term=@t
    ?:  (prefix-match needle term)  &
    (one-edit needle term)
  (scag fuzzy-limit matches)
++  query-terms
  |=  [idx=index query=@t]
  ^-  (set @t)
  %+  roll  (query-needles query)
  |=  [needle=@t out=(set @t)]
  (~(uni in out) (silt (candidate-terms idx needle)))
::  Exact candidates suppress spelling expansion. This rank is shared by
::  every result in this index, so pagination stays newest-first within it.
++  match-rank
  |=  [query=@t terms=(set @t)]
  ^-  @ud
  ?:  (levy (query-needles query) |=(word=@t (~(has in terms) word)))
    0
  1
::  Locate a whole indexed term or hyphen/underscore sub-part in text.
++  first-match
  |=  [text=@t terms=(set @t)]
  ^-  (unit @ud)
  =/  remaining  (trip (lower-text text))
  =/  offset=@ud  0
  =/  start=@ud  0
  =/  reversed-word=tape  ~
  |-  ^-  (unit @ud)
      ?:  ?~(remaining & !(term-char i.remaining))
        =/  hit=?
          ?~  reversed-word  |
          =/  word=@t  (crip (flop reversed-word))
          ?|  (~(has in terms) word)
              (lien (split-compound word) |=(part=@t (~(has in terms) part)))
          ==
        ?:  hit  `start
        ?~  remaining  ~
        %=  $
          remaining  t.remaining
          offset  +(offset)
          start  +(offset)
          reversed-word  ~
        ==
      ?>  ?=(^ remaining)
      %=  $
        remaining  t.remaining
        offset  +(offset)
        reversed-word  [i.remaining reversed-word]
      ==
::  Preview only selected results. Both ends stay on UTF-8 boundaries;
::  title, body and source-label matches use the same projection.
++  match-preview
  |=  [texts=(list @t) terms=(set @t)]
  ^-  [snippet=@t matched=(list @t) offset=@ud]
  ?~  texts  ['' ~ 0]
  =/  found  (first-match i.texts terms)
  ?~  found  $(texts t.texts)
  =/  text  i.texts
  =/  start  (sub u.found (min u.found 128))
  =.  start
    |-  ^-  @ud
        =/  byte  (cut 3 [start 1] text)
        ?:  &((gte byte 128) (lte byte 191))  $(start +(start))
        start
  =/  snippet  (make-snippet ~[(rsh [3 start] text)])
  =/  matched
    ~(tap in (~(int in terms) (~(uni in (tokenize-text snippet)) (index-terms ~[snippet]))))
  [?:(=(0 start) snippet (cat 3 '...' snippet)) matched start]
::  Walk left-to-right (the reverse of +tap order), stopping at the limit.
::  Fuzzy expansion depends on this order; do not materialize the whole set.
++  take-terms
  |=  [tree=(set @t) limit=@ud]
  ^-  (list @t)
  =/  scan=[left=@ud reversed-terms=(list @t)]  [limit ~]
  =.  scan
    |-  ^+  scan
        ?:  |(?=(~ tree) =(0 left.scan))  scan
        =.  scan  $(tree l.tree)
        ?:  =(0 left.scan)  scan
        =.  scan  [(dec left.scan) [n.tree reversed-terms.scan]]
        $(tree r.tree)
  (flop reversed-terms.scan)
::
++  term-prefix
  |=  term=@t
  ^-  @t
  (cut 3 [0 (min fuzzy-prefix-size (met 3 term))] term)
::
++  prefix-match
  |=  [needle=@t term=@t]
  ^-  ?
  =/  needle-size=@ud  (met 3 needle)
  ?:  (gth needle-size (met 3 term))  |
  =((cut 3 [0 needle-size] term) needle)
::
++  one-edit
  |=  [source=@t target=@t]
  ^-  ?
  =/  source-size=@ud  (met 3 source)
  =/  target-size=@ud  (met 3 target)
  ?:  (gth (sub (max source-size target-size) (min source-size target-size)) 1)  |
  =/  source-chars=tape  (trip source)
  =/  target-chars=tape  (trip target)
  ?:  =(source-size target-size)  (one-substitution source-chars target-chars |)
  ?:  (gth source-size target-size)  (one-insertion source-chars target-chars |)
  (one-insertion target-chars source-chars |)
::
++  one-substitution
  |=  [source=tape target=tape used=?]
  ^-  ?
  ?~  source  =(~ target)
  ?~  target  |
  ?:  =(i.source i.target)  (one-substitution t.source t.target used)
  ?:  used  |
  (one-substitution t.source t.target &)
::
++  one-insertion
  |=  [long=tape short=tape used=?]
  ^-  ?
  ?~  short  ?:(used =(0 (lent long)) =(1 (lent long)))
  ?~  long  |
  ?:  =(i.long i.short)  (one-insertion t.long t.short used)
  ?:  used  |
  (one-insertion t.long short &)
::
++  cursor-gth
  |=  [a=cursor:gs b=cursor:gs]
  ^-  ?
  ?:  =(sent.a sent.b)
    (gth id.a id.b)
  (gth sent.a sent.b)
::
::  Walk a posting treap right-to-left and stop once enough matching
::  documents have been found.
::
++  collect
  |=  $:  tree=posting
          posting-groups=(list posting)
          docs=(map @ud document)
          live=(map thread (map (unit @ud) @ud))
          max=@ud
          allowed=(unit (set scope:gs))
      ==
  ^-  (list hit:gs)
  =/  result=[found=(list hit:gs) left=@ud]
    (walk tree posting-groups docs live allowed [~ max])
  (flop found.result)
::
++  walk
  |=  $:  branch=posting
          posting-groups=(list posting)
          docs=(map @ud document)
          live=(map thread (map (unit @ud) @ud))
          allowed=(unit (set scope:gs))
          state=[found=(list hit:gs) left=@ud]
      ==
  ^+  state
  ?:  =(0 left.state)  state
  ?~  branch  state
  =.  state  (walk r.branch posting-groups docs live allowed state)
  ?:  =(0 left.state)  state
  =/  =cursor:gs  key.n.branch
  =/  matches=?
    ?~  posting-groups  &
    %+  levy  `(list posting)`posting-groups
    |=  posting-tree=posting
    (has:on-posting posting-tree cursor)
  =?  state  matches
    =/  found=(unit document)  (~(get by docs) id.cursor)
    ?~  found  state
    ?.  ?~(allowed & (~(has in u.allowed) scope.ref.u.found))  state
    ?.  (is-live live ref.u.found id.cursor)  state
    :-  [[cursor ref.u.found sent.cursor author.u.found ''] found.state]
    (dec left.state)
  ?:  =(0 left.state)  state
  (walk l.branch posting-groups docs live allowed state)
::
++  is-live
  |=  [live=(map thread (map (unit @ud) @ud)) =ref:gs id=@ud]
  ^-  ?
  =/  thread-live=(unit (map (unit @ud) @ud))
    (~(get by live) [scope.ref at.ref])
  ?~  thread-live  |
  =/  current=(unit @ud)  (~(get by u.thread-live) part.ref)
  ?~(current | =(u.current id))
::
++  pick-least
  |=  posting-groups=(list posting)
  ^-  [base=posting others=(list posting)]
  ?>  ?=(^ posting-groups)
  =/  best=posting  i.posting-groups
  =/  best-size=@ud  (wyt:on-posting best)
  =/  rest=(list posting)  t.posting-groups
  =|  others=(list posting)
  |-  ^-  [base=posting others=(list posting)]
      ?~  rest  [best others]
      =/  size=@ud  (wyt:on-posting i.rest)
      ?:  (lth size best-size)
        $(best i.rest, best-size size, rest t.rest, others [best others])
      $(rest t.rest, others [i.rest others])
::
++  make-snippet
  |=  texts=(list @t)
  ^-  @t
  ?~  texts  ''
  ?:  =('' i.texts)  $(texts t.texts)
  =/  text=@t  i.texts
  =/  size=@ud  (met 3 text)
  ?:  (lte size 512)  text
  ::  Do not split a UTF-8 continuation sequence.  The first excluded byte
  ::  must either begin a new codepoint or be ASCII.
  =/  length=@ud  512
  |-  ^-  @t
      =/  next=@  (cut 3 [length 1] text)
      ?:  &((gte next 128) (lte next 191))
        $(length (dec length))
      (cat 3 (cut 3 [0 length] text) '...')
--
