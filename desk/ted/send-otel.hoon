::  send-otel: submit an log event to open telemetry provider
::
/-  spider
/+  io=strandio, l=logs, ot=log-otel
::
=,  strand=strand:spider
^-  thread:spider
::  args
::
::  .otel: open telemetry endpoint
::  .path: origin
::  .log-item: log report
::  .log-data: log report supplement
::
|=  arg=vase
=/  m  (strand ,vase)
^-  form:m
=+  !<(arg=(unit [otel=@t =path =log-item:l =log-data:l]) arg)
?>  ?=(^ arg)
=*  otel      otel.u.arg
=*  origin    path.u.arg
=*  log-item  log-item.u.arg
=*  log-data  log-data.u.arg
::
;<  =bowl:strand  bind:m  get-bowl:io
=/  log-event-json=$>(%o json)  (log-event:enjs:l event.log-item)
::  retrieve desk hash
::
;<  hash=@uv  bind:m  (scry:io @uv %cz q.byk.bowl ~)
::
;<  is-fake=?  bind:m  (scry:io ? %j /fake)
=,  enjs:format
::
=/  ship-id  (ship-label:ot our.bowl is-fake)
=/  timestamp  (nanos:ot -.log-item)
=/  resource  (resource:ot origin ship-id)
=/  severity-number=json
  =/  =volume:l
    vol.event.log-item
  ?-  volume
    %trace  (numb 1)
    %dbug   (numb 5)
    %info   (numb 9)
    %warn   (numb 13)
    %error  (numb 17)
    %fatal  (numb 21)
  ==
=/  exception=(list json)
  ?:  ?=(%tell -.event.log-item)  ~
  =/  [message=json trace=tang]
    =*  tang  tang.event.log-item
    ?~  tang
      [s+'failed in unknown' ~['missing']]
    ?~  t.tang
      [s+'failed in unknown' tang]
    =*  head  i.tang
    ?:  ?=(@ head)
      :_  t.tang
      s+(crip "failed in {(trip head)}")
    ?:  ?=(%leaf -.head)
      :_  t.tang
      s+(crip "failed in {p.head}")
    [s+'failed in unknown' tang]
  =/  stacktrace=@t
    =/  lines=(list ^tape)
      %-  zing
      (turn trace (cury wash [0 80]))
    (crip (zing (join "\0a" lines)))
  :~  %-  pairs
      :~  'key'^s+'exception.message'
          'value'^(frond 'stringValue' message)
      ==
    ::
      %-  pairs
      :~  'key'^s+'exception.stacktrace'
          'value'^(frond 'stringValue' s+stacktrace)
      ==
  ==
=/  scope=json  o+~
=/  log-attributes=json
  :-  %a
  ;:  weld
    :~  %-  pairs
        :~  'key'^s+'ship'
            'value'^(frond 'stringValue' ship-id)
        ==
    ==
    exception
    (json-obj-to-attrs:ot log-data)
  ==
=/  body=json
  ?:  ?=(%fail -.event.log-item)
    =/  lines=(list ^tape)
    ::
      %-  zing
      (turn echo.event.log-item (cury wash [0 80]))
    :-  %s
    (crip (zing (join "\0a" lines)))
  =/  lines=(list ^tape)
    %-  zing
    (turn echo.event.log-item (cury wash [0 80]))
  :-  %s
  (crip (zing (join "\0a" lines)))
=/  log-record=json
  %-  pairs
  :~  'timeUnixNano'^timestamp
      'severityNumber'^severity-number
      'body'^(frond 'stringValue' body)
      'attributes'^log-attributes
  ==
=/  logs=json
  %+  frond  'resourceLogs'
  :-  %a
  :_  ~
  %-  pairs
  :~  'resource'^resource
      :-  'scopeLogs'
      :-  %a
      :~  %-  pairs
          :~  'scope'^scope
              'logRecords'^a+~[log-record]
          ==
      ==
  ==
=/  request-url=@t
  =/  parsed  (de-purl:html otel)
  ?.  ?=(^ parsed)
    otel
  =/  purl  u.parsed
  ::  preserve endpoints whose path list starts with a non-empty segment
  ?:  ?&  ?=(^ q.q.purl)
          !=('' i.q.q.purl)
      ==
    otel
  =.  q.purl  (rash '/v1/logs' apat:de-purl:html)
  (crip (en-purl:html purl))
(post:ot request-url logs)
