::  A sent message's content as the app and the production CLI write it: a
::  gallery link post is a bare link card, and files and videos ride in the
::  post's blob as typed entries (docs/apps/post-blobs.md in tlon-apps).
::  Sizes are unknown without fetching the file, which the CLI also records
::  as -1.
::  A heard message's files, videos and voice memos are read back from its
::  blob as lines for the model, in the style of the story's [Image: ...].
/-  t=harness-tlon, dv=channels-ver, meta
/+  spec=harness-tlon-tool, story=harness-tlon-story, ht=harness-tools,
    j=harness-workspace-json, input=harness-tlon-input,
    plan=harness-tlon-workspace-plan
|%
+$  message  [content=story:v9:dv meta=(unit data:meta) blob=(unit @t)]
::
++  compose
  |=  [args=json to=destination:t]
  ^-  (each message @t)
  =/  text  (string:spec args 'text' '' 16.384)
  =/  link  (string:spec args 'link' '' 2.048)
  =/  title  (string:spec args 'title' '' 128)
  =/  gallery  &(?=(%channel -.to) ?=(%heap kind.nest.to) ?=(~ parent.to))
  =/  given
    %+  skim  `(list @t)`~['file' 'video']
    |=(key=@t !=('' (string:spec args key '' 2.048)))
  =/  entries  (turn given |=(key=@t (entry key (string:spec args key '' 2.048))))
  ?:  (lien entries |=(value=(unit json) ?=(~ value)))
    [%| 'file and video take a public https URL without credentials']
  =/  blob=(unit @t)
    ?~(entries ~ `(en:json:html [%a (turn entries need)]))
  ?.  |(gallery =('' title))  [%| 'title is only for gallery posts']
  ?.  =('' link)
    ?.  gallery
      [%| 'link posts a link card to a gallery (heap) channel; put links in text elsewhere']
    ?.  &(=('' text) ?=(~ given))
      [%| 'a gallery link post has only the link and an optional title']
    ?~  (address link |)  [%| 'link takes an http(s) URL without credentials']
    =/  card-meta  ?:(=('' title) ~ (my ~[[%title title]]))
    [%& ~[[%block %link link card-meta]] ?:(=('' title) ~ `[title '' '' '']) ~]
  ?:  &(=('' text) ?=(~ given))  [%| 'send text, or a file or video']
  ?:  &(gallery (gth (lent given) 1))  [%| 'a gallery post takes one attachment']
  [%& (text-to-story:story text) ?:(=('' title) ~ `[title '' '' '']) blob]
::
::  +address: a URL's decoded file name, when it is acceptable to send
::
++  address
  |=  [url=@t secure=?]
  ^-  (unit @t)
  =/  parsed  (de-purl:html url)
  ?~  parsed  ~
  ?:  &(secure !p.p.u.parsed)  ~
  =/  scheme=@ud
    ?:  =('https://' (end 3^8 url))  8
    ?:  =('http://' (end 3^7 url))  7
    0
  ?:  =(0 scheme)  ~
  ::  Refuse credentials before the host, as the CLI does.
  =/  rest  (trip (rsh 3^scheme url))
  ?:  ?=(^ (find "@" (scag (fall (find "/" rest) (lent rest)) rest)))  ~
  ?~  q.q.u.parsed  `''
  ::  de-purl splits the extension off the last segment.
  `(cat 3 (rear q.q.u.parsed) ?~(p.q.u.parsed '' (cat 3 '.' u.p.q.u.parsed)))
::
++  entry
  |=  [kind=@t url=@t]
  ^-  (unit json)
  =/  name  (address url &)
  ?~  name  ~
  :-  ~
  %-  pairs:enjs:format
  :*  ['type' %s kind]
      ['version' (numb:enjs:format 1)]
      ['fileUri' %s url]
      ['size' %n '-1']
      ?:(=('' u.name) ~ ~[['name' %s u.name]])
  ==
::
::  +text-with-blob: a message's story text followed by any heard blob
::  attachment lines
::
++  text-with-blob
  |=  [content=story:v9:dv blob=(unit @t)]
  ^-  @t
  =/  body=@t  (story-to-text:story content)
  =/  lines=@t  (heard blob)
  ?:  =('' lines)  body
  ?:  =('' body)  lines
  (rap 3 body '\0a' lines ~)
::
::  +heard: the files, videos and voice memos in a heard message's blob, a
::  line each, or '' when it has none
::
::    The blob is another ship's. Any other entry, such as the metadata
::    stamp every app message carries, adds nothing, and a blob that is not
::    a JSON array adds nothing at all.
::
++  heard
  |=  blob=(unit @t)
  ^-  @t
  ?~  blob  ''
  ?:  (gth (met 3 u.blob) 65.536)  ''
  =/  found  (mole |.((entries:plan u.blob)))
  ?~  found  ''
  =/  lines=(list @t)
    %+  scag  8
    %+  murn  u.found
    |=(entry=json (fall (mole |.((heard-line entry))) ~))
  (rap 3 (join '\0a' lines))
::
++  heard-line
  |=  entry=json
  ^-  (unit @t)
  =/  kind  (get:j entry 'type')
  ?.  ?=([~ %s ?(%file %video %voicememo)] kind)  ~
  ?.  =(`[%n '1'] (get:j entry 'version'))  ~
  =/  url=(unit @t)
    =/  given  (get:j entry 'fileUri')
    ?.  ?=([~ %s *] given)  ~
    =/  safe  (encode-url:story p.u.given &)
    ?:  (gth (met 3 safe) 2.048)  ~
    ?~  (address safe |)  ~
    `(one-line safe 2.048)
  =/  link=@t  ?~(url '' (cat 3 ' - ' u.url))
  =/  duration=(unit @t)
    (bind (whole entry 'duration') |=(s=@ud (cat 3 (crip (a-co:co s)) 's')))
  ?:  ?=(%voicememo p.u.kind)
    =/  said  (field entry 'transcription' 4.096)
    %-  some
    %+  rap  3
    :~  '[Voice memo'
        ?~(duration '' (rap 3 ' (' u.duration ')' ~))
        ?~(said '' (rap 3 ': "' u.said '"' ~))
        link
        ']'
    ==
  =/  name  (fall (field entry 'name' 128) p.u.kind)
  =/  size=(unit @t)
    =/  bytes  (whole entry 'size')
    ?:  |(?=(~ bytes) =(0 u.bytes))  ~
    `(sized u.bytes)
  =/  details=(list @t)
    (murn `(list (unit @t))`~[(field entry 'mimeType' 64) size duration] same)
  %-  some
  %+  rap  3
  :~  ?:(?=(%file p.u.kind) '[File: ' '[Video: ')
      name
      ?~(details '' (rap 3 ' (' (rap 3 (join ', ' details)) ')' ~))
      link
      ']'
  ==
::  +field: a string another ship set, on one line and cut to .cap bytes;
::  ~ when it is missing, not a string or blank
::
++  field
  |=  [entry=json key=@t cap=@ud]
  ^-  (unit @t)
  =/  value  (fall (mole |.((optional:j entry key))) ~)
  ?~  value  ~
  =/  line  (one-line u.value cap)
  ?:  (levy (trip line) |=(c=@t =(' ' c)))  ~
  `line
::
++  one-line
  |=  [text=@t cap=@ud]
  ^-  @t
  (clip:ht (crip (tufa (shown:input text))) cap)
::  +whole: a JSON number's whole part; ~ when it is negative or not a plain
::  decimal
::
++  whole
  |=  [entry=json key=@t]
  ^-  (unit @ud)
  =/  value  (get:j entry key)
  ?.  ?=([~ %n *] value)  ~
  ?:  (gth (met 3 p.u.value) 32)  ~
  (rush p.u.value ;~(sfix (bass 10 (plus dit)) (punt ;~(pfix dot (plus dit)))))
::
++  sized
  |=  bytes=@ud
  ^-  @t
  ?:  (lth bytes 1.024)  (cat 3 (crip (a-co:co bytes)) ' B')
  =/  [base=@ud name=@t]  ?:((lth bytes (bex 20)) [1.024 'KB'] [(bex 20) 'MB'])
  =/  tenths  (div (mul bytes 10) base)
  =/  units  (crip (a-co:co (div tenths 10)))
  ?:  =(0 (mod tenths 10))  (rap 3 units ' ' name ~)
  (rap 3 units '.' (crip (a-co:co (mod tenths 10))) ' ' name ~)
--
