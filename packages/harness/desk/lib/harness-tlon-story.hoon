::  Convert text and a small Markdown subset to native Story, and back to text.
::
/-  d=story, cite
/+  spec=harness-tlon-tool
|%
::
::  +story-to-text: extract plain text from a story
::    handles both inline and block verses (code, citations, headers)
::
++  story-to-text
  |=  =story:d
  ^-  @t
  =/  parts=(list @t)
    %+  murn  story
    |=  =verse:d
    ?:  ?=([%inline *] verse)
      =/  text=@t  (inlines-to-text p.verse)
      ?:  =('' text)  ~
      `text
    ::  block verse handling
    =/  block  p.verse
    ?-  -.block
      %code  `(rap 3 '```' lang.block '\0a' code.block '\0a```' ~)
      %header  `(inlines-to-text q.block)
      %listing  `(listing-to-text p.block)
      %rule  `'---'
      %cite  `(rap 3 '[citation: ' (spat (print:cite cite.block)) ']' ~)
        %image
      =/  src  (encode-url src.block |)
      ?:  =('' alt.block)
        `(rap 3 '[Image: ' src ']' ~)
      `(rap 3 '[Image: ' alt.block ' - ' src ']' ~)
      %link  `(rap 3 '[Link: ' url.block ']' ~)
    ==
  ?~  parts  ''
  =/  text=@t  i.parts
  =/  remaining=(list @t)  t.parts
  |-
  ?~  remaining  text
  $(remaining t.remaining, text (rap 3 text '\0a' i.remaining ~))
::  +encode-url: another ship's .url with the bytes a URL may not hold raw
::  percent-encoded, so an address whose file name has a space still
::  parses. Only the part after scheme://authority changes; text without a
::  scheme:// is returned as is. An escape already there is kept, so an
::  encoded address comes back unchanged. With .hash, a # is encoded too,
::  for an address whose parser takes no fragment.
::
::    After the first ?, an @, a $ and any = after the first in a pair are
::    encoded as well: de-purl takes them in a path but refuses them raw in
::    a query, where signed storage URLs carry them. The & and ;
::    separators and a pair's first = stay, so an empty pair or key still
::    fails to parse.
::
++  encode-url
  |=  [url=@t hash=?]
  ^-  @t
  =/  chars=tape  (trip url)
  ::  A cord drops a zero byte when rebuilt, which would change the address.
  ?^  (find ~[`@`0] chars)  url
  =/  colon  (find "://" chars)
  ?~  colon  url
  ?~  (rush (crip (scag u.colon chars)) scem:de-purl:html)  url
  =/  rest=tape  (slag (add 3 u.colon) chars)
  |-  ^-  @t
  ?~  rest  url
  ?~  (find ~[i.rest] "/?#")  $(rest t.rest)
  =/  kept=tape  (flop (scag (sub (lent chars) (lent rest)) chars))
  =/  tail=tape  rest
  =/  part=?(%path %query %fragment)  %path
  ::  .pair: whether the current query pair has had its =
  =/  pair=?  |
  |-  ^-  @t
  ?~  tail  (crip (flop kept))
  ?:  ?&  =('%' i.tail)
          ?=([@ @ *] t.tail)
          ?=(^ (rush (crip ~[i.t.tail i.t.t.tail]) mes))
      ==
    $(tail t.t.t.tail, kept [i.t.t.tail i.t.tail i.tail kept])
  =/  next=?(%path %query %fragment)
    ?:  &(?=(%path part) =('?' i.tail))  %query
    ?:  &(!hash =('#' i.tail))  %fragment
    part
  =/  seen=?
    ?.  ?=(%query next)  |
    ?:  ?=(^ (find ~[i.tail] "&;"))  |
    |(pair =('=' i.tail))
  ?.  ?|  (lte i.tail 32)
          (gte i.tail 127)
          &(hash =('#' i.tail))
          ?=(^ (find ~[i.tail] "%\"<>[]\\^`\{|}"))
          ?&  ?=(%query part)
              |(=('@' i.tail) =('$' i.tail) &(pair =('=' i.tail)))
          ==
      ==
    $(tail t.tail, kept [i.tail kept], part next, pair seen)
  $(tail t.tail, kept (weld (flop (en-urlt:html ~[i.tail])) kept), part next, pair seen)
::
::  +quoted: whether a story holds a code block, inline code or a blockquote
::  anywhere, in a heading or a list as much as in prose
::
++  quoted
  |=  =story:d
  ^-  ?
  %+  lien  story
  |=  =verse:d
  ?:  ?=([%inline *] verse)  (quoted-inlines p.verse)
  ?+  -.p.verse  |
    %code  &
    %header  (quoted-inlines q.p.verse)
    %listing  (quoted-listing p.p.verse)
  ==
::
++  quoted-listing
  |=  =listing:d
  ^-  ?
  ?:  ?=(%item -.listing)  (quoted-inlines p.listing)
  |((quoted-inlines r.listing) (lien q.listing quoted-listing))
::
++  quoted-inlines
  |=  inlines=(list inline:d)
  ^-  ?
  %+  lien  inlines
  |=  =inline:d
  ?@  inline  |
  ?+  -.inline  |
    ?(%blockquote %inline-code %code)  &
    ?(%bold %italics %strike)  (quoted-inlines p.inline)
    %task  (quoted-inlines q.inline)
  ==
::
++  inlines-to-text
  |=  inlines=(list inline:d)
  ^-  @t
  ?~  inlines  ''
  =/  text=@t
    ?@  i.inlines  i.inlines
    ?+  -.i.inlines  ''
      %bold  $(inlines p.i.inlines)
      %italics  $(inlines p.i.inlines)
      %strike  $(inlines p.i.inlines)
      %blockquote  $(inlines p.i.inlines)
      %inline-code  p.i.inlines
      %code  p.i.inlines
      %ship  (scot %p p.i.inlines)
        %link
      ?:  =(p.i.inlines q.i.inlines)  p.i.inlines
      (rap 3 q.i.inlines ' (' p.i.inlines ')' ~)
      %break  '\0a'
    ==
  =/  rest=@t  $(inlines t.inlines)
  ?:  =('' text)  rest
  ?:  =('' rest)  text
  (rap 3 text rest ~)
::
++  listing-to-text
  |=  node=listing:d
  ^-  @t
  ?:  ?=(%item -.node)  (inlines-to-text p.node)
  =/  children
    %+  turn  q.node
    |=  child=listing:d
    (cat 3 (listing-to-text child) '\0a')
  (rap 3 (inlines-to-text r.node) '\0a' (rap 3 children) ~)
::  +paragraphs: a story of a paragraph of each of .parts, adjacent text
::  joined as +text-to-story joins it, empty ones left out
::
::    For a reply built from its parts rather than read as Markdown, so
::    another ship's text in it is only ever text.
::
++  paragraphs
  |=  parts=(list (list inline:d))
  ^-  story:d
  %+  murn  parts
  |=  part=(list inline:d)
  ^-  (unit verse:d)
  =/  inlines
    %-  flop
    %+  roll  part
    |=  [=inline:d out=(list inline:d)]
    ?:  =('' inline)  out
    ?.  &(?=(@ inline) ?=([@ *] out))  [inline out]
    [`@t`(cat 3 i.out inline) t.out]
  ?~  inlines  ~
  `[%inline inlines]
::  Fenced code is parsed before prose: blank lines and Markdown delimiters
::  inside it must remain literal. Everything else uses the small inline codec.
++  text-to-story
  |=  text=@t
  ^-  story:d
  =/  lines  (split-lines (trip text))
  =/  language=(unit @t)  ~
  =/  buffer=@t  ''
  =/  verses=story:d  ~
  |-  ^-  story:d
      ?~  lines
        (weld verses ?~(language (prose-to-story buffer) ~[[%block %code buffer u.language]]))
      =/  line=@t  i.lines
      ?:  =('```' (end 3^3 line))
        ?~  language
          %=  $
            lines  t.lines
            language  `(rsh 3^3 line)
            buffer  ''
            verses  (weld verses (prose-to-story buffer))
          ==
        %=  $
          lines  t.lines
          language  ~
          buffer  ''
          verses  (snoc verses [%block %code buffer u.language])
        ==
      =/  picture  ?~(language (image-line line) ~)
      ?^  picture
        %=  $
          lines  t.lines
          buffer  ''
          verses  (snoc (weld verses (prose-to-story buffer)) u.picture)
        ==
      $(lines t.lines, buffer (rap 3 buffer line ?~(t.lines '' '\0a') ~))
::  Only standalone image syntax becomes a native block. Fenced examples,
::  inline mentions and malformed destinations remain ordinary prose.
++  image-line
  |=  line=@t
  ^-  (unit verse:d)
  ?.  =('![' (end 3^2 line))  ~
  =/  label  (try-delimited "](" (trip (rsh 3^2 line)))
  ?~  label  ~
  =/  target  (try-delimited ")" +.u.label)
  ?~  target  ~
  ?.  =(~ +.u.target)  ~
  =/  url=@t  (crip -.u.target)
  ?.  &((lte (met 3 url) 2.048) |(=('https://' (end 3^8 url)) =('http://' (end 3^7 url))))  ~
  ?.  (gth (met 3 url) ?:(=('https://' (end 3^8 url)) 8 7))  ~
  ?:  (lien -.u.target |=(c=@t (lte c 32)))  ~
  ?~  (de-purl:html url)  ~
  `[%block %image url 0 0 (crip -.u.label)]
++  split-lines
  |=  chars=tape
  ^-  (list @t)
  =/  reversed-line=tape  ~
  =/  reversed-lines=(list @t)  ~
  |-
  ?~  chars  (flop [(crip (flop reversed-line)) reversed-lines])
  ?:  =(10 i.chars)
    %=  $
      chars  t.chars
      reversed-line  ~
      reversed-lines  [(crip (flop reversed-line)) reversed-lines]
    ==
  $(chars t.chars, reversed-line [i.chars reversed-line])
::
::  +prose-to-story: paragraph order is preserved; empty verses are omitted.
::
++  prose-to-story
  |=  text=@t
  ^-  story:d
  (zing (turn (split-paragraphs text) paragraph-to-story))
::
++  paragraph-to-story
  |=  text=@t
  ^-  story:d
  =/  paragraph  (trip text)
  ::  Headers consume at most six leading hashes and one optional space.
  ?:  &(?=(^ paragraph) =(i.paragraph '#'))
    =/  level=@ud  1
    =/  rest  t.paragraph
    |-
    ?~  rest  ~
    ?:  &(=(i.rest '#') (lth level 6))
      $(rest t.rest, level +(level))
    =/  content  ?:(=(i.rest ' ') t.rest rest)
    =/  inlines  (parse-inlines (crip content))
    ?~  inlines  ~
    =/  tag=?(%h1 %h2 %h3 %h4 %h5 %h6)
      ?:  =(1 level)  %h1
      ?:  =(2 level)  %h2
      ?:  =(3 level)  %h3
      ?:  =(4 level)  %h4
      ?:  =(5 level)  %h5
      %h6
    ~[[%block %header tag inlines]]
  ?:  &(?=(^ paragraph) =(i.paragraph '>'))
    =/  rest  t.paragraph
    =?  rest  &(?=(^ rest) =(i.rest ' '))  t.rest
    =/  inlines  (parse-inlines (crip rest))
    ?~  inlines  ~
    ~[[%inline ~[[%blockquote inlines]]]]
  =/  parsed  (parse-prose paragraph &)
  ?~  inlines.parsed  verses.parsed
  (snoc verses.parsed [%inline inlines.parsed])
::
::  +split-paragraphs: split on blank lines and after a heading, so a
::  card on the next line does not become part of the heading.
::
++  split-paragraphs
  |=  text=@t
  ^-  (list @t)
  =/  chars=tape  (trip text)
  =/  heading  ?=([%'#' *] chars)
  =/  reversed-paragraphs=(list @t)  ~
  =/  reversed-paragraph=tape  ~
  |-
  ?~  chars
    ?~  reversed-paragraph  (flop reversed-paragraphs)
    (flop [(crip (flop reversed-paragraph)) reversed-paragraphs])
  ?:  &(=(i.chars 10) |(heading ?=([%10 *] t.chars)))
    =/  rest=tape  t.chars
    |-
    ?~  rest  ^$(chars ~)
    ?:  =(i.rest 10)  $(rest t.rest)
    %=  ^$
      chars  rest
      heading  ?=([%'#' *] rest)
      reversed-paragraphs
        ?~  reversed-paragraph  reversed-paragraphs
        [(crip (flop reversed-paragraph)) reversed-paragraphs]
      reversed-paragraph  ~
    ==
  $(chars t.chars, reversed-paragraph [i.chars reversed-paragraph])
::
::  +flush-buf: prepend buffered text to the reversed inline list
::
++  flush-buf
  |=  [reversed-text=tape reversed-inlines=(list inline:d)]
  ^-  (list inline:d)
  ?~  reversed-text  reversed-inlines
  [`inline:d`(crip (flop reversed-text)) reversed-inlines]
::
::  +try-delimited: try to match text between delimiters
::    returns (unit [matched=tape rest=tape]) or ~ if no closing delimiter
::
++  try-delimited
  |=  [delimiter=tape chars=tape]
  ^-  (unit [tape tape])
  =/  length=@ud  (lent delimiter)
  =/  reversed=tape  ~
  =/  rest=tape  chars
  |-
  ?~  rest  ~
  ::  check if rest starts with delimiter
  =/  prefix=tape  (scag length `(list @)`rest)
  ?:  =(prefix delimiter)
    `[(flop reversed) (slag length `(list @)`rest)]
  $(rest t.rest, reversed [i.rest reversed])
::
::  +try-ship: try to parse a ship mention starting after ~
::
++  try-ship
  |=  chars=tape
  ^-  (unit [@p tape])
  =/  reversed-name=tape  ~
  =/  rest=tape  chars
  |-
  ?~  rest
    ::  end of string, try to parse
    ?:  (lth (lent reversed-name) 3)  ~
    =/  name=@t  (crip (weld "~" (flop reversed-name)))
    (bind (slaw %p name) |=(p=@p [p ~]))
  =/  char=@tD  i.rest
  ?:  ?|  =(char '-')
          &((gte char 'a') (lte char 'z'))
          &((gte char '0') (lte char '9'))
      ==
    $(rest t.rest, reversed-name [char reversed-name])
  ::  non-ship char, try to parse what we have
  ?:  (lth (lent reversed-name) 3)  ~
  =/  name=@t  (crip (weld "~" (flop reversed-name)))
  =/  parsed=(unit @p)  (slaw %p name)
  ?~  parsed  ~
  `[u.parsed rest]
::
::  +parse-inlines: parse text into inlines with markdown support
::    handles: ~ship mentions, `inline-code`, **bold**, *italic*, ~~strike~~, \n breaks
::
++  parse-inlines
  |=  text=@t
  ^-  (list inline:d)
  +:(parse-prose (trip text) |)
::
::  +parse-prose: a card ends the current run of inlines. headings and
::  quotes can only hold inlines, so do not make cards there.
::
++  parse-prose
  |=  [chars=tape cards=?]
  ^-  [verses=story:d inlines=(list inline:d)]
  =|  verses=story:d
  =/  reversed-inlines=(list inline:d)  ~
  =/  reversed-text=tape  ~
  |-
  ?~  chars
    [(flop verses) (flop (flush-buf reversed-text reversed-inlines))]
  =/  line-start  |(?=(~ reversed-inlines) ?=([[%break ~] *] reversed-inlines))
  =/  link
    ?.  ?=(?(%'h' %'/' %'r' %'R' %'[') i.chars)  ~
    =/  boundary
      ?~  reversed-text  line-start
      |((lte i.reversed-text 32) ?=(^ (find ~[i.reversed-text] "('\"<")))
    ?.  boundary  ~
    (bare-link chars cards &(line-start ?=(~ (skip-padding reversed-text))))
  ?^  link
    =*  value  value.u.link
    ?@  value
      $(chars rest.u.link, reversed-text (weld (flop (trip value)) reversed-text))
    =/  before  (skip-padding reversed-text)
    =/  after  (skip-padding rest.u.link)
    =/  alone  &(line-start ?=(~ before) ?=(?(~ [%10 *]) after))
    ?:  &(?=(%link -.value) !&(cards alone))
      %=  $
        chars  rest.u.link
        reversed-text  ~
        reversed-inlines  [[%link url.value url.value] (flush-buf reversed-text reversed-inlines)]
      ==
    =/  prior  (flush-buf before reversed-inlines)
    =?  prior  ?=([[%break ~] *] prior)  t.prior
    =?  verses  ?=(^ prior)  [[%inline (flop prior)] verses]
    %=  $
      chars  ?:(?=([%10 *] after) t.after after)
      verses  [[%block value] verses]
      reversed-text  ~
      reversed-inlines  ~
    ==
  =/  parsed  (parse-inline chars)
  ?~  parsed
    $(chars t.chars, reversed-text [i.chars reversed-text])
  %=  $
    chars  rest.u.parsed
    reversed-text  ~
    reversed-inlines  [value.u.parsed (flush-buf reversed-text reversed-inlines)]
  ==
::
++  skip-padding
  |=  text=tape
  ^-  tape
  ?.  ?=([?(%9 %13 %32) *] text)  text
  $(text t.text)
::
::  +bare-link: take a complete web address or native reference before the
::  inline parser can turn a host in the path into a ship mention.
::
++  bare-link
  |=  [chars=tape cards=? first-on-line=?]
  ^-  (unit [value=?(cord block:d) rest=tape])
  =/  web  |(=("https://" (scag 8 chars)) =("http://" (scag 7 chars)))
  =/  bracket  =("[citation: " (scag 11 chars))
  =/  prefix
    ?:  bracket  11
    ?.  =("ref:" (cass (scag 4 chars)))  0
    ?:(?=([%' ' *] (slag 4 chars)) 5 4)
  =/  start  (slag prefix chars)
  ?.  |(web =("/1/group/" (scag 9 start)) =("/1/chan/" (scag 8 start)))  ~
  =/  [word=tape rest=tape]  (link-word start &(web first-on-line))
  =/  raw  (crip word)
  =/  literal  [(cat 3 (crip (scag prefix chars)) raw) rest]
  ?:  (gth (met 3 raw) 2.048)  `literal
  ?:  web
    =/  parsed  (rush (encode-url raw |) aurf:de-purl:html)
    ?~  parsed  `literal
    ::  +de-purl accepts ports above the limit the app's URL parser allows.
    ?:  (gth (fall q.p.p.u.parsed 0) 65.535)  `literal
    `[[%link raw ~] rest]
  ?:  &(bracket ?=([%']' %'(' *] rest))  ~
  ?.  &(cards |(!bracket ?=([%']' *] rest)))  `literal
  =/  target  ?:(=('/' (rear word)) (crip (snip word)) raw)
  =/  ref  (native-cite:spec (rush target stap))
  ?~  ref  `literal
  ?:  ?&  ?=(%chan -.u.ref)
          ?=(^ wer.u.ref)
          ?=([%| *] (citation-ids:spec p.nest.u.ref wer.u.ref))
      ==
    `literal
  `[[%cite u.ref] ?:(bracket (slag 1 rest) rest)]
::
::  +link-word: keep paired delimiters in URLs, leaving closing brackets
::  around a citation or link and sentence punctuation in the prose.
::
++  link-word
  |=  [chars=tape first-url=?]
  ^-  [tape tape]
  =|  reversed=tape
  =|  closers=tape
  |-
  ?:  ?&  ?=(^ chars)  (gth i.chars 32)
          ?=(~ (find ~[i.chars] "<>\"`"))
          |(!?=(?(%')' %']') i.chars) &(?=(^ closers) =(i.chars i.closers)))
      ==
    =?  closers  =('(' i.chars)  [')' closers]
    =?  closers  =('[' i.chars)  [']' closers]
    =?  closers  ?=(?(%')' %']') i.chars)  (slag 1 closers)
    $(chars t.chars, reversed [i.chars reversed])
  ::  A URL on its own line can end in punctuation, as in /wiki/Yahoo!
  ?:  &(first-url ?=(?(~ [%10 *]) (skip-padding chars)))  [(flop reversed) chars]
  |-
  ?:  &(?=(^ reversed) ?=(^ (find ~[i.reversed] ".,;:!?'(")))
    $(reversed t.reversed, chars [i.reversed chars])
  [(flop reversed) chars]
::
::  Recognize one inline at the cursor; failed delimiters remain plain text.
::
++  parse-inline
  |=  chars=tape
  ^-  (unit [value=inline:d rest=tape])
  ?~  chars  ~
  ?:  =(i.chars 10)  `[[%break ~] t.chars]
  ::  Links retain both their label and destination.
  ?:  =(i.chars '[')
    =/  label  (try-delimited "](" t.chars)
    ?~  label  ~
    =/  url  (try-delimited ")" +.u.label)
    ?~  url  ~
    `[[%link (crip -.u.url) (crip -.u.label)] +.u.url]
  ::  Paired markers take precedence over ship mentions and single asterisks.
  ?:  ?=([%'~' %'~' *] chars)
    (styled-inline %strike "~~" t.t.chars)
  ?:  =(i.chars '~')
    =/  result  (try-ship t.chars)
    ?~  result  ~
    `[[%ship -.u.result] +.u.result]
  ?:  =(i.chars '`')
    =/  result  (try-delimited "`" t.chars)
    ?~  result  ~
    `[[%inline-code (crip -.u.result)] +.u.result]
  ?:  ?=([%'*' %'*' *] chars)
    (styled-inline %bold "**" t.t.chars)
  ?:  =(i.chars '*')
    (styled-inline %italics "*" t.chars)
  ~
::
++  styled-inline
  |=  [style=?(%strike %bold %italics) delimiter=tape chars=tape]
  ^-  (unit [value=inline:d rest=tape])
  =/  result  (try-delimited delimiter chars)
  ?~  result  ~
  =/  body=(list inline:d)  ~[(crip -.u.result)]
  =/  value=inline:d
    ?-  style
      %strike  [%strike body]
      %bold  [%bold body]
      %italics  [%italics body]
    ==
  `[value +.u.result]
--
