/+  default-agent
^-  agent:gall
|_  =bowl:gall
+*  this  .
    def   ~(. (default-agent this %|) bowl)
++  on-init  on-init:def
++  on-save  on-save:def
++  on-load  on-load:def
++  on-poke
  |=  [=mark =vase]
  ^-  (quip card:agent:gall _this)
  ?>  =(src.bowl our.bowl)
  ?.  =(%json mark)  (on-poke:def mark vase)
  :_  this
  ~[[%give %fact ~[/events] %json vase]]
++  on-watch
  |=  =path
  ^-  (quip card:agent:gall _this)
  ?>  =(src.bowl our.bowl)
  ?.  =(/events path)  (on-watch:def path)
  :_  this
  ~[[%give %fact ~ %json !>(s+'ready')]]
++  on-leave  on-leave:def
++  on-peek  on-peek:def
++  on-agent  on-agent:def
++  on-arvo  on-arvo:def
++  on-fail  on-fail:def
--
