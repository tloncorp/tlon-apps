/-  spider
/+  hosted=harness-hosted-thread, j=harness-workspace-json
=,  strand=strand:spider
^-  thread:spider
|=  arg=vase
=/  m  (strand ,vase)
^-  form:m
;<  res=vase  bind:m  (call:hosted 'provision' arg)
=/  body=json  !<(json res)
?.  =(200 (number:j body 'status' 0))
  (pure:m res)
;<  tlon=vase  bind:m  (call-to:hosted %harness-tlon 'provision' !>(`(unit json)`[~ [%o ~]]))
=/  tlon-body=json  !<(json tlon)
?.  =(200 (number:j tlon-body 'status' 0))
  (pure:m tlon)
(pure:m res)
