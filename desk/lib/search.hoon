::  search: tokenizer and inverted-index core for the %search agent
::
::    the index is a plain inverted map from normalized term to the
::    documents containing it, with a trigram side-index that supplies
::    prefix and typo tolerance. display text comes from the owner after
::    checking access to the result.
::
::    scoring is deliberately simple: a term's weight in a document comes
::    from where it appeared (title beats body) and how often, a match's
::    contribution comes from how it matched (exact beats substring beats
::    trigram-only), and a document that matches more of the query's
::    distinct terms always outranks one that matches fewer.
::
/-  se=search
|%
+$  card  card:agent:gall
::  $packed: earlier %1 prototype, with the reverse keys packed per row
::
+$  row
  $?(doc:v1:se [keys=@ =target:v1:se author=(unit ship) time=@da group=(unit [p=ship q=term])])
+$  packed
  $:  terms=(map key:v1:se postings:v1:se)
      grams=(jug gram:v1:se key:v1:se)
      trail=(map tid:v1:se (set key:v1:se))
      docs=(map tid:v1:se row)
      kids=(jug tid:v1:se tid:v1:se)
  ==
::  $slim: the other %1 layout already has integer postings
::
+$  did  @ud
+$  meta  [=target:v1:se author=(unit ship) time=@da group=(unit [p=ship q=term])]
+$  slim
  $:  next=did
      live=@ud
      dead=@ud
      terms=(map key:v1:se (map did rank:v1:se))
      grams=(jug gram:v1:se key:v1:se)
      docs=(map did meta)
      by-tid=(map tid:v1:se did)
      kids=(jug tid:v1:se tid:v1:se)
  ==
::  $index: one inverted map, shared with the old state on upgrade
::
::    a posting key is either an old digest or a new integer. .moving
::    records the only row that may have postings under both keys.
::    .legacy and .trail drain to empty. .sweep stores two keys, never
::    a copy of the vocabulary or a posting list.
::
+$  postings  (map @ rank:v1:se)
+$  index
  $:  next=did
      live=@ud
      dead=@ud
      terms=(map key:v1:se postings)
      grams=(jug gram:v1:se key:v1:se)
      docs=(map did meta)
      by-tid=(map tid:v1:se did)
      kids=(jug tid:v1:se tid:v1:se)
      legacy=(map tid:v1:se row)
      trail=(map tid:v1:se (set key:v1:se))
      moving=(unit [=tid:v1:se id=(unit did) left=(set key:v1:se)])
      sweep=(unit [word=(unit key:v1:se) after=(unit @)])
  ==
::  weights: a term's worth inside a document
::
++  rank-title  8
++  rank-body   2
::  .rank-cap bounds repetition, so a word repeated 500 times in one
::  message can't outweigh every other document
::
++  rank-cap    64
::  weights: how much a match is worth, by how it matched
::
++  weight-exact  4
++  weight-part   2
++  weight-fuzzy  1
::  matching more of the query's distinct terms always wins, whatever the
::  per-term weights add up to
::
++  term-bonus   10.000
::  bounds on work done per query term and per stored term
::
++  fuzzy-cap    32
++  max-term     32
++  snippet-len  256
::  +owner: which agent owns a target
::
++  owner
  |=  =target:v1:se
  ^-  source:v1:se
  ?-  -.target
    %channel  %channels
    %chat     %chat
    %note     %notes
  ==
::  +word-char: does this byte continue a word?
::
::    bytes at or above 128 are utf-8 continuation or lead bytes; we keep
::    them so non-latin text survives tokenization as whole runs, which
::    the trigram index can still match into.
::
++  word-char
  |=  c=@
  ^-  ?
  ?|  &((gte c 'a') (lte c 'z'))
      &((gte c 'A') (lte c 'Z'))
      &((gte c '0') (lte c '9'))
      =(c '-')
      =(c '_')
      =(c '\'')
      (gte c 128)
  ==
::  +tokens: split text into normalized terms, in order, stopwords dropped
::
++  tokens
  |=  txt=@t
  ^-  (list key:v1:se)
  =/  cs=tape  (cass (trip txt))
  =|  cur=tape
  =|  out=(list @t)
  |-  ^-  (list @t)
  ?~  cs
    (flop (close cur out))
  ?:  (word-char i.cs)
    $(cs t.cs, cur [i.cs cur])
  $(cs t.cs, cur ~, out (close cur out))
::  +close: finish the term being accumulated, if it is worth keeping
::
++  close
  |=  [cur=tape out=(list @t)]
  ^-  (list @t)
  ?~  cur  out
  =/  term=@t  (crip (scag max-term (flop cur)))
  ?:  (~(has in stopwords) term)  out
  [term out]
::  +grams: a term's ordered trigrams
::
::    terms under three bytes have none; they are still reachable by
::    exact match, they just don't participate in fuzzy matching.
::
++  grams
  |=  term=@t
  ^-  (list gram:v1:se)
  =/  t=tape  (trip term)
  =/  len  (lent t)
  ?:  (lth len 3)  ~
  %+  turn  (gulf 0 (sub len 3))
  |=(i=@ud (crip (swag [i 3] t)))
::  +letters: extra edit checks only apply to plain alphabetic words
::
++  letters
  |=  word=tape
  ^-  ?
  (levy word |=(c=@ &((gte c 'a') (lte c 'z'))))
::
::  +one-edit: after the common prefix, one deletion, insertion,
::  substitution or adjacent transposition must leave identical suffixes.
::
++  one-edit
  |=  [a=tape b=tape]
  ^-  ?
  |-  ^-  ?
  ?~  a  =(1 (lent b))
  ?~  b  =(1 (lent a))
  ?:  =(i.a i.b)  $(a t.a, b t.b)
  ?|  =(t.a b)
      =(a t.b)
      =(t.a t.b)
      ?&  ?=(^ t.a)
          ?=(^ t.b)
          =(i.a i.t.b)
          =(i.b i.t.a)
          =(t.t.a t.t.b)
      ==
  ==
::  +contains: is .nedl a substring of .hay?
::
++  contains
  |=  [nedl=@t hay=@t]
  ^-  ?
  !=(~ (find (trip nedl) (trip hay)))
::  +clip: truncate to .len bytes without splitting a utf-8 sequence
::
++  clip
  |=  [len=@ud txt=@t]
  ^-  @t
  =/  t=tape  (trip txt)
  ?:  (lte (lent t) len)  txt
  =/  cut=@ud
    =|  i=@ud
    |-  ^-  @ud
    ?~  t  i
    =/  wid=@ud
      ?:  (lth i.t 128)  1
      ?:  (lth i.t 224)  2
      ?:  (lth i.t 240)  3
      4
    ?:  (gth (add i wid) len)  i
    $(i (add i wid), t (slag (dec wid) t.t))
  (crip (scag cut (trip txt)))
::  +snippet: the leading slice when a match has no exact span
::
++  snippet
  |=  txt=@t
  ^-  @t
  (clip snippet-len txt)
::  +space-width: bytes in a leading ECMAScript whitespace character.
::  Match the client's /\s+/ without decoding the rest of the document.
::
++  space-width
  |=  t=tape
  ^-  @ud
  ?~  t  0
  ?:  |(=(' ' i.t) &((gte i.t 9) (lte i.t 13)))  1
  ?:  (lth i.t 0xc2)  0
  ?:  ?=([%0xc2 %0xa0 *] t)  2
  ?.  ?=([@ @ @ *] t)  0
  ?.  ?|  ?=([%0xe1 %0x9a %0x80 *] t)
          ?&  ?=([%0xe2 %0x80 *] t)
              ?|  &((gte i.t.t.t 0x80) (lte i.t.t.t 0x8a))
                  ?=(?(%0xa8 %0xa9 %0xaf) i.t.t.t)
              ==
          ==
          ?=([%0xe2 %0x81 %0x9f *] t)
          ?=([%0xe3 %0x80 %0x80 *] t)
          ?=([%0xef %0xbb %0xbf *] t)
      ==
    0
  3
::  +collapse-spaces: use the same bytes to locate and display the match
::
++  collapse-spaces
  |=  cs=tape
  ^-  tape
  =|  out=tape
  |-  ^-  tape
  ?~  cs  (flop out)
  =/  width  (space-width cs)
  ?:  =(0 width)  $(cs t.cs, out [i.cs out])
  =.  out  ?:(&(?=(^ out) =(' ' i.out)) out [' ' out])
  $(cs (slag width `tape`cs))
::  +excerpt: the matching slice of a live result
::
++  excerpt
  |=  [query=@t txt=@t]
  ^-  @t
  =/  cs  (trip txt)
  =/  needle  (cass (trip query))
  =/  pos  (find needle (cass cs))
  ::  Short bodies already reach the client in full on a miss.
  ?:  ?&  ?=(~ pos)
          (gth (met 3 txt) snippet-len)
          (lien needle |=(c=@ =(' ' c)))
      ==
    =.  cs  (collapse-spaces cs)
    (excerpt-at query txt cs (find needle (cass cs)))
  (excerpt-at query txt cs pos)
::
++  excerpt-at
  |=  [query=@t txt=@t cs=tape pos=(unit @ud)]
  ^-  @t
  ?~  pos  (snippet txt)
  ::  the client verifies quoted phrases against the returned text.
  ::  spend the byte budget on the match before any surrounding text.
  =/  width  (met 3 query)
  =/  size  (max snippet-len width)
  =/  lead  (min (sub size width) ?:((lth u.pos 80) u.pos 64))
  =.  cs  (slag (sub u.pos lead) cs)
  |-  ^-  @t
  ?~  cs  ''
  ?:  &((gte i.cs 128) (lth i.cs 192))  $(cs t.cs)
  (clip size (crip cs))
::  +parse-scope: parse a scope cord once for O(1) hit pre-filtering
::
++  parse-scope
  |=  raw=@t
  ^-  scope:v1:se
  ?:  =('' raw)  [%all ~]
  =/  bk
    %+  rush  raw
    ;~(pfix (jest 'notes/') ;~(plug ;~(pfix sig fed:ag) ;~(pfix fas sym)))
  ?^  bk  [%note u.bk]
  =/  ch
    %+  rush  raw
    ;~(plug (perk %chat %heap %diary ~) ;~(pfix fas ;~(pfix sig fed:ag)) ;~(pfix fas sym))
  ?^  ch  [%channel u.ch]
  =/  grp
    (rush raw ;~(plug ;~(pfix sig fed:ag) ;~(pfix fas sym)))
  ?^  grp  [%group u.grp]
  [%bad ~]
::  +matches-scope: check whether an indexed doc falls within a parsed scope
::
++  matches-scope
  |=  [sc=scope:v1:se d=doc:v1:se]
  ^-  ?
  ?-  -.sc
    %all      &
    %bad      |
    %group    ?^(group.d =(u.group.d group.sc) ?=(%channel -.target.d))
    %channel  &(?=(%channel -.target.d) =(nest.target.d nest.sc))
    %note     &(?=(%note -.target.d) =(book.target.d book.sc))
  ==
::  +parent-of: the post or message a reply hangs off, if this is one
::
++  parent-of
  |=  =target:v1:se
  ^-  (unit target:v1:se)
  ?-  -.target
    %channel  ?~(reply.target ~ `target(reply ~))
    %chat     ?~(reply.target ~ `target(reply ~))
    %note     ~
  ==
::  +digest: a target's index key
::
++  digest
  |=  =target:v1:se
  ^-  tid:v1:se
  (shaf %sear (jam target))
::  +describe: restore the shape expected by the result filter
::
++  describe
  |=  r=row
  ^-  doc:v1:se
  ?^  -.r  r
  [target.r '' '' '' author.r time.r group.r]
::  +successor: first key strictly past a saved position in map order
::
++  successor
  |*  [tree=(map @ *) prev=(unit @)]
  ^-  (unit @)
  =|  best=(unit @)
  |-  ^-  (unit @)
  ?~  tree  best
  ?:  &(?=(^ prev) (gor p.n.tree u.prev))
    $(tree r.tree)
  $(tree l.tree, best `p.n.tree)
::  +dex: index operations
::
++  dex
  |_  ix=index
  ::  +free-id: reserve old digests until even their last posting is gone
  ::
  ++  free-id
    ^-  did
    =/  id=@  next.ix
    |-  ^-  did
    ?:  ?|  (~(has by legacy.ix) id)
            (~(has by trail.ix) id)
            &(?=(^ moving.ix) =(tid.u.moving.ix id))
        ==
      $(id +(id))
    id
  ::
  ++  store
    |=  [=tid:v1:se id=did d=meta]
    ^+  ix
    %=  ix
      next    +(id)
      live    +(live.ix)
      docs    (~(put by docs.ix) id d)
      by-tid  (~(put by by-tid.ix) tid id)
    ==
  ::  +lookup: resolve a posting to its document, ignoring tombstones
  ::
  ++  lookup
    |=  ref=@
    ^-  (unit doc:v1:se)
    ?^  d=(~(get by docs.ix) ref)
      `[target.u.d '' '' '' author.u.d time.u.d group.u.d]
    ?~  old=(~(get by legacy.ix) ref)  ~
    `(describe u.old)
  ::  +strip: make an edit or deletion visible before the next sweep
  ::
  ++  strip
    |=  =tid:v1:se
    ^+  ix
    =.  ix
      ?^  id=(~(get by by-tid.ix) tid)
        =?  moving.ix  &(?=(^ moving.ix) =(tid tid.u.moving.ix))
          `u.moving.ix(id ~)
        %=  ix
          docs    (~(del by docs.ix) u.id)
          by-tid  (~(del by by-tid.ix) tid)
          live    (dec live.ix)
          dead    +(dead.ix)
        ==
      ?~  old=(~(get by legacy.ix) tid)  ix
      ::  keep the reverse keys for bounded disposal of old postings
      ::
      =?  trail.ix  ?=(@ -.u.old)
        (~(put by trail.ix) tid (silt ;;((list key:v1:se) (cue keys.u.old))))
      ix(legacy (~(del by legacy.ix) tid))
    ?.  &(?=(~ docs.ix) ?=(~ legacy.ix))  ix
    ix(terms ~, grams ~, dead 0, trail ~, moving ~, sweep ~)
  ::  +replace: the last posting takes the term and its trigrams with it
  ::
  ++  replace
    |=  [k=key:v1:se ps=postings]
    ^+  ix
    ?^  ps  ix(terms (~(put by terms.ix) k ps))
    ix(terms (~(del by terms.ix) k), grams (shed (silt ~[k])))
  ::
  ++  migrating
    |(?=(^ moving.ix) ?=(^ trail.ix) ?=(^ legacy.ix))
  ::
  ++  busy
    ?|  migrating
        ?=(^ sweep.ix)
        &((gte dead.ix 256) (gth (mul 5 dead.ix) live.ix))
    ==
  ::  +start-row: reuse the root of an old reverse set, or unpack one
  ::  prototype row. an erased row has only its reverse set left.
  ::
  ++  start-row
    ^+  ix
    =/  [=tid:v1:se keys=(set key:v1:se)]
      ?^  t=trail.ix  n.t
      ?>  ?=(^ legacy.ix)
      =/  r  q.n.legacy.ix
      ?>  ?=(@ -.r)
      [p.n.legacy.ix (silt ;;((list key:v1:se) (cue keys.r)))]
    =/  id=(unit did)
      ?~  old=(~(get by legacy.ix) tid)  ~
      `free-id
    =?  ix  ?=(^ id)
      =/  d  (describe (~(got by legacy.ix) tid))
      (store tid u.id [target.d author.d time.d group.d])
    %=  ix
      legacy  (~(del by legacy.ix) tid)
      trail   (~(del by trail.ix) tid)
      moving  `[tid id keys]
    ==
  ::  +compact: transfer existing ranks, bounded by both rows and keys
  ::
  ++  compact
    |=  [rows=@ud budget=@ud]
    ^+  ix
    ?:  =(0 budget)  ix
    =/  m  moving.ix
    ?~  m
      ?:  |(=(0 rows) !migrating)  ix
      $(rows (dec rows), ix start-row)
    =/  keys  left.u.m
    ?~  keys  $(ix ix(moving ~))
    =/  k  n.keys
    =/  ps  (~(got by terms.ix) k)
    =/  rest  (~(del by ps) tid.u.m)
    =?  rest  ?=(^ id.u.m)
      (~(put by rest) u.id.u.m (~(got by ps) tid.u.m))
    =.  ix  (replace k rest)
    =/  rest-keys  (~(del in left.u.m) k)
    =.  moving.ix  ?~(rest-keys ~ `u.m(left rest-keys))
    $(budget (dec budget))
  ::  +sweep: resume even within a common term. count both term changes
  ::  and posting checks. edits during a pass accrue toward the next.
  ::
  ++  sweep
    |=  budget=@ud
    ^+  ix
    ?:  |(migrating !busy)  ix
    =?  ix  ?=(~ sweep.ix)  ix(sweep `[~ ~], dead 0)
    |-  ^+  ix
    ?:  =(0 budget)  ix
    =/  cur  (need sweep.ix)
    =/  step=(unit @)
      ?~  word.cur  ~
      (successor (~(gut by terms.ix) u.word.cur ~) after.cur)
    ?~  step
      ?~  k=(successor terms.ix word.cur)  ix(sweep ~)
      $(ix ix(sweep `[k ~]), budget (dec budget))
    ?>  ?=(^ word.cur)
    =/  key  u.word.cur
    =?  ix  !(~(has by docs.ix) u.step)
      (replace key (~(del by (~(got by terms.ix) key)) u.step))
    $(ix ix(sweep `[word.cur step]), budget (dec budget))
  ::  +shed: drop trigram entries for terms that no longer exist
  ::
  ++  shed
    |=  dead=(set key:v1:se)
    ^-  (jug gram:v1:se key:v1:se)
    =/  kl=(list key:v1:se)  ~(tap in dead)
    =/  gg  grams.ix
    |-  ^-  (jug gram:v1:se key:v1:se)
    ?~  kl  gg
    =/  gs=(list gram:v1:se)  (grams i.kl)
    =.  gg
      |-  ^-  (jug gram:v1:se key:v1:se)
      ?~  gs  gg
      =/  s=(set key:v1:se)  (~(del in (~(get ju gg) i.gs)) i.kl)
      ?~  s  $(gs t.gs, gg (~(del by gg) i.gs))
      $(gs t.gs, gg (~(put by gg) i.gs s))
    $(kl t.kl)
  ::  +sow: add trigram entries for newly seen terms
  ::
  ++  sow
    |=  kl=(list key:v1:se)
    ^-  (jug gram:v1:se key:v1:se)
    =/  gg  grams.ix
    |-  ^-  (jug gram:v1:se key:v1:se)
    ?~  kl  gg
    =/  gs=(list gram:v1:se)  (grams i.kl)
    =.  gg
      |-  ^-  (jug gram:v1:se key:v1:se)
      ?~  gs  gg
      $(gs t.gs, gg (~(put ju gg) i.gs i.kl))
    $(kl t.kl)
  ::  +weigh: a document's per-term weights
  ::
  ++  weigh
    |=  [title=@t text=@t]
    ^-  (map key:v1:se rank:v1:se)
    =/  out  (tally ~ (tokens title) rank-title)
    (tally out (tokens text) rank-body)
  ::
  ++  tally
    |=  [out=(map key:v1:se rank:v1:se) ks=(list key:v1:se) w=rank:v1:se]
    ^-  (map key:v1:se rank:v1:se)
    |-
    ?~  ks  out
    =/  cur  (~(gut by out) i.ks 0)
    =/  new  ?:((gte cur rank-cap) cur (add cur w))
    $(ks t.ks, out (~(put by out) i.ks new))
  ::  +catalog: index a document, replacing any earlier version of it
  ::
  ::    a document with no indexable terms (only stopwords, punctuation or
  ::    emoji) is retracted rather than stored: nothing could ever match it.
  ::
  ++  catalog
    |=  =entry:v1:se
    ^+  ix
    =/  =tid:v1:se  (digest target.entry)
    =.  ix  (strip tid)
    =/  weights  (weigh title.entry text.entry)
    ?:  =(~ weights)  ix
    =/  wl=(list [k=key:v1:se r=rank:v1:se])  ~(tap by weights)
    =/  keys  (turn wl |=([k=key:v1:se r=rank:v1:se] k))
    =/  fresh=(list key:v1:se)
      %+  skim  keys
      |=(k=key:v1:se !(~(has by terms.ix) k))
    =/  id  free-id
    =.  ix  (store tid id [target.entry author.entry time.entry group.entry])
    =/  par=(unit target:v1:se)  (parent-of target.entry)
    =?  kids.ix  ?=(^ par)  (~(put ju kids.ix) (digest u.par) tid)
    =.  terms.ix
      =/  ts  terms.ix
      |-  ^-  (map key:v1:se postings)
      ?~  wl  ts
      =/  ps=postings  (~(gut by ts) k.i.wl ~)
      $(wl t.wl, ts (~(put by ts) k.i.wl (~(put by ps) id r.i.wl)))
    =.  grams.ix  (sow fresh)
    ix
  ::  +retract: remove a document and every reply hanging off it
  ::
  ::    +strip alone is what a re-index wants — an edited message keeps
  ::    its replies. a deletion wants this, so the replies don't survive
  ::    as results pointing at a message that no longer exists.
  ::
  ++  retract
    |=  =tid:v1:se
    ^+  ix
    =/  par=(unit tid:v1:se)
      =/  t=(unit target:v1:se)
        ?^  id=(~(get by by-tid.ix) tid)
          `target:(~(got by docs.ix) u.id)
        ?~  r=(~(get by legacy.ix) tid)  ~
        `target:(describe u.r)
      ?~  t  ~
      ?~  p=(parent-of u.t)  ~
      `(digest u.p)
    =/  children=(list tid:v1:se)  ~(tap in (~(get ju kids.ix) tid))
    =.  ix       (strip tid)
    =.  kids.ix  (~(del by kids.ix) tid)
    =?  kids.ix  ?=(^ par)  (~(del ju kids.ix) u.par tid)
    |-  ^+  ix
    ?~  children  ix
    $(children t.children, ix (retract i.children))
  ::  +erase: retract a document by target
  ::
  ++  erase
    |=  =target:v1:se
    ^+  ix
    (retract (digest target))
  ::  +purge: retract every document owned by one source
  ::
  ++  purge
    |=  =source:v1:se
    ^+  ix
    =/  old=(list tid:v1:se)
      %+  murn  ~(tap by legacy.ix)
      |=  [=tid:v1:se r=row]
      ^-  (unit tid:v1:se)
      ?.(=(source (owner target:(describe r))) ~ `tid)
    =/  fresh=(list tid:v1:se)
      %+  murn  ~(tap by by-tid.ix)
      |=  [=tid:v1:se id=did]
      ^-  (unit tid:v1:se)
      =/  d  (~(got by docs.ix) id)
      ?:(=(source (owner target.d)) `tid ~)
    =/  tl  (weld old fresh)
    |-  ^+  ix
    ?~  tl  ix
    $(tl t.tl, ix (retract i.tl))
  ::  +has-live: dead terms cannot consume the fuzzy candidate budget
  ::
  ++  has-live
    |=  k=key:v1:se
    ^-  ?
    =/  ps=postings  (~(gut by terms.ix) k ~)
    |-  ^-  ?
    ?~  ps  |
    ?:  (~(has by docs.ix) p.n.ps)  &
    ?:  (~(has by legacy.ix) p.n.ps)  &
    ?:  ?&  ?=(^ moving.ix)
            ?=(^ id.u.moving.ix)
            =(p.n.ps tid.u.moving.ix)
        ==
      &
    ?:  $(ps l.ps)  &
    $(ps r.ps)
  ::  +nearby: stored terms sharing enough trigrams with .term
  ::
  ++  nearby
    |=  term=key:v1:se
    ^-  (list key:v1:se)
    =/  gs=(list gram:v1:se)  (grams term)
    =/  total  (lent gs)
    ?:  =(0 total)  ~
    =/  counts=(map key:v1:se @ud)
      =/  counts=(map key:v1:se @ud)  ~
      |-  ^+  counts
      ?~  gs  counts
      =/  ks=(list key:v1:se)  ~(tap in (~(get ju grams.ix) i.gs))
      =.  counts
        |-  ^+  counts
        ?~  ks  counts
        $(ks t.ks, counts (~(put by counts) i.ks +((~(gut by counts) i.ks 0))))
      $(gs t.gs)
    ::  A single edit can destroy up to four trigrams. For short
    ::  words a central swap can even destroy all of them (serach).
    ::  Probe at most five swaps directly, never scan the vocabulary.
    ::
    =/  word  (trip term)
    =/  len  (lent word)
    =/  check  &((gte len 5) (lte len 11) (letters word))
    =.  counts
      ?.  &(check (lte len 6))  counts
      =/  pre=tape  ~
      |-  ^+  counts
      ?~  word  counts
      ?~  t.word  counts
      =/  alt  (crip (weld (flop pre) [i.t.word i.word t.t.word]))
      =.  counts
        ?.  (~(has by terms.ix) alt)  counts
        (~(put by counts) alt total)
      $(pre [i.word pre], word t.word)
    ::  Keep the 60% threshold unless the spelling is verified.
    ::  Promote verified edits above incidental overlap before capping.
    ::
    =/  kept=(list [k=key:v1:se n=@ud])
      %+  murn  ~(tap by counts)
      |=  [k=key:v1:se n=@ud]
      ^-  (unit [k=key:v1:se n=@ud])
      ?:  =(k term)  ~
      ?.  (has-live k)  ~
      ?:  =(n total)  `[k n]
      ?:  ?&  check
              (gte (add n 4) total)
              (gte (met 3 k) (dec len))
              (lte (met 3 k) +(len))
              (letters (trip k))
              (one-edit word (trip k))
          ==
        `[k total]
      ?.  (gte (mul 10 n) (mul 6 total))  ~
      `[k n]
    %+  scag  fuzzy-cap
    %+  turn
      %+  sort  kept
      |=([a=[k=key:v1:se n=@ud] b=[k=key:v1:se n=@ud]] (gth n.a n.b))
    |=([k=key:v1:se n=@ud] k)
  ::  +candidates: per-document score contribution for one query term
  ::
  ::    a partially moved row can match the same query word under two
  ::    keys. take the best match before counting distinct query words.
  ::
  ++  candidates
    |=  term=key:v1:se
    ^-  (map @ @ud)
    =/  out  (raw-candidates term)
    ?~  m=moving.ix  out
    ?~  id.u.m  out
    ?~  score=(~(get by out) tid.u.m)  out
    =/  best  (max u.score (~(gut by out) u.id.u.m 0))
    (~(put by (~(del by out) tid.u.m)) u.id.u.m best)
  ::
  ++  raw-candidates
    |=  term=key:v1:se
    ^-  (map @ @ud)
    ::  Reserve disjoint score ranges so even a repeated fuzzy
    ::  title cannot bury an exact body match.
    ::
    =/  part-base  (mul rank-cap weight-fuzzy)
    =/  exact-base  (add part-base (mul rank-cap weight-part))
    =/  out=(map @ @ud)
      %-  ~(run by (~(gut by terms.ix) term ~))
      |=(r=rank:v1:se (add exact-base (mul r weight-exact)))
    =/  near=(list key:v1:se)  (nearby term)
    |-  ^-  (map @ @ud)
    ?~  near  out
    =/  w=@ud  ?:((contains term i.near) weight-part weight-fuzzy)
    =/  base  ?:(=(w weight-part) part-base 0)
    =/  pl=(list [p=@ q=rank:v1:se])
      ~(tap by (~(gut by terms.ix) i.near ~))
    =.  out
      |-  ^-  (map @ @ud)
      ?~  pl  out
      =/  cur  (~(gut by out) p.i.pl 0)
      $(pl t.pl, out (~(put by out) p.i.pl (max cur (add base (mul q.i.pl w)))))
    $(near t.near)
  ::  +seek: score every document matching .query
  ::
  ::    results are ranked by how many of the query's distinct terms the
  ::    document matched, then by score, then by recency.
  ::
  ++  seek
    |=  [query=@t src=(unit source:v1:se)]
    ^-  (list hit:v1:se)
    =/  qs=(list key:v1:se)  ~(tap in (silt (tokens query)))
    =/  acc=(map @ [hits=@ud score=@ud])
      ::  One term already gives us a single score per document.
      ::
      ?:  =(1 (lent qs))
        %-  ~(run by (candidates (snag 0 qs)))
        |=(v=@ud [1 v])
      =/  acc=(map @ [hits=@ud score=@ud])  ~
      |-  ^+  acc
      ?~  qs  acc
      =/  cl=(list [p=@ q=@ud])  ~(tap by (candidates i.qs))
      =.  acc
        |-  ^+  acc
        ?~  cl  acc
        =/  cur=[hits=@ud score=@ud]  (~(gut by acc) p.i.cl [0 0])
        %=  $
          cl   t.cl
          acc  (~(put by acc) p.i.cl [+(hits.cur) (add score.cur q.i.cl)])
        ==
      $(qs t.qs)
    =/  hits=(list hit:v1:se)
      %+  murn  ~(tap by acc)
      |=  [ref=@ v=[hits=@ud score=@ud]]
      ^-  (unit hit:v1:se)
      ?~  d=(lookup ref)  ~
      =/  doc  u.d
      =/  wanted=?
        ?~  src  &
        =(u.src (owner target.doc))
      ?.  wanted  ~
      `[doc (add (mul hits.v term-bonus) score.v)]
    %+  sort  hits
    |=  [a=hit:v1:se b=hit:v1:se]
    ?.  =(score.a score.b)  (gth score.a score.b)
    ?.  =(time.doc.a time.doc.b)  (gth time.doc.a time.doc.b)
    ::  preserve the old digest map's traversal order across pages
    ::
    (gor (digest target.doc.b) (digest target.doc.a))
  --
::  producer helpers
::
::    +running lets a producing agent stay quiet on ships where %search
::    isn't installed, the same way they guard their %activity pokes.
::
++  running
  |=  [our=ship now=@da]
  ^-  ?
  .^(? %gu /(scot %p our)/search/(scot %da now)/$)
::
++  submit
  |=  [our=ship =action:v1:se]
  ^-  card
  [%pass /search/submit %agent [our %search] %poke %search-action-1 !>(action)]
::
::  +stopwords: terms too common to be worth an inverted-index posting
::
::    kept as one space-separated cord rather than a list literal purely
::    for legibility; +tokens consults this once per word, so the parse
::    is memoized rather than re-run on every lookup.
::
++  stopwords
  ~+
  ^-  (set @t)
  %-  silt
  %+  rash
    ^-  @t
    %-  crip
    ;:  weld
      "a about after again all also am an and any are as at be been "
      "being both but by can could did do does doing don't down each "
      "for from had has have he her here hers him his how i if in into "
      "is it it's its just me more most my no nor not of off ok on once "
      "only or other ought our ours out over own same she should so "
      "some such than that the their them then there these they this "
      "those to too under until up very was we were what when where "
      "which while who whom why will with would yes yet you your yours"
    ==
  (more ace (cook crip (plus ;~(less ace prn))))
--
