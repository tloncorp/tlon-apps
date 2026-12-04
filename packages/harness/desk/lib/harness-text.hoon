::  Text boundaries accept arbitrary bytes without emitting invalid UTF-8.
|%
++  clean
  |=  text=@t
  ^-  @t
  =/  bytes=(list @)  (rip 3 text)
  =|  reversed-bytes=(list @)
  |-
  ?~  bytes  (rap 3 (flop reversed-bytes))
  =/  lead  i.bytes
  ?:  (lth lead 128)  $(bytes t.bytes, reversed-bytes [lead reversed-bytes])
  =/  width=@ud
    ?:  &((gte lead 194) (lte lead 223))  2
    ?:  &((gte lead 224) (lte lead 239))  3
    ?:  &((gte lead 240) (lte lead 244))  4
    0
  =/  part=(list @)  (scag width `(list @)`bytes)
  ::  Check continuation bytes and reject overlong encodings, surrogates,
  ::  and values beyond Unicode's maximum code point.
  =/  valid=?
    ?&  !=(0 width)
        ?=([@ @ *] part)
        =((lent part) width)
        (levy `(list @)`t.part |=(b=@ &((gte b 128) (lte b 191))))
        |(!=(lead 224) (gte i.t.part 160))
        |(!=(lead 237) (lth i.t.part 160))
        |(!=(lead 240) (gte i.t.part 144))
        |(!=(lead 244) (lth i.t.part 144))
    ==
  ?:  valid
    %=  $
      bytes  (slag width `(list @)`bytes)
      reversed-bytes  (weld (flop part) reversed-bytes)
    ==
  ::  U+FFFD marks invalid bytes; valid surrounding text is retained.
  $(bytes t.bytes, reversed-bytes [189 191 239 reversed-bytes])
++  clip
  |=  [text=@t cap=@ud]
  ^-  @t
  ?:  (lte (met 3 text) cap)  (clean text)
  =/  boundary  cap
  |-
  ?:  =(boundary 0)  ' ...(truncated)'
  =/  next  (cut 3 [boundary 1] text)
  ?:  &((gte next 128) (lth next 192))  $(boundary (dec boundary))
  (cat 3 (clean (end [3 boundary] text)) ' ...(truncated)')
::  +clip-plain: cap .text to .cap bytes on a UTF-8 boundary, with no suffix
::
++  clip-plain
  |=  [text=@t cap=@ud]
  ^-  @t
  ?:  (lte (met 3 text) cap)  text
  |-
  ?:  =(cap 0)  ''
  =/  next-byte=@ud  (cut 3 [cap 1] text)
  ?:  &((gte next-byte 128) (lth next-byte 192))  $(cap (dec cap))
  (end [3 cap] text)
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
--
