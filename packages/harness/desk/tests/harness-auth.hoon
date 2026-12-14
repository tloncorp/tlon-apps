/-  h=harness
/+  *test, auth=harness-auth, hp=harness-provider
|%
++  fixture
  ^-  (map @t @t)
  %-  my
  :~  ['openai' 'sk-fixture-api']  ['openai-device' 'fixture-device-token']
      ['openai-account' 'fixture-account']
  ==
++  release-reply
  |=  [status=@ud body=@t]
  ^-  client-response:iris
  [%finished [status ~] `['application/json' (as-octs:mimes:html body)]]
++  test-codex-catalog-uses-the-stable-version-from-npm
  =/  novel  (cat 3 catalog-prefix:auth '1.200.30')
  =/  release  (release-reply 200 '{"version":"1.200.30","url":"https://example.com/"}')
  ;:  weld
      (expect-eq !>(novel) !>((catalog-for-release:auth release)))
      (expect !>((device-route:auth novel)))
      (expect !>(!(device-route:auth codex-release-url:auth)))
  ==
++  test-codex-catalog-falls-back-on-unavailable-or-invalid-metadata
  =/  bodies=(list @t)
    :~  'not JSON'  '[]'  '{}'  '{"version":25}'
        '{"version":"1.0.0-beta.2"}'  '{"version":"01.2.3"}'
        '{"version":"12.3"}'  '{"version":"1.2.3&key=x"}'
        (cat 3 '{"version":"1.2.3"}' (fil 3 262.144 ' '))
    ==
  =/  falls-back
    |=  b=@t
    =(device-models:auth (catalog-for-release:auth (release-reply 200 b)))
  =/  unavailable  (release-reply 503 '{"version":"9.9.9"}')
  ;:  weld
      (expect !>((levy bodies falls-back)))
      (expect-eq !>(device-models:auth) !>((catalog-for-release:auth unavailable)))
      (expect !>(!(device-route:auth (cat 3 catalog-prefix:auth '1.2.3&foo=bar'))))
  ==
++  test-only-client-version-errors-change-the-catalog-cache
  =/  rejected
    |=  [status=@ud text=@t]
    (version-rejected:auth (release-reply status text))
  ;:  weld
      (expect !>((rejected 400 'Invalid client_version')))
      (expect !>((rejected 422 'Unsupported client version')))
      (expect !>((rejected 426 '')))
      (expect !>(!(rejected 400 'Invalid account')))
      (expect !>(!(rejected 401 'client_version')))
      (expect !>(!(rejected 429 'client_version')))
      (expect !>(!(rejected 503 'client_version')))
  ==
++  test-hosted-and-personal-openrouter-credentials-are-isolated
  =/  keys  (my ~[['hosted-basic' 'included'] ['openrouter' 'personal']])
  =/  =config:h  *config:h
  =.  config  config(url basic-url:hp, zdr &)
  =/  credential  (credential-for-config:auth config)
  ;:  weld
      (expect-eq !>('basic') !>(credential))
      (expect-eq !>('included') !>((key:auth keys credential)))
      (expect-eq !>('personal') !>((key:auth keys (credential-for-url:auth openrouter-url:hp))))
      (expect-eq !>(openrouter-url:hp) !>((wire-url:hp url.config)))
      (expect !>(?=(~ (missing:auth keys config))))
      (expect !>(?=(^ (missing:auth (~(del by keys) 'hosted-basic') config))))
  ==
++  test-openai-credentials-are-isolated
  %-  expect
  !>  ?&  =('sk-fixture-api' (key:auth fixture 'openai'))
          =('fixture-device-token' (key:auth fixture 'openai-device'))
          =('openai-device' (credential-for-url:auth device-url:auth))
          =('openai' (credential-for-url:auth 'https://api.openai.com/v1/responses'))
      ==
++  test-shared-device-token-never-becomes-api-key
  =/  keys=(map @t @t)  (my ~[['openai' 'eyJ.fixture.device']])
  %-  expect
  !>(&(=('' (key:auth keys 'openai')) =('eyJ.fixture.device' (key:auth keys 'openai-device'))))
++  test-saving-api-key-preserves-existing-device-login
  =/  keys=(map @t @t)  (my ~[['openai' 'eyJ.fixture.device']])
  =/  next  (put-key:auth keys 'openai' 'sk-fixture-api')
  %-  expect
  !>  ?&  =('sk-fixture-api' (key:auth next 'openai'))
          =('eyJ.fixture.device' (key:auth next 'openai-device'))
      ==
++  test-api-key-is-never-device-fallback
  =/  keys=(map @t @t)  (my ~[['openai' 'sk-fixture-api']])
  (expect-eq !>('') !>((key:auth keys 'openai-device')))
++  test-explicit-empty-device-slot-does-not-resurrect-shared-token
  =/  keys=(map @t @t)  (my ~[['openai' 'eyJ.fixture.device'] ['openai-device' '']])
  (expect-eq !>('') !>((key:auth keys 'openai-device')))
++  test-only-device-route-gets-account-header
  =/  extras=(list [name=@t value=@t])
    ~[['Authorization' 'Bearer wrong'] ['ChatGPT-Account-ID' 'wrong-account'] ['x-extra' 'kept']]
  =/  api  (headers:auth fixture 'https://api.openai.com/v1/responses' extras)
  =/  device  (headers:auth fixture device-url:auth extras)
  %-  expect
  !>  ?&  =(~[['x-extra' 'kept']] api)
          =(~[['chatgpt-account-id' 'fixture-account'] ['x-extra' 'kept']] device)
          =(extras (headers:auth fixture 'https://custom.example' extras))
      ==
++  test-missing-selected-credential-fails-before-dispatch
  =/  cfg=config:h  *config:h
  =.  zdr.cfg  |
  =.  url.cfg  'https://api.openai.com/v1/responses'
  =/  keys=(map @t @t)  (my ~[['openai-device' 'fixture-device']])
  %-  expect
  !>  ?&  ?=(^ (missing:auth keys cfg))  ?=(~ (missing:auth keys cfg(url device-url:auth)))
          ?=(~ (missing:auth ~ cfg(url 'https://custom.example')))
      ==
++  test-anthropic-auth-selection-does-not-cross-credential-slots
  =/  cfg=config:h  *config:h
  =.  zdr.cfg  |
  =.  url.cfg  'https://api.anthropic.com/v1/messages'
  =/  device  cfg(headers ~[['anthropic-beta' 'oauth-2025-04-20']])
  =/  keys  (my ~[['anthropic' 'API_KEY']])
  ;:  weld
      (expect-eq !>('anthropic') !>((credential-for-config:auth cfg)))
      (expect-eq !>('anthropic-device') !>((credential-for-config:auth device)))
      (expect !>(?=(^ (missing:auth keys device))))
      (expect !>(?=(~ (missing:auth keys cfg))))
  ==
++  test-zdr-rejects-direct-provider-dispatch
  =/  cfg=config:h  *config:h
  =.  cfg  cfg(zdr &, url 'https://api.openai.com/v1/responses')
  (expect !>(?=(^ (missing:auth fixture cfg))))
--
