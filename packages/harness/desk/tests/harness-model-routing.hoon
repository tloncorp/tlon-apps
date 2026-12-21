/-  h=harness, *harness-store, d=story
/+  *test, routing=harness-model-routing, hp=harness-provider, j=harness-workspace-json,
    hj=harness-json, storage=harness-store, policy=harness-defaults, hl=harness,
    context=harness-model-context, story=harness-tlon-story,
    attachment=harness-tlon-attachment
|%
++  hotdog  'https://storage.example.com/~zod/2026.12.2/hotdog.JPG'
++  pictured
  |=  [alt=@t src=@t]
  ^-  @t
  (story-to-text:story `story:d`~[[%block [%image src 0 0 alt]]])
++  vision
  ^-  view:h
  =/  v  *view:h
  =/  cfg  builtin-config:policy
  v(config cfg(model 'deepseek/deepseek-v4.1-flash-1017', url 'https://openrouter.ai/api/v1/chat/completions'))
++  messages
  |=  body=json
  ^-  (list json)
  =/  messages  (need (get:j body 'messages'))
  ?>  ?=(%a -.messages)
  p.messages
++  test-image-addresses-find-the-text-a-story-image-becomes
  =/  described=story:d
    :~  [%inline ~['Is this lunch?']]
        [%block [%image hotdog 0 0 'a hot - dog']]
    ==
  ;:  weld
      (expect-eq !>(`(list @t)`~[hotdog]) !>((image-addresses:hp (pictured '' hotdog))))
      (expect-eq !>(`(list @t)`~[hotdog]) !>((image-addresses:hp (pictured 'lunch' hotdog))))
      %+  expect-eq
        !>(`(list @t)`~[hotdog])
      !>((image-addresses:hp (story-to-text:story described)))
      %+  expect-eq
        !>(`(list @t)`~['https://a.example/x.webp?size=2#top' 'https://b.example/y.gif'])
      !>  %-  image-addresses:hp
          (rap 3 (pictured '' 'https://a.example/x.webp?size=2#top') ' and ' (pictured 'y' 'https://b.example/y.gif') ~)
  ==
++  test-image-addresses-name-no-unsafe-image-and-at-most-four
  =/  refused=(list @t)
    :~  (pictured '' 'http://storage.example.com/hotdog.png')
        (pictured '' 'https://user:secret@storage.example.com/hotdog.png')
        (pictured '' 'https://hotdog.png')
        '[Image: https://storage.example.com/hot dog.png]'
        (pictured '' (can 3 ~[[23 'https://storage.example'] [1 0] [8 '/a b.png']]))
        (pictured 'not ] safe' hotdog)
        (pictured 'two\0alines' hotdog)
        '[Image: https://storage.example.com/hotdog.png'
    ==
  =/  five=@t  (rap 3 (reap 5 (pictured '' hotdog)))
  =/  four=(list @t)  (reap 4 `@t`hotdog)
  =/  checks=(list tang)
    %+  turn  refused
    |=  body=@t
    (expect-eq !>(`(list @t)`~) !>((image-addresses:hp body)))
  (zing [(expect-eq !>(four) !>((image-addresses:hp five))) checks])
++  test-image-addresses-find-a-story-image-with-a-space-in-its-address
  =/  src  'https://storage.example.com/~sampel-palnet/hot dog.png'
  =/  encoded  'https://storage.example.com/~sampel-palnet/hot%20dog.png'
  ;:  weld
      (expect-eq !>(`(list @t)`~[encoded]) !>((image-addresses:hp (pictured '' src))))
      (expect-eq !>(`(list @t)`~[encoded]) !>((image-addresses:hp (pictured 'a hot - dog' src))))
  ==
++  test-image-addresses-name-images-without-a-file-extension
  =/  named=(list @t)
    :~  'https://cdn.example.com/media/abc123?format=jpg'
        'https://storage.example.com/notes?file=hotdog.png'
        'https://img.example.com/badge/build-passing'
    ==
  %+  expect-eq
    !>(named)
  !>((image-addresses:hp (rap 3 (turn named |=(src=@t (pictured '' src))))))
++  test-message-images-require-a-route-that-takes-them
  =/  cfg  config:vision
  =/  chat  cfg(url 'https://models.example.com/v1/chat/completions')
  ;:  weld
      (expect !>((images-in-messages:hp cfg)))
      (expect !>((images-in-messages:hp cfg(url 'https://api.anthropic.com/v1/messages'))))
      (expect !>((images-in-messages:hp cfg(url 'https://api.openai.com/v1/responses'))))
      %-  expect
      !>((images-in-messages:hp cfg(url 'https://chatgpt.com/backend-api/codex/responses')))
      (expect !>((images-in-messages:hp cfg(model 'other'))))
      (expect !>((images-in-messages:hp chat)))
      (expect !>(!(images-in-messages:hp chat(model 'other'))))
      (expect !>(!(images-in-messages:hp cfg(url 'connected://runner'))))
      %-  expect
      !>(!(images-in-messages:hp cfg(url 'https://cli-chat-proxy.grok.com/v1/responses')))
  ==
++  test-chat-turn-shows-the-answered-message-images-after-its-text
  =/  text  (pictured 'lunch' hotdog)
  =/  v  vision
  =.  items.v  ~[[%user text]]
  =/  expected
    %-  need
    %-  de:json:html
    %+  rap  3
    :~  '{"role":"user","content":[{"type":"text","text":"[Image: lunch - '  hotdog
        ']"},{"type":"image_url","image_url":{"url":"'  hotdog  '"}}]}'
    ==
  (expect-eq !>(expected) !>((rear (messages (payload:hp v %turn ~)))))
++  test-images-ride-only-on-turns-for-the-latest-message-on-a-route-that-takes-them
  =/  text  (pictured 'lunch' hotdog)
  =/  latest  vision
  =.  items.latest  ~[[%user text]]
  =/  earlier  latest(items ~[[%user text] [%assistant 'A hot dog.' ~] [%user 'Thanks']])
  =/  plain  (msg-json:hp 'user' text)
  =/  text-only
    latest(model.config 'other', url.config 'https://models.example.com/v1/chat/completions')
  ;:  weld
      %+  expect-eq
        !>(`(list json)`~[plain (msg-json:hp 'assistant' 'A hot dog.') (msg-json:hp 'user' 'Thanks')])
      !>((slag 1 (messages (payload:hp earlier %turn ~))))
      %-  expect
        !>  %+  levy  (messages (payload:hp latest %compaction ~))
            |=(message=json ?=([~ %s *] (get:j message 'content')))
      (expect-eq !>(plain) !>((rear (messages (payload:hp text-only %turn ~)))))
      %+  expect-eq
        !>(plain)
      !>((rear (messages (payload:hp latest(url.config 'connected://runner') %turn ~))))
  ==
++  test-pdf-files-find-pdfs-by-mime-or-extension-and-ignore-others
  =/  url  'https://storage.example.com/~zod/2026.12.2/blob123'
  =/  pdf-url  'https://storage.example.com/~zod/2026.12.2/report.PDF?sig=1'
  =/  by-mime  (rap 3 '[File: report (application/pdf, 1.5 MB) - ' url ']' ~)
  =/  mime-only  (rap 3 '[File: doc (application/pdf) - ' url ']' ~)
  =/  by-name  (rap 3 '[File: report.pdf (2 MB) - ' url ']' ~)
  =/  by-url  (rap 3 '[File: file - ' pdf-url ']' ~)
  =/  wrong-mime  (rap 3 '[File: fake.pdf (text/plain, 1 KB) - ' pdf-url ']' ~)
  =/  other  (rap 3 '[File: notes.txt (text/plain, 2 KB) - ' url ']' ~)
  ;:  weld
      (expect-eq !>(`(list [@t @t])`~[['report' url]]) !>((pdf-files:hp by-mime)))
      (expect-eq !>(`(list [@t @t])`~[['doc' url]]) !>((pdf-files:hp mime-only)))
      (expect-eq !>(`(list [@t @t])`~[['report.pdf' url]]) !>((pdf-files:hp by-name)))
      (expect-eq !>(`(list [@t @t])`~[['file' pdf-url]]) !>((pdf-files:hp by-url)))
      (expect-eq !>(`(list [@t @t])`~) !>((pdf-files:hp wrong-mime)))
      (expect-eq !>(`(list [@t @t])`~) !>((pdf-files:hp other)))
  ==
++  test-pdf-files-reject-unsafe-urls-and-cap-at-four
  =/  good  'https://storage.example.com/report.pdf'
  =/  marker  (rap 3 '[File: report.pdf (application/pdf) - ' good ']' ~)
  =/  refused=(list @t)
    :~  '[File: report.pdf (application/pdf) - http://storage.example.com/report.pdf]'
        '[File: report.pdf (application/pdf) - https://user:secret@storage.example.com/report.pdf]'
        '[File: report.pdf (application/pdf) - https://report.pdf]'
        '[File: report.pdf (application/pdf) - https://storage.example.com/my report.pdf]'
        '[File: bad\0aline (application/pdf) - https://storage.example.com/report.pdf]'
        '[File: report.pdf (application/pdf)]'
    ==
  =/  five=@t  (rap 3 (reap 5 marker))
  =/  four=(list [@t @t])  (reap 4 ['report.pdf' good])
  =/  checks=(list tang)
    %+  turn  refused
    |=  body=@t
    (expect-eq !>(`(list [@t @t])`~) !>((pdf-files:hp body)))
  (zing [(expect-eq !>(four) !>((pdf-files:hp five))) checks])
++  test-pdf-files-find-a-heard-file-whose-name-has-spaces-and-dashes
  =/  name  'Site plan - 12 ft - both sides.pdf'
  =/  file
    %-  pairs:enjs:format
    :~  ['type' %s 'file']  ['version' %n '1']
        ['fileUri' %s (cat 3 'https://storage.example/~sampel-palnet/' name)]
        ['mimeType' %s 'application/pdf']  ['name' %s name]  ['size' %n '2621440']
    ==
  =/  text
    (text-with-blob:attachment ~[[%inline ~['Summarize']]] `(en:json:html [%a ~[file]]))
  %+  expect-eq
    !>  ^-  (list [@t @t])
        ~[[name 'https://storage.example/~sampel-palnet/Site%20plan%20-%2012%20ft%20-%20both%20sides.pdf']]
  !>((pdf-files:hp text))
++  test-message-documents-require-a-route-that-takes-them
  =/  cfg  config:vision
  =/  chat  cfg(url 'https://models.example.com/v1/chat/completions')
  ;:  weld
      (expect !>((documents-in-messages:hp cfg)))
      (expect !>((documents-in-messages:hp cfg(url 'https://api.anthropic.com/v1/messages'))))
      (expect !>((documents-in-messages:hp cfg(url 'https://api.openai.com/v1/responses'))))
      %-  expect
      !>((documents-in-messages:hp cfg(url 'https://chatgpt.com/backend-api/codex/responses')))
      (expect !>(!(documents-in-messages:hp chat)))
      (expect !>(!(documents-in-messages:hp cfg(url 'connected://runner'))))
      %-  expect
      !>(!(documents-in-messages:hp cfg(url 'https://cli-chat-proxy.grok.com/v1/responses')))
  ==
++  test-chat-responses-and-anthropic-turns-show-answered-message-pdfs
  =/  pdf  'https://storage.example.com/~zod/2026.12.2/report.pdf'
  =/  text  (rap 3 'Summarize\0a[File: report.pdf (application/pdf, 2 MB) - ' pdf ']' ~)
  =/  openrouter  vision
  =.  items.openrouter  ~[[%user text]]
  =/  expected-chat
    %-  need
    %-  de:json:html
    %+  rap  3
    :~  '{"role":"user","content":[{"type":"text","text":"Summarize\\n[File: report.pdf (application/pdf, 2 MB) - '
        pdf  ']"},{"type":"file","file":{"filename":"report.pdf","file_data":"'  pdf  '"}}]}'
    ==
  =/  responses  openrouter(url.config 'https://api.openai.com/v1/responses')
  =/  responses-input  (need (get:j (payload:hp responses %turn ~) 'input'))
  ?>  ?=(%a -.responses-input)
  =/  expected-responses
    %-  need
    %-  de:json:html
    %+  rap  3
    :~  '{"role":"user","content":[{"type":"input_text","text":"Summarize\\n[File: report.pdf (application/pdf, 2 MB) - '
        pdf  ']"},{"type":"input_file","file_url":"'  pdf  '"}]}'
    ==
  =/  anthropic  openrouter(url.config 'https://api.anthropic.com/v1/messages')
  =/  expected-anthropic
    %-  need
    %-  de:json:html
    %+  rap  3
    :~  '{"role":"user","content":[{"type":"text","text":"Summarize\\n[File: report.pdf (application/pdf, 2 MB) - '
        pdf  ']"},{"type":"document","source":{"type":"url","url":"'  pdf  '"}}]}'
    ==
  ;:  weld
      (expect-eq !>(expected-chat) !>((rear (messages (payload:hp openrouter %turn ~)))))
      (expect-eq !>(expected-responses) !>((rear p.responses-input)))
      (expect-eq !>(expected-anthropic) !>((rear (messages (payload:hp anthropic %turn ~)))))
      (expect !>((carries-images:hp openrouter %turn)))
      (expect !>((carries-images:hp responses %turn)))
      (expect !>((carries-images:hp anthropic %turn)))
  ==
++  test-openrouter-pdf-turns-ask-for-the-native-pdf-engine
  =/  pdf  'https://storage.example.com/~zod/2026.12.2/report.pdf'
  =/  text  (rap 3 'Summarize\0a[File: report.pdf (application/pdf, 2 MB) - ' pdf ']' ~)
  =/  openrouter  vision
  =.  items.openrouter  ~[[%user text]]
  =/  pictures  openrouter(items ~[[%user (pictured 'lunch' hotdog)]])
  =/  expected
    (need (de:json:html '[{"id":"file-parser","pdf":{"engine":"native"}}]'))
  =/  plugins
    |=  body=json
    (get:j body 'plugins')
  ;:  weld
      (expect-eq !>(`expected) !>((plugins (payload:hp openrouter(zdr.config &) %turn ~))))
      (expect-eq !>(`expected) !>((plugins (payload:hp openrouter(zdr.config |) %turn ~))))
      %+  expect-eq  !>(`expected)
      !>((plugins (payload:hp openrouter(url.config basic-url:hp) %turn ~)))
      (expect-eq !>(~) !>((plugins (payload:hp openrouter(items ~[[%user 'Hi']]) %turn ~))))
      (expect !>((carries-images:hp pictures %turn)))
      (expect-eq !>(~) !>((plugins (payload:hp pictures %turn ~))))
      (expect-eq !>(~) !>((plugins (payload:hp openrouter %compaction ~))))
      %+  expect-eq  !>(~)
      !>((plugins (payload-with-images:hp openrouter %turn ~ ~ ~ ~ | |)))
      %+  expect-eq  !>(~)
      !>((plugins (payload:hp openrouter(url.config 'https://api.anthropic.com/v1/messages') %turn ~)))
      %+  expect-eq  !>(~)
      !>((plugins (payload:hp openrouter(url.config 'https://api.openai.com/v1/responses') %turn ~)))
  ==
++  test-tool-result-images-require-the-verified-model-and-route
  =/  cfg  builtin-config:policy
  =.  model.cfg  'deepseek/deepseek-v4.1-flash-1017'
  =.  url.cfg  'https://openrouter.ai/api/v1/chat/completions'
  ;:  weld
      (expect !>((images-in-tool-results:hp cfg)))
      (expect !>(!(images-in-tool-results:hp cfg(model 'other'))))
      (expect !>(!(images-in-tool-results:hp cfg(url 'https://api.openai.com/v1/responses'))))
      (expect !>(!(images-in-tool-results:hp cfg(url 'https://api.anthropic.com/v1/messages'))))
      (expect !>(!(images-in-tool-results:hp cfg(url 'connected://runner'))))
  ==
::
++  test-zdr-is-on-turns-and-checkpoints-and-is-absent-when-disabled
  =/  v  *view:h
  =/  cfg  builtin-config:policy
  =.  config.v  cfg(zdr &, url 'https://openrouter.ai/api/v1/chat/completions')
  =/  expected  (need (de:json:html '{"zdr":true,"data_collection":"deny"}'))
  ;:  weld
      (expect-eq !>(`expected) !>((get:j (payload:hp v %turn ~) 'provider')))
      (expect-eq !>(`expected) !>((get:j (payload:hp v %compaction ~) 'provider')))
      (expect-eq !>(~) !>((get:j (payload:hp v(zdr.config |) %turn ~) 'provider')))
      %+  expect-eq
        !>(~)
      !>  %+  get:j
            (payload:hp v(zdr.config |, url.config 'https://api.openai.com/v1/responses') %turn ~)
          'provider'
  ==
++  test-hosted-fallback-keeps-the-hosted-route-under-zdr
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(zdr &, url basic-url:hp, fallbacks ~[['basic' 'backup']])
  =/  keys  (my ~[['hosted-basic' 'included'] ['openrouter' 'personal']])
  =/  fallback  (need (next:routing cfg keys ~))
  ;:  weld
      (expect-eq !>(basic-url:hp) !>(url.fallback))
      (expect-eq !>('backup') !>(model.fallback))
      (expect !>(zdr.fallback))
      (expect-eq !>(~) !>((next:routing cfg (~(del by keys) 'hosted-basic') ~)))
  ==
++  test-fallback-consumes-order-and-preserves-privacy-and-authority
  =/  cfg  builtin-config:policy
  =.  zdr.cfg  &
  =.  fallbacks.cfg  ~[['openai' 'direct'] ['openrouter' 'first'] ['openrouter' 'last']]
  =/  keys  (my ~[['openrouter' 'fixture-key'] ['openai' 'fixture-key']])
  =/  first  (need (next:routing cfg keys ~))
  =/  last  (need (next:routing first keys ~))
  ;:  weld
      (expect-eq !>('first') !>(model.first))
      (expect-eq !>('last') !>(model.last))
      (expect-eq !>(~) !>((next:routing last keys ~)))
      (expect !>(zdr.first))
      (expect-eq !>(tools.cfg) !>(tools.first))
      (expect-eq !>(system.cfg) !>(system.first))
      (expect-eq !>('') !>(key.first))
      (expect-eq !>(~) !>(headers.first))
      (expect-eq !>(~) !>((next:routing cfg ~ ~)))
  ==
++  test-routing-json-roundtrip-and-rejects-invalid-chains
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(zdr &, fallbacks ~[['openrouter' 'backup']])
  =/  invalid  (mule |.((parse:routing [%s 'invalid'])))
  =/  unsupported
    %-  mule
    |.((parse:routing (need (de:json:html '[{"provider":"custom","model":"x"}]'))))
  =/  json  (config-json:hj cfg)
  ?>  ?=(%o -.json)
  =.  p.json  (~(put by p.json) 'key' [%s ''])
  ;:  weld
      (expect-eq !>(cfg) !>((json-config:hj json)))
      (expect !>(?=(%| -.invalid)))
      (expect !>(?=(%| -.unsupported)))
  ==
++  test-fallbacks-use-route-catalogs-and-default-only-unknown-capacity
  =/  cfg  builtin-config:policy
  =.  cfg
    %=  cfg  url  'https://openrouter.ai/api/v1/chat/completions'  model  'primary'  fallbacks
        ~[['openrouter' 'large'] ['openrouter' 'small'] ['openrouter' 'unknown']]
    ==
  =/  keys  (my ~[['openrouter' 'fixture-key']])
  =/  catalogs  (remember:context ~ keys 'openrouter' (my ~[['large' 1.000.000] ['small' 32.000]]))
  =/  first  (need (next:routing cfg keys catalogs))
  =/  second  (need (next:routing first keys catalogs))
  =/  third  (need (next:routing second keys catalogs))
  =/  rotated  (~(put by keys) 'openrouter' 'new-account-key')
  ;:  weld
      (expect-eq !>(1.000.000) !>(max-context.first))
      (expect-eq !>(32.000) !>(max-context.second))
      (expect-eq !>(800.000) !>(max-context.third))
      (expect-eq !>(800.000) !>(max-context:(need (next:routing cfg rotated catalogs))))
      (expect-eq !>(800.000) !>(max-context:(need (next:routing cfg keys ~))))
  ==
++  test-working-window-honors-route-preference-and-never-exceeds-capacity
  =/  keys  (my ~[['openrouter' 'fixture-key']])
  =/  cfg  builtin-config:policy
  =.  cfg
    cfg(url 'https://openrouter.ai/api/v1/chat/completions', model 'large', max-context 872.000)
  =/  preferred  (remember:context ~ keys 'openrouter' (my ~[['large' 196.000]]))
  =/  rotated  (~(put by keys) 'openrouter' 'other')
  ;:  weld
      (expect-eq !>(196.000) !>((working:context cfg keys preferred |)))
      (expect-eq !>(272.000) !>((working:context cfg rotated preferred |)))
      (expect-eq !>(872.000) !>((working:context cfg keys preferred &)))
      %+  expect-eq  !>(872.000)
      !>((working:context cfg(url 'connected://laptop') keys preferred |))
      (expect-eq !>(32.000) !>((working:context cfg(max-context 32.000) keys preferred |)))
  ==
++  test-catalog-capacity-survives-incomplete-metadata-for-the-same-route
  =/  keys  (my ~[['openrouter' 'fixture-key']])
  =/  catalogs  (remember:context ~ keys 'openrouter' (my ~[['a' 128.000] ['b' 1.000.000]]))
  =/  updated  (remember:context catalogs keys 'openrouter' (my ~[['a' 256.000]]))
  =/  cfg  builtin-config:policy
  =.  cfg  cfg(url 'https://openrouter.ai/api/v1/chat/completions')
  ;:  weld
      (expect-eq !>(256.000) !>(max-context:(resolve:context cfg(model 'a') keys updated)))
      (expect-eq !>(1.000.000) !>(max-context:(resolve:context cfg(model 'b') keys updated)))
      (expect-eq !>(updated) !>((remember:context updated keys 'openrouter' ~)))
  ==
--
