::  Tlon's product guide, which the desk ships, and the Tlon paragraph: what a
::  request the head marks for them carries, what its estimate counts, and
::  what read_skill reads.
/-  h=harness
/+  *test, hp=harness-provider, w=harness-provider-wire, ht=harness-tools,
    effects=harness-effects, tg=harness-tlon-guide
|%
++  t0  ~2026.12.9
++  base
  ^-  view:h
  =/  =view:h  *view:h
  =.  config.view
    %=  config.view
      system  'Configured instructions.'
      tools  ~[%skills]
      url  'https://openrouter.ai/api/v1/chat/completions'
      model  'openai/gpt-5.6-luna'
    ==
  =.  items.view  ~[[%user 'What is Tlon?']]
  view
++  notes  (my ~[['notes' ['Taking notes.' 'Notes body.']]])
++  guide-line  (rap 3 ~['- ' name:tg ': ' description:tg '\0a'])
++  listed
  |=  [jon=json key=@t]
  ^-  (list json)
  =/  entries  (need (get:w jon key))
  ?>  ?=(%a -.entries)
  p.entries
::  Every text a request sends, so a count of one line is a count over the
::  whole request.
::
++  occurrences
  |=  [needle=@t body=json]
  ^-  @ud
  =/  hay  (trip (en:json:html body))
  =/  want  (trip (en:json:html [%s needle]))
  =.  want  (snip (slag 1 want))
  =|  count=@ud
  |-  ^-  @ud
  =/  at  (find want hay)
  ?~  at  count
  $(count +(count), hay (slag +(u.at) hay))
++  sent
  |=  [=view:h skills=(map @t skill:h) guide=?]
  ^-  json
  =^  shown  view  (with-guide:hp view skills guide)
  (payload:hp view %turn shown)
::
++  test-a-marked-request-ends-its-instructions-with-the-tlon-paragraph
  =/  marked  view:(with-guide:hp base notes &)
  =/  plain  view:(with-guide:hp base notes |)
  ;:  weld
      %+  expect-eq
        !>((rap 3 ~['Configured instructions.' '\0a\0a' tlon-paragraph:hp]))
      !>(system.config.marked)
      (expect-eq !>('Configured instructions.') !>(system.config.plain))
      (expect !>((find-sub:ht 'You run in Tlon Messenger as your owner' tlon-paragraph:hp)))
  ==
++  test-the-catalog-lists-the-guide-once-for-a-marked-request
  ;:  weld
      (expect-eq !>(1) !>((occurrences guide-line (sent base notes &))))
      (expect-eq !>(1) !>((occurrences '- notes: Taking notes.\0a' (sent base notes &))))
      (expect-eq !>(0) !>((occurrences guide-line (sent base notes |))))
      ::  A request whose catalog would be empty gets one with the guide.
      (expect-eq !>(1) !>((occurrences guide-line (sent base ~ &))))
      (expect-eq !>(0) !>((occurrences 'library of skills' (sent base ~ |))))
  ==
++  test-a-visible-skill-of-the-guide-s-name-is-listed-instead
  =/  own  (~(put by notes) name:tg ['My own guide.' 'Mine.'])
  =/  body  (sent base own &)
  ;:  weld
      (expect-eq !>(0) !>((occurrences guide-line body)))
      (expect-eq !>(1) !>((occurrences '- tlon-product-guide: My own guide.\0a' body)))
  ==
++  test-an-installed-browser-skill-keeps-its-catalog-entry
  =/  own  (my ~[['kernel-browser' ['My browser instructions.' 'Mine.']]])
  =/  v=view:h  base
  =.  tools.config.v  ~[%skills [%mcp 'kernel-browser']]
  %+  expect-eq  !>(1)
  !>((occurrences '- kernel-browser: My browser instructions.\0a' (sent v own &)))
++  test-the-estimate-counts-the-paragraph-and-the-catalog-entry
  ;:  weld
      %+  expect-eq
        !>((met 3 (en:json:html (sent base ~ &))))
      !>((encoded-bytes:hp base %turn ~ ~ &))
      %+  expect-eq
        !>((met 3 (en:json:html (sent base ~ |))))
      !>((encoded-bytes:hp base %turn ~ ~ |))
      %-  expect
      !>  %+  gth  (encoded-bytes:hp base %turn ~ ~ &)
          (add (met 3 tlon-paragraph:hp) (encoded-bytes:hp base %turn ~ ~ |))
      (expect !>((gth (est-tokens:hp base ~ ~ ~ &) (est-tokens:hp base ~ ~ ~ |))))
  ==
::  A catalog that only the guide fills takes the places a catalog has: on
::  Anthropic's route the system mark moves to it, and on the Responses
::  route it is a developer message.
::
++  test-a-catalog-of-only-the-guide-is-marked-and-sent-as-any-other
  =/  v=view:h  base
  =/  native  v(url.config 'https://api.anthropic.com/v1/messages', model.config 'claude-sonnet-4-6')
  =/  blocks  (listed (sent native ~ &) 'system')
  =/  responses  v(url.config 'https://api.openai.com/v1/responses', model.config 'gpt-6-luna')
  =/  input  (listed (sent responses ~ &) 'input')
  ?>  ?=(^ input)
  ;:  weld
      (expect-eq !>(2) !>((lent blocks)))
      %+  expect-eq  !>(~[| &])
      !>((turn blocks |=(block=json ?=(^ (get:w block 'cache_control')))))
      (expect-eq !>('developer') !>((str:w i.input 'role')))
      (expect-eq !>(1) !>((occurrences guide-line i.input)))
  ==
::  +read: read_skill .name through the effects door, with a desk in which
::  every file exists and holds the path it was read at, so any read shows
::  in the result. A path through a directory named missing has no file.
::
++  read
  |=  [name=@t skills=(map @t skill:h) guide=?]
  ^-  @t
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~zod, now t0, byk [~zod %harness [%da t0]])
  =/  run  ~(. effects [bowl ~])
  =/  args  (en:json:html (pairs:enjs:format ~[['name' %s name]]))
  =/  attempt  |.((run-tool:run ['call' 'read_skill' args] skills ~[%skills] guide))
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  at  ;;(path raw)
    ?:  (lien at |=(part=@ta =(%missing part)))  ``|
    ?:  ?=([%cu *] at)  ``&
    ```wain`~[(crip (spud at))]
  ?>  ?=(%0 -.out)
  body:;;([%tool-completed id=@t name=@t body=@t] product.out)
++  read-at
  |=  file=path
  ^-  @t
  (crip (spud (weld /cq/(scot %p ~zod)/harness/(scot %da t0) (weld root:tg file))))
++  missing
  |=  name=@t
  (cat 3 'error: no such skill: ' name)
::
++  test-read-skill-reads-the-guide-and-its-files-from-this-desk
  ;:  weld
      (expect-eq !>((read-at /skill/txt)) !>((read name:tg ~ &)))
      %+  expect-eq  !>((read-at /references/index/txt))
      !>((read 'tlon-product-guide/references/index.md' ~ &))
      %+  expect-eq  !>((read-at /product/privacy-and-hosting/txt))
      !>((read 'tlon-product-guide/product/privacy-and-hosting.md' ~ &))
  ==
++  test-a-visible-skill-of-the-guide-s-name-is-read-instead
  =/  own  (my ~[[name:tg ['My own guide.' 'Mine.']]])
  (expect-eq !>('Mine.') !>((read name:tg own &)))
++  test-read-skill-reads-no-file-outside-the-guide
  =/  names=(list @t)
    :~  'notes'
        '../app/harness.md'
        'tlon-product-guide/../app/harness.md'
        'tlon-product-guide//app/harness.md'
        'tlon-product-guide/References/index.md'
        'tlon-product-guide/references/index.txt'
        'tlon-product-guide/references/index'
        'tlon-product-guide/'
        'tlon-product-guide/.md'
        'tlon-product-guide/references/missing.md'
    ==
  %+  expect-eq
    !>((turn names missing))
  !>((turn names |=(name=@t (read name ~ &))))
++  test-read-skill-reads-the-desk-only-when-the-turn-may
  (expect-eq !>((missing name:tg)) !>((read name:tg ~ |)))
--
