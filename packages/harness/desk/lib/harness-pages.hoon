::  Small UTF-8-safe pages. Offsets address source bytes, never encoded JSON.
/+  w=harness-provider-wire, utf=harness-text
|%
++  number
  |=  [args=json key=@t]
  ^-  @ud
  =/  text  (str:w args key)
  ?:  =('' text)  0
  =/  offset  (need (rush text dem))
  ?>  =(text (crip (a-co:co offset)))
  offset
++  boundary
  |=  [body=@t at=@ud]
  ^-  @ud
  =/  byte  (cut 3 [at 1] body)
  ?:  &((gte byte 128) (lth byte 192) (gth at 0))  $(at (dec at))
  at
++  text
  |=  [body=@t offset=@ud]
  ^-  json
  =/  bytes  (met 3 body)
  ?>  &((lte offset bytes) =(offset (boundary body offset)))
  =/  end  (boundary body (min bytes (add offset 6.000)))
  %-  pairs:enjs:format
  :~  ['text' %s (cut 3 [offset (sub end offset)] body)]
      ['bytes' (numb:enjs:format bytes)]
      ['nextOffset' ?:(=(end bytes) ~ [%s (crip (a-co:co end))])]
  ==
::  +plain: the page of .body from byte .at, up to .cap source bytes, then a
::  last line with the bytes shown, the total and the offset to read on.
::  The first page of a body that fits is the body alone. Every number comes
::  from the cut, so reading on from each offset rebuilds the body exactly.
++  plain
  |=  [body=octs at=@ud cap=@ud type=@t]
  ^-  @t
  =/  total  p.body
  ?:  &((gth at 0) (gte at total))
    %:  rap  3
      'error: offset '  (crip (a-co:co at))
      ' is past the end of the body ('  (crip (a-co:co total))  ' bytes)'
      ~
    ==
  ?:  &(=(0 at) (lte total cap))  (clean:utf q.body)
  =/  start  (character q.body at)
  =/  end
    ?:  (lte total (add start cap))  total
    (character q.body (add start cap))
  =/  kind  (media type)
  %:  rap  3
    (clean:utf (cut 3 [start (sub end start)] q.body))
    '\0a\0a[bytes '  (crip (a-co:co start))  '-'  (crip (a-co:co (dec end)))
    ' of '  (crip (a-co:co total))
    ?:(=('' kind) '' (cat 3 ', ' kind))
    ?:  =(end total)  '; end of body]'
    (rap 3 '; pass offset ' (crip (a-co:co end)) ' to read on]' ~)
    ~
  ==
::  A position inside a UTF-8 character moves back to the character's start.
::  More than three continuation bytes are no character, so the position
::  stays and pages of invalid bytes still move forward.
++  character
  |=  [body=@t at=@ud]
  ^-  @ud
  =/  back  (boundary body at)
  ?:((gth (sub at back) 3) at back)
::  A Content-Type header's media type without its parameters, or '' when
::  the server sent something else.
++  media
  |=  type=@t
  ^-  @t
  =/  chars  (trip type)
  =/  name=tape
    (skip (scag (fall (find ";" chars) (lent chars)) chars) |=(c=@t =(' ' c)))
  ?.  ?&  !=(~ name)
          (lte (lent name) 100)
          (levy name |=(c=@t &((gth c 32) (lth c 127))))
      ==
    ''
  (crip name)
++  directory
  |=  [rows=(list @t) offset=@ud]
  ^-  json
  ?>  (lte offset (lent rows))
  =/  remaining  (slag offset rows)
  =/  reversed-items=(list json)  ~
  =/  bytes=@ud  0
  |-  ^-  json
      =/  count  (lent reversed-items)
      =/  full  |(=(100 count) ?=(~ remaining))
      =?  full  ?=(^ remaining)
        |(full (gth (add bytes (met 3 (en:json:html [%s i.remaining]))) 6.000))
      ?:  full
        ?>  |(?=(^ reversed-items) ?=(~ remaining))
        %-  pairs:enjs:format
        :~  ['items' %a (flop reversed-items)]
            ['nextOffset' ?~(remaining ~ [%s (crip (a-co:co (add offset count)))])]
        ==
      ?>  ?=(^ remaining)
      %=  $
        remaining  t.remaining
        reversed-items  [[%s i.remaining] reversed-items]
        bytes  (add bytes (met 3 (en:json:html [%s i.remaining])))
      ==
--
