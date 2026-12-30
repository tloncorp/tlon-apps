::  The declared command a message is, with its arguments, or where it
::  stopped reading as one:
::  +harness!harness-command-parse '/model default all'
/-  c=harness-command
/+  parser=harness-command-parser
:-  %say
|=  [* [text=@t ~] ~]
:-  %noun
(read:parser commands:c text)
