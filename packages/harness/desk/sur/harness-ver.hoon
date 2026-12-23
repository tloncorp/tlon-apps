::  The types the head's saved shapes are written in, frozen by version.
::
::  A saved shape names the types here, never the live ones, so an edit to a
::  live type cannot change what a released shape decodes as. Each arm of a
::  version holds one sur file's types as they stood, under the face
::  sur/harness-store gives that file. A change to a type the saved shape
::  embeds adds the next version here, holding the types that changed, and
::  the next state-N in sur/harness-store names it. A version, once
::  released, is never edited.
::
::  %notes owns its own types, so they are named live.
/-  n=notes
|%
::  The types of state-0 and state-1.
++  v1
  |%
  ++  l
    |%
    +$  node
      $:  id=@ud
          depth=@ud
          body=@t
          sources=(list @ud)
          children=(list @ud)
      ==
    +$  forest  [nodes=(map @ud node) roots=(list @ud)]
    --
  ++  h
    |%
    +$  session-id  @t
    +$  request-kind  ?(%turn %compaction %memory)
    +$  stop-reason  ?(%stop %tool-calls %length %error)
    +$  tool-call  [id=@t name=@t args=@t]
    +$  tool-grant  $@(term $%([%mcp server=@t] [%clay prefix=path]))
    +$  search-provider  ?(%brave %searxng)
    +$  search-config  [provider=search-provider instance-url=@t]
    +$  search-requests  (map [session-id @t] search-provider)
    +$  usage  [prompt=@ud completion=@ud]
    +$  month-usage  [start=@da =usage]
    +$  compaction-plan
      $:  through=@ud
          count=@ud
          length=@ud
          source=@uvH
          input=@ud
          output=@ud
          url=@t
          model=@t
          command=(unit input-id)
      ==
    +$  lcm-plan
      $:  checkpoint=compaction-plan
          sources=(list @ud)
          children=(list @ud)
      ==
    +$  summary-models  [compaction=(unit config) lcm=(unit config)]
    +$  item
      $%  [%user body=@t]
          [%assistant body=@t calls=(list tool-call)]
          [%tool call-id=@t name=@t body=@t]
          [%reasoning url=@t model=@t data=@t]
      ==
    +$  config
      $:  zdr=$~(| ?)
          fallbacks=(list model-choice)
          url=@t
          model=@t
          key=@t
          headers=(list [name=@t value=@t])
          system=@t
          max-context=@ud
          tools=(list tool-grant)
      ==
    +$  prompt-name
      $?  %'AGENTS.md'  %'SOUL.md'  %'TOOLS.md'  %'IDENTITY.md'
          %'USER.md'  %'BOOTSTRAP.md'  %'MEMORY.md'
      ==
    +$  prompts  (map prompt-name @t)
    +$  model-choice  [provider=@t model=@t]
    +$  model-contexts  (map @t [identity=@uvH windows=(map @t @ud)])
    +$  mcp-server-id  @t
    +$  mcp-server
      $:  name=@t
          url=@t
          headers=(list [name=@t value=@t])
          enabled=?
      ==
    +$  timer  [at=@da every=(unit @dr) prompt=@t]
    +$  skill  [desc=@t body=@t]
    +$  ask-id  @uv
    +$  peer-grant
      $:  tools=(list tool-grant)
          model=(unit @t)
          budget=@ud
          inflows=(set @t)
      ==
    +$  peer-access  [grant=(unit peer-grant) checked=@da]
    +$  peer-receipt
      [issued=@da name=@t args=@t sid=session-id result=(unit (each @t @t))]
    +$  local-mcp-progress
      [generation=@ud server=mcp-server-id fingerprint=@uv status=@ud body=@t]
    +$  input-id  @uv
    +$  input-source
      $%  [%acp client=@t]
          [%poke =ship]
          [%timer name=@ta]
          [%webhook path=@t]
          [%peer =ship ask=ask-id]
          [%subagent parent=session-id call-id=@t]
          [%rehearsal parent=session-id call-id=@t skill=@t]
          [%work request=@uv]
          [%hand binding=@t hand=@t address=@t event=@t actor=@t]
      ==
    +$  reply-target
      $%  [%acp client=@t]
          [%http id=@ta]
          [%peer =ship ask=ask-id]
          [%session sid=session-id call-id=@t]
          [%hand binding=@t]
      ==
    +$  admitted-input
      $:  id=input-id
          source=input-source
          actor=(unit @p)
          reply=(unit reply-target)
          at=@da
          =item
      ==
    +$  event
      $%  [%config-replaced =config]
          [%input-admitted =item]
          [%input-received input=admitted-input]
          [%context-received input-id=input-id body=@t]
          [%command-completed input-id=input-id name=@t body=@t]
          [%memory-set name=@t body=(unit @t)]
          [%llm-requested req=@ud kind=request-kind]
          [%llm-routed req=@ud =config]
          [%llm-completed req=@ud stop=stop-reason =usage =item]
          [%llm-reasoning req=@ud url=@t model=@t data=@t]
          [%llm-failed req=@ud err=@t]
          [%tool-requested call-id=@t name=@t]
          [%tool-requested-2 generation=@ud call-id=@t name=@t]
          [%tool-completed call-id=@t name=@t body=@t]
          [%compaction-completed req=@ud summary=@t]
          [%compaction-planned req=@ud plan=compaction-plan]
          [%lcm-planned req=@ud plan=lcm-plan]
          [%checkpoint-completed req=@ud summary=@t =usage reply=(unit [input-id=input-id body=@t])]
          [%compaction-failed req=@ud err=@t =usage]
          [%cancelled req=(unit @ud) calls=(set @t) reason=@t]
          [%forked from=session-id at=@ud req=(unit @ud) calls=(set @t)]
          [%retried ~]
          [%halted reason=@t]
      ==
    +$  session  [log=(list event) next-req=@ud]
    +$  view
      $:  =config
          route=(unit [req=@ud =config])
          summary=(unit @t)
          items=(list item)
          pending=(unit [req=@ud kind=request-kind])
          wait=(set @t)
          total=usage
          err=(unit @t)
          cancelled=(unit @t)
          origin=(unit [from=session-id at=@ud])
          compaction=(unit compaction-plan)
          compact-usage=usage
          compact-attempts=@ud
          memory=(map @t @t)
          revision=@ud
          positions=(list @ud)
          lcm=forest:l
          lcm-plan=(unit lcm-plan)
      ==
    --
  ++  hh
    |%
    +$  binding
      $:  hand=@t
          address=@t
          sid=session-id:h
          actors=(list @t)
          enabled=?
      ==
    +$  phase  ?(%queued %running %completed %failed %cancelled)
    +$  observation
      $:  binding=@t
          event=@t
          actor=@t
          text=@t
          at=@da
          phase=phase
      ==
    +$  delivery-state  ?(%pending %claimed %delivered %failed %uncertain %abandoned)
    +$  receipt  [at=@da status=delivery-state worker=@t external=@t]
    +$  publication
      $:  input=input-id:h
          binding=@t
          hand=@t
          address=@t
          sid=session-id:h
          kind=?(%reply %failure %cancelled)
          body=@t
          status=delivery-state
          worker=@t
          external=@t
          receipts=(list receipt)
      ==
    +$  resolution  [at=@da attempt=@ud outcome=delivery-state reason=@t]
    +$  control  [attempt=@ud resolutions=(list resolution)]
    +$  retirement  [binding=@t digest=@uvH location=@t at=@da]
    +$  state
      $:  bindings=(map @t binding)
          observations=(map input-id:h observation)
          queue=(list input-id:h)
          active=(map session-id:h input-id:h)
          outbox=(map input-id:h publication)
          controls=(map input-id:h control)
          retired=(set @t)
          next-binding=@ud
          retirements=(list retirement)
      ==
    --
  ++  ac
    |%
    +$  connection-id  @t
    --
  ++  oauth
    |%
    +$  http-card
      [%pass =wire %arvo %i %request =request:http =outbound-config:iris]
    +$  state
      $:  identity=@uvH
          serial=@ud
          active=(unit [serial=@ud deadline=@da])
          expires=(unit @da)
          retry-at=@da
          error=@t
          terminal=?
          waiting=(map wire http-card)
      ==
    --
  ++  corpus
    |%
    +$  scope  @uv
    +$  ref  [scope=scope at=@ud part=(unit @ud)]
    +$  cursor  [sent=@da id=@ud]
    ++  cursor-lte
      |=  [a=cursor b=cursor]
      ?:  =(sent.a sent.b)  (lte id.a id.b)
      (lte sent.a sent.b)
    +$  posting  ((mop cursor @ud) cursor-lte)
    +$  document  [=ref author=@t]
    +$  event-key  [scope=scope at=@ud]
    +$  segment
      $:  docs=(map @ud document)
          postings=(map @t posting)
          count=@ud
      ==
    +$  index
      $:  segments=(map @ud segment)
          directory=(map @t (set @ud))
          prefixes=(map @t (set @t))
          live=(map event-key (map (unit @ud) @ud))
          count=@ud
          live-count=@ud
          built-at=(unit @da)
      ==
    +$  record
      $:  kind=?(%message %context %tool %summary %note)
          role=@t
          body=@t
          source=(unit input-source:h)
          sent=@da
          author=@t
      ==
    +$  conversation
      $:  sid=session-id:h
          seen=(list event:h)
          reverse=(list event:h)
          forward=(list event:h)
          incoming=(list event:h)
          view=view:h
          source=(unit input-source:h)
          sent=@da
          author=@t
          records=(map @ud record)
          count=@ud
      ==
    +$  state
      $:  index=index
          names=(map session-id:h scope)
          scopes=(map scope conversation)
          next=@uv
          front=(list scope)
          back=(list scope)
          queued=(set scope)
          count=@ud
      ==
    --
  ++  cron
    |%
    +$  pattern
      $:  minutes=(set @ud)
          hours=(set @ud)
          days=(set @ud)
          months=(set @ud)
          weekdays=(set @ud)
          any-day=?
          any-weekday=?
      ==
    +$  job
      $:  kind=?(%prompt %reminder)
          timezone=@t
          destination=@t
          sid=@t
          run-sid=@t
          expression=@t
          pattern=pattern
          prompt=@t
          tools=(list tool-grant:h)
          next=@da
          remaining=(unit @ud)
          state=?(%active %paused %cancelled %complete)
          reason=@t
          last=(unit @uv)
      ==
    +$  schedule
      $:  binding=@t
          actor=@t
          hand=@t
          fingerprint=@uvH
          job
      ==
    --
  ++  work
    |%
    +$  id  @t
    +$  actor  [scope=@uv label=@t]
    +$  source  [label=@t url=@t]
    +$  content  [title=@t body=@t sources=(list source)]
    +$  revision  [at=@da by=actor value=content]
    +$  publication  [revision=@ud slug=@t html=@t at=@da]
    +$  artifact
      $:  owner=@uv
          project=(unit id)
          label=@t
          head=@ud
          revisions=(map @ud revision)
          publication=(unit publication)
          exposure=@ud
          archived=?
      ==
    +$  role  ?(%reader %contributor %maintainer)
    +$  project
      $:  title=@t
          description=@t
          version=@ud
          members=(map @uv role)
          archived=?
      ==
    +$  proposal
      $:  artifact=id
          base=@ud
          by=actor
          access=@uv
          at=@da
          value=content
          reason=@t
          status=?(%pending %accepted %rejected)
          decided=(unit @da)
          decision=@t
          revision=(unit @ud)
      ==
    +$  task
      $:  project=id
          title=@t
          description=@t
          version=@ud
          status=?(%open %claimed %blocked %done)
          claimant=(unit actor)
          outcome=@t
          artifact=(unit id)
          updated=@da
      ==
    +$  audit  [at=@da by=actor action=@t target=id]
    +$  record-key  [kind=?(%artifact %project) id=id]
    +$  state
      $:  %0
          recency=(map record-key @da)
          artifacts=(map id artifact)
          projects=(map id project)
          proposals=(map id proposal)
          tasks=(map id task)
          slugs=(map @t id)
          history=(list audit)
          writes=@ud
          bytes=@ud
      ==
    --
  ++  hn
    |%
    +$  reply  $%([%acp connection=@t id=json] [%native id=@t] [%work id=@uv])
    +$  link
      $:  note=@ud
          sources=(map @ud (list source:work))
          authors=(map @ud actor:work)
      ==
    +$  pending
      $:  id=@uv
          =reply
          action=@t
          args=json
          artifact=@t
          candidate=artifact:work
          value=content:work
          by=actor:work
          proposal=(unit @t)
          stage=?(%book %write)
          sent=?
          command=a-notes:n
          uncertain=?
      ==
    +$  state
      $:  book=(unit flag:n)
          folder=@ud
          links=(map @t link)
          pending=(unit pending)
          connected=?
      ==
    --
  ++  ws
    |%
    +$  key  [kind=?(%artifact %project %task) id=@t]
    +$  address  [=key revision=@ud]
    +$  matches  (map key (set @ud))
    +$  record  [signature=@uv words=(set @t) at=@da]
    +$  state
      $~  [| ~ ~ ~ ~ ~ ~ 0]
      $:  initialized=?
          documents=(map address record)
          terms=(map @t matches)
          prefixes=(map @t (set @t))
          front=(list address)
          back=(list address)
          queued=(map address @da)
          epoch=@ud
      ==
    --
  ++  pc
    |%
    +$  credential
      $:  project=@t
          label=@t
          digest=@ux
          created=@da
          expires=@da
          revoked=(unit @da)
      ==
    +$  state  (map @t credential)
    --
  ++  wc
    |%
    +$  request
      $:  sid=session-id:h
          scope=@uv
          source=input-source:h
          actor=(unit @p)
          action=@t
          args=json
          fence=@uvH
          expires=@da
          status=?(%pending %running %done %failed %rejected)
          result=(unit (each json @t))
      ==
    +$  state
      $:  owners=(set [binding=@t actor=@t])
          requests=(map @uv request)
      ==
    --
  ++  hosted
    |%
    +$  flow
      $:  token-expires=(unit @da)
          provider=@t
          phase=?(%code %poll %exchange %verify %token %done %error)
          expires=@da
          base=@uvH
          serial=@ud
          pending=?
          deadline=@da
          interval=@ud
          device=@t
          user-code=@t
          verification=@t
          token=@t
          refresh=@t
          account=@t
          error=@t
      ==
    +$  catalog  [identity=@uvH models=json]
    +$  state
      [flows=(map @t flow) catalogs=(map @t catalog)]
    --
  ++  runner
    |%
    +$  request
      [runner=@t sid=session-id:h req=@ud kind=request-kind:h attempt=@t checkpoint=@uvH body=json]
    +$  job  [request=request created=@da claimed=? parked=?]
    +$  runner
      $:  label=@t
          digest=@ux
          revoked=?
          created=@da
          seen=@da
          stream=(unit @ta)
          next=@ud
          acknowledged=@ud
          events=(map @ud json)
          sequence=@ud
          receipt=@uvH
      ==
    +$  state
      $:  registry=(map @t runner)
          jobs=(map @t job)
          wake=(unit @da)
      ==
    --
  ++  memory
    |%
    +$  source  [sid=@t input=@uv event=@ud at=@da actor=@t]
    +$  value
      [body=(unit @t) aliases=(set @t) general=? explicit=? =source]
    +$  record
      [revision=@ud =value terms=(set @t) history=(list [revision=@ud =value])]
    +$  posting  ((mop @ud @t) lte)
    +$  bucket  [count=@ud rows=posting]
    +$  selection  [input=@uv parent=(unit @t) actor=@t names=(list @t)]
    +$  evidence  [=source role=@t text=@t]
    +$  job
      $:  sid=@t
          input=@uv
          log=(list event:h)
          stop=(list event:h)
          at=@ud
          sent=@da
          barrier=@ud
          config=config:h
          evidence=(list evidence)
          bytes=@ud
          attempts=@ud
      ==
    +$  pending
      [id=@ud =job config=config:h barrier=@ud deadline=@da bases=(map @t @ud)]
    +$  dreaming
      [enabled=$~(| ?) due=(unit @da) buffered=(map @t job) last=(unit @da) changes=@ud]
    +$  state
      $:  maintenance=[dreaming=dreaming compactions=(map @t pending)]
          records=(map @t record)
          index=(map @t bucket)
          general=(map @t (list @t))
          revision=@ud
          barrier=@ud
          disabled=(set @t)
          turns=(map @t selection)
          cursors=(map @t (list event:h))
          jobs=(map @ud job)
          queued=(map @t @ud)
          head=@ud
          next=@ud
          pending=(unit pending)
          wake=(unit @da)
          usage=usage:h
          status=@t
      ==
    --
  ++  store
    |%
    +$  stream-progress  [body=@t sent=@ud]
    --
  --
::  The types of state-2. A session records its own model settings only
::  when they were chosen in it, and the corpus's cached view holds the model
::  settings of the turn under way. The rest are v1's.
++  v2
  |%
  ++  h
    |%
    +$  model-settings
      $:  zdr=$~(| ?)
          fallbacks=(list model-choice:h:v1)
          url=@t
          model=@t
          headers=(list [name=@t value=@t])
          max-context=@ud
      ==
    +$  session-config
      $:  model=(unit model-settings)
          system=@t
          tools=(list tool-grant:h:v1)
      ==
    +$  event
      $%  [%config-replaced config=session-config]
          [%input-admitted =item:h:v1]
          [%input-received input=admitted-input:h:v1]
          [%context-received input-id=input-id:h:v1 body=@t]
          [%command-completed input-id=input-id:h:v1 name=@t body=@t]
          [%memory-set name=@t body=(unit @t)]
          [%llm-requested req=@ud kind=request-kind:h:v1]
          [%llm-routed req=@ud =config:h:v1]
          [%llm-completed req=@ud stop=stop-reason:h:v1 =usage:h:v1 =item:h:v1]
          [%llm-reasoning req=@ud url=@t model=@t data=@t]
          [%llm-failed req=@ud err=@t]
          [%tool-requested call-id=@t name=@t]
          [%tool-requested-2 generation=@ud call-id=@t name=@t]
          [%tool-completed call-id=@t name=@t body=@t]
          [%compaction-completed req=@ud summary=@t]
          [%compaction-planned req=@ud plan=compaction-plan:h:v1]
          [%lcm-planned req=@ud plan=lcm-plan:h:v1]
          [%checkpoint-completed req=@ud summary=@t =usage:h:v1 reply=(unit [input-id=input-id:h:v1 body=@t])]
          [%compaction-failed req=@ud err=@t =usage:h:v1]
          [%cancelled req=(unit @ud) calls=(set @t) reason=@t]
          [%forked from=session-id:h:v1 at=@ud req=(unit @ud) calls=(set @t)]
          [%retried ~]
          [%halted reason=@t]
      ==
    +$  session  [log=(list event) next-req=@ud]
    +$  view
      $:  config=session-config
          route=(unit [req=@ud =config:h:v1])
          summary=(unit @t)
          items=(list item:h:v1)
          pending=(unit [req=@ud kind=request-kind:h:v1])
          wait=(set @t)
          total=usage:h:v1
          err=(unit @t)
          cancelled=(unit @t)
          origin=(unit [from=session-id:h:v1 at=@ud])
          compaction=(unit compaction-plan:h:v1)
          compact-usage=usage:h:v1
          compact-attempts=@ud
          memory=(map @t @t)
          revision=@ud
          positions=(list @ud)
          lcm=forest:l:v1
          lcm-plan=(unit lcm-plan:h:v1)
          turn=(unit model-settings)
      ==
    --
  ++  corpus
    |%
    +$  conversation
      $:  sid=session-id:h:v1
          seen=(list event:h)
          reverse=(list event:h)
          forward=(list event:h)
          incoming=(list event:h)
          view=view:h
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          records=(map @ud record:corpus:v1)
          count=@ud
      ==
    +$  state
      $:  index=index:corpus:v1
          names=(map session-id:h:v1 scope:corpus:v1)
          scopes=(map scope:corpus:v1 conversation)
          next=@uv
          front=(list scope:corpus:v1)
          back=(list scope:corpus:v1)
          queued=(set scope:corpus:v1)
          count=@ud
      ==
    --
  ++  memory
    |%
    +$  job
      $:  sid=@t
          input=@uv
          log=(list event:h)
          stop=(list event:h)
          at=@ud
          sent=@da
          barrier=@ud
          config=config:h:v1
          evidence=(list evidence:memory:v1)
          bytes=@ud
          attempts=@ud
      ==
    +$  pending
      [id=@ud =job config=config:h:v1 barrier=@ud deadline=@da bases=(map @t @ud)]
    +$  dreaming
      [enabled=$~(| ?) due=(unit @da) buffered=(map @t job) last=(unit @da) changes=@ud]
    +$  state
      $:  maintenance=[dreaming=dreaming compactions=(map @t pending)]
          records=(map @t record:memory:v1)
          index=(map @t bucket:memory:v1)
          general=(map @t (list @t))
          revision=@ud
          barrier=@ud
          disabled=(set @t)
          turns=(map @t selection:memory:v1)
          cursors=(map @t (list event:h))
          jobs=(map @ud job)
          queued=(map @t @ud)
          head=@ud
          next=@ud
          pending=(unit pending)
          wake=(unit @da)
          usage=usage:h:v1
          status=@t
      ==
    --
  --
::  The types of state-3 and state-4.
++  v3
  |%
  ++  h
    |%
    +$  event
      $%  [%config-replaced config=session-config:h:v2]
          [%prompt-pinned pinned=?]
          [%prompt-suffix suffix=@t]
          [%input-admitted =item:h:v1]
          [%input-received input=admitted-input:h:v1]
          [%context-received input-id=input-id:h:v1 body=@t]
          [%command-completed input-id=input-id:h:v1 name=@t body=@t]
          [%memory-set name=@t body=(unit @t)]
          [%llm-requested req=@ud kind=request-kind:h:v1]
          [%llm-routed req=@ud =config:h:v1]
          [%llm-completed req=@ud stop=stop-reason:h:v1 =usage:h:v1 =item:h:v1]
          [%llm-reasoning req=@ud url=@t model=@t data=@t]
          [%llm-failed req=@ud err=@t]
          [%tool-requested call-id=@t name=@t]
          [%tool-requested-2 generation=@ud call-id=@t name=@t]
          [%tool-completed call-id=@t name=@t body=@t]
          [%compaction-completed req=@ud summary=@t]
          [%compaction-planned req=@ud plan=compaction-plan:h:v1]
          [%lcm-planned req=@ud plan=lcm-plan:h:v1]
          [%checkpoint-completed req=@ud summary=@t =usage:h:v1 reply=(unit [input-id=input-id:h:v1 body=@t])]
          [%compaction-failed req=@ud err=@t =usage:h:v1]
          [%cancelled req=(unit @ud) calls=(set @t) reason=@t]
          [%forked from=session-id:h:v1 at=@ud req=(unit @ud) calls=(set @t)]
          [%retried ~]
          [%halted reason=@t]
      ==
    +$  session  [log=(list event) next-req=@ud]
    +$  view
      $:  config=session-config:h:v2
          route=(unit [req=@ud =config:h:v1])
          summary=(unit @t)
          items=(list item:h:v1)
          pending=(unit [req=@ud kind=request-kind:h:v1])
          wait=(set @t)
          total=usage:h:v1
          err=(unit @t)
          cancelled=(unit @t)
          origin=(unit [from=session-id:h:v1 at=@ud])
          compaction=(unit compaction-plan:h:v1)
          compact-usage=usage:h:v1
          compact-attempts=@ud
          memory=(map @t @t)
          revision=@ud
          positions=(list @ud)
          lcm=forest:l:v1
          lcm-plan=(unit lcm-plan:h:v1)
          turn=(unit model-settings:h:v2)
          prompt-pinned=$~(| ?)
          prompt-suffix=(unit @t)
      ==
    --
  ++  corpus
    |%
    +$  conversation
      $:  sid=session-id:h:v1
          seen=(list event:h)
          reverse=(list event:h)
          forward=(list event:h)
          incoming=(list event:h)
          view=view:h
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          records=(map @ud record:corpus:v1)
          count=@ud
      ==
    +$  state
      $:  index=index:corpus:v1
          names=(map session-id:h:v1 scope:corpus:v1)
          scopes=(map scope:corpus:v1 conversation)
          next=@uv
          front=(list scope:corpus:v1)
          back=(list scope:corpus:v1)
          queued=(set scope:corpus:v1)
          count=@ud
      ==
    --
  ++  memory
    |%
    +$  job
      $:  sid=@t
          input=@uv
          log=(list event:h)
          stop=(list event:h)
          at=@ud
          sent=@da
          barrier=@ud
          config=config:h:v1
          evidence=(list evidence:memory:v1)
          bytes=@ud
          attempts=@ud
      ==
    +$  pending
      [id=@ud =job config=config:h:v1 barrier=@ud deadline=@da bases=(map @t @ud)]
    +$  dreaming
      [enabled=$~(| ?) due=(unit @da) buffered=(map @t job) last=(unit @da) changes=@ud]
    +$  state
      $:  maintenance=[dreaming=dreaming compactions=(map @t pending)]
          records=(map @t record:memory:v1)
          index=(map @t bucket:memory:v1)
          general=(map @t (list @t))
          revision=@ud
          barrier=@ud
          disabled=(set @t)
          turns=(map @t selection:memory:v1)
          cursors=(map @t (list event:h))
          jobs=(map @ud job)
          queued=(map @t @ud)
          head=@ud
          next=@ud
          pending=(unit pending)
          wake=(unit @da)
          usage=usage:h:v1
          status=@t
      ==
    --
  --
::  The types that changed in state-5: corpus records gained tool names and
::  conversations gained per-scope stats.
++  v4
  |%
  ++  corpus
    |%
    +$  record-kind  ?(%message %context %tool %summary %note)
    +$  scope-stats
      $:  first-sent=(unit @da)
          kinds=(map record-kind @ud)
          roles=(map @t @ud)
          actors=(map @t @ud)
          tools=(map @t @ud)
      ==
    +$  record
      $:  kind=record-kind
          role=@t
          body=@t
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          tool=(unit @t)
      ==
    +$  conversation
      $:  sid=session-id:h:v1
          seen=(list event:h:v3)
          reverse=(list event:h:v3)
          forward=(list event:h:v3)
          incoming=(list event:h:v3)
          view=view:h:v3
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          records=(map @ud record)
          count=@ud
          stats=scope-stats
      ==
    +$  state
      $:  index=index:corpus:v1
          names=(map session-id:h:v1 scope:corpus:v1)
          scopes=(map scope:corpus:v1 conversation)
          next=@uv
          front=(list scope:corpus:v1)
          back=(list scope:corpus:v1)
          queued=(set scope:corpus:v1)
          count=@ud
      ==
    --
  --
::  The types state-6 adds: owner proactivity.
++  v5
  |%
  ++  pv
    |%
    +$  hold  [item=@t what=@t reason=@t check=@da]
    +$  select  [text=@t cites=(list @t) timing=@t]
    +$  outcome  ?(%selected %quiet %invalid %failed)
    +$  decision
      $:  at=@da
          =outcome
          wording=@uvH
          select=(unit select)
          reason=@t
          dropped=@ud
      ==
    +$  origin  [input=@uv sent=@da text=@t]
    +$  pending
      $:  owner=@p
          hash=@uvH
          ids=(set @t)
          wording=@uvH
          at=@da
      ==
    +$  counts
      $:  messages=@ud
          tasks=@ud
          checks=@ud
          skips=(map @tas @ud)
          decisions=(map @tas @ud)
      ==
    +$  state
      $:  on=$~(& ?)
          owner=(unit @p)
          wording=@t
          preferences=@t
          decisions=(list decision)
          holds=(list hold)
          reviewed=(unit [hash=@uvH at=@da])
          running=$~(| ?)
          pending=(unit pending)
          due=@da
          next=@ud
          origins=(map @t origin)
          last-task=(unit @uv)
          waiting=(list waiting)
          =counts
      ==
    +$  key  [id=[p=@p q=@da] time=@da]
    +$  place
      $%  [%channel nest=[kind=@tas ship=@p name=@tas]]
          [%club id=@uv]
      ==
    +$  waiting
      $:  owner=@p
          =place
          =key
          parent=(unit key)
          at=@da
          kind=?(%mention %reply)
      ==
    --
  --
++  v6
  |%
  ++  h
    |%
    +$  hosted-preset  [primary=@t fallbacks=(list model-choice:h:v1)]
    --
  --
::  The types of state-8. A session's own record says whether it requires
::  zero data retention, and its model settings no longer do; the cached
::  view's turn holds that of its first request beside them. The rest are
::  those of the versions before it.
++  v7
  |%
  ++  h
    |%
    +$  model-settings
      $:  fallbacks=(list model-choice:h:v1)
          url=@t
          model=@t
          headers=(list [name=@t value=@t])
          max-context=@ud
      ==
    +$  session-config
      $:  model=(unit model-settings)
          zdr=$~(| ?)
          system=@t
          tools=(list tool-grant:h:v1)
      ==
    +$  event
      $%  [%config-replaced config=session-config]
          [%prompt-pinned pinned=?]
          [%prompt-suffix suffix=@t]
          [%input-admitted =item:h:v1]
          [%input-received input=admitted-input:h:v1]
          [%context-received input-id=input-id:h:v1 body=@t]
          [%command-completed input-id=input-id:h:v1 name=@t body=@t]
          [%memory-set name=@t body=(unit @t)]
          [%llm-requested req=@ud kind=request-kind:h:v1]
          [%llm-routed req=@ud =config:h:v1]
          [%llm-completed req=@ud stop=stop-reason:h:v1 =usage:h:v1 =item:h:v1]
          [%llm-reasoning req=@ud url=@t model=@t data=@t]
          [%llm-failed req=@ud err=@t]
          [%tool-requested call-id=@t name=@t]
          [%tool-requested-2 generation=@ud call-id=@t name=@t]
          [%tool-completed call-id=@t name=@t body=@t]
          [%compaction-completed req=@ud summary=@t]
          [%compaction-planned req=@ud plan=compaction-plan:h:v1]
          [%lcm-planned req=@ud plan=lcm-plan:h:v1]
          [%checkpoint-completed req=@ud summary=@t =usage:h:v1 reply=(unit [input-id=input-id:h:v1 body=@t])]
          [%compaction-failed req=@ud err=@t =usage:h:v1]
          [%cancelled req=(unit @ud) calls=(set @t) reason=@t]
          [%forked from=session-id:h:v1 at=@ud req=(unit @ud) calls=(set @t)]
          [%retried ~]
          [%halted reason=@t]
      ==
    +$  session  [log=(list event) next-req=@ud]
    +$  view
      $:  config=session-config
          route=(unit [req=@ud =config:h:v1])
          summary=(unit @t)
          items=(list item:h:v1)
          pending=(unit [req=@ud kind=request-kind:h:v1])
          wait=(set @t)
          total=usage:h:v1
          err=(unit @t)
          cancelled=(unit @t)
          origin=(unit [from=session-id:h:v1 at=@ud])
          compaction=(unit compaction-plan:h:v1)
          compact-usage=usage:h:v1
          compact-attempts=@ud
          memory=(map @t @t)
          revision=@ud
          positions=(list @ud)
          lcm=forest:l:v1
          lcm-plan=(unit lcm-plan:h:v1)
          turn=(unit [zdr=? =model-settings])
          prompt-pinned=$~(| ?)
          prompt-suffix=(unit @t)
      ==
    --
  ++  corpus
    |%
    +$  conversation
      $:  sid=session-id:h:v1
          seen=(list event:h)
          reverse=(list event:h)
          forward=(list event:h)
          incoming=(list event:h)
          view=view:h
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          records=(map @ud record:corpus:v4)
          count=@ud
          stats=scope-stats:corpus:v4
      ==
    +$  state
      $:  index=index:corpus:v1
          names=(map session-id:h:v1 scope:corpus:v1)
          scopes=(map scope:corpus:v1 conversation)
          next=@uv
          front=(list scope:corpus:v1)
          back=(list scope:corpus:v1)
          queued=(set scope:corpus:v1)
          count=@ud
      ==
    --
  ++  memory
    |%
    +$  job
      $:  sid=@t
          input=@uv
          log=(list event:h)
          stop=(list event:h)
          at=@ud
          sent=@da
          barrier=@ud
          config=config:h:v1
          evidence=(list evidence:memory:v1)
          bytes=@ud
          attempts=@ud
      ==
    +$  pending
      [id=@ud =job config=config:h:v1 barrier=@ud deadline=@da bases=(map @t @ud)]
    +$  dreaming
      [enabled=$~(| ?) due=(unit @da) buffered=(map @t job) last=(unit @da) changes=@ud]
    +$  state
      $:  maintenance=[dreaming=dreaming compactions=(map @t pending)]
          records=(map @t record:memory:v1)
          index=(map @t bucket:memory:v1)
          general=(map @t (list @t))
          revision=@ud
          barrier=@ud
          disabled=(set @t)
          turns=(map @t selection:memory:v1)
          cursors=(map @t (list event:h))
          jobs=(map @ud job)
          queued=(map @t @ud)
          head=@ud
          next=@ud
          pending=(unit pending)
          wake=(unit @da)
          usage=usage:h:v1
          status=@t
      ==
    --
  --
::  The types of state-9. A session's log may hold a context reset. The
::  view is v7's; the rest are those of the versions before it.
++  v8
  |%
  ++  h
    |%
    +$  event
      $%  [%config-replaced config=session-config:h:v7]
          [%prompt-pinned pinned=?]
          [%prompt-suffix suffix=@t]
          [%input-admitted =item:h:v1]
          [%input-received input=admitted-input:h:v1]
          [%context-received input-id=input-id:h:v1 body=@t]
          [%command-completed input-id=input-id:h:v1 name=@t body=@t]
          [%memory-set name=@t body=(unit @t)]
          [%llm-requested req=@ud kind=request-kind:h:v1]
          [%llm-routed req=@ud =config:h:v1]
          [%llm-completed req=@ud stop=stop-reason:h:v1 =usage:h:v1 =item:h:v1]
          [%llm-reasoning req=@ud url=@t model=@t data=@t]
          [%llm-failed req=@ud err=@t]
          [%tool-requested call-id=@t name=@t]
          [%tool-requested-2 generation=@ud call-id=@t name=@t]
          [%tool-completed call-id=@t name=@t body=@t]
          [%compaction-completed req=@ud summary=@t]
          [%compaction-planned req=@ud plan=compaction-plan:h:v1]
          [%lcm-planned req=@ud plan=lcm-plan:h:v1]
          [%checkpoint-completed req=@ud summary=@t =usage:h:v1 reply=(unit [input-id=input-id:h:v1 body=@t])]
          [%compaction-failed req=@ud err=@t =usage:h:v1]
          [%cancelled req=(unit @ud) calls=(set @t) reason=@t]
          [%forked from=session-id:h:v1 at=@ud req=(unit @ud) calls=(set @t)]
          [%retried ~]
          [%halted reason=@t]
          [%context-reset ~]
      ==
    +$  session  [log=(list event) next-req=@ud]
    --
  ++  corpus
    |%
    +$  conversation
      $:  sid=session-id:h:v1
          seen=(list event:h)
          reverse=(list event:h)
          forward=(list event:h)
          incoming=(list event:h)
          view=view:h:v7
          source=(unit input-source:h:v1)
          sent=@da
          author=@t
          records=(map @ud record:corpus:v4)
          count=@ud
          stats=scope-stats:corpus:v4
      ==
    +$  state
      $:  index=index:corpus:v1
          names=(map session-id:h:v1 scope:corpus:v1)
          scopes=(map scope:corpus:v1 conversation)
          next=@uv
          front=(list scope:corpus:v1)
          back=(list scope:corpus:v1)
          queued=(set scope:corpus:v1)
          count=@ud
      ==
    --
  ++  memory
    |%
    +$  job
      $:  sid=@t
          input=@uv
          log=(list event:h)
          stop=(list event:h)
          at=@ud
          sent=@da
          barrier=@ud
          config=config:h:v1
          evidence=(list evidence:memory:v1)
          bytes=@ud
          attempts=@ud
      ==
    +$  pending
      [id=@ud =job config=config:h:v1 barrier=@ud deadline=@da bases=(map @t @ud)]
    +$  dreaming
      [enabled=$~(| ?) due=(unit @da) buffered=(map @t job) last=(unit @da) changes=@ud]
    +$  state
      $:  maintenance=[dreaming=dreaming compactions=(map @t pending)]
          records=(map @t record:memory:v1)
          index=(map @t bucket:memory:v1)
          general=(map @t (list @t))
          revision=@ud
          barrier=@ud
          disabled=(set @t)
          turns=(map @t selection:memory:v1)
          cursors=(map @t (list event:h))
          jobs=(map @ud job)
          queued=(map @t @ud)
          head=@ud
          next=@ud
          pending=(unit pending)
          wake=(unit @da)
          usage=usage:h:v1
          status=@t
      ==
    --
  --
::  The types of state-10. A schedule says whether a run's reply is posted.
++  v9
  |%
  ++  cron
    |%
    +$  pattern
      $:  minutes=(set @ud)
          hours=(set @ud)
          days=(set @ud)
          months=(set @ud)
          weekdays=(set @ud)
          any-day=?
          any-weekday=?
      ==
    +$  job
      $:  kind=?(%prompt %reminder)
          timezone=@t
          destination=@t
          sid=@t
          run-sid=@t
          expression=@t
          pattern=pattern
          prompt=@t
          tools=(list tool-grant:h:v1)
          next=@da
          remaining=(unit @ud)
          state=?(%active %paused %cancelled %complete)
          reason=@t
          last=(unit @uv)
          delivery=?(%announce %none)
      ==
    +$  schedule
      $:  binding=@t
          actor=@t
          hand=@t
          fingerprint=@uvH
          job
      ==
    --
  --
++  v10
  |%
  ++  pv
    |%
    +$  state
      $:  on=$~(& ?)
          owner=(unit @p)
          wording=(unit @t)
          preferences=@t
          decisions=(list decision:pv:v5)
          holds=(list hold:pv:v5)
          reviewed=(unit [hash=@uvH at=@da])
          running=$~(| ?)
          pending=(unit pending:pv:v5)
          due=@da
          next=@ud
          origins=(map @t origin:pv:v5)
          last-task=(unit @uv)
          waiting=(list waiting:pv:v5)
          counts=counts:pv:v5
      ==
    --
  --
--
