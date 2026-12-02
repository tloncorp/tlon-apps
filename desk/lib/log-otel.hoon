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
  ?-  -.val
    %s  (frond 'stringValue' s+p.val)
    %n  (frond 'intValue' s+p.val)
    %b  (frond 'boolValue' b+p.val)
    %a  (frond 'arrayValue' a+(turn p.val json-val-to-attr))
    %o  (frond 'kvlistValue' o+(~(run by p.val) json-val-to-attr))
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
  [%s (crip ((d-co:co 0) (div (mul (sub at ~1970.1.1) 1.000.000.000) ~s1)))]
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
