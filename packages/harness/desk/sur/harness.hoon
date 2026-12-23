::  harness: types for the head of an on-ship agent harness
::
::    the session log is the state: a closed vocabulary of events,
::    replayed into a view, from which a decider plans the next step.
::    provider codecs translate their wire formats into these nouns.
::
/-  l=harness-lcm, pv=harness-proactivity, hv=harness-ver
|%
+$  session-id  @t
+$  request-kind  ?(%turn %compaction %memory)
+$  stop-reason  ?(%stop %tool-calls %length %error)
::  Meaning of a settled turn, independent of the recipient's wire format.
+$  outcome
  $%  [%reply body=@t]
      ::  A turn that may stay quiet said nothing; nothing is published.
      [%silent reason=@t]
      [%failure reason=@t]
      [%cancelled reason=@t]
  ==
+$  tool-call  [id=@t name=@t args=@t]
::  Plain families retain their noun shape. MCP authority names one server;
::  the old bare %mcp atom stays readable in history, but grants no access.
+$  tool-grant  $@(term $%([%mcp server=@t] [%clay prefix=path]))
+$  search-provider  ?(%brave %searxng)
+$  search-config  [provider=search-provider instance-url=@t]
+$  search-requests  (map [session-id @t] search-provider)
+$  usage  [prompt=@ud completion=@ud]
::  Every model request's tokens in the UTC month that begins at start.
::  Events carry no time, so the month cannot be recounted from the logs.
+$  month-usage  [start=@da =usage]
::  A checkpoint replaces exactly this prefix of the active context. The
::  event-log boundary and digest make its sources recoverable without copying
::  them into a second store. Command identity is absent for automatic work.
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
::  conversation items, independent of any provider's JSON representation
::
+$  item
  $%  [%user body=@t]
      [%assistant body=@t calls=(list tool-call)]
      [%tool call-id=@t name=@t body=@t]
      ::  Provider continuation with reasoning/signatures; not a transcript.
      [%reasoning url=@t model=@t data=@t]
  ==
::  config is data; capabilities absent by default (tools=~)
::
+$  config
  $:  zdr=$~(| ?)       ::  require OpenRouter zero-data-retention routing
      fallbacks=(list model-choice)
      url=@t              ::  inference endpoint
      model=@t
      key=@t              ::  ingress-only; blanked before the config event
      headers=(list [name=@t value=@t])
      system=@t
      max-context=@ud     ::  provider window (catalog or fallback)
      tools=(list tool-grant)
  ==
::  The model part of a config.
::
+$  model-settings
  $:  fallbacks=(list model-choice)
      url=@t
      model=@t
      headers=(list [name=@t value=@t])
      max-context=@ud
  ==
::  What a session stores. A session without model settings of its own uses
::  the defaults' as they are at each request; one with them is pinned. Its
::  requests require zero data retention when .zdr or the defaults do, so a
::  change of model leaves .zdr as it is.
::
+$  session-config
  $:  model=(unit model-settings)
      zdr=$~(| ?)
      system=@t
      tools=(list tool-grant)
  ==
::  The default instructions, as the named files Tlon's System Prompts
::  screen edits. An empty layer is absent, so equal texts compare equal.
::
+$  prompt-name
  $?  %'AGENTS.md'  %'SOUL.md'  %'TOOLS.md'  %'IDENTITY.md'
      %'USER.md'  %'BOOTSTRAP.md'  %'MEMORY.md'
  ==
+$  prompts  (map prompt-name @t)
+$  model-choice  [provider=@t model=@t]
::  The default model and each pinned session's own, as /model names them.
::
+$  model-pins  [default=model-choice pins=(map session-id model-choice)]
::  A local request to set or clear one session's own model, answered with
::  a (each @t @t) on /model-edits/<id>: /model's reply, or its refusal.
::
+$  model-edit  $%([%set =model-choice] [%clear ~])
+$  model-request  [id=@t sid=session-id edit=model-edit]
::  A local request for what a session can be switched to, or for one
::  provider's models, answered with an (each model-catalog @t) on
::  /model-catalogs/<id>: the answer, or why there is none. With no
::  session, or one the head does not have, the defaults apply.
::
+$  catalog-inquiry  $%([%providers ~] [%models provider=@t])
+$  catalog-request  [id=@t sid=(unit session-id) inquiry=catalog-inquiry]
::  A listed model, with its price per token as the provider writes it.
::
+$  catalog-entry  [id=@t name=@t price=(unit [prompt=@t completion=@t])]
::  %providers: those /models <provider> would list in the session, and
::  whether zero data retention applies to it. %models: in the provider's
::  order; .partial when some were cut to stay under the cap, .zdr when
::  only models that meet zero data retention are listed.
::
+$  model-catalog
  $%  [%providers providers=(list @t) zdr=?]
      [%models provider=@t models=(list catalog-entry) partial=? zdr=?]
  ==
+$  hosted-preset  [primary=@t fallbacks=(list model-choice)]
+$  model-contexts  (map @t [identity=@uvH windows=(map @t @ud)])
::  Remote, stateless Streamable HTTP MCP server. Headers are held in
::  agent state and copied only onto requests to this exact endpoint.
::
+$  mcp-server-id  @t
+$  mcp-server
  $:  name=@t
      url=@t
      headers=(list [name=@t value=@t])
      enabled=?
  ==
::  a self-scheduled wakeup: when it fires, prompt enters the session
::
+$  timer  [at=@da every=(unit @dr) prompt=@t]
::  a skill: agent-level knowledge, stored in state (not the desk).
::  the catalog (names + descs) is injected into context when the
::  %skills family is granted; bodies are read on demand
::
+$  skill  [desc=@t body=@t]
::  agent-to-agent over ames: peer-as-tool. identity-based grants;
::  asks land in a durable sandboxed session per peer. the answer
::  crosses the wire; the data doesn't
::
+$  ask-id  @uv
+$  peer-grant
  $:  tools=(list tool-grant)     ::  ~ for strangers
      model=(unit @t)       ::  override; cheap model for low-trust
      budget=@ud            ::  lifetime token cap for their session; 0 = no cap
      inflows=(set @t)      ::  skill names their session may see
  ==
::  the wire protocol: mark %harness-a2a-0, typed and growable
::
+$  a2a
  $%  [%ask id=ask-id kind=%text prompt=@t]
      [%answer id=ask-id result=(each @t @t)]
  ==
::  Separate, versioned discovery mark; older ask/answer peers stay compatible.
+$  peer-access-message
  $%  [%query id=ask-id]
      [%status id=(unit ask-id) grant=(unit peer-grant)]
  ==
+$  peer-access  [grant=(unit peer-grant) checked=@da]
+$  admin-result  [connection=@t payload=@t]
+$  peer-rpc
  $%  [%tools id=ask-id query=@t]
      [%invoke id=ask-id issued=@da name=@t args=@t]
      [%result id=ask-id result=(each @t @t)]
  ==
+$  peer-receipt
  [issued=@da name=@t args=@t sid=session-id result=(unit (each @t @t))]
+$  local-mcp-progress
  [generation=@ud server=mcp-server-id fingerprint=@uv status=@ud body=@t]
::  Every admitted input says where it came from and where a response belongs.
::  %input-admitted remains readable so existing session logs still replay.
::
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
::  the closed event vocabulary, over the shape of a recorded configuration
::
+$  event  (event-of session-config)
++  event-of
  |$  [settings]
  $%  [%config-replaced config=settings]
      [%prompt-pinned pinned=?]
      [%prompt-suffix suffix=@t]
      [%input-admitted =item]
      [%input-received input=admitted-input]
      ::  Bounded source material captured at admission, never a human command.
      [%context-received input-id=input-id body=@t]
      ::  Local command reply, linked to its admitted input; not inference.
      [%command-completed input-id=input-id name=@t body=@t]
      ::  Explicit conversation notes, independent of generated checkpoints.
      ::  A null body unpins a note; the audit history is not erased.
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
      ::  /new: later requests carry no context from before it. Earlier
      ::  events stay in the log, the transcript and the search corpus.
      [%context-reset ~]
  ==
::  a session: the log is the state, newest event first
::
+$  session  [log=(list event) next-req=@ud]
::  derived view, a fold over the log. The fold yields the recorded
::  configuration; readers get it with the defaults filled in, alongside the
::  session's own record.
::
+$  stored-view  (view-of session-config)
+$  view  [own=session-config (view-of config)]
++  view-of
  |$  [settings]
  $:  config=settings
      route=(unit [req=@ud =config])
      summary=(unit @t)
      items=(list item)
      pending=(unit [req=@ud kind=request-kind])
      wait=(set @t)                    ::  async tool calls in flight
      total=usage
      err=(unit @t)
      cancelled=(unit @t)             ::  stopped until new input or retry
      origin=(unit [from=session-id at=@ud])
      compaction=(unit compaction-plan)
      compact-usage=usage
      compact-attempts=@ud
      memory=(map @t @t)              ::  bounded shared reference for this request
      revision=@ud
      positions=(list @ud)            ::  event address parallel to each item
      lcm=forest:l
      lcm-plan=(unit lcm-plan)
      ::  the model settings of the turn under way, from its first request,
      ::  and whether that request required zero data retention
      turn=(unit [zdr=? =model-settings])
      ::  whether the session's instructions are pinned to config.system
      prompt-pinned=$~(| ?)
      ::  session-local instructions appended after live default prompts
      prompt-suffix=(unit @t)
  ==
::  the decider's output
::
+$  step
  $%  [%turn ~]
      [%compact ~]
      [%tools calls=(list tool-call)]
      [%halt reason=@t]
  ==
::  pokes
::
+$  action
  $%  [%new sid=session-id config=session-config]
      [%new-with-suffix sid=session-id config=session-config suffix=@t]
      [%prompt-suffix sid=session-id suffix=@t]
      [%send sid=session-id text=@t]
      [%fork from=session-id to=session-id]
      [%fork-at from=session-id to=session-id at=@ud]
      [%compact sid=session-id]
      [%cancel sid=session-id]
      [%fence sid=session-id]
      ::  One speaker's revocation: their running turn and waiting inputs only.
      [%fence-actor sid=session-id actor=@t]
      [%delete sid=session-id]
      [%retry sid=session-id]
      [%config sid=session-id config=session-config]
      [%timer-set sid=session-id name=@ta in=@dr every=(unit @dr) prompt=@t]
      [%timer-cancel sid=session-id name=@ta]
      [%skill-add name=@t desc=@t body=@t]
      [%skill-del name=@t]
      [%set-key key=@t]
      ::  governance: a human can promote or drop a proposed skill
      ::
      [%commit-skill name=@t]
      [%discard-skill name=@t]
      [%grant =ship grant=peer-grant]
      [%revoke =ship]
      [%peer-config =config]
      [%defaults =config]
      ::  replace one default-instructions layer; empty text clears it
      ::
      [%prompt-set name=prompt-name body=@t]
      [%timezone-set zone=(unit @t)]
      [%timezone-default zone=@t]
      ::  replace the owner proactivity reviewer's wording, which is never
      ::  composed into a conversation; empty text removes it
      ::
      [%proactive-wording body=@t]
      ::  internal: what the Tlon hand noticed for owner proactivity
      ::
      [%proactive-note =note:pv]
      [%mcp-config servers=(list [id=mcp-server-id server=mcp-server])]
      ::  internal: session spawning, sent by the agent to itself
      ::
      [%spawn parent=session-id call-id=@t prompt=@t system=(unit @t)]
      ::  internal: an ask_peer tool call, sent by the agent to itself
      ::
      [%ask-peer sid=session-id call-id=@t =ship prompt=@t]
      [%check-peer sid=session-id call-id=@t =ship]
      [%peer-refresh ~]
      [%admin-call sid=session-id call-id=@t method=@t params=json]
      [%local-mcp sid=session-id call-id=@t]
      [%peer-rpc sid=session-id call-id=@t =ship name=(unit @t) args=@t]
      ::  internal: a rehearse_skill tool call — spawn a rehearsal child
      ::  session that sees the staged skill, to test it before committing
      ::
      [%rehearse sid=session-id call-id=@t name=@t input=@t]
  ==
::  The published %harness-action poke: .action, with the settings records
::  of %new, %new-with-suffix and %config in their published shape, whose
::  zero data retention is part of the model settings. %harness-action-1
::  carries .action. The excluded variants come last, so a clam tests the
::  three published ones first.
::
+$  action-0
  $%  [%new sid=session-id config=session-config:h:v2:hv]
      [%new-with-suffix sid=session-id config=session-config:h:v2:hv suffix=@t]
      [%config sid=session-id config=session-config:h:v2:hv]
      $<(?(%new %new-with-suffix %config) action)
  ==
::  Generation-fenced internal dispatch. Legacy action pokes remain readable.
+$  effect  [generation=@ud act=action]
::  facts
::
+$  update
  $%  [%event sid=session-id =event]
  ==
--
