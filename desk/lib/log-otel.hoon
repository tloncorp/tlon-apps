/-  spider
/+  io=strandio, l=logs
=,  strand=strand:spider
|%
::  +json-val-to-attr: convert json value to otel attribute
::
++  json-val-to-attr
  |=  val=json
  ^-  json
  =,  enjs:format
  ?~  val  o+~
  ?-  -.val
    %s  (frond 'stringValue' s+p.val)
    %n
      =/  neg  =('-' (end [3 1] p.val))
      =/  mag  (rush ?:(neg (rsh [3 1] p.val) p.val) dem)
      ?~  mag  (frond 'doubleValue' val)
      ::  OTLP integers are signed 64-bit. Keep larger integers lossless.
      ?:  (gth u.mag ?:(neg (bex 63) (dec (bex 63))))
        (frond 'stringValue' s+p.val)
      (frond 'intValue' s+p.val)
    %b  (frond 'boolValue' b+p.val)
    %a  (frond 'arrayValue' (frond 'values' a+(turn p.val json-val-to-attr)))
    %o  (frond 'kvlistValue' (frond 'values' a+(json-obj-to-attrs ~(tap by p.val))))
  ==
::  +json-obj-to-attrs: convert flattened json object to otel attributes list
::
++  json-obj-to-attrs
  |=  obf=(list (pair @t json))
  ^-  (list json)
  %+  turn  obf
  |=  [key=@t val=json]
  %-  pairs:enjs:format
  :~  'key'^s+key
      'value'^(json-val-to-attr val)
  ==
++  ship-label
  |=  [our=@p fake=?]
  ^-  json
  :-  %s
  ?:  fake  (cat 3 'fake' (scot %p our))
  (rsh [3 1] (scot %p our))
++  resource
  |=  [origin=path ship-id=json]
  ^-  json
  %+  frond:enjs:format  'attributes'
  :-  %a
  %-  json-obj-to-attrs
  :~  ['service.name' %s (spat origin)]
      ['service.namespace' %s 'urbit']
      ['ship' ship-id]
  ==
++  nanos
  |=  at=@da
  ^-  json
  [%s (crip (a-co:co (div (mul (sub at ~1970.1.1) 1.000.000.000) ~s1)))]
++  span-export
  |=  [otel=@t origin=path ship-id=json s=span:v1:l]
  ^-  [url=@t payload=json]
  =,  enjs:format
  =/  fields=(list (pair @t json))
    :~  'traceId'^s+(crip ((x-co:co 32) trace-id.s))
        'spanId'^s+(crip ((x-co:co 16) span-id.s))
        'name'^s+name.s
        'kind'^(numb 1)
        'startTimeUnixNano'^(nanos start.s)
        'endTimeUnixNano'^(nanos finish.s)
        'attributes'^a+(json-obj-to-attrs data.s)
    ==
  =?  fields  ?=(^ parent.s)
    ['parentSpanId'^s+(crip ((x-co:co 16) u.parent.s)) fields]
  =/  scope  (frond 'spans' a+~[(pairs fields)])
  =/  res  (resource origin ship-id)
  =/  batch  (pairs ~[['resource' res] ['scopeSpans' a+~[scope]]])
  =/  url  (need (de-purl:html otel))
  ::  Hosted collectors can have a proxy prefix before /v1/logs.
  =/  path  (flop q.q.url)
  =.  q.url
    :-  ~
    ?:  ?=([%logs %v1 *] path)  (flop `(list @t)`[%traces %v1 t.t.path])
    ~['v1' 'traces']
  [(crip (en-purl:html url)) (frond 'resourceSpans' a+~[batch])]
++  post
  |=  [url=@t payload=json]
  =/  m  (strand ,vase)
  ^-  form:m
  =/  =request:http
    :*  %'POST'
        url
        ~['content-type'^'application/json']
        `(as-octs:mimes:html (en:json:html payload))
    ==
  =/  retry  3
  |-
  ?:  =(0 retry)
    (pure:m !>(~))
  ;<  ~  bind:m  (send-request:io request)
  ;<  =client-response:iris  bind:m  take-client-response:io
  ::NOTE  this logic must be adjusted when %iris supports
  ::      partial responses
  ?>  ?=(%finished -.client-response)
  ?:  =(200 status-code.response-header.client-response)
    (pure:m !>(`client-response))
  =*  status-code  status-code.response-header.client-response
  %-  %-  slog
      :-  leaf+"otel request failed: status {<status-code>}"
      =*  full-file  full-file.client-response
      ?~  full-file  ~
      ~[leaf+"otel-response:" `@t`q.data.u.full-file]
  ;<  ~  bind:m  (sleep:io ~s5)
  $(retry (dec retry))
--
