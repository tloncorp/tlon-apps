::  The bot's slash commands as %steward mirrors them to the owner's
::  clients: the runtime's, then the owner's approval commands. Both come
::  from the tables the bot answers from, so the list cannot drift from them.
/-  sc=steward-commands
/+  command=harness-command, ask=harness-tlon-approval
|%
++  published
  ^-  commands:v1:sc
  %+  weld
    %+  turn  listed:command
    |=  [name=@t description=@t hint=@t]
    [name description hint (owner-only:command name)]
  %+  turn  orders:ask
  |=  [name=@tas args=@t does=@t]
  [name (capital does) args &]
::  +orders describes each command as the clause after its name in
::  +bot-commands; a list shows it as a sentence.
++  capital
  |=  text=@t
  ^-  @t
  =/  first  (end 3 text)
  ?.  &((gte first 'a') (lte first 'z'))  text
  (cat 3 (sub first 32) (rsh 3 text))
--
