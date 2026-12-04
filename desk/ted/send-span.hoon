/-  spider
/+  io=strandio, l=logs, ot=log-otel
=,  strand=strand:spider
^-  thread:spider
|=  arg=vase
=/  m  (strand ,vase)
^-  form:m
=+  !<(args=(unit [otel=@t origin=path report=span:v1:l]) arg)
?>  ?=(^ args)
;<  =bowl:strand  bind:m  get-bowl:io
;<  fake=?  bind:m  (scry:io ? %j /fake)
%-  post:ot
(span-export:ot otel.u.args origin.u.args (ship-label:ot our.bowl fake) report.u.args)
