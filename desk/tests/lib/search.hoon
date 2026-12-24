::  tests for the %search tokenizer and index core
::
/-  se=search
/+  sl=search, *test
|%
++  sid  ~sidwyn-nimnev-nocsyx-lassul
::  +book-target: a note target, the cheapest shape to build in tests
::
++  bt
  |=  id=@ud
  ^-  target:v1:se
  [%note [sid %notebook] id]
::
++  ent
  |=  [id=@ud title=@t text=@t]
  ^-  entry:v1:se
  [(bt id) title 'Notebook' text `sid ~2026.1.1 ~]
::  +msg: a chat entry, for tests that need a second source
::
++  msg
  |=  [t=@da text=@t]
  ^-  entry:v1:se
  [[%chat [%ship sid] [sid t] ~] '' 'DM' text `sid t ~]
::  +rep: a chat reply hanging off the message sent at .t
::
++  rep
  |=  [t=@da r=@da text=@t]
  ^-  entry:v1:se
  [[%chat [%ship sid] [sid t] `[sid r]] '' 'DM' text `sid r ~]
::  +index-of: an index holding the given entries
::
++  index-of
  |=  entries=(list entry:v1:se)
  ^-  index:sl
  =|  ix=index:sl
  |-  ^-  index:sl
  ?~  entries  ix
  $(entries t.entries, ix (~(catalog dex:sl ix) i.entries))
::
++  hit-ids
  |=  hits=(list hit:v1:se)
  ^-  (list @ud)
  %+  turn  hits
  |=  h=hit:v1:se
  ?>(?=([%note *] target.doc.h) id.target.doc.h)
::
++  seek-ids
  |=  [ix=index:sl query=@t]
  ^-  (list @ud)
  (hit-ids (~(seek dex:sl ix) query ~))
::
::  +legacy: a one-row digest index with known weights and reverse keys
::
++  legacy
  |=  [e=entry:v1:se ref=@uvH packed=?]
  ^-  index:sl
  =/  ix  (index-of ~[e])
  =/  keys  ~(key by terms.ix)
  =/  r=row:sl
    ?:  packed  [(jam ~(tap in keys)) target.e author.e time.e group.e]
    [target.e title.e context.e 'old text' author.e time.e group.e]
  =.  terms.ix
    %-  ~(run by terms.ix)
    |=  ps=postings:sl
    (~(put by *postings:sl) ref (~(got by ps) 0))
  =.  legacy.ix  (~(put by legacy.ix) ref r)
  =?  trail.ix  !packed  (~(put by trail.ix) ref keys)
  ix(next 0, live 0, by-tid ~, docs ~)
::
++  test-rekey-existing-scores
  =/  e  (ent 7 'glacier' 'glaciers glacier gelato interop')
  =/  tid  (digest:sl target.e)
  =/  old  (legacy e tid |)
  =/  fresh  (index-of ~[e])
  =/  half  (~(compact dex:sl old) 1 1)
  ?>  ?=(^ moving.half)
  =/  done  (~(compact dex:sl half) 1 3)
  =/  proto  (legacy e tid &)
  =/  score
    |=  ix=index:sl
    =/  hits  (~(seek dex:sl ix) 'glacier gelato interop' ~)
    ?>  ?=([* ~] hits)
    score.i.hits
  ;:  weld
    %+  expect-eq  !>(3)  !>(~(wyt in left.u.moving.half))
    %+  expect-eq  !>((score old))  !>((score half))
    %+  expect-eq  !>((score fresh))  !>((score done))
    %+  expect-eq  !>(fresh)  !>(done)
    %+  expect-eq  !>(fresh)  !>((~(compact dex:sl proto) 1 4))
    %+  expect-eq  !>(`(list @ud)`~[7])  !>((seek-ids half 'glacer'))
  ==
::
::  a fuzzy and exact match for one query word can straddle the cursor
::
++  test-fuzzy-across-move
  =/  e  (ent 1 'sunrise' 'sunrises')
  =/  ix  (legacy e (digest:sl target.e) |)
  =/  half  (~(compact dex:sl ix) 1 1)
  =/  score
    |=  i=index:sl
    =/  hits  (~(seek dex:sl i) 'sunrise' ~)
    ?>  ?=([* ~] hits)
    score.i.hits
  %+  expect-eq  !>((score ix))  !>((score half))
::
++  test-edit-legacy-row
  =/  e  (ent 1 '' 'glacier snowstorm')
  =/  tid  (digest:sl target.e)
  =/  ix  (legacy e tid |)
  =/  live  (~(catalog dex:sl ix) (ent 2 '' 'frost'))
  =/  half  (~(compact dex:sl live) 1 1)
  =/  edited  (~(catalog dex:sl half) (ent 1 '' 'panda'))
  =/  done  (~(compact dex:sl edited) 1 32)
  =/  gone  (~(erase dex:sl half) target.e)
  =/  erased  (~(compact dex:sl gone) 1 32)
  ;:  weld
    %+  expect-eq  !>(~)  !>((seek-ids edited 'glacier snowstorm'))
    %+  expect-eq  !>(~)  !>((seek-ids done 'glacier snowstorm'))
    %+  expect-eq  !>(~)  !>((seek-ids erased 'glacier snowstorm'))
    %+  expect-eq  !>(`(list @ud)`~[2])  !>((seek-ids erased 'frost'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids done 'panda'))
    %+  expect-eq  !>(|)  !>(~(migrating dex:sl done))
    %+  expect-eq  !>(2)  !>(live.done)
  ==
::
++  test-erase-before-move
  =/  e  (ent 1 '' 'glacier')
  =/  ix  (legacy e (digest:sl target.e) &)
  =.  ix  (~(catalog dex:sl ix) (ent 2 '' 'frost'))
  =.  ix  (~(erase dex:sl ix) target.e)
  =/  done  (~(compact dex:sl ix) 1 1)
  ;:  weld
    %+  expect-eq  !>(~)  !>((seek-ids ix 'glacier'))
    %+  expect-eq  !>(|)  !>((~(has by terms.done) 'glacier'))
    %+  expect-eq  !>(~)  !>(trail.done)
    %+  expect-eq  !>(`(list @ud)`~[2])  !>((seek-ids done 'frost'))
  ==
::
++  test-reserve-old-keys
  =/  ix  (legacy (ent 1 '' 'glacier snowstorm') 0v0 |)
  =.  ix  (~(catalog dex:sl ix) (ent 2 '' 'frost'))
  =/  half  (~(compact dex:sl ix) 1 1)
  =/  done  (~(compact dex:sl half) 1 1)
  ;:  weld
    %+  expect-eq  !>(2)  !>(next.ix)
    %+  expect-eq  !>(3)  !>(next.half)
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids half 'glacier snowstorm'))
    %+  expect-eq  !>(`(list @ud)`~[2])  !>((seek-ids done 'frost'))
    %+  expect-eq  !>(|)  !>((~(has by docs.done) 0))
  ==
::
++  test-reply-during-move
  =/  parent  (msg ~2026.1.1 'initial post')
  =/  ix  (legacy parent (digest:sl target.parent) |)
  =.  ix  (~(compact dex:sl ix) 1 1)
  =.  ix  (~(catalog dex:sl ix) (rep ~2026.1.1 ~2026.1.2 'tulip'))
  =.  ix  (~(catalog dex:sl ix) (ent 1 '' 'first'))
  =/  gone  (~(erase dex:sl ix) target.parent)
  =.  gone  (~(compact dex:sl gone) 1 32)
  ;:  weld
    %+  expect-eq  !>(~)  !>((~(seek dex:sl gone) 'initial post tulip' ~))
    %+  expect-eq  !>(~)  !>(kids.gone)
    %+  expect-eq  !>(1)  !>(live.gone)
  ==
::
++  test-stable-order-after-edit
  =/  es  (turn (gulf 1 8) |=(i=@ud (ent i '' 'otter')))
  =/  ix  (index-of es)
  =/  order  (seek-ids ix 'otter')
  =/  edited  (~(catalog dex:sl ix) (ent (snag 2 order) '' 'otter'))
  =/  old
    %-  malt
    %+  turn  es
    |=  e=entry:v1:se
    ?>  ?=(%note -.target.e)
    [(digest:sl target.e) id.target.e]
  =/  initial  (turn ~(tap by old) |=([t=@uvH n=@ud] n))
  ;:  weld
    %+  expect-eq  !>(initial)  !>(order)
    %+  expect-eq  !>(order)  !>((seek-ids edited 'otter'))
  ==
::
++  test-sweep-reclaims-dead-postings
  =/  ix
    %-  index-of
    ~[(ent 1 '' 'shared alpha') (ent 2 '' 'shared beta')]
  =.  ix  (~(erase dex:sl ix) (bt 1))
  =/  before-dead  dead.ix
  =/  swept  (~(sweep dex:sl ix(dead 256)) 100)
  ;:  weld
    %+  expect-eq  !>(1)  !>(before-dead)
    %+  expect-eq  !>(~)  !>(sweep.swept)
    %+  expect-eq  !>(`(list @ud)`~)     !>((seek-ids ix 'alpha'))
    %+  expect-eq  !>(`(list @ud)`~[2])  !>((seek-ids ix 'shared'))
    %+  expect-eq  !>(|)  !>((~(has by terms.swept) 'alpha'))
    %+  expect-eq  !>(&)  !>((~(has by terms.swept) 'beta'))
    %+  expect-eq  !>(1)  !>(~(wyt by (~(got by terms.swept) 'shared')))
    %+  expect-eq  !>(|)  !>((~(has ju grams.swept) 'alp' 'alpha'))
  ==
::
::  re-cataloging tombstones the old doc id so +sweep cleans old terms
::
++  test-recatalog-sweep-cleans-old-terms
  =/  ix
    %-  index-of
    ~[(ent 1 '' 'obsolete wording') (ent 2 '' 'unrelated note')]
  =.  ix  (~(catalog dex:sl ix) (ent 1 '' 'fresh wording'))
  =/  swept  (~(sweep dex:sl ix(dead 256)) 100)
  ;:  weld
    %+  expect-eq  !>(~)  !>(sweep.swept)
    %+  expect-eq  !>(`(list @ud)`~)     !>((seek-ids swept 'obsolete'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids swept 'fresh'))
    %+  expect-eq  !>(|)  !>((~(has by terms.swept) 'obsolete'))
    %+  expect-eq  !>(1)  !>(~(wyt by (~(got by terms.swept) 'wording')))
  ==
::
::  dead vocabulary must not crowd out a live fuzzy match under fuzzy-cap
::
++  test-dead-vocab-does-not-hide-live-fuzzy
  =/  dead-words=@t
    %+  rap  3
    %+  join  ' '
    %+  turn  (gulf 1 32)
    |=(i=@ud (cat 3 'abcdef' (scot %ud i)))
  =/  ix
    %-  index-of
    :~  (ent 1 '' 'abcdezz')
        (ent 2 '' dead-words)
    ==
  =.  ix  (~(erase dex:sl ix) (bt 2))
  %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'abcdef'))
::
::  a single word spans multiple sweeps. editing during one pass must
::  neither restart the cursor nor make the new id eligible for removal.
::
++  test-sweep-respects-posting-budget
  =/  ix  (index-of (turn (gulf 1 20) |=(i=@ud (ent i '' 'shared'))))
  =.  ix  (~(catalog dex:sl ix) (ent 21 '' 'unrelated'))
  =.  ix
    =/  n  20
    |-  ^+  ix
    ?:  =(0 n)  ix
    $(ix (~(erase dex:sl ix) (bt n)), n (dec n))
  =/  first  (~(sweep dex:sl ix(sweep `[`'shared' ~])) 3)
  =/  added  (~(catalog dex:sl first) (ent 22 '' 'shared'))
  =/  done  (~(sweep dex:sl added) 64)
  ;:  weld
    %+  expect-eq  !>(17)  !>(~(wyt by (~(got by terms.first) 'shared')))
    %+  expect-eq  !>(1)  !>(~(wyt by (~(got by terms.done) 'shared')))
    %+  expect-eq  !>(~)  !>(sweep.done)
    %+  expect-eq  !>(`(list @ud)`~[22])  !>((seek-ids done 'shared'))
  ==
::
++  test-tokens-splits-and-lowercases
  %+  expect-eq
    !>(`(list @t)`~['freeze' 'checklist' 'kelvin-9'])
  !>((tokens:sl 'Freeze, CHECKLIST kelvin-9!'))
::
++  test-tokens-drops-stopwords
  %+  expect-eq
    !>(`(list @t)`~['quick' 'brown' 'fox'])
  !>((tokens:sl 'the quick and a brown fox'))
::
::  a message of nothing but stopwords and punctuation has no terms at all
::
++  test-tokens-empty
  %+  expect-eq
    !>(`(list @t)`~)
  !>((tokens:sl 'the and of !!! ...'))
::
++  test-grams-ordered-slices
  ;:  weld
    %+  expect-eq
      !>(`(list @t)`~['cha' 'han' 'ann' 'nne' 'nel'])
    !>((grams:sl 'channel'))
  ::
    ::  terms under three bytes have no trigrams; exact match still finds them
    %+  expect-eq
      !>(`(list @t)`~)
    !>((grams:sl 'ok'))
  ==
::
::  +clip must not split a utf-8 sequence: cutting "héllo" at 3 bytes has to
::  stop before the two-byte "é" rather than halfway through it
::
++  test-clip-respects-utf8
  ;:  weld
    %+  expect-eq  !>('h')  !>((clip:sl 2 'héllo'))
    %+  expect-eq  !>('hé')  !>((clip:sl 3 'héllo'))
    %+  expect-eq  !>('héllo')  !>((clip:sl 99 'héllo'))
  ==
::
++  test-excerpt-preserves-phrase
  =/  phrase=@t  (cat 3 'sunrise ' (crip (reap 190 'a')))
  =/  wide=@t  (cat 3 'sunrise ' (can 3 (reap 130 [2 'é'])))
  =/  body=@t  (cat 3 (crip (reap 96 'x')) (cat 3 phrase ' end'))
  =/  full=@t  (cat 3 'start ' (cat 3 wide ' end'))
  ;:  weld
    %+  expect-eq  !>(`@t`(cat 3 (crip (reap 58 'x')) phrase))
    !>((excerpt:sl phrase body))
    %+  expect-eq  !>(wide)  !>((excerpt:sl wide full))
    %+  expect-eq  !>((snippet:sl full))
    !>((excerpt:sl 'absent' full))
    %+  expect-eq  !>(256)
    !>((met 3 (snippet:sl body)))
  ==
::
++  test-excerpt-whitespace
  =/  prefix  (crip (reap 336 'x'))
  =/  body=@t  (cat 3 prefix ' Bright\0d\0a\09  violet')
  =/  nbsp=@t  (cat 3 prefix ' Bright\c2\a0violet')
  =/  phrase=@t  (cat 3 'bright ' (crip (reap 190 'a')))
  =/  gap  (crip (reap 300 ' '))
  =/  wide=@t  (cat 3 'bright' (cat 3 gap (crip (reap 190 'a'))))
  ;:  weld
    %+  expect-eq  !>(&)
    !>((contains:sl 'Bright violet' (excerpt:sl 'bright violet' body)))
    %+  expect-eq  !>(&)
    !>((contains:sl 'Bright violet' (excerpt:sl 'bright violet' nbsp)))
    %+  expect-eq  !>(phrase)
    !>((excerpt:sl phrase wide))
    %+  expect-eq  !>((snippet:sl body))
    !>((excerpt:sl 'bright lavender' body))
  ==
::
++  test-catalog-and-exact-match
  =/  ix  (index-of ~[(ent 1 'Freeze plan' 'verify the sunrise ordering')])
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'sunrise'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'freeze'))
    %+  expect-eq  !>(`(list @ud)`~)     !>((seek-ids ix 'wombat'))
  ==
::
::  a title match must outrank a body match for the same term
::
++  test-title-outranks-body
  =/  ix
    %-  index-of
    :~  (ent 1 'unrelated' 'kelvin appears in the body only')
        (ent 2 'kelvin' 'unrelated body text here')
    ==
  %+  expect-eq  !>(`(list @ud)`~[2 1])  !>((seek-ids ix 'kelvin'))
::
::  matching more of the query's distinct terms wins regardless of weights
::
++  test-more-terms-matched-wins
  =/  ix
    %-  index-of
    :~  (ent 1 '' 'kelvin kelvin kelvin kelvin kelvin')
        (ent 2 '' 'kelvin freeze')
    ==
  %+  expect-eq  !>(`(list @ud)`~[2 1])  !>((seek-ids ix 'kelvin freeze'))
::
::  a prefix reaches the full term through the trigram index
::
++  test-prefix-match
  =/  ix  (index-of ~[(ent 1 '' 'the migration plan')])
  %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'migrat'))
::
::  and so does a typo, at 60% trigram overlap
::
++  test-fuzzy-match
  =/  ix  (index-of ~[(ent 1 '' 'the channel is busy')])
  %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'chanel'))
::
::  A lost letter can leave only one common trigram. A central
::  transposition can leave none. Do not accept "church" just for "rch".
::
++  test-verified-typos
  =/  ix  (index-of ~[(ent 1 '' 'search') (ent 2 '' 'church')])
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'serch'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'serach'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'seorch'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'searrch'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'searchh'))
    %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'shearchx'))
  ==
::
++  test-exact-before-partial-before-typo
  =/  ix
    %-  index-of
    :~  (ent 1 '' 'search')
        (ent 2 '' 'searching')
        (ent 3 'serach' 'serach serach serach serach')
    ==
  %+  expect-eq  !>(`(list @ud)`~[1 2 3])  !>((seek-ids ix 'search'))
::
++  test-no-extra-edits-on-codes
  =/  ix  (index-of ~[(ent 1 '' 'ab1234') (ent 2 '' 'plan')])
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'ab2134'))
    %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'paln'))
  ==
::
::  re-cataloging the same target replaces it rather than accumulating:
::  the old text stops matching and the document is still counted once
::
++  test-recatalog-replaces
  =/  ix  (index-of ~[(ent 1 '' 'the original wording')])
  =.  ix  (~(catalog dex:sl ix) (ent 1 '' 'the replacement wording'))
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~)     !>((seek-ids ix 'original'))
    %+  expect-eq  !>(`(list @ud)`~[1])  !>((seek-ids ix 'replacement'))
    %+  expect-eq  !>(1)  !>(~(wyt by docs.ix))
  ==
::
::  erasing retracts the document and, with it, every term only it used —
::  otherwise vocabulary would leak as content churns
::
++  test-erase-retracts-terms
  =/  ix  (index-of ~[(ent 1 '' 'solitary vocabulary')])
  =.  ix  (~(erase dex:sl ix) (bt 1))
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'solitary'))
    %+  expect-eq  !>(0)  !>(~(wyt by docs.ix))
    %+  expect-eq  !>(0)  !>(~(wyt by terms.ix))
    %+  expect-eq  !>(0)  !>(~(wyt by grams.ix))
    %+  expect-eq  !>(0)  !>(~(wyt by trail.ix))
  ==
::
::  a term shared with a surviving document must not be dropped with it
::
++  test-erase-keeps-shared-terms
  =/  ix
    %-  index-of
    ~[(ent 1 '' 'shared wording') (ent 2 '' 'shared phrasing')]
  =.  ix  (~(erase dex:sl ix) (bt 1))
  ;:  weld
    %+  expect-eq  !>(`(list @ud)`~[2])  !>((seek-ids ix 'shared'))
    %+  expect-eq  !>(`(list @ud)`~)     !>((seek-ids ix 'wording'))
  ==
::
::  deleting a message takes its replies with it — a reply is its own
::  document, and leaving it behind means a hit pointing at nothing
::
++  test-erase-cascades-to-replies
  =/  ix
    %-  index-of
    :~  (msg ~2026.1.1 'parent wording')
        (rep ~2026.1.1 ~2026.1.2 'reply wording')
    ==
  ;:  weld
    %+  expect-eq  !>(2)  !>(~(wyt by docs.ix))
    ::
    =.  ix  (~(erase dex:sl ix) [%chat [%ship sid] [sid ~2026.1.1] ~])
    ;:  weld
      %+  expect-eq  !>(0)  !>(~(wyt by docs.ix))
      %+  expect-eq  !>(0)  !>(~(wyt by terms.ix))
      %+  expect-eq  !>(0)  !>(~(wyt by kids.ix))
    ==
  ==
::
::  editing a message must not: a re-index keeps the replies in place
::
++  test-recatalog-keeps-replies
  =/  ix
    %-  index-of
    :~  (msg ~2026.1.1 'parent wording')
        (rep ~2026.1.1 ~2026.1.2 'reply wording')
    ==
  =.  ix  (~(catalog dex:sl ix) (msg ~2026.1.1 'edited parent wording'))
  ;:  weld
    %+  expect-eq  !>(2)  !>(~(wyt by docs.ix))
    %+  expect-eq  !>(1)  !>((lent (~(seek dex:sl ix) 'reply' ~)))
    %+  expect-eq  !>(1)  !>((lent (~(seek dex:sl ix) 'edited' ~)))
  ==
::
::  erasing a reply on its own leaves the parent alone
::
++  test-erase-reply-keeps-parent
  =/  ix
    %-  index-of
    :~  (msg ~2026.1.1 'parent wording')
        (rep ~2026.1.1 ~2026.1.2 'reply wording')
    ==
  =.  ix  (~(erase dex:sl ix) [%chat [%ship sid] [sid ~2026.1.1] `[sid ~2026.1.2]])
  ;:  weld
    %+  expect-eq  !>(1)  !>(~(wyt by docs.ix))
    %+  expect-eq  !>(1)  !>((lent (~(seek dex:sl ix) 'parent' ~)))
    %+  expect-eq  !>(0)  !>((lent (~(seek dex:sl ix) 'reply' ~)))
    %+  expect-eq  !>(0)  !>(~(wyt by kids.ix))
  ==
::
::  a document with no indexable terms is dropped rather than stored:
::  nothing could ever match it
::
++  test-textless-document-not-stored
  =/  ix  (index-of ~[(ent 1 '' 'the and of')])
  %+  expect-eq  !>(0)  !>(~(wyt by docs.ix))
::
::  a stopword-only query matches nothing rather than everything
::
++  test-stopword-query-matches-nothing
  =/  ix  (index-of ~[(ent 1 '' 'the quick brown fox')])
  %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'the and of'))
::
::  +purge drops one source and leaves the others intact
::
++  test-purge-by-source
  =/  ix
    %-  index-of
    :~  (ent 1 '' 'kelvin in a note')
        (msg ~2026.1.1 'kelvin in a message')
    ==
  =.  ix  (~(purge dex:sl ix) %notes)
  ;:  weld
    %+  expect-eq  !>(1)  !>(~(wyt by docs.ix))
    %+  expect-eq  !>(`(list @ud)`~)  !>((seek-ids ix 'note'))
  ==
::
::  the source filter restricts results without changing the index
::
++  test-seek-source-filter
  =/  ix
    %-  index-of
    :~  (ent 1 '' 'kelvin in a note')
        (msg ~2026.1.1 'kelvin in a message')
    ==
  ;:  weld
    %+  expect-eq  !>(2)  !>((lent (~(seek dex:sl ix) 'kelvin' ~)))
    %+  expect-eq  !>(1)  !>((lent (~(seek dex:sl ix) 'kelvin' `%notes)))
    %+  expect-eq  !>(1)  !>((lent (~(seek dex:sl ix) 'kelvin' `%chat)))
    %+  expect-eq  !>(0)  !>((lent (~(seek dex:sl ix) 'kelvin' `%channels)))
  ==
--
