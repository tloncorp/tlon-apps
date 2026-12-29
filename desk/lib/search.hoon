::  search: tokenizer and inverted-index core for the %search agent
::
::    the index is a plain inverted map from normalized term to the
::    documents containing it, with a trigram side-index that supplies
::    prefix and typo tolerance. it holds no document text beyond a
::    display snippet, so it stays a fraction of the size of the corpus
::    it covers.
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
::  +snippet: the stored display slice of a document body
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
::  $query-scope: a chat's identity is part of the immutable target
::
+$  query-scope  $%(scope:v1:se [%chat =whom:v1:se])
::  +parse-scope: parse a scope cord once for O(1) hit pre-filtering
::
++  parse-scope
  |=  raw=@t
  ^-  query-scope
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
  ?^  peer=(slaw %p raw)  [%chat %ship u.peer]
  ?^  club=(slaw %uv raw)  [%chat %club u.club]
  [%bad ~]
::  +matches-scope: check whether an indexed doc falls within a parsed scope
::
++  matches-scope
  |=  [sc=query-scope m=meta:v1:se]
  ^-  ?
  ?-  -.sc
    %all      &
    %bad      |
    %group    ?^(group.m =(u.group.m group.sc) ?=(%channel -.target.m))
    %channel  &(?=(%channel -.target.m) =(nest.target.m nest.sc))
    %chat     &(?=(%chat -.target.m) =(whom.target.m whom.sc))
    %note     &(?=(%note -.target.m) =(book.target.m book.sc))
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
::  +dex: index operations
::
++  dex
  |_  ix=index:v1:se
  ::  +strip: tombstone a document in O(log N); dead postings are ignored
  ::  by +seek and reclaimed later by +sweep (or immediately if no live
  ::  docs remain)
  ::
  ++  strip
    |=  =tid:v1:se
    ^+  ix
    ?~  id=(~(get by by-tid.ix) tid)  ix
    =.  docs.ix    (~(del by docs.ix) u.id)
    =.  by-tid.ix  (~(del by by-tid.ix) tid)
    =.  live.ix    (dec live.ix)
    =?  ix  =(~ docs.ix)
      ix(terms ~, grams ~, dead 0)
    =?  dead.ix  ?=(^ docs.ix)
      +(dead.ix)
    ix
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
    |=  fresh=(set key:v1:se)
    ^-  (jug gram:v1:se key:v1:se)
    =/  kl=(list key:v1:se)  ~(tap in fresh)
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
    =/  ks=(set key:v1:se)  ~(key by weights)
    =/  fresh=(set key:v1:se)
      %-  silt
      %+  skim  ~(tap in ks)
      |=(k=key:v1:se !(~(has by terms.ix) k))
    =/  id=did:v1:se  next.ix
    =.  next.ix  +(next.ix)
    =.  live.ix  +(live.ix)
    =/  =meta:v1:se
      [target.entry author.entry time.entry group.entry]
    =.  docs.ix    (~(put by docs.ix) id meta)
    =.  by-tid.ix  (~(put by by-tid.ix) tid id)
    =/  par=(unit target:v1:se)  (parent-of target.entry)
    =?  kids.ix  ?=(^ par)  (~(put ju kids.ix) (digest u.par) tid)
    =.  terms.ix
      =/  wl=(list [k=key:v1:se r=rank:v1:se])  ~(tap by weights)
      =/  ts  terms.ix
      |-  ^-  (map key:v1:se postings:v1:se)
      ?~  wl  ts
      =/  ps=postings:v1:se  (~(gut by ts) k.i.wl ~)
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
      ?~  id=(~(get by by-tid.ix) tid)  ~
      ?~  m=(~(get by docs.ix) u.id)  ~
      ?~  p=(parent-of target.u.m)  ~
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
    =/  tl=(list tid:v1:se)
      %+  murn  ~(tap by docs.ix)
      |=  [id=did:v1:se =meta:v1:se]
      ^-  (unit tid:v1:se)
      ?.(=(source (owner target.meta)) ~ `(digest target.meta))
    |-  ^+  ix
    ?~  tl  ix
    $(tl t.tl, ix (retract i.tl))
  ::  +has-live: does this term still have at least one live posting?
  ::
  ::    walks the posting tree directly and stops at the first live doc
  ::    so +nearby can skip dead vocabulary without tapping the map.
  ::
  ++  has-live
    |=  k=key:v1:se
    ^-  ?
    =/  ps=postings:v1:se  (~(gut by terms.ix) k ~)
    |-  ^-  ?
    ?~  ps  |
    ?:  (~(has by docs.ix) p.n.ps)  &
    ?:  $(ps l.ps)  &
    $(ps r.ps)
  ::  +next-term: first term strictly after .cur in +gor order
  ::
  ++  next-term
    |=  [m=(map key:v1:se postings:v1:se) cur=(unit key:v1:se)]
    ^-  (unit key:v1:se)
    |-  ^-  (unit key:v1:se)
    ?~  m  ~
    ?~  cur
      ?~  l.m  `p.n.m
      $(m l.m)
    ?:  &(!=(u.cur p.n.m) (gor u.cur p.n.m))
      =/  left  $(m l.m)
      ?^  left  left
      `p.n.m
    $(m r.m)
  ::  +take-postings: up to .lim doc ids strictly after .cur in +gor
  ::  order, returned in descending +gor order (head is the max visited)
  ::  paired with the unused budget.
  ::
  ++  take-postings
    |=  [m=postings:v1:se cur=(unit did:v1:se) lim=@ud]
    ^-  [(list did:v1:se) @ud]
    =|  acc=(list did:v1:se)
    =/  rem=@ud  lim
    |-  ^-  [(list did:v1:se) @ud]
    ?:  |(?=(~ m) =(0 rem))  [acc rem]
    ?~  cur
      =/  r1  $(m l.m)
      =.  acc  -.r1
      =.  rem  +.r1
      ?:  =(0 rem)  [acc rem]
      =.  acc  [p.n.m acc]
      =.  rem  (dec rem)
      ?:  =(0 rem)  [acc rem]
      $(m r.m)
    ?:  &(!=(u.cur p.n.m) (gor u.cur p.n.m))
      =/  r1  $(m l.m)
      =.  acc  -.r1
      =.  rem  +.r1
      ?:  =(0 rem)  [acc rem]
      =.  acc  [p.n.m acc]
      =.  rem  (dec rem)
      ?:  =(0 rem)  [acc rem]
      $(m r.m, cur ~)
    $(m r.m)
  ::  +sweep: incrementally reclaim dead postings up to a posting-check
  ::  budget, resuming from .cur without materializing the full vocabulary
  ::  or any full posting map. returns updated index and next cursor (~
  ::  when the sweep is complete).
  ::
  ++  sweep
    |=  [cur=sweep-cursor:v1:se budget=@ud]
    ^-  [index:v1:se (unit sweep-cursor:v1:se)]
    =/  rem=@ud  (max 1 budget)
    =/  ts=(map key:v1:se postings:v1:se)  terms.ix
    =/  gone=(set key:v1:se)  ~
    |-  ^-  [index:v1:se (unit sweep-cursor:v1:se)]
    ?:  =(0 rem)
      =.  terms.ix  ts
      =.  grams.ix  (shed gone)
      [ix `cur]
    =/  target=(unit [k=key:v1:se after=(unit did:v1:se)])
      ?^  post.cur
        ?~(term.cur ~ `[u.term.cur post.cur])
      ?~  nxt=(next-term ts term.cur)  ~
      `[u.nxt ~]
    ?~  target
      =.  terms.ix  ts
      =.  grams.ix  (shed gone)
      [ix ~]
    =/  k=key:v1:se  k.u.target
    ?~  ups=(~(get by ts) k)
      $(rem (dec rem), cur [`k ~])
    =/  [ids=(list did:v1:se) left=@ud]  (take-postings u.ups after.u.target rem)
    =/  clean=[p=postings:v1:se c=?]
      =/  p=postings:v1:se  u.ups
      =/  l=(list did:v1:se)  ids
      =/  c=?  |
      |-  ^-  [postings:v1:se ?]
      ?~  l  [p c]
      ?:  (~(has by docs.ix) i.l)  $(l t.l)
      $(l t.l, p (~(del by p) i.l), c &)
    =.  ts
      ?.  c.clean  ts
      ?~  p.clean  (~(del by ts) k)
      (~(put by ts) k p.clean)
    =?  gone  &(c.clean ?=(~ p.clean))  (~(put in gone) k)
    ?:  |(?=(~ p.clean) (gth left 0))
      $(rem ?:(=(left rem) (dec rem) left), cur [`k ~])
    ?~  ids
      $(rem (dec rem), cur [`k ~])
    $(rem 0, cur [`k `i.ids])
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
    =/  ranked=(list [k=key:v1:se n=@ud])
      %+  sort  kept
      |=([a=[k=key:v1:se n=@ud] b=[k=key:v1:se n=@ud]] (gth n.a n.b))
    =|  out=(list key:v1:se)
    =|  taken=@ud
    |-  ^-  (list key:v1:se)
    ?:  |(?=(~ ranked) (gte taken fuzzy-cap))  (flop out)
    ?.  (has-live k.i.ranked)  $(ranked t.ranked)
    $(ranked t.ranked, out [k.i.ranked out], taken +(taken))
  ::  +candidates: per-document score contribution for one query term
  ::
  ++  candidates
    |=  term=key:v1:se
    ^-  (map did:v1:se @ud)
    ::  Reserve disjoint score ranges so even a repeated fuzzy
    ::  title cannot bury an exact body match.
    ::
    =/  part-base  (mul rank-cap weight-fuzzy)
    =/  exact-base  (add part-base (mul rank-cap weight-part))
    =/  out=(map did:v1:se @ud)
      %-  ~(run by (~(gut by terms.ix) term ~))
      |=(r=rank:v1:se (add exact-base (mul r weight-exact)))
    =/  near=(list key:v1:se)  (nearby term)
    |-  ^-  (map did:v1:se @ud)
    ?~  near  out
    =/  w=@ud  ?:((contains term i.near) weight-part weight-fuzzy)
    =/  base  ?:(=(w weight-part) part-base 0)
    =/  pl=(list [p=did:v1:se q=rank:v1:se])
      ~(tap by (~(gut by terms.ix) i.near ~))
    =.  out
      |-  ^-  (map did:v1:se @ud)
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
    ^-  (list match:v1:se)
    =/  qs=(list key:v1:se)  ~(tap in (silt (tokens query)))
    =/  acc=(map did:v1:se [hits=@ud score=@ud])
      ::  One term already gives us a single score per document.
      ::
      ?:  =(1 (lent qs))
        %-  ~(run by (candidates (snag 0 qs)))
        |=(v=@ud [1 v])
      =/  acc=(map did:v1:se [hits=@ud score=@ud])  ~
      |-  ^+  acc
      ?~  qs  acc
      =/  cl=(list [p=did:v1:se q=@ud])  ~(tap by (candidates i.qs))
      =.  acc
        |-  ^+  acc
        ?~  cl  acc
        =/  cur=[hits=@ud score=@ud]  (~(gut by acc) p.i.cl [0 0])
        %=  $
          cl   t.cl
          acc  (~(put by acc) p.i.cl [+(hits.cur) (add score.cur q.i.cl)])
        ==
      $(qs t.qs)
    =/  hits=(list match:v1:se)
      %+  murn  ~(tap by acc)
      |=  [id=did:v1:se v=[hits=@ud score=@ud]]
      ^-  (unit match:v1:se)
      ?~  m=(~(get by docs.ix) id)  ~
      =/  wanted=?
        ?~  src  &
        =(u.src (owner target.u.m))
      ?.  wanted  ~
      `[u.m (add (mul hits.v term-bonus) score.v)]
    %+  sort  hits
    |=  [a=match:v1:se b=match:v1:se]
    ?.  =(score.a score.b)  (gth score.a score.b)
    ?.  =(time.meta.a time.meta.b)  (gth time.meta.a time.meta.b)
    (gor target.meta.a target.meta.b)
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
