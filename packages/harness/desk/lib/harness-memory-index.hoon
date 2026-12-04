::  Bounded exact recall. Standard maps and ordered mops retain native jets;
::  custom Hoon visits only a fixed number of terms, postings and candidates.
/-  m=harness-memory
/+  corpus=harness-corpus-index
|%
++  on-posting  ((on @ud @t) lte)
++  max-terms  8
++  max-visits  64
++  max-walk  512
++  good-word
  |=  word=@t
  ^-  ?
  ?&  (gte (met 3 word) 3)
      (lte (met 3 word) 64)
      !(~(has in ignored) word)
  ==
++  valid-alias
  |=  alias=@t
  ^-  ?
  ?&  (good-word alias)
      =((tokenize-text:corpus alias) (silt ~[alias]))
  ==
++  words
  |=  text=@t
  ^-  (set @t)
  =/  expanded=(set @t)
    %+  roll  (take-terms:corpus (tokenize-text:corpus text) 64)
    |=  [word=@t acc=(set @t)]
    =?  acc  (good-word word)  (~(put in acc) word)
    ?:  =('~' (end 3 word))  acc
    %+  roll  (split-compound:corpus word)
    |=  [part=@t acc=_acc]
    ?:((good-word part) (~(put in acc) part) acc)
  (silt (take-terms:corpus expanded 64))
++  query-words
  |=  text=@t
  ^-  (set @t)
  %-  silt
  %+  skim  (take-terms:corpus (tokenize-text:corpus text) 256)
  good-word
++  ignored
  %-  silt
  ^-  (list @t)
  :~  'the'  'and'  'for'  'that'  'this'  'with'  'from'  'have'  'has'
      'are'  'was'  'were'  'will'  'would'  'should'  'could'  'can'
      'you'  'your'  'they'  'their'  'them'  'our'  'its'  'not'  'but'
      'what'  'when'  'where'  'which'  'how'  'please'  'some'  'about'
      'then'  'than'  'also'  'just'  'only'  'want'  'need'  'into'
  ==
++  terms
  |=  [name=@t value=value:m]
  ^-  (set @t)
  (~(put in (~(uni in aliases.value) (words (rap 3 name ' ' (fall body.value '') ~)))) '')
++  prefix-key
  |=  word=@t
  (cat 3 ':' (term-prefix:corpus word))
++  posting-terms
  |=  terms=(set @t)
  ^-  (set @t)
  %-  ~(uni in terms)
  %+  roll  (take-terms:corpus terms 80)
  |=  [word=@t keys=(set @t)]
  ?:  =('' word)  keys
  (~(put in keys) (prefix-key word))
++  replace
  |=  [index=(map @t bucket:m) name=@t before=(unit record:m) after=record:m]
  ^+  index
  =.  index  (~(put by index) ':prefix-index' *bucket:m)
  =.  index  (~(put by index) ':compound-index' *bucket:m)
  =?  index  ?=(^ before)
    %+  roll  (take-terms:corpus (posting-terms terms.u.before) 160)
    |=  [word=@t index=_index]
    =/  bucket  (~(get by index) word)
    ?~  bucket  index
    =/  removed  (del:on-posting rows.u.bucket revision.u.before)
    ?~  -.removed  index
    =/  rows  +.removed
    ?~  rows  (~(del by index) word)
    (~(put by index) word [(dec count.u.bucket) rows])
  ?~  body.value.after  index
  %+  roll  (take-terms:corpus (posting-terms terms.after) 160)
  |=  [word=@t index=_index]
  =/  bucket  (fall (~(get by index) word) *bucket:m)
  (~(put by index) word [+(count.bucket) (put:on-posting rows.bucket revision.after name)])
::  Select at most eight indexed query terms, rarest first by maintained
::  posting count. Never count a posting tree, enumerate a directory, or
::  expand spelling on this path.
++  needles
  |=  [index=(map @t bucket:m) query=@t]
  ^-  (list [word=@t count=@ud])
  =/  selected
    %+  murn  ~(tap in (query-words query))
    |=  word=@t
    ^-  (unit [word=@t count=@ud])
    =/  bucket  (~(get by index) word)
    ?~  bucket  ~
    `[word count.u.bucket]
  %+  scag  max-terms
  %+  sort  selected
  |=  [a=[word=@t count=@ud] b=[word=@t count=@ud]]
  ?:  =(count.a count.b)  (lth word.a word.b)
  (lth count.a count.b)
::  The visit budget counts nodes, including rejected candidates. Collection
::  never constructs a union of whole postings or visits historical segments.
::  With .seen, no store-wide count is used: indexed query terms are walked in
::  set order, rows it rejects take no place in a term's 16 or the 64, unseen-
::  only terms take no place in the 8 matched terms, at most 512 rows are
::  examined, a walked term's count is the seen rows it took, and a term the
::  walk did not reach is left out of scoring.
++  candidates
  |=  [index=(map @t bucket:m) query=@t seen=(unit $-(@t ?))]
  ^-  [names=(set @t) visited=@ud terms=(list [word=@t count=@ud])]
  ?^  seen
    %^  filtered  index
      (skim ~(tap in (query-words query)) |=(w=@t (~(has by index) w)))
    u.seen
  =/  terms  (needles index query)
  =/  remaining  terms
  =/  found=[names=(set @t) left=@ud]  [~ max-visits]
  |-  ^-  [names=(set @t) visited=@ud terms=(list [word=@t count=@ud])]
      ?:  |(?=(~ remaining) =(0 left.found))
        [names.found (sub max-visits left.found) terms]
      =/  bucket  (~(got by index) word.i.remaining)
      =/  portion  (min 16 left.found)
      =/  part  (take rows.bucket [names.found portion])
      %=  $
        remaining  t.remaining
        found  [names.part (sub left.found (sub portion left.part))]
      ==
++  filtered
  |=  [index=(map @t bucket:m) remaining=(list @t) seen=$-(@t ?)]
  ^-  [names=(set @t) visited=@ud terms=(list [word=@t count=@ud])]
  =|  counted=(list [word=@t count=@ud])
  =/  found=[names=(set @t) left=@ud walk=@ud]  [~ max-visits max-walk]
  |-  ^-  [names=(set @t) visited=@ud terms=(list [word=@t count=@ud])]
      ?:  |(?=(~ remaining) =(0 left.found) =(0 walk.found) =(max-terms (lent counted)))
        [names.found (sub max-walk walk.found) (flop counted)]
      =/  bucket  (~(got by index) i.remaining)
      =/  portion  (min 16 left.found)
      =/  part  (take-seen rows.bucket seen [names.found portion walk.found])
      =/  taken  (sub portion left.part)
      %=  $
        remaining  t.remaining
        found  [names.part (sub left.found taken) walk.part]
        counted  ?:(=(0 taken) counted [[i.remaining taken] counted])
      ==
++  take-seen
  |=  [tree=posting:m seen=$-(@t ?) found=[names=(set @t) left=@ud walk=@ud]]
  ^+  found
  ?:  |(?=(~ tree) =(0 left.found) =(0 walk.found))  found
  =.  walk.found  (dec walk.found)
  =?  found  (seen val.n.tree)
    found(left (dec left.found), names (~(put in names.found) val.n.tree))
  =.  found  (take-seen r.tree seen found)
  (take-seen l.tree seen found)
++  take
  |=  [tree=posting:m found=[names=(set @t) left=@ud]]
  ^+  found
  ?:  |(?=(~ tree) =(0 left.found))  found
  =.  found  found(left (dec left.found))
  =.  names.found  (~(put in names.found) val.n.tree)
  =.  found  (take r.tree found)
  (take l.tree found)
++  score
  |=  [record=record:m needles=(list [word=@t count=@ud])]
  ^-  @ud
  ?~  body.value.record  0
  =/  matches
    (skim needles |=([word=@t count=@ud] (~(has in terms.record) word)))
  ?~  matches  0
  ::  One distinctive term is enough; common words require corroboration.
  ?:  &(=(1 (lent matches)) (gth count.i.matches 8))  0
  %+  roll  `(list [word=@t count=@ud])`matches
  |=  [[word=@t count=@ud] total=@ud]
  (add total (add 1 (div 64 (max 1 count))))
--
