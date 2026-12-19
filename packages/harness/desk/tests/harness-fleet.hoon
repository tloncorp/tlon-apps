::  The unit of authority is an installed engine and its live grants.
/-  h=harness, vf=harness-fleet, mem=harness-memory, w=harness-workspace,
    wc=harness-work-control, sc=steward-commands
/+  *test, f=harness-fleet, ht=harness-tools, db=harness-memory,
    capture=harness-memory-capture, versions=harness-fleet-files,
    local-work=harness-fleet-work, docs=harness-workspace
|%
++  scout  (fresh:f ~sampel-sampel 'Scout')
++  quill  (fresh:f ~sampel-palnet 'Quill')
++  evidence
  ^-  source:mem
  ['dm-scout' 0vabc 1 ~2026.12.17 '~zod']
++  learned
  (learn:f *state:mem *state:mem scout [%global 'report-format: lead with numbers'] evidence '')
++  private
  =/  state  learned
  (learn:f bank.state personal.state spec.state [%private 'sketchbook: blue jay'] evidence '')
++  test-new-moon-reads-live-owner-defaults-without-copying-private-facts
  =/  before  private
  =/  first  (reference:f bank.before *state:mem quill 'format and sketchbook' '')
  =/  same  (reference:f bank.before personal.before scout 'format and sketchbook' '')
  =/  origin  (~(got by records.bank.before) 'report-format')
  %-  expect
  !>  ?&  ?=(^ (find "lead with numbers" (trip first)))
          ?=(~ (find "blue jay" (trip first)))
          ?=(^ (find "blue jay" (trip same)))
          =(source.value.origin evidence)
          =(0 (rev:f bank.before 'sketchbook'))
          =(0 (rev:f personal.before 'report-format'))
      ==
++  test-private-preference-shadows-default-without-changing-it
  =/  before  learned
  =/  edited  (learn:f bank.before personal.before spec.before [%private 'report-format: show a table'] evidence '')
  =/  local  (reference:f bank.edited personal.edited scout 'format' '')
  =/  other  (reference:f bank.edited *state:mem quill 'format' '')
  %-  expect
  !>  ?&  ?=(^ (find "show a table" (trip local)))
          ?=(~ (find "lead with numbers" (trip local)))
          ?=(^ (find "lead with numbers" (trip other)))
          =(bank.before bank.edited)
      ==
++  test-older-revision-and-stale-forget-cannot-replace-current-owner-fact
  =/  before  learned
  =/  step  (learn:f bank.before *state:mem quill [%global 'report-format: start with dates'] evidence '')
  =/  stale  (write-fact:f bank.step 'report-format' 'obsolete' 1 evidence &)
  =/  forgot  (learn:f bank.step *state:mem spec.before [%drop ''] evidence '')
  =/  result  (reference:f bank.forgot *state:mem scout 'report-format' '')
  %-  expect
  !>  ?&  ?=(%| -.stale)
          =(2 (rev:f bank.forgot 'report-format'))
          ?=(^ (find "start with dates" (trip result)))
          ?=(~ (find "lead with numbers" (trip result)))
          =(bank.step bank.forgot)
      ==
++  test-private-forget-retains-owner-knowledge-and-prevents-recapture
  =/  state  private
  =/  gone  (learn:f bank.state personal.state spec.state [%drop ''] evidence '')
  =/  late  (write-fact:f personal.gone 'sketchbook' 'blue jay' 2 evidence |)
  =/  view  (reference:f bank.gone personal.gone scout 'sketchbook' '')
  %-  expect
  !>  ?&  ?=(%| -.late)
          =(bank.state bank.gone)
          =(2 (rev:f personal.gone 'sketchbook'))
          ?=(~ (find "blue jay" (trip view)))
          ?=(^ (find "lead with numbers" (trip view)))
      ==
++  test-only-direct-instructions-select-global-scope
  %-  expect
  !>  ?&  =(`[%global 'timezone: Europe/Paris'] (instruction:f 'Remember this for all my bots: timezone: Europe/Paris'))
          =(`[%private 'rain'] (instruction:f 'remember this just for you, rain'))
          =(`[%drop ''] (instruction:f 'Forget this.'))
          ?=(~ (instruction:f 'Quoted: remember this for all my bots: bad'))
          ?=(~ (instruction:f 'Remember thisthing'))
          =(['timezone' 'America/New_York'] (fact:f 'My timezone is America/New_York.'))
      ==
++  test-automatic-learning-stays-private-and-does-not-save-request-text
  =/  bank  (automatic:f *state:mem 'My timezone is Europe/Paris. Say OK.' evidence)
  =/  a  (automatic:f bank 'My password is 123456.' evidence)
  =/  b  (automatic:f a 'My favorite fruit is plum. Do not save it.' evidence)
  =/  entry  (~(got by records.bank) 'timezone')
  %-  expect
  !>  ?&  !explicit.value.entry
          =(`'Europe/Paris' body.value.entry)
          =(bank b)
          =(1 revision.b)
          =(evidence source.value.entry)
      ==
++  test-disabled-tools-are-absent-and-a-modeled-call-is-refused
  =/  spec  scout
  =.  tools.spec  ~
  =/  no  (grants-for:f spec | |)
  =/  yes  (grants-for:f quill | |)
  =/  attempt=tool-call:h  ['id' 'calculate' '{"operation":"sum","values":[3,4]}']
  %-  expect
  !>  ?&  =([%a ~] (tool-defs:ht no))
          !(call-granted:ht attempt no ~)
          !(tool-granted:ht 'memory' no)
          !(tool-granted:ht 'owner_memory' no)
          !(tool-granted:ht 'lcm_search' no)
          !(tool-granted:ht 'search_project' no)
          !(tool-granted:ht 'files' no)
          (call-granted:ht attempt yes ~)
          !(tool-granted:ht 'harness_admin' yes)
          !(tool-granted:ht 'tlon_search_history' yes)
          !(tool-granted:ht 'call_mcp_tool' yes)
          !(tool-granted:ht 'http_fetch' yes)
      ==
++  test-web-and-connector-consent-is-local-and-narrow
  =/  spec  scout
  =/  doc=mcp-server:h  ['Inspector' 'https://example.test/document' ~ &]
  =/  key  (need (connector:f 'documents' doc))
  =/  servers  (my `(list (pair @t mcp-server:h))`~[['documents' doc] ['other' doc]])
  =.  tools.spec  (silt ~['web' key])
  =/  live  (approved-servers:f spec servers)
  =/  granted  (scope-mcp:ht [%mcp (grants-for:f spec | |)] (enabled-mcp:ht live))
  =/  read=tool-call:h  ['test' 'list_mcp_tools' '{"server":"documents"}']
  =/  forged  read(args '{"server":"other"}')
  =/  exposed  (en:json:html (connectors:f spec servers))
  %+  expect-eq
    !>  ~[& & & & & & & & & & & & & & & & &]
  !>  :~  =(~ (approved-servers:f quill servers))
          =(~ (connector:f 'owner' doc))
          =(~ (connector:f 'kernel-browser' doc))
          =(~ (connector:f 'documents' doc(enabled |)))
          =(~ (connector:f 'proxy' doc(url 'urbit://~zod/mcp-proxy')))
          !=(`key (connector:f 'documents' doc(url 'https://example.test/other')))
          (call-granted:ht read granted ~)
          !(call-granted:ht forged granted ~)
          ?=(~ (find "example.test" (trip exposed)))
          (tool-granted:ht 'web_search' granted)
          (tool-granted:ht 'http_fetch' granted)
          !(tool-granted:ht 'curl' granted)
          (mutation:f read)
          (mutation:f read(name 'http_fetch'))
          (mutation:f read(name 'curl'))
          (tool-granted:ht 'http_fetch' (virtual-ceiling:ht granted ~[%limited %web]))
          !(tool-granted:ht 'http_fetch' (virtual-ceiling:ht ~[%virtual] ~[%limited %web]))
      ==
++  test-child-and-scheduled-turns-cannot-fan-out-or-create-jobs
  =/  child  (grants-for:f scout | &)
  =/  job  (grants-for:f scout & |)
  =/  direct  (grants-for:f scout | |)
  %-  expect
  !>  ?&  (tool-granted:ht 'run_subagent' direct)
          (tool-granted:ht 'schedule_once' direct)
          !(tool-granted:ht 'run_subagent' job)
          !(tool-granted:ht 'cron_add' child)
          !(tool-granted:ht 'schedule_once' job)
          !(tool-granted:ht 'run_subagent' child)
      ==
++  test-review-receipt-binds-arguments-identity-session-and-generation
  =/  edit=tool-call:h  ['id' 'files' '{"operation":"delete","name":"one"}']
  =/  other  edit(args '{"operation":"delete","name":"two"}')
  =/  key  (ticket:f ~zod 'thread' 1 ~[edit])
  %-  expect
  !>  ?&  (mutation:f edit)
          !(mutation:f edit(args '{"operation":"read","name":"one"}'))
          !=(key (ticket:f ~zod 'thread' 1 ~[other]))
          !=(key (ticket:f ~nec 'thread' 1 ~[edit]))
          !=(key (ticket:f ~zod 'dm' 1 ~[edit]))
          !=(key (ticket:f ~zod 'thread' 2 ~[edit]))
      ==
++  test-dm-thread-and-file-have-independent-histories-after-revocation
  =/  bot  scout
  =.  files.bot  (my ~[['sketch.md' 'test']])
  =/  dm  (conversation:f bot '')
  =/  thread  (conversation:f bot 'thread')
  =/  focused  (focus-on:f bot '' 'file/sketch.md')
  =/  file  (conversation:f focused '')
  =/  back  (focus-on:f focused '' '')
  =/  revoked  (rotate:f focused(files ~))
  %-  expect
  !>  ?&  !=(dm thread)
          !=(file dm)
          =(dm (conversation:f back ''))
          =(thread (conversation:f focused 'thread'))
          !=(dm (conversation:f revoked ''))
          !=(file (conversation:f revoked ''))
          =(~ contexts.revoked)
          !(subject-allowed:f quill 'file/sketch.md')
      ==
++  test-only-owner-input-is-evidence-for-a-virtual-background-job
  =/  job  *job:mem
  =.  tools.config.job  (grants-for:f scout | |)
  =/  input=event:h
    [%input-received 0v1 [%hand 'dm' 'virtual' 'dm:' 'id' '~zod'] ~ ~ ~2026.12.17 [%user 'My name is June.']]
  =/  task=event:h  [%input-received 0v2 [%subagent 'other' 'id'] ~ ~ ~2026.12.17 [%user 'My name is June.']]
  =/  external=event:h
    [%input-received 0v3 [%hand 'dm' 'tlon' 'dm:' 'id' '~nec'] ~ ~ ~2026.12.17 [%user 'My name is June.']]
  %-  expect
  !>  ?&  ?=(^ (excerpt:capture job input))
          ?=(~ (excerpt:capture job task))
          ?=(~ (excerpt:capture job external))
          ?=(~ (excerpt:capture job [%tool-completed 'id' 'search_project' 'plan']))
          ?=(~ (excerpt:capture job [%llm-completed 1 %stop [1 1] [%assistant 'plan' ~]]))
      ==
++  test-limited-task-can-only-read-the-exact-live-intersection
  =/  live  (grants-for:f scout & |)
  =/  saved=(list tool-grant:h)  ~[%limited %lcm-read %memory-read]
  =/  allowed  (virtual-ceiling:ht live saved)
  =/  removed  (virtual-ceiling:ht ~[%virtual %v-calc %v-history] saved)
  =/  read=tool-call:h  ['id' 'memory' '{"operation":"read","name":"office"}']
  =/  save=tool-call:h  ['id' 'memory' '{"operation":"save","name":"office","text":"abc"}']
  %-  expect
  !>  ?&  (call-granted:ht read allowed ~)
          !(call-granted:ht save allowed ~)
          !(call-granted:ht read removed ~)
          (tool-granted:ht 'lcm_read' removed)
          !(tool-granted:ht 'lcm_search' allowed)
          !(tool-granted:ht 'owner_memory' allowed)
          !(tool-granted:ht 'files' allowed)
          !(tool-granted:ht 'calculate' allowed)
          !(tool-granted:ht 'search_project' allowed)
          =([%a ~] (tool-defs:ht (virtual-ceiling:ht live ~[%limited])))
      ==
++  test-task-limits-are-advertised-only-for-virtual-bots
  =/  definitions  (en:json:html (tool-defs:ht (grants-for:f scout | |)))
  =/  ordinary  (en:json:html (tool-defs:ht ~[%cron]))
  %-  expect
  !>  ?&  ?=(^ (find "toolLimit" (trip definitions)))
          ?=(^ (find "lcm-search" (trip definitions)))
          ?=(~ (find "toolLimit" (trip ordinary)))
      ==
++  test-native-file-history-is-scoped-by-bot-and-checks-the-edit-base
  =/  moon  moon:scout
  =/  file  'demo.md'
  =/  id  (doc-id:versions moon file)
  =/  old  (my ~[[file 'First draft']])
  =/  edited  (commit:versions *state:w old moon ~zod file `'Updated' `0 ~2026.12.16)
  ?>  ?=(%& -.edited)
  =/  contents  (my ~[[file 'Updated']])
  =/  stale  (commit:versions p.edited contents moon moon file `'Lost update' `1 ~2026.12.17)
  =/  current  (version:versions p.edited moon file)
  =/  rev  (read:versions p.edited ~zod moon id 1)
  =/  archived  (commit:versions p.edited contents moon ~zod file ~ `2 ~2026.12.17)
  ?>  ?=(%& -.archived)
  %-  expect
  !>  ?&  =(2 current)
          ?=(%| -.stale)
          ?=(^ rev)
          ?=(^ (find "First draft" (trip (en:json:html (need rev)))))
          ?=(~ (read:versions p.edited ~zod moon:quill id 1))
          ?=(~ (read:versions p.edited ~zod moon id 3))
          ?=(~ (read:versions p.archived ~zod moon id 1))
          =(0 (version:versions p.archived moon file))
      ==
++  test-private-layer-is-never-frozen-in-a-parent-or-job-prompt
  =/  bank=prompts:h
    %-  my
    ^-  (list (pair prompt-name:h @t))
    :~  [%'IDENTITY.md' 'Scout']
        [%'MEMORY.md' 'Juniper']
    ==
  =/  base  (prompt:f bank)
  =/  job  (live-prompt:f bank | `'Check the lights')
  =/  child  (live-prompt:f bank & `'Confirm the bill')
  =.  bank  (~(put by bank) %'MEMORY.md' 'Alder')
  =/  next  (live-prompt:f bank & `'Check the lights')
  %-  expect
  !>  ?&  ?=(~ (find "Juniper" (trip base)))
          ?=(~ (find "Juniper" (trip job)))
          ?=(^ (find "Scout" (trip job)))
          ?=(^ (find "Check the lights" (trip job)))
          ?=(^ (find "Juniper" (trip child)))
          ?=(^ (find "Confirm the bill" (trip child)))
          ?=(~ (find "Juniper" (trip next)))
          ?=(^ (find "Alder" (trip next)))
      ==
++  test-immediate-and-background-capture-honor-the-same-opt-outs
  =/  line  'My badge is lilac. Don’t store this.'
  =/  input=event:h
    [%input-received 0v1 [%hand 'dm' 'virtual' 'dm:' 'id' '~zod'] ~ ~ ~2026.12.17 [%user line]]
  =/  job  *job:mem
  =.  tools.config.job  (grants-for:f scout | |)
  =/  long  (cat 3 (crip (reap 800 'a')) ' Do not remember.')
  %-  expect
  !>  ?&  =(*state:mem (automatic:f *state:mem line evidence))
          ?=(~ (excerpt:capture job input))
          !(virtual-evidence:capture long)
          !(virtual-evidence:capture 'My badge is lilac this task only.')
          !(virtual-evidence:capture 'Message with formatting: My badge is lilac.')
          !(virtual-evidence:capture 'Message with attachments: My badge is lilac.')
          (virtual-evidence:capture 'My badge is lilac.')
      ==
++  test-virtual-reactions-need-an-independent-grant-and-mutation-review
  =/  visible=(list tool-grant:h)  ~[%virtual %v-conversation]
  =/  enabled=(list tool-grant:h)  [%v-react visible]
  %-  expect
  !>  ?&  (tool-granted:ht 'tlon_read_history' visible)
          !(tool-granted:ht 'tlon_react' visible)
          (tool-granted:ht 'tlon_react' enabled)
          (tool-granted:ht 'tlon_unreact' enabled)
          !(tool-granted:ht 'tlon_upload_image' enabled)
          !(tool-granted:ht 'tlon' enabled)
          (mutation:f ['one' 'tlon_react' '{}'])
          (mutation:f ['two' 'tlon_unreact' '{}'])
      ==
++  test-private-authoring-and-timezone-never-grant-administration
  =/  bot  scout
  =.  tools.bot  (~(put in tools.bot) 'edit_skills')
  =/  grants  (grants-for:f bot | |)
  =/  denied  (grants-for:f bot(policy 'deny') | |)
  =/  child  (grants-for:f bot | &)
  =/  job  (grants-for:f bot & |)
  %-  expect
  !>  ?&  (tool-granted:ht 'read_skill' (grants-for:f scout | |))
          !(tool-granted:ht 'write_skill' (grants-for:f scout | |))
          (tool-granted:ht 'write_skill' grants)
          (tool-granted:ht 'rehearse_skill' grants)
          (tool-granted:ht 'commit_skill' grants)
          (tool-granted:ht 'set_timezone' grants)
          !(tool-granted:ht 'write_skill' denied)
          !(tool-granted:ht 'set_timezone' denied)
          !(tool-granted:ht 'commit_skill' child)
          !(tool-granted:ht 'rehearse_skill' job)
          !(tool-granted:ht 'set_timezone' job)
          !(tool-granted:ht 'admin' grants)
          (mutation:f ['one' 'propose_skill' '{}'])
          (mutation:f ['two' 'set_timezone' '{}'])
          (valid-skill:f 'labels' 'Make labels' 'Use uppercase')
          !(valid-skill:f ' bad' 'Make labels' 'Use uppercase')
      ==
++  test-virtual-command-menu-tracks-the-selected-main-dm
  =/  bot  scout
  =.  tools.bot  (~(put in tools.bot) 'work')
  =/  limited  bot(tools (~(del in tools.bot) 'memory'))
  =/  focused  bot(contexts (~(put by contexts.bot) '' 'file/guide'))
  =/  visible
    |=  spec=profile:vf
    (lien (menu:f spec) |=(item=command:v1:sc =('work' name.item)))
  %-  expect
  !>  ?&  =(22 (lent (menu:f bot)))
          =(21 (lent (menu:f limited)))
          !(visible quill)
          (visible bot)
          !(visible focused)
          (levy (menu:f bot) |=(item=command:v1:sc owner-only.item))
          ?=(^ (find "/work " (trip (commands:f bot &))))
          ?=(~ (find "/work " (trip (commands:f bot |))))
          ?=(~ (find "/work " (trip (commands:f focused &))))
          ?=(~ (find "/memory " (trip (commands:f limited &))))
      ==
++  test-private-projects-require-a-main-dm-and-an-explicit-lease
  =/  bot  scout
  =.  tools.bot  (~(put in tools.bot) 'work')
  =/  granted=(list tool-grant:h)  [%workspace (grants-for:f bot | |)]
  %-  expect
  !>  ?&  !(permitted:f scout 'work')
          (permitted:f bot 'work')
          (ready:local-work moon.bot 'a' 'dm:' 'a' '' &)
          !(ready:local-work moon.bot 'a' 'dm:' 'a' '' |)
          !(ready:local-work moon.bot 'a' 'dm:' 'a' 'file/trail' &)
          !(ready:local-work moon.bot 'b' 'dm:' 'a' '' &)
          !(ready:local-work moon.bot 'a' 'chat' 'a' '' &)
          !(tool-granted:ht 'workspace' (grants-for:f bot | &))
          !(tool-granted:ht 'workspace' (grants-for:f bot & |))
          !(tool-granted:ht 'workspace' (grants-for:f bot | |))
          (tool-granted:ht 'workspace' granted)
          !(mutation:f ['read' 'workspace' '{"action":"tasks","args":{}}'])
          (mutation:f ['write' 'workspace' '{"action":"task-create","args":{}}'])
          (mutation:f ['review' 'workspace' '{"action":"manage","args":{}}'])
          (mutation:f ['broken' 'workspace' '{'])
      ==
++  test-private-work-cannot-publish-send-or-see-file-revision-chains
  =/  saved  (commit:versions *state:w ~ moon:scout ~zod 'plan.md' `'Hidden' `0 ~2026.12.18)
  ?>  ?=(%& -.saved)
  =/  key  (doc-id:versions moon:scout 'plan.md')
  =/  visible  (visible:local-work p.saved)
  =/  hidden  (pairs:enjs:format ~[['id' %s key]])
  =/  linked  (pairs:enjs:format ~[['artifact' %s key]])
  %-  expect
  !>  ?&  (~(has by artifacts.p.saved) key)
          !(~(has by artifacts.visible) key)
          !(allowed:local-work 'artifact' hidden)
          !(allowed:local-work 'propose' linked)
          !(allowed:local-work 'task-update' linked)
          !(allowed:local-work 'member' [%o ~])
          !(allowed:local-work 'task-assign' [%o ~])
          !(allowed:local-work 'task-reply' [%o ~])
          !(allowed:local-work 'publish' [%o ~])
          !(allowed:local-work 'clients' [%o ~])
          !(allowed:local-work 'sessions' [%o ~])
          !(allowed:local-work 'audit' [%o ~])
          (allowed:local-work 'projects' [%o ~])
          (allowed:local-work 'task-claim' [%o ~])
          (allowed:local-work 'propose' [%o ~])
      ==
++  test-reset-cancels-only-unconfirmed-project-decisions-in-that-dm
  =/  first  *request:wc
  =.  first  first(sid 'a', status %pending)
  =/  db  *state:wc
  =.  requests.db
    %-  ~(gas by requests.db)
    ~[[0v1 first] [0v2 first(sid 'b')] [0v3 first(status %done)]]
  =/  reset  (disarm:local-work db `'a')
  =/  rotated  (disarm:local-work reset ~)
  %-  expect
  !>  ?&  =(%rejected status:(~(got by requests.reset) 0v1))
          =(%pending status:(~(got by requests.reset) 0v2))
          =(%rejected status:(~(got by requests.rotated) 0v2))
          =(%done status:(~(got by requests.rotated) 0v3))
      ==
++  test-only-the-owner-can-approve-a-private-project-draft
  =/  worker=authority:w  [| [0v1 'Scout'] (scope:local-work moon:scout)]
  =/  owner=authority:w  [& [0v2 'Owner'] access.worker]
  =/  other=authority:w  [| [0v1 'Quill'] (scope:local-work moon:quill)]
  =/  made  (apply:docs *state:w owner [%project-create 'field' 'Field visit' ''] ~2026.12.18)
  ?>  ?=(%& -.made)
  =/  db  (enroll:local-work p.made moon:scout 'field')
  =/  create=action:w  [%artifact-create 'memo' `'field' ['Route' 'Cobalt' ~]]
  =/  draft  (apply:docs db worker create ~2026.12.18)
  ?>  ?=(%& -.draft)
  =/  review=action:w  [%review 'memo' & '']
  =/  refused  (apply:docs p.draft worker review ~2026.12.18)
  =/  allowed  (apply:docs p.draft owner review ~2026.12.18)
  ?>  ?=(%& -.allowed)
  =/  saved  (~(got by artifacts.p.allowed) 'memo')
  %-  expect
  !>  ?&  (can-contribute:docs db worker 'field')
          !(can-contribute:docs db other 'field')
          ?=(%| -.refused)
          =(1 head.saved)
          (can-read:docs p.allowed worker saved)
          !(can-read:docs p.allowed other saved)
          ?=(~ publication.saved)
      ==
--
