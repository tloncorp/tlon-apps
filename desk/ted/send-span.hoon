/-  spider
/+  io=strandio, l=logs, ot=log-otel
=,  strand=strand:spider
^-  thread:spider
|=  arg=vase
=/  m  (strand ,vase)
^-  form:m
=+  !<(args=(unit [otel=@t origin=path report=span:v1:l]) arg)
?>  ?=(^ args)
=*  s  report.u.args
;<  =bowl:strand  bind:m  get-bowl:io
;<  fake=?  bind:m  (scry:io ? %j /fake)
=,  enjs:format
=/  fields=(list (pair @t json))
  :~  'traceId'^s+(crip ((x-co:co 32) trace-id.s))
      'spanId'^s+(crip ((x-co:co 16) span-id.s))
      'name'^s+name.s
      'kind'^(numb 1)
      'startTimeUnixNano'^(nanos:ot start.s)
      'endTimeUnixNano'^(nanos:ot finish.s)
      'attributes'^a+(json-obj-to-attrs:ot data.s)
  ==
=?  fields  ?=(^ parent.s)
  ['parentSpanId'^s+(crip ((x-co:co 16) u.parent.s)) fields]
=/  scope  (frond 'spans' a+~[(pairs fields)])
=/  resource  (resource:ot origin.u.args (ship-label:ot our.bowl fake))
=/  batch  (pairs ~[['resource' resource] ['scopeSpans' a+~[scope]]])
=/  url  (need (de-purl:html otel.u.args))
::  Hosted collectors can have a proxy prefix before /v1/logs.
=/  path  (flop q.q.url)
=.  q.url
  :-  ~
  ?:  ?=([%logs %v1 *] path)  (flop `(list @t)`[%traces %v1 t.t.path])
  ~['v1' 'traces']
(post:ot (crip (en-purl:html url)) (frond 'resourceSpans' a+~[batch]))
