/-  c=harness-command
/+  *test, parser=harness-command-parser
|%
+$  result  (each command:c command-failure:c)
::  +reads: .text reads as .want
::
::    The text is compared too, so a failure names the case.
::
++  reads
  |=  [text=@t want=command:c]
  ^-  tang
  %+  expect-eq
    !>(`[@t result]`[text %& want])
  !>(`[@t result]`[text (read:parser commands:c text)])
::  +fails: .text is no command
::
++  fails
  |=  text=@t
  ^-  tang
  %+  expect-eq
    !>(`[@t ?]`[text |])
  !>(`[@t ?]`[text -:(read:parser commands:c text)])
::  +blames: .text is no command, and names .want as the one it meant
::
++  blames
  |=  [text=@t want=(unit @tas)]
  ^-  tang
  =/  got  (read:parser commands:c text)
  %+  expect-eq
    !>(`[@t (unit @tas)]`[text want])
  !>(`[@t (unit @tas)]`[text ?:(?=(%| -.got) name.p.got ~)])
::  a failure names the declared command the text starts with, if any
::
++  test-failure
  ;:  weld
    (blames '/help me' `%help)
    (blames '/zdr maybe' `%zdr)
    (blames '/models openai 2x' `%models)
    (blames '/model default confirm' `%model)
    (blames '  /unban' `%unban)
    (blames '/owner-listen ALL' `%owner-listen)
    ::  no declared name: an unknown one, a longer one, another case, or no
    ::  command at all
    (blames '/foo' ~)
    (blames '/modelx' ~)
    (blames '/Help me' ~)
    (blames '/usr/bin' ~)
    (blames 'hello' ~)
    (blames '' ~)
  ==
::  /model: show, list, default, reset (a preview unless confirm), or pick
::  any other word as a model id
::
++  test-model
  ;:  weld
    (reads '/model' [%model %show])
    (reads '/model list' [%model %list])
    (reads '/model default' [%model %default])
    (reads '/model default all' [%model %reset |])
    (reads '/model default all confirm' [%model %reset &])
    (reads '/model openai/gpt-5' [%model %pick 'openai/gpt-5'])
    ::  a word that is nearly a keyword, or a keyword in another case, is a
    ::  model id
    (reads '/model defaults' [%model %pick 'defaults'])
    (reads '/model Default' [%model %pick 'Default'])
    ::  all and confirm alone are model ids too
    (reads '/model all' [%model %pick 'all'])
    (reads '/model confirm' [%model %pick 'confirm'])
    (fails '/model all confirm')
    (fails '/model default confirm')
    (fails '/model list all')
    (fails '/model default all confirm extra')
    (fails '/model x y')
    (reads '/model default\09all' [%model %reset |])
    (reads '/model openrouter/vendor/id' [%model %pick 'openrouter/vendor/id'])
    (reads '/model LIST' [%model %pick 'LIST'])
    (fails '/model default x')
    (fails '/model default all Confirm')
    (fails '/model list x')
  ==
::  /models: the providers, or one provider's page, first page by default,
::  or all of them; a page is 1 to 1.000.000
::
++  test-models
  ;:  weld
    (reads '/models' [%models ~])
    (reads '/models anthropic' [%models ~ 'anthropic' `1])
    (reads '/models openai all' [%models ~ 'openai' ~])
    (reads '/models openrouter 1' [%models ~ 'openrouter' `1])
    (reads '/models xai 1000000' [%models ~ 'xai' `1.000.000])
    (reads '/models anthropic 007' [%models ~ 'anthropic' `7])
    (fails '/models anthropic 0')
    (fails '/models anthropic 1000001')
    (fails '/models anthropic 2x')
    ::  a page is digits only, with no continuation across a \/
    (fails '/models anthropic 1\\/2')
    (fails '/models anthropic all 2')
    ::  the provider is any word: whether the bot has it is not for the
    ::  parser to say
    (reads '/models Anthropic' [%models ~ 'Anthropic' `1])
    (reads '/models foo' [%models ~ 'foo' `1])
    (reads '/models 3' [%models ~ '3' `1])
    (reads '/models all' [%models ~ 'all' `1])
    (reads '/models all 2' [%models ~ 'all' `2])
    (reads '/models all all' [%models ~ 'all' ~])
    (fails '/models openai ALL')
    (fails '/models openai all extra')
  ==
::  commands that take no argument refuse one
::
++  test-bare
  ;:  weld
    (reads '/help' [%help ~])
    (reads '/status' [%status ~])
    (reads '/compact' [%compact ~])
    (reads '/new' [%new ~])
    (reads '/stop' [%stop ~])
    (reads '/pending' [%pending ~])
    (reads '/banned' [%banned ~])
    (fails '/help me')
    (fails '/status x')
    (fails '/compact x')
    (fails '/new x')
    (fails '/stop now')
    (fails '/pending x')
    (fails '/banned x')
    (fails '/stopping')
    (fails '/news')
  ==
::  /zdr: show, on or off
::
++  test-zdr
  ;:  weld
    ::  a byte that is not whitespace, here a no-break space, is part of the
    ::  word
    (fails '/zdr on\c2\a0')
    (reads '/zdr' [%zdr ~])
    (reads '/zdr on' [%zdr `&])
    (reads '/zdr off' [%zdr `|])
    (fails '/zdr onn')
    (fails '/zdr ON')
    (fails '/zdr on off')
    (fails '/zdr maybe')
  ==
::  /context: show, long or default
::
++  test-context
  ;:  weld
    (reads '/context' [%context ~])
    (reads '/context long' [%context `%long])
    (reads '/context default' [%context `%default])
    (fails '/context defaults')
    (fails '/context Long')
    (fails '/context long default')
    (fails '/context x')
  ==
::  /memory: on, off, or the rest of the line as a search; nothing samples
::
++  test-memory
  ;:  weld
    (reads '/memory' [%memory %find ''])
    (reads '/memory on' [%memory %turn &])
    (reads '/memory off' [%memory %turn |])
    (reads '/memory on\0a' [%memory %turn &])
    (reads '/memory onn' [%memory %find 'onn'])
    (reads '/memory onward' [%memory %find 'onward'])
    (reads '/memory On' [%memory %find 'On'])
    (reads '/memory  cats   and  dogs  ' [%memory %find 'cats   and  dogs'])
    (reads '/memory cats\0adogs\09' [%memory %find 'cats\0adogs'])
    ::  on or off is the switch only when nothing follows it
    (reads '/memory on now' [%memory %find 'on now'])
    (reads '/memory off topic' [%memory %find 'off topic'])
  ==
::  /remember: a name word, then the rest of the line as its text
::
++  test-remember
  ;:  weld
    (reads '/remember name text' [%remember 'name' 'text'])
    (reads '/remember name  some   text ' [%remember 'name' 'some   text'])
    (reads '/remember Name text' [%remember 'Name' 'text'])
    (reads '/remember on off' [%remember 'on' 'off'])
    (reads '/remember a\0ab c' [%remember 'a' 'b c'])
    (fails '/remember')
    (fails '/remember name')
    (fails '/remember name   ')
  ==
::  a line argument starts at its first non-whitespace character, keeps runs
::  of spaces and newlines inside it as typed, and drops the whitespace that
::  ends the message
::
++  test-line
  ;:  weld
    %+  reads  '/remember n \0a a    b\0a\0a  c \09\0a  '
    [%remember 'n' 'a    b\0a\0a  c']
    %+  reads  '/memory   x \0a\0d\0a  y\0d\0a\09 '
    [%memory %find 'x \0a\0d\0a  y']
    (reads '/work task-new  t   \0a u  \0a' [%work %task-new 't   \0a u'])
  ==
::  /forget: one name word
::
++  test-forget
  ;:  weld
    (reads '/forget x' [%forget 'x'])
    (reads '/forget X' [%forget 'X'])
    (reads '/forget x\0a' [%forget 'x'])
    (fails '/forget')
    (fails '/forget x y')
  ==
::  /proactive: show, on or off
::
++  test-proactive
  ;:  weld
    (reads '/proactive' [%proactive ~])
    (reads '/proactive on' [%proactive `&])
    (reads '/proactive off' [%proactive `|])
    (fails '/proactive maybe')
    (fails '/proactive Off')
    (fails '/proactive on on')
  ==
::  /allow, /reject and /ban, as .name: no id, an id, or an id and the
::  card's @uv token; anything else fails
::
++  answers
  |=  name=@t
  ^-  tang
  =/  cmd  |=(rest=@t (cat 3 name rest))
  ;:  weld
    (fails (cmd ' abc def'))
    (fails (cmd ' abc 0v1abc x'))
    (fails (cmd ' abc 0v1ABC'))
    (fails (cmd ' abc ~zod'))
    (fails (cat 3 name 's'))
  ==
::
++  test-allow
  ;:  weld
    (reads '/allow' [%allow ~ ~])
    (reads '/allow abc' [%allow `'abc' ~])
    (reads '/allow abc 0v1abc' [%allow `'abc' `0v1abc])
    (reads '/allow 0v1abc' [%allow `'0v1abc' ~])
    (reads '/allow  abc\0a0v1abc ' [%allow `'abc' `0v1abc])
    (answers '/allow')
  ==
::
++  test-reject
  ;:  weld
    (reads '/reject' [%reject ~ ~])
    (reads '/reject abc' [%reject `'abc' ~])
    (reads '/reject abc 0v1abc' [%reject `'abc' `0v1abc])
    (answers '/reject')
  ==
::
++  test-ban
  ;:  weld
    (reads '/ban' [%ban ~ ~])
    (reads '/ban abc' [%ban `'abc' ~])
    (reads '/ban abc 0v1abc' [%ban `'abc' `0v1abc])
    (answers '/ban')
  ==
::  /unban: one ship, with or without its sig and in any case
::
++  test-unban
  ;:  weld
    (reads '/unban ~zod' [%unban ~zod])
    (reads '/unban zod' [%unban ~zod])
    (reads '/unban ~ZOD' [%unban ~zod])
    (reads '/unban ZOD' [%unban ~zod])
    (reads '/unban ~sampel-palnet' [%unban ~sampel-palnet])
    (reads '/unban Sampel-Palnet' [%unban ~sampel-palnet])
    %+  reads  '/unban ~ridlur-figbud-sampel-palnet'
    [%unban ~ridlur-figbud-sampel-palnet]
    %+  reads
      '/unban ~dasres-ragnep-lislyt-ribpyl--mosnyx-bisdem-nidful-marzod'
    [%unban ~dasres-ragnep-lislyt-ribpyl--mosnyx-bisdem-nidful-marzod]
    (fails '/unban')
    (fails '/unban ~foo')
    (fails '/unban 123')
    (fails '/unban ~~zod')
    (fails '/unban ~zod ~nec')
  ==
::  /revoke: a ship, then optionally dm or a chat, diary or heap nest whose
::  host has its sig
::
++  test-revoke
  ;:  weld
    (reads '/revoke ~nec' [%revoke ~nec ~])
    (reads '/revoke nec' [%revoke ~nec ~])
    (reads '/revoke ~NEC dm' [%revoke ~nec `%dm])
    (reads '/revoke ~nec chat/~zod/x' [%revoke ~nec `[%chat ~zod %x]])
    (reads '/revoke nec chat/~zod/x' [%revoke ~nec `[%chat ~zod %x]])
    (reads '/revoke ~nec diary/~zod/x' [%revoke ~nec `[%diary ~zod %x]])
    %+  reads  '/revoke ~nec heap/~sampel-palnet/my-chan'
    [%revoke ~nec `[%heap ~sampel-palnet %my-chan]]
    (reads '/revoke ~nec   dm  ' [%revoke ~nec `%dm])
    (fails '/revoke')
    (fails '/revoke dm')
    (fails '/revoke ~foo dm')
    (fails '/revoke ~nec DM')
    (fails '/revoke ~nec dms')
    (fails '/revoke ~nec dm x')
    (fails '/revoke ~nec book/~zod/x')
    (fails '/revoke ~nec chat/~zod')
    (fails '/revoke ~nec chat/~zod/')
    (fails '/revoke ~nec chat/zod/x')
    (fails '/revoke ~nec chat/~ZOD/x')
    (fails '/revoke ~nec chat/~zod/X')
    (fails '/revoke ~nec chat/~zod/x dm')
  ==
::  /owner-listen: all or a channel nest, then optionally on or off
::
++  test-owner-listen
  ;:  weld
    (reads '/owner-listen all' [%owner-listen %all ~])
    (reads '/owner-listen all on' [%owner-listen %all `&])
    (reads '/owner-listen all off' [%owner-listen %all `|])
    (reads '/owner-listen chat/~zod/x' [%owner-listen [%chat ~zod %x] ~])
    %+  reads  '/owner-listen diary/~zod/x on'
    [%owner-listen [%diary ~zod %x] `&]
    %+  reads  '/owner-listen heap/~zod/x off'
    [%owner-listen [%heap ~zod %x] `|]
    (fails '/owner-listen')
    (fails '/owner-listen on')
    (fails '/owner-listen dm')
    (fails '/owner-listen allx')
    (fails '/owner-listen ALL')
    (fails '/owner-listen all ON')
    (fails '/owner-listen all on off')
    (fails '/owner-listen book/~zod/x')
    (fails '/owner-listen chat/~zod')
    (fails '/owner-listen chat/zod/x on')
    (fails '/owner-listen on chat/~zod/x')
  ==
::  /work: the overview, one of the 19 named actions with the rest of the
::  line as its text, or any other word as a Workspace action with the rest
::  of the line as its JSON
::
++  test-work
  ;:  weld
    (reads '/work' [%work ~])
    (reads '/work help' [%work %help ''])
    (reads '/work help tasks' [%work %help 'tasks'])
    (reads '/work projects' [%work %projects ''])
    (reads '/work projects all' [%work %projects 'all'])
    (reads '/work project' [%work %project ''])
    (reads '/work project p1' [%work %project 'p1'])
    (reads '/work tasks' [%work %tasks ''])
    (reads '/work tasks all' [%work %tasks 'all'])
    (reads '/work task' [%work %task ''])
    (reads '/work task t1' [%work %task 't1'])
    (reads '/work proposals' [%work %proposals ''])
    (reads '/work proposals {}' [%work %proposals '{}'])
    (reads '/work proposal' [%work %proposal ''])
    (reads '/work proposal d1' [%work %proposal 'd1'])
    (reads '/work artifact' [%work %artifact ''])
    (reads '/work artifact a1' [%work %artifact 'a1'])
    (reads '/work project-new' [%work %project-new ''])
    %+  reads  '/work project-new Weekend plans'
    [%work %project-new 'Weekend plans']
    (reads '/work task-new' [%work %task-new ''])
    (reads '/work task-new Pack a bag' [%work %task-new 'Pack a bag'])
    (reads '/work task-send' [%work %task-send ''])
    (reads '/work task-send t1' [%work %task-send 't1'])
    (reads '/work finish' [%work %finish ''])
    (reads '/work finish t1' [%work %finish 't1'])
    (reads '/work more' [%work %more ''])
    (reads '/work more t1' [%work %more 't1'])
    (reads '/work accept' [%work %accept ''])
    (reads '/work accept d1' [%work %accept 'd1'])
    (reads '/work decline' [%work %decline ''])
    (reads '/work decline d1' [%work %decline 'd1'])
    (reads '/work result' [%work %result ''])
    (reads '/work result 0v1' [%work %result '0v1'])
    (reads '/work confirm' [%work %confirm ''])
    (reads '/work confirm 0v1' [%work %confirm '0v1'])
    (reads '/work reject' [%work %reject ''])
    (reads '/work reject 0v1' [%work %reject '0v1'])
    (reads '/work details' [%work %details ''])
    (reads '/work details 0v1' [%work %details '0v1'])
    ::  the text keeps its inner spacing and loses the whitespace around it
    (reads '/work tasks  a   b  ' [%work %tasks 'a   b'])
    (reads '/work task-new\09Pack\0aa bag\0a' [%work %task-new 'Pack\0aa bag'])
    %+  reads  '/work tasks {"limit": 4, "project": "a b"}'
    [%work %tasks '{"limit": 4, "project": "a b"}']
    ::  any other term is a Workspace action, its JSON the rest of the line
    (reads '/work task-create' [%work %act 'task-create' ''])
    %+  reads  '/work task-create {"title": "x y"}'
    [%work %act 'task-create' '{"title": "x y"}']
    (reads '/work foo bar baz' [%work %act 'foo' 'bar baz'])
    (reads '/work foo   ' [%work %act 'foo' ''])
    ::  so is a term that runs past a named action
    (reads '/work tasks-all' [%work %act 'tasks-all' ''])
    (reads '/work task-newx y' [%work %act 'task-newx' 'y'])
    (reads '/work task2' [%work %act 'task2' ''])
    ::  a word that is no term is no action: another case, an underscore, a
    ::  number, JSON with no action before it
    (fails '/work Tasks')
    (fails '/work TASKS x')
    (fails '/work task_update')
    (fails '/work 123')
    (fails '/work {"x":1}')
    (fails '/works')
    (fails '/Work tasks')
  ==
::  space, tab, newline and carriage return may surround a command and
::  separate its words, in any number
::
++  test-whitespace
  ;:  weld
    (reads '  /help  ' [%help ~])
    (reads '\0a\09/status\0d\0a' [%status ~])
    (reads '/zdr\09on' [%zdr `&])
    (reads '/model   default \09 all\0aconfirm ' [%model %reset &])
    (reads '/models\0aopenai\092' [%models ~ 'openai' `2])
    (reads '/remember\09a\09b' [%remember 'a' 'b'])
    (reads '/allow\0aabc\0d0v1abc' [%allow `'abc' `0v1abc])
    (reads '/revoke\09~nec\0adm' [%revoke ~nec `%dm])
    (reads '/owner-listen  all   on  ' [%owner-listen %all `&])
    (reads '/work\0atasks\09all' [%work %tasks 'all'])
    (fails '/ help')
    (fails '/zdron')
  ==
::  a command or subcommand reads whole, never as one whose name is its
::  prefix
::
++  test-prefix
  ;:  weld
    (reads '/model' [%model %show])
    (reads '/models' [%models ~])
    (reads '/ban' [%ban ~ ~])
    (reads '/banned' [%banned ~])
    (reads '/ban ned' [%ban `'ned' ~])
    (reads '/work task x' [%work %task 'x'])
    (reads '/work tasks x' [%work %tasks 'x'])
    (reads '/work task-new x' [%work %task-new 'x'])
    (reads '/work task-send x' [%work %task-send 'x'])
    (reads '/work project x' [%work %project 'x'])
    (reads '/work projects x' [%work %projects 'x'])
    (reads '/work project-new x' [%work %project-new 'x'])
    (fails '/bann')
    (fails '/modelss')
  ==
::  text that is no command: no slash, two, a path, an unknown or
::  upper-case name, or nothing
::
++  test-not-command
  ;:  weld
    (fails 'help')
    (fails 'hello /help')
    (fails '//help')
    (fails '/usr/bin')
    (fails '/help/me')
    (fails '/foo')
    (fails '/foo bar')
    (fails '')
    (fails '   ')
    (fails '/')
    (fails '/ ')
    (fails '/Help')
    (fails '/HELP')
    (fails '/Model list')
  ==
::  the slash word of any text shaped as a command, declared or not, and of
::  nothing else
::
++  test-slashed
  =/  word  |=(text=@t `[@t (unit @tas)]`[text (slashed:parser text)])
  ;:  weld
    (expect-eq !>(['/help' `%help]) !>((word '/help')))
    (expect-eq !>([' \09/owner-listen ALL' `%owner-listen]) !>((word ' \09/owner-listen ALL')))
    (expect-eq !>(['/foo bar' `%foo]) !>((word '/foo bar')))
    (expect-eq !>(['/a-b\0ac' `%a-b]) !>((word '/a-b\0ac')))
    (expect-eq !>(['/x-' `%x-]) !>((word '/x-')))
    (expect-eq !>(['/Help' ~]) !>((word '/Help')))
    (expect-eq !>(['/-x' ~]) !>((word '/-x')))
    (expect-eq !>(['/a1' ~]) !>((word '/a1')))
    (expect-eq !>(['/usr/bin' ~]) !>((word '/usr/bin')))
    (expect-eq !>(['//help' ~]) !>((word '//help')))
    (expect-eq !>(['/' ~]) !>((word '/')))
    (expect-eq !>(['hello /help' ~]) !>((word 'hello /help')))
    (expect-eq !>(['' ~]) !>((word '')))
  ==
::  +parses: the arguments .decl declares read .text, all of it, as .want
::
++  parses
  |=  $:  decl=(list command-arg-entry:c)
          text=tape
          want=(unit (list command-arg:c))
      ==
  ^-  tang
  %+  expect-eq
    !>(`[tape (unit (list command-arg:c))]`[text want])
  !>(`[tape (unit (list command-arg:c))]`[text (rust text (args:parser decl))])
::  an optional argument that does not read is left out, and the arguments
::  after it are still read
::
++  test-optional
  =/  numb-word=(list command-arg-entry:c)
    ~[[%numb 'n' & |] [%word 'w' | |]]
  =/  ship-numb=(list command-arg-entry:c)
    ~[[%ship 's' & |] [%numb 'n' | |]]
  =/  two=(list command-arg-entry:c)
    ~[[tell+'a' 'a' & |] [tell+'b' 'b' & |]]
  ;:  weld
    (parses numb-word " 5 x" `~[[%numb 5] [%word 'x']])
    (parses numb-word " x" `~[[%word 'x']])
    ::  a number the required word needs is read as that word
    (parses numb-word " 5" `~[[%word '5']])
    (parses numb-word "" ~)
    (parses numb-word " 5 x y" ~)
    (parses ship-numb " ~zod 5" `~[[%ship ~zod] [%numb 5]])
    (parses ship-numb " 5" `~[[%numb 5]])
    (parses ship-numb " ~zod" ~)
    (parses two "" `~)
    (parses two " a b" `~[[%tell 'a'] [%tell 'b']])
    (parses two " b" `~[[%tell 'b']])
    (parses two " b a" ~)
  ==
::  a subcommand is one of its entries, read whole, then that entry's own
::  arguments
::
++  test-subcommand
  =/  inner=(list command-entry:c)
    ~[[%in 'in' 0 ~[[%word 'w' & |]]]]
  =/  subs=(list command-entry:c)
    :~  [%go 'go' 0 ~]
        [%put 'put' 0 ~[[%numb 'n' | |]]]
        [%gone 'gone' 0 ~]
        [%outer 'outer' 0 ~[[cmd+inner 'inner' & |]]]
    ==
  =/  sub=(list command-arg-entry:c)  ~[[cmd+subs 'sub' | |]]
  ;:  weld
    (parses sub " go" `~[[%cmd %go ~]])
    (parses sub " go x" ~)
    (parses sub " put 5" `~[[%cmd %put ~[[%numb 5]]]])
    (parses sub " put" ~)
    (parses sub " put x" ~)
    (parses sub " stop" ~)
    (parses sub "" ~)
    (parses sub " gone" `~[[%cmd %gone ~]])
    (parses sub " goner" ~)
    (parses sub " outer" `~[[%cmd %outer ~]])
    (parses sub " outer in" `~[[%cmd %outer ~[[%cmd %in ~]]]])
    %^  parses  sub  " outer in x"
    `~[[%cmd %outer ~[[%cmd %in ~[[%word 'x']]]]]]
    (parses sub " outer x" ~)
  ==
--
