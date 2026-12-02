::  Public failure vocabulary. Never forward arbitrary provider bodies to a
::  hand: they may echo prompts, credentials, account IDs or private URLs.
::  Raw errors stay in the owner's event log; this projection is allowlisted.
/+  hl=harness, oversize=harness-oversize
|%
++  contains  contains:oversize
++  http-status  http-status:oversize
++  oversized  oversized:oversize
::  +texts: every public failure text, by name, with its kind
::
++  texts
  ^-  (map @tas [kind=@t message=@t])
  %-  my
  :~  :+  %left-out  'context'
      'The request was too large for the model, so this message was left out. Send a new message to continue. If short messages are left out too, a model with a larger context window may be needed.'
      :+  %loop-guard  'loop-guard'
      'I stopped before finishing this. You can ask me to try again in a new message.'
      :+  %authentication  'authentication'
      'I could not authenticate with the model provider. The owner needs to update this provider\'s API key or sign in again in Harness settings, then send a new message.'
      :+  %too-large  'context'
      'The model provider rejected the request size or context length. Try a shorter message or a model with a larger context window.'
      :+  %credits  'credits'
      'The model provider reports insufficient credits or a billing/spending limit. The owner needs to check the provider account, add credits or adjust its limit, then send a new message.'
      :+  %rate-limit  'rate-limit'
      'The model provider has reached a rate or usage limit. Wait before sending another message; if this continues, the owner should check the account\'s usage limits.'
      :+  %permission  'permission'
      'The model provider refused this request. The owner should check model access, account permissions and provider policy in Harness settings.'
      :+  %model  'model'
      'The selected model or inference endpoint was not found. The owner should check the conversation\'s provider and model in Harness settings.'
      :+  %budget  'context'
      'The conversation cannot fit safely in this model\'s context budget. Try a larger-context model or a shorter request. The source transcript was retained.'
      :+  %compaction  'compaction'
      'I could not produce a safe context checkpoint. The previous context and full transcript were retained. The owner can inspect the details; no retry was started automatically.'
      :+  %timeout  'timeout'
      'The request timed out or the connection was interrupted. Try sending another message. No retry has been started automatically.'
      :+  %unavailable  'unavailable'
      'The model provider is temporarily unavailable or overloaded. Try again later, or select another configured provider/model.'
      :+  %renewal  'unavailable'
      'OpenAI login renewal could not finish. Wait a minute and send another message. If this continues, the owner should check OpenAI settings.'
      :+  %request  'request'
      'The model provider rejected the request format or options. The owner can inspect the session details and check model compatibility.'
      :+  %response  'response'
      'The model provider returned an empty, incomplete or unreadable response. Try another message; if it repeats, the owner should check provider compatibility.'
      :+  %unknown  'unknown'
      'The Harness could not complete this request. The owner can inspect the session details for the cause.'
  ==
++  describe
  |=  raw=@t
  ^-  [kind=@t message=@t]
  =/  has  |=(part=@t (contains raw part))
  =/  status  (http-status raw)
  ::  A marked provider error still has its size wording, so this comes first.
  ?:  (overflowed:hl raw)
    (~(got by texts) %left-out)
  ?:  (guarded:hl raw)
    (~(got by texts) %loop-guard)
  ?:  ?|  =(401 status)  (has 'authentication_error')  (has 'invalid_api_key')
          %-  has
          'invalid api key'
          (has 'token expired')
      ==
    (~(got by texts) %authentication)
  ?:  (oversized raw)
    (~(got by texts) %too-large)
  ?:  ?|  =(402 status)  (has 'insufficient_quota')  (has 'insufficient credits')
          (has 'credit balance')  (has 'billing')  (has 'spend limit')
      ==
    (~(got by texts) %credits)
  ?:  |(=(429 status) (has 'rate_limit') (has 'rate limit'))
    (~(got by texts) %rate-limit)
  ?:  |(=(403 status) (has 'permission_error'))
    (~(got by texts) %permission)
  ?:  |(=(404 status) (has 'model_not_found') (has 'model not found'))
    (~(got by texts) %model)
  ?:  (has 'context budget:')
    (~(got by texts) %budget)
  ?:  (has 'compaction')
    (~(got by texts) %compaction)
  ?:  ?|  =(408 status)  =(504 status)  (has 'timed out')  (has 'timeout')
          (has 'request cancelled by runtime')
      ==
    (~(got by texts) %timeout)
  ?:  |((gte status 500) (has 'overloaded_error'))
    (~(got by texts) %unavailable)
  ?:  (has 'openai login renewal')
    (~(got by texts) %renewal)
  ?:  =(400 status)
    (~(got by texts) %request)
  ?:  |((has 'response') (has 'provider stream'))
    (~(got by texts) %response)
  (~(got by texts) %unknown)
::  +kind-of: the kind of .text, if it is one of the public texts
::
++  kind-of
  |=  text=@t
  ^-  (unit @t)
  =/  found  (skim ~(val by texts) |=([kind=@t message=@t] =(text message)))
  ?~(found ~ `kind.i.found)
::  +owner-kinds: the kinds of failure only the owner can fix
::
++  owner-kinds
  ^-  (set @t)
  (silt ~['authentication' 'credits' 'permission' 'model' 'request' 'compaction' 'unknown'])
::  +lasting-kinds: the owner kinds that last until the owner acts, so
::  every channel fails alike until then
::
++  lasting-kinds
  ^-  (set @t)
  (silt ~['authentication' 'credits' 'permission' 'model'])
::  +lasting-window: how long the owner hears of a lasting kind only once,
::  for the whole bot
::
++  lasting-window  ~h6
::  +channel-window: how long the owner hears of any other owner kind only
::  once per channel
::
++  channel-window  ~m15
++  public-message
  |=  raw=@t
  message:(describe raw)
++  json
  |=  raw=@t
  ^-  ^json
  =/  info  (describe raw)
  (pairs:enjs:format ~[['kind' %s kind.info] ['message' %s message.info]])
++  wire-error
  |=  jon=^json
  ^-  (unit @t)
  ?.  ?=(%o -.jon)  ~
  =/  error  (~(get by p.jon) 'error')
  ?:  &(?=(^ error) !=(~ u.error))
    `(cat 3 'provider error: ' (en:json:html u.error))
  =/  response  (~(get by p.jon) 'response')
  ?.  ?=([~ %o *] response)  ~
  $(jon u.response)
--
