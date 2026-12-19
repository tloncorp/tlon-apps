/-  hosted=harness-hosted
/+  *test, c=harness-fleet-connect, j=harness-provider-wire, auth=harness-auth
|%
++  id  %bot-123456789abcdef
++  time  ~2026.12.18
++  params
  |=  slot=@t
  %-  pairs:enjs:format
  :~  ['provider' %s slot]  ['id' %s id]  ['secret' %s ?:(=('xai-device' slot) '' 'fixture-secret')]
      ['url' %s 'https://example.invalid']
  ==
++  result
  |=  [status=@ud body=@t]
  ^-  sign-arvo
  [%iris %http-response %finished [status ~] `['application/json' (as-octs:mimes:html body)]]
++  test-connecting-an-api-key-never-overwrites-a-login-or-accepts-another-attempt
  =/  keys=(map @t @t)  (my ~[['openai-device' 'device']])
  =/  opened  (start:c *state:hosted ~ keys (params 'openai') time)
  =/  tests  tests.opened
  =/  ok  (result 200 '{"data":[{"id":"text"}]}')
  =/  success  (receive:c tests keys 'openai' id time ok)
  =/  existing  (~(put by keys) 'openai' 'existing')
  =/  status  (status:c ~zod *state:hosted tests keys 'openai' id time)
  %-  expect
  !>  ?&  =(2 (lent cards.opened))
          =('authenticating' (str:j status 'status'))
          =(~ (get:j status 'token'))
          =(~ (get:j status 'secret'))
          =(~ -.success)
          =('fixture-secret' (key:auth +.success 'openai'))
          =('device' (key:auth +.success 'openai-device'))
          =([tests keys] (receive:c tests keys 'openai' 'other' time ok))
          =([~ keys] (receive:c tests keys 'openai' id (add time ~s30) ok))
          =([~ keys] (receive:c tests keys 'openai' id time (result 401 '{"data":[]}')))
          =([~ keys] (receive:c tests keys 'openai' id time (result 200 '{"error":"invalid"}')))
          =([~ existing] (receive:c tests existing 'openai' id time ok))
          ?=(~ (mole |.((start:c *state:hosted ~ existing (params 'openai') time))))
          ?=(~ (mole |.((start:c *state:hosted ~ keys (params 'openai-device') time))))
          ?=(~ (mole |.((start:c *state:hosted ~ keys (params 'openai-refresh') time))))
      ==
++  test-connect-rejects-mixed-input-and-malformed-credentials
  =/  device  (params 'openai-device')
  =/  secret  (put:j (params 'anthropic-device') 'secret' [%s 'sk-ant-oat01-bad token'])
  =/  api  (put:j (params 'xai') 'secret' [%s 'bad key'])
  %-  expect
  !>  ?&  ?=(~ (mole |.((start:c *state:hosted ~ ~ device time))))
          ?=(~ (mole |.((start:c *state:hosted ~ ~ secret time))))
          ?=(~ (mole |.((start:c *state:hosted ~ ~ api time))))
      ==
++  test-claude-pairing-uses-a-separate-local-key
  =/  key  'tlon-local-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  =/  args  (put:j (params 'claude-code') 'secret' [%s key])
  =/  opened  (start:c *state:hosted ~ ~ args time)
  =/  sent  (snag 0 cards.opened)
  =/  other  (put:j args 'provider' [%s 'anthropic'])
  =/  oauth  (put:j (params 'anthropic') 'secret' [%s 'sk-ant-oat01-private'])
  %-  expect
  !>  ?&  ?=([%pass * %arvo %i %request [%'GET' %'http://127.0.0.1:12924/v1/models' *] [~ ~]] sent)
          ?=(~ (mole |.((start:c *state:hosted ~ ~ other time))))
          ?=(~ (mole |.((start:c *state:hosted ~ ~ oauth time))))
          ?=(~ (mole |.((start:c *state:hosted ~ ~ (params 'claude-code') time))))
          ?=(~ (mole |.((start:c *state:hosted ~ ~ (params 'anthropic-device') time))))
      ==
++  test-router-uses-key-verification-and-rejects-a-public-model-list
  =/  opened  (start:c *state:hosted ~ ~ (params 'openrouter') time)
  =/  sent  (snag 0 cards.opened)
  =/  tests  tests.opened
  =/  list  (result 200 '{"data":[]}')
  =/  key  (result 200 '{"data":{"label":"private"}}')
  %-  expect
  !>  ?&  ?=([%pass * %arvo %i %request [%'GET' %'https://openrouter.ai/api/v1/key' *] [~ ~]] sent)
          =([~ ~] (receive:c tests ~ 'openrouter' id time list))
          =('fixture-secret' (key:auth +:(receive:c tests ~ 'openrouter' id time key) 'openrouter'))
      ==
++  test-subscription-status-is-limited-to-one-provider
  =/  opened  (start:c *state:hosted ~ ~ (params 'xai-device') time)
  =/  pending  (status:c ~zod db.opened ~ ~ 'xai-device' id time)
  =/  other  (status:c ~zod db.opened ~ ~ 'openai-device' id time)
  %-  expect
  !>  ?&  =('authenticating' (str:j pending 'status'))
          =('error' (str:j other 'status'))
          =('' (str:j pending 'code'))
          =('' (str:j other 'url'))
          =(~ (get:j pending 'secret'))
      ==
--
