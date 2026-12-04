::  Native addressing syntax, not a second command interpreter. Only the head
::  decides which slash words are commands, after normal social admission.
/-  d=story, t=harness-tlon
/+  story=harness-tlon-story, hp=harness-tlon-history-page
|%
++  whitespace
  |=(c=@t |(=(c 32) =(c 9) =(c 10) =(c 13)))
++  text
  |=  [our=@p content=story:d]
  ^-  @t
  =/  original  (story-to-text:story content)
  ::  Only a single flat paragraph can address a command this way. Quoted,
  ::  styled and code content must not become commands by removing a mention.
  ?.  ?=([[%inline *] ~] content)  original
  =/  inlines  p.i.content
  |-
  ?~  inlines  original
  ?@  i.inlines
    ?:  (levy (trip i.inlines) whitespace)  $(inlines t.inlines)
    original
  ?.  ?=([%ship @] i.inlines)  original
  ?.  =(our p.i.inlines)  original
  ?.  (levy t.inlines |=(v=inline:d ?=(@ v)))  original
  =/  plain=@t
    %+  rap  3
    %+  turn  t.inlines
    |=  v=inline:d
    ?>  ?=(@ v)
    v
  =/  chars  (trip plain)
  |-
  ?~  chars  original
  ?:  (whitespace i.chars)  $(chars t.chars)
  ?.  =(i.chars '/')  original
  (crip chars)
::  Whether a channel post is one flat paragraph of plain text, after any
::  leading mention of this ship: the only form whose text can be a command.
::
++  plain
  |=  [our=@p content=story:d]
  ^-  ?
  ?.  ?=([[%inline *] ~] content)  |
  =/  inlines  p.i.content
  |-
  ?~  inlines  &
  ?@  i.inlines
    ?:  (levy (trip i.inlines) whitespace)  $(inlines t.inlines)
    (levy t.inlines |=(v=inline:d ?=(@ v)))
  &(=([%ship our] i.inlines) (levy t.inlines |=(v=inline:d ?=(@ v))))
::  +names: whether .content names .who as a ship mention anywhere in its
::  paragraphs or headers.
++  names
  |=  [who=@p content=story:d]
  ^-  ?
  %+  lien  content
  |=  =verse:d
  ?:  ?=(%inline -.verse)  (names-in who p.verse)
  ?.  ?=(%header -.p.verse)  |
  (names-in who q.p.verse)
++  names-in
  |=  [who=@p inlines=(list inline:d)]
  ^-  ?
  %+  lien  inlines
  |=  =inline:d
  ?@  inline  |
  ?+  -.inline  |
    %ship  =(who p.inline)
    ?(%italics %bold %strike %blockquote)  (names-in who p.inline)
  ==
::  +shown: the characters of .text as a client shows them, on one line
::
::    A line break, a line or paragraph separator, another control
::    character or DEL is a space; a direction control, which could reverse
::    the reply's own words around it, is dropped.
::
++  shown
  |=  text=@t
  ^-  (list @c)
  %+  murn  (decoded text)
  |=  char=@c
  ^-  (unit @c)
  =/  code=@  char
  ?:  ?|  (lth code 32)
          =(127 code)
          =(0x85 code)
          =(0x2028 code)
          =(0x2029 code)
      ==
    `^-(@c ^-(@ 32))
  ?:  ?|  &((gte code 0x202a) (lte code 0x202e))
          &((gte code 0x2066) (lte code 0x2069))
          =(0x200e code)
          =(0x200f code)
          =(0x61c code)
      ==
    ~
  `char
::  +decoded: the characters of .text, each byte of a malformed UTF-8
::  sequence a replacement character
::
::    Another ship may send malformed text, which the standard decoder
::    crashes on. Each well-formed sequence is one character, as a client's
::    decoder reads it, and each stray byte one more, so a bound counted on
::    these characters holds for what the client shows.
::
++  decoded
  |=  text=@t
  ^-  (list @c)
  =/  len  (met 3 text)
  =|  [at=@ud out=(list @c)]
  |-  ^-  (list @c)
  ?:  =(at len)  (flop out)
  =/  lead  (cut 3 [at 1] text)
  ?:  (lth lead 0x80)  $(at +(at), out [^-(@c lead) out])
  ::  Each lead byte's count of continuation bytes, and the range its first
  ::  one must fall in, as UTF-8 forbids overlong forms and surrogates
  =/  more=@ud
    ?:  (lth lead 0xc2)  0
    ?:  (lth lead 0xe0)  1
    ?:  (lth lead 0xf0)  2
    ?:  (lte lead 0xf4)  3
    0
  =/  low  ?:(=(0xe0 lead) 0xa0 ?:(=(0xf0 lead) 0x90 0x80))
  =/  high  ?:(=(0xed lead) 0x9f ?:(=(0xf4 lead) 0x8f 0xbf))
  =/  valid=?
    ?&  !=(0 more)
        (lth (add at more) len)
        =/  n=@ud  1
        |-  ^-  ?
        ?:  (gth n more)  &
        =/  byte  (cut 3 [(add at n) 1] text)
        ?&  (gte byte ?:(=(1 n) low 0x80))
            (lte byte ?:(=(1 n) high 0xbf))
            $(n +(n))
        ==
    ==
  ?.  valid  $(at +(at), out [^-(@c ^-(@ 0xfffd)) out])
  =/  code  (dis lead (dec (bex (sub 6 more))))
  =/  n=@ud  1
  |-  ^-  (list @c)
  ?:  (gth n more)  ^$(at (add at +(more)), out [^-(@c code) out])
  $(n +(n), code (add (lsh [0 6] code) (dis 0x3f (cut 3 [(add at n) 1] text))))
::  +label: a ship as a turn shows it, with its display name when it has one
::
::    the name is not ours to trust, so the characters that could pass
::    for the label's own punctuation or start a line are dropped.
++  label
  |=  [who=@p name=(unit @t)]
  ^-  @t
  =/  nick=@t
    ?~  name  ''
    %+  clip-text:hp
      %-  crip
      %+  skip  (trip u.name)
      |=(c=@t |((lth c 32) =(c '(') =(c ')') =(c '[') =(c ']')))
    name-limit
  ?:  (levy (trip nick) whitespace)  (scot %p who)
  (rap 3 (scot %p who) ' (' nick ')' ~)
++  name-limit  50
::  A channel's session is shared, so each message names its speaker. The
::  caller leaves out a command, which the head must still read as one, and
::  formatted text that normalization has already attributed.
::
++  attribute
  |=  [actor=@p name=(unit @t) to=destination:t text=@t]
  ^-  @t
  ?:  ?=(%dm -.to)  text
  =/  labeled  (cat 3 (label actor name) ': ')
  ::  Normalization cannot read Contacts, so it attributes with the bare ship.
  =/  starts  |=(prefix=@t =(prefix (end [3 (met 3 prefix)] text)))
  ?:  |((starts (cat 3 (scot %p actor) ': ')) (starts labeled))  text
  (cat 3 labeled text)
::  The longest prefix +attribute adds: a comet with the longest name in
::  parentheses, a colon and a space.
::
++  attribution-limit
  ^-  @ud
  :(add 5 name-limit (met 3 (scot %p (dec (bex 128)))))
--
