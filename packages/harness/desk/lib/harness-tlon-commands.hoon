::  The bot's slash commands as %steward mirrors them to the owner's
::  clients: every declared command, the runtime's and then the Tlon
::  hand's, with its arguments and a hint made from them. They come from
::  the declarations the bot reads commands with, so the list cannot drift
::  from them.
/-  sc=steward-commands, hc=harness-command
/+  command=harness-command, cj=harness-command-json
|%
++  published
  ^-  commands:v1:sc
  %+  turn  commands:hc
  |=  entry=command-entry:hc
  :*  name.entry
      help.entry
      (hint:cj args.entry)
      (owner-only name.entry)
      (args:cj args.entry)
      weight.entry
  ==
::  The Tlon hand's commands are all the owner's. A runtime command is the
::  owner's when every form of it is, as +owner-only in harness-command says.
++  owner-only
  |=  name=@tas
  ^-  ?
  ?|  (lien hand-commands:hc |=(=command-entry:hc =(name name.command-entry)))
      (owner-only:command name)
  ==
--
