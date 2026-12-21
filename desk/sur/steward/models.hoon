::  steward models: a bot's default and pinned models, mirrored to its
::  owner, and a change to one conversation's model relayed to the bot
::
|%
::  $choice: a model as the bot's harness names it. both fields are
::  opaque here
::
::    .provider: the harness's provider name
::    .model: the model id within that provider
::
+$  choice  [provider=@t model=@t]
::  $models: what a bot answers with
::
::    .default: the model a conversation with none of its own uses
::    .pinned: per conversation address, as the bot's harness writes it,
::      the model pinned there
::    .partial: the bot left some pinned conversations out to stay under
::      the cap, so an address missing from .pinned is unknown rather
::      than following .default
::
+$  models  [default=choice pinned=(map @t choice) partial=?]
+$  request-id  @uv
::  $state: .entries holds the local projection under our ship and each
::  trusted bot's under that bot. an absent entry means never synced
::
::    .rewatch: per trusted bot whose models watch was nacked or kicked,
::    the count of consecutive retries and when the armed one wakes. a
::    wake for any other time is stale and ignored. cleared by a positive
::    watch-ack or an untrust
::    .unacked: per bot, the ids of the commands sent on its command wire
::    whose poke has not been acked, oldest first. acks arrive on that
::    wire in the order the pokes left, so each settles the oldest
::
+$  state
  $:  entries=(map ship models)
      rewatch=(map ship [attempt=@ud wake=@da])
      unacked=(map ship (qeu request-id))
  ==
::  $edit: set or clear the model pinned to one conversation
::
+$  edit
  $%  [%set address=@t =choice]
      [%clear address=@t]
  ==
::  $error: why an edit was not applied
::
::    %invalid: over the limits, or an answer over them
::    %refused: the harness turned it down, as .message says
::    %harness-offline: no harness was listening on the bot
::    %unsupported: the bot did not take the command: its desk predates
::      the module, or it has another owner
::    %expired: the command reached the bot too long after it was sent
::
+$  error  ?(%invalid %refused %harness-offline %unsupported %expired)
::  $body: the bot's verdict. an %ok .message is a warning, '' for none
::
+$  body
  $%  [%ok message=@t]
      [%error type=error message=@t]
  ==
::  $action: local only
::
::    %project: the harness replaces this ship's entry
::    %edit: a client asks the owner to relay .edit to .bot
::    %finalize: the harness answers command .id for .requester
::
+$  action
  $%  [%project =models]
      [%edit id=request-id bot=ship =edit]
      [%finalize id=request-id requester=ship =body]
  ==
::  $command: an edit on its way from the owner to its bot, with the
::  owner's time as it left
::
+$  command  [id=request-id sent=@da =edit]
::  $dispatch: an edit handed to the bot's harness, with the owner that
::  sent it
::
+$  dispatch  [id=request-id requester=ship =edit]
::  $response: the bot's answer to one command, poked bot to owner and
::  given owner to client
::
+$  response  [id=request-id =body]
::  $update: a ship's own entry, or its absence
::
+$  update
  $%  [%set =ship =models]
      [%gone =ship]
  ==
++  v1  .
--
