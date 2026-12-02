::  Provider size refusals, recognized from the recorded error text. The
::  reducer and the failure vocabulary both read it.
|%
++  contains
  |=  [text=@t part=@t]
  ^-  ?
  =/  hay  (cass (trip (end 3^8.192 text)))
  =/  needle  (trip part)
  =/  n  (lent needle)
  |-
  ?:  =(needle (scag n hay))  &
  ?~  hay  |
  $(hay t.hay)
++  http-status
  |=  raw=@t
  ^-  @ud
  ?.  =('http error ' (end 3^11 raw))  0
  (fall (rush (cut 3 [11 3] raw) dem) 0)
::  A provider refused the request as too large for the model. Groq sends
::  its tokens-per-minute rate limit as a 413, so that wording never counts.
::
++  oversized
  |=  raw=@t
  ^-  ?
  =/  has  |=(part=@t (contains raw part))
  ?:  |((has 'tokens per minute') (has '(tpm)'))  |
  ?|  =(413 (http-status raw))
      (has 'request_too_large')
      (has 'request exceeds the maximum size')
      (has 'prompt is too long')
      (has 'exceed context limit')
      (has 'exceeds model context window')
      (has 'context_length_exceeded')
      (has 'context length exceeded')
      (has 'maximum context length')
      (has 'exceeds the context window')
      &((has 'context window') |((has 'ran out of room') (has 'ran out of space')))
      (has 'maximum prompt length')
      (has 'maximum allowed input length')
      &((has 'input token count') (has 'exceeds the maximum'))
      (has 'exceeded model token limit')
      (has 'is longer than the model\'s context length')
      (has 'context_window_exceeded')
  ==
--
