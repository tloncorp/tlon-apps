::  OpenRouter's decisions endpoint: a small model answers named questions
::  about a state text, each with a typed answer. Every request asks for
::  zero-data-retention routing, whatever the conversation's own setting.
::
/+  w=harness-provider-wire
|%
++  url  'https://openrouter.ai/api/alpha/decisions'
::  $usage: an answer's token counts, and its cost as the endpoint wrote it
::
+$  usage  [input=@ud output=@ud cost=(unit @ta)]
::  $answer: the answer to one choice question, or why there is none
::
::  the chosen name and the probability of each name the answer gave one
::  for.
::
+$  answer
  $:  result=(each [choice=@t odds=(map @t @rd)] @t)
      =usage
  ==
::  +choice: a question answered by one of .criteria's names
::
++  choice
  |=  [instructions=@t criteria=(list [name=@t meaning=@t])]
  ^-  json
  %-  pairs:enjs:format
  :~  ['type' %s 'choice']
      ['instructions' %s instructions]
      :-  'criteria'
      (pairs:enjs:format (turn criteria |=([name=@t meaning=@t] [name %s meaning])))
  ==
::  +body: ask .model the named .questions about .state
::
++  body
  |=  [model=@t state=@t questions=(list [name=@t question=json])]
  ^-  json
  %-  pairs:enjs:format
  :~  ['model' %s model]
      ['state' %s state]
      ['questions' (pairs:enjs:format questions)]
      ['provider' (pairs:enjs:format ~[['zdr' %b &]])]
  ==
::  +request: +body as an HTTP request authorized by .key
::
++  request
  |=  [key=@t model=@t state=@t questions=(list [name=@t question=json])]
  ^-  request:http
  :*  %'POST'
      url
      :~  ['authorization' (cat 3 'Bearer ' key)]
          ['content-type' 'application/json']
      ==
      `(as-octs:mimes:html (en:json:html (body model state questions)))
  ==
::  +parse: the answer to the choice question .name in .response
::
::    The response comes from outside the ship, so a missing or mistyped
::    field is a reason, never a crash. A probability that is not a number
::    is left out.
::
++  parse
  |=  [name=@t response=client-response:iris]
  ^-  answer
  ?.  ?=(%finished -.response)  [[%| 'incomplete'] *usage]
  =/  body=(unit json)
    ?~  full-file.response  ~
    (de:json:html q.data.u.full-file.response)
  =/  =usage  ?~(body *usage (usage-of u.body))
  =/  status  status-code.response-header.response
  ?.  =(200 status)  [[%| (cat 3 'http-' (scot %ud status))] usage]
  ?~  body  [[%| 'malformed'] usage]
  =/  found  (biff (get:w u.body 'answers') |=(answers=json (get:w answers name)))
  ?~  found  [[%| 'malformed'] usage]
  =/  kind  (str:w u.found 'type')
  ?:  =('refusal' kind)  [[%| 'refusal'] usage]
  =/  picked  (get:w u.found 'choice')
  ?.  &(=('choice' kind) ?=([~ %s *] picked))  [[%| 'malformed'] usage]
  [[%& p.u.picked (odds (get:w u.found 'probabilities'))] usage]
++  usage-of
  |=  body=json
  ^-  usage
  =/  counts  (get:w body 'usage')
  ?~  counts  *usage
  =/  cost  (get:w u.counts 'cost')
  :+  (num:w u.counts 'input_tokens')
    (num:w u.counts 'output_tokens')
  ?.(?=([~ %n *] cost) ~ `p.u.cost)
++  odds
  |=  probabilities=(unit json)
  ^-  (map @t @rd)
  ?.  ?=([~ %o *] probabilities)  ~
  %-  ~(gas by *(map @t @rd))
  %+  murn  ~(tap by p.u.probabilities)
  |=  [name=@t value=json]
  ^-  (unit [@t @rd])
  ?.  ?=(%n -.value)  ~
  =/  number  (mole |.((ne:dejs:format value)))
  ?~(number ~ `[name u.number])
--
