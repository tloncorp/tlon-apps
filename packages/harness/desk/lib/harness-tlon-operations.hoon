::  Ship-wide Tlon operations. The adapter owns live grants and receipts;
::  this core reads public native state and builds one effect per invocation.
/-  t=harness-tlon, g=groups-ver, d=channels-ver,
    ct=contacts, meta, n=notes
/-  cite
/+  spec=harness-tlon-tool, io=harness-tlon-io,
    conversation=harness-tlon-conversation-tool, contact=harness-tlon-contact-tool,
    group-tool=harness-tlon-group-tool, policy=harness-tlon-group-policy,
    message=harness-tlon-message-tool, hp=harness-tlon-history-page,
    hist=harness-tlon-history
/+  notes=harness-tlon-notes-tool, inbox=harness-tlon-inbox-tool, club=harness-tlon-club-tool
/+  hooks=harness-tlon-hook-tool, publishing=harness-tlon-publish-tool,
    activity=harness-tlon-activity-tool, channel=harness-tlon-channel-tool,
    section=harness-tlon-section-tool, attachment=harness-tlon-attachment,
    search=harness-tlon-search-tool, invite=harness-tlon-invite-tool,
    bucket=harness-tlon-bucket-tool
/+  migration=harness-tlon-notes-migration, paths=harness-tlon-paths, ht=harness-tools
|_  bowl=bowl:gall
+*  read-path  ~(. paths [our now]:bowl)
::
++  groups
  ^-  groups:v9:g
  ?>  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
  .^(groups:v9:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun)
::
++  group-id  flag-id:spec
++  channel-id  nest-id:spec
::
++  metadata
  |=  [args=json old=data:meta]
  ^-  data:meta
  ?>  (lien `(list @t)`~['title' 'description' 'image' 'cover'] |=(key=@t (has:spec args key)))
  =/  title  (string:spec args 'title' title.old 128)
  ?>  !=('' title)
  ::  Image and cover are a URL or a color, as the app stores them. Empty
  ::  keeps the current value: models fill unused arguments with ''.
  =/  kept
    |=  [key=@t current=@t]
    =/  value  (string:spec args key current 2.048)
    ?:(=('' value) current value)
  :^  title
    (string:spec args 'description' description.old 1.024)
    (kept 'image' image.old)
  (kept 'cover' cover.old)
::
++  channel-permissions
  |=  args=json
  ^-  json
  =/  flag  (flag:spec (required:spec args 'group' 256))
  =/  group  (~(got by groups) flag)
  =/  nest  (group-nest:spec (required:spec args 'channel' 256))
  =/  channel  (~(got by channels.group) nest)
  ?:  =(%notes kind.nest)
    %-  pairs:enjs:format
    :~  ['readers' %a (turn ~(tap in readers.channel) |=(role=@tas [%s role]))]
        ['writers' ~]
        :*  'note'  %s
            'Notes does not have channel writer roles. Native owner/editor membership plus current group read access gates editing; use list_notebook_members.'
        ==
    ==
  =/  =perm:v9:d
    .^(perm:v9:d %gx (channel-permissions:read-path nest))
  =/  roles
    |=  values=(set @tas)
    :-  %a
    %+  turn  ~(tap in values)
    |=  role=@tas
    [%s role]
  %-  pairs:enjs:format
  :~  ['readers' (roles readers.channel)]
      ['writers' (roles writers.perm)]
      ['empty_means_all_members' %b &]
  ==
::
++  profile
  |=  args=json
  ^-  json
  ?>  .^(? %gu /(scot %p our.bowl)/contacts/(scot %da now.bowl)/$)
  =/  who  (ship:spec (string:spec args 'ship' (scot %p our.bowl) 128))
  =/  details=contact:ct
    ?:  =(who our.bowl)
      .^(contact:ct %gx /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/self/contact-1)
    =/  =directory:ct
      .^  directory:ct  %gx
        /(scot %p our.bowl)/contacts/(scot %da now.bowl)/v1/directory/contact-directory-0
      ==
    =/  leaf  (~(got by directory) who)
    (~(uni by mod.leaf) con.leaf)
  %-  pairs:enjs:format
  :~  ['ship' %s (scot %p who)]
      ['profile' (encode:contact details)]
  ==
::
::  Resolve only read targets. An unbound session can still search all chats.
::
++  read-args
  |=  [args=json action=@t here=(unit destination:t)]
  ^-  (each json @t)
  ?>  ?=(%o -.args)
  =/  search  =('search_history' action)
  ?:  &(search (~(has by p.args) 'club'))
    |+'error: invalid_arg(club) use search_club_history with club and query for a group DM'
  ?:  &(search ?=(~ (mole |.((query:hp args)))))
    |+'error: invalid_arg(query) supply 1..128 bytes of nonblank text'
  =/  scope  (argument:spec args 'scope')
  =/  explicit  |((has:spec args 'ship') (has:spec args 'channel'))
  ?:  ?&  search  !explicit  !(has:spec args 'parent')
          |(=(`[%s 'all'] scope) &(?=(~ scope) ?=(~ here)))
      ==
    &+args
  ?:  &(?=(^ scope) |(explicit !=(`[%s 'here'] scope)))
    |+'error: invalid_arg(scope) use here without a target, or all for a cross-chat search'
  ?:  &(!explicit ?=(~ here))
    |+'error: invalid_arg(target) no current Tlon conversation. Supply ship or channel.'
  =?  args  !explicit
    ?>  ?=(^ here)
    =/  to  u.here
    =.  p.args
      ?:  ?=(%dm -.to)  (~(put by p.args) 'ship' [%s (scot %p who.to)])
      (~(put by p.args) 'channel' [%s (nest-id:spec nest.to)])
    =?  p.args  &(?=(^ parent.to) !(has:spec args 'parent'))
      =/  parent
        ?:  ?=(%dm -.to)  (dm-id:hist (need parent.to))
        (scot %da (need parent.to))
      (~(put by p.args) 'parent' [%s parent])
    args
  =/  target  (mole |.((destination:spec args)))
  ?~  target  |+'error: invalid_arg(target) supply one ship or channel and a valid optional parent'
  ?:  |(search =('history' action))  &+args
  =/  valid
    %-  mole
    |.
    =/  id  (required:spec args 'message_id' 256)
    ?:  ?=(%dm -.u.target)  (dm-id:spec id)
    (timestamp:spec id)
  ?~  valid  |+'error: invalid_arg(message_id) supply an exact ID from history'
  &+args
::
++  group-directory
  |=  args=json
  ^-  json
  =/  rows  ~(tap by groups)
  =/  items
    %+  turn  rows
    |=  [flag=[@p @tas] group=group:v9:g]
    =/  seat  (~(get by seats.group) our.bowl)
    =/  roles  ?~(seat ~ ~(tap in roles.u.seat))
    %-  pairs:enjs:format
    :~  ['group' %s (group-id flag)]
        ['member_count' (numb:enjs:format ~(wyt by seats.group))]
        ['my_roles' %a (turn roles |=(role=@tas [%s role]))]
        ['is_admin' %b (admin:policy our.bowl -.flag group)]
        ['title' %s title.meta.group]
        ['privacy' %s privacy.admissions.group]
    ==
  (directory:spec args items)
::
++  channel-directory
  |=  args=json
  ^-  json
  %+  directory:spec  args
  %-  zing
  %+  turn  ~(tap by groups)
  |=  [flag=[@p @tas] group=group:v9:g]
  %+  turn  ~(tap by channels.group)
  |=  [nest=[@tas @p @tas] channel=channel:v9:g]
  %-  pairs:enjs:format
  :~  ['channel' %s (channel-id nest)]
      ['title' %s title.meta.channel]
      ['group' %s (group-id flag)]
      ['group_title' %s title.meta.group]
  ==
::
++  group-details
  |=  [args=json action=@t]
  ^-  json
  ?:  &(=('list_channels' action) !(has:spec args 'group'))  (channel-directory args)
  =/  flag  (flag:spec (required:spec args 'group' 256))
  =/  group  (~(got by groups) flag)
  ?:  =('list_members' action)
    =/  rows  ~(tap by seats.group)
    =/  items
      %+  turn  rows
      |=  [who=@p seat=seat:v9:g]
      =/  admin  |(=(who -.flag) (gth ~(wyt in (~(int in roles.seat) admins.group)) 0))
      %-  pairs:enjs:format
      :~  ['ship' %s (scot %p who)]
          ['roles' %a (turn ~(tap in roles.seat) |=(role=@tas [%s role]))]
          ['admin' %b admin]
          ['joined' %s (scot %da joined.seat)]
      ==
    (directory:spec args items)
  =/  rows  ~(tap by channels.group)
  =/  items
    %+  turn  (scag 100 (slag (offset:spec args) rows))
    |=  [nest=[@tas @p @tas] channel=channel:v9:g]
    %-  pairs:enjs:format
    :~  ['channel' %s (channel-id nest)]
        ['title' %s title.meta.channel]
    ==
  =/  next-offset  (add (offset:spec args) 100)
  =/  more  (gth (lent rows) next-offset)
  %-  pairs:enjs:format
  :~  ['group' %s (group-id flag)]
      ['title' %s title.meta.group]
      ['description' %s description.meta.group]
      ['privacy' %s privacy.admissions.group]
      ['member_count' (numb:enjs:format ~(wyt by seats.group))]
      ['channels' %a items]
      ['has_more' %b more]
      ['next_offset' ?:(more [%s (scot %ud next-offset)] ~)]
  ==
::
::  +citation-arguments: the read action a native reference names, or why it
::  names none
::
::  The citation is model- and user-supplied text. Messenger and
::  forward_message write ids in plain decimal, and a heard cite reaches the
::  model as [citation: <path>], so both are read; anything else around the
::  path is refused rather than searched.
::
++  citation-arguments
  |=  args=json
  ^-  (each json @t)
  |^
  =/  given  (argument:spec args 'citation')
  ?.  ?=([~ %s @] given)  invalid
  ?:  (gth (met 3 p.u.given) 1.024)  invalid
  ?:  =(~ (mole |.((offset:spec args))))  |+unusable-offset
  =/  white  (star (mask ~[' ' '\09' '\0a' '\0d']))
  =/  where=(unit path)
    %+  rush  p.u.given
    ;~  pose
      (ifix [;~(plug white (jest '[citation: ')) ;~(plug (just ']') white)] stap)
      (ifix [white white] stap)
    ==
  ?~  where  invalid
  ?:  ?=(~ u.where)  invalid
  =/  ref  (purse:cite u.where)
  ::  The round trip refuses a ship that +slaw reads but does not print back.
  ?.  &(?=(^ ref) =(u.where (print:cite u.ref)))  invalid
  ?:  ?=(%group -.u.ref)
    =/  target  (group-id flag.u.ref)
    ?.  (named q.flag.u.ref target)  invalid
    &+(pairs:enjs:format ~[['action' %s 'get_group'] ['group' %s target]])
  ?.  ?=(%chan -.u.ref)  invalid
  =/  kind  p.nest.u.ref
  ?.  ?=(?(%chat %diary %heap %notes) kind)  invalid
  =/  target  (channel-id [kind q.nest.u.ref])
  ?.  (named q.q.nest.u.ref target)  invalid
  =/  wer  wer.u.ref
  ?~  wer
    |+'error: that citation names a whole channel, not a post; read the channel with history'
  ?:  =(%notes kind)
    ?.  ?=([%note @ ~] wer)  invalid
    =/  note-id  (id i.t.wer 1.000.000.000)
    ?~  note-id  bad-id
    :-  %&
    %-  pairs:enjs:format
    :~  ['action' %s 'get_note']
        ['notebook' %s (group-id q.nest.u.ref)]
        ['note_id' %s (scot %ud u.note-id)]
        ['offset' %s (scot %ud (offset:spec args))]
    ==
  ?.  ?=([?(%msg %note %curio) @ *] wer)  invalid
  =/  root  (id i.t.wer (dec (bex 128)))
  ?~  root  bad-id
  =/  fields=(list [@t json])
    :~  ['action' %s 'get_message']
        ['channel' %s target]
        ['offset' %s (scot %ud (offset:spec args))]
    ==
  ?~  t.t.wer
    &+(pairs:enjs:format (snoc fields ['message_id' %s (scot %da u.root)]))
  ?^  t.t.t.wer  invalid
  =/  reply  (id i.t.t.wer (dec (bex 128)))
  ?~  reply  bad-id
  :-  %&
  %-  pairs:enjs:format
  %+  weld  fields
  ^-  (list [@t json])
  :~  ['parent' %s (scot %da u.root)]
      ['message_id' %s (scot %da u.reply)]
  ==
  ::
  ++  invalid
    ^-  (each json @t)
    |+'error: not a supported native reference; pass /1/group/~ship/name, /1/chan/<kind>/~ship/name/msg/<post id>[/<reply id>] or /1/chan/notes/~ship/name/note/<note id>, alone or as the whole [citation: ...] text'
  ++  bad-id
    ^-  (each json @t)
    |+'error: the id in that citation is not a valid post, reply or note id; ids are positive decimal numbers'
  ::  +named: whether name is a native name and the read's target fits its
  ::  argument limit
  ::
  ++  named
    |=  [name=@tas target=@t]
    ^-  ?
    &(?=(^ (mole |.((slug:spec name)))) (lte (met 3 target) 256))
  ::  +id: a post, reply or note id, from 1 to limit
  ::
  ++  id
    |=  [value=@ta limit=@ud]
    ^-  (unit @ud)
    =/  number  (decimal:spec value)
    ?.  &(?=(^ number) !=(0 u.number) (lte u.number limit))  ~
    number
  --
::
++  unusable-offset
  'error: offset is not usable here; pass next_offset from an earlier read, or leave offset out'
::
++  stopped
  |=  agent=@tas
  ^-  @t
  (rap 3 'error: native %' agent ' is not running on this ship' ~)
::
++  absent
  |=  kind=@t
  ^-  @t
  (rap 3 'error: this ship has not joined that ' kind '; join it with join_' kind ', or ask for what it says' ~)
::
++  missing
  |=  what=@t
  ^-  @t
  (rap 3 'error: ' what ' is not there; it may have been deleted. Ask for another reference or for the text' ~)
::
::  +resolve: read what a native reference names. The reads it reaches crash
::  on missing data, so each is checked first to say what is missing.
::
++  resolve
  |=  args=json
  ^-  @t
  =/  translated  (citation-arguments args)
  ?:  ?=(%| -.translated)  p.translated
  =*  next  p.translated
  =/  action  (required:spec next 'action' 32)
  ?:  =('get_group' action)
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
      (stopped %groups)
    ?.  (~(has by groups) (flag:spec (required:spec next 'group' 256)))
      (absent 'group')
    (en:json:html (group-details next action))
  ?:  =('get_note' action)  (resolve-note next)
  (resolve-message next)
::
++  resolve-message
  |=  args=json
  ^-  @t
  =/  to  (destination:spec args)
  ?>  ?=(%channel -.to)
  ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)
    (stopped %channels)
  ?.  (available:~(. conversation bowl) to)
    (absent 'channel')
  =/  reader  ~(. message bowl)
  =/  id  (timestamp:spec (required:spec args 'message_id' 256))
  ?~  parent.to
    ?:  =(~ (find-post:reader nest.to id))  (missing 'that post')
    (resolved args to id (get:reader args))
  ?:  =(~ (find-post:reader nest.to u.parent.to))
    (missing 'the post that reply belongs to')
  ?:  =(~ (find-reply:reader nest.to u.parent.to id))  (missing 'that reply')
  (resolved args to id (get:reader args))
::
::  +resolved: the message read, with the channel and the canonical citation
::  it came from
::
++  resolved
  |=  [args=json to=destination:t id=@da read=message:hp]
  ^-  @t
  ?>  ?=(%channel -.to)
  ?.  (chunk-start args text.read)  unusable-offset
  =/  result  (render:~(. message bowl) args read)
  ?>  ?=(%o -.result)
  =/  digits  |=(at=@da (crip (a-co:co at)))
  =/  where=path
    :-  (citation-kind:~(. publishing bowl) kind.nest.to)
    ?~  parent.to  /(digits id)
    /(digits u.parent.to)/(digits id)
  =/  source=(list [@t json])
    :~  ['channel' %s (channel-id nest.to)]
        ['citation' %s (spat (print:cite [%chan nest.to where]))]
        ['parent' ?~(parent.to ~ [%s (scot %da u.parent.to)])]
    ==
  (en:json:html [%o (~(gas by p.result) source)])
::
++  resolve-note
  |=  args=json
  ^-  @t
  =/  flag  (flag:spec (required:spec args 'notebook' 256))
  =/  note-id  (number:spec args 'note_id' 0)
  =/  prefix=path  /(scot %p our.bowl)/notes/(scot %da now.bowl)
  ?.  .^(? %gu (snoc prefix %$))  (stopped %notes)
  ?.  .^(? %gu (weld prefix /joined/(scot %p -.flag)/[+.flag]))
    (absent 'notebook')
  ::  A joined notebook's group can stop letting this ship read it, and the
  ::  notes read below then fails the whole call. The notebook list leaves out
  ::  what this ship cannot read, but asks %groups about group-backed
  ::  notebooks and fails the call when %groups is not running.
  ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
    (stopped %groups)
  ?.  (lien notebooks:~(. notes bowl) |=(item=notebook-summary:n =(flag flag.item)))
    'error: this ship is not allowed to read that notebook; ask for access, or for the text'
  =/  rows=(list note:n)
    .^((list note:n) %gx (weld prefix /v0/notes/(scot %p -.flag)/[+.flag]/noun))
  =/  found  (skim rows |=(item=note:n =(note-id id.item)))
  ?~  found  (missing 'that note')
  ?.  (chunk-start args body-md.i.found)  unusable-offset
  body:(run:~(. notes bowl) args /)
::
::  +chunk-start: whether a chunked read of text can start at offset
::
++  chunk-start
  |=  [args=json text=@t]
  ^-  ?
  =/  offset  (offset:spec args)
  &((lte offset (met 3 text)) (boundary:spec text offset))
::
++  run
  |=  [args=json wire=wire sent=@da]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  action  (required:spec args 'action' 32)
  ?:  =('help' action)  [(help:spec (string:spec args 'topic' '' 32)) ~]
  ?:  (handles:~(. migration bowl) action)  (run:~(. migration bowl) args wire)
  ::  Notes channels use notebook lifecycle operations.
  ?:  &(=('delete_channel' action) =('notes/' (end [3 6] (string:spec args 'channel' '' 256))))
    =/  nest  (group-nest:spec (required:spec args 'channel' 256))
    =/  flag  (flag:spec (required:spec args 'group' 256))
    =/  group  (~(got by groups) flag)
    ?>  &((admin:policy our.bowl -.flag group) (~(has by channels.group) nest))
    ?>  =((required:spec args 'channel' 256) (required:spec args 'confirm' 256))
    =/  notebook  (group-id +.nest)
    =/  request
      %-  pairs:enjs:format
      :~  ['action' %s 'delete_notebook']
          ['notebook' %s notebook]
          ['confirm' %s notebook]
      ==
    (run:~(. notes bowl) request wire)
  ?:  &(=('create_channel' action) =('notes' (string:spec args 'kind' '' 16)))
    ?:  |((has:spec args 'name') !=('' (string:spec args 'description' '' 1.024)))
      :*
        'error: native Notes assigns its own notebook/channel name; omit name and description, then use update_channel for description'
        ~
      ==
    ?>  (has:spec args 'group')
    ?>  ?=(%o -.args)
    (run:~(. notes bowl) [%o (~(put by p.args) 'action' [%s 'create_notebook'])] wire)
  ?:  (handles:~(. hooks bowl) action)
    ?>  ?=([@ @ ~] wire)
    (run:~(. hooks bowl) args /tlon-hooks/[i.t.wire])
  ?:  (handles:~(. publishing bowl) action)  (run:~(. publishing bowl) args wire)
  ?:  &(=('edit_message' action) !(has:spec args 'channel'))
    ['error: native Tlon supports editing channel posts and replies, not DM or group-DM messages' ~]
  ?:  =('get_message' action)  [(en:json:html (read:~(. message bowl) args)) ~]
  ?:  =('history_around' action)  [(en:json:html (around:~(. message bowl) args)) ~]
  ?:  =('resolve_citation' action)  [(resolve args) ~]
  ?:  (handles:~(. notes bowl) action)  (run:~(. notes bowl) args wire)
  ?:  =('activity_inbox' action)  [(en:json:html (read:~(. inbox bowl) args)) ~]
  ?:  (handles:~(. activity bowl) action)  (run:~(. activity bowl) args wire)
  ?:  (handles:~(. channel bowl) action)  (run:~(. channel bowl) args wire sent)
  ?:  (handles:~(. section bowl) action)  (run:~(. section bowl) args wire)
  ?:  (handles:~(. invite bowl) action)  (run:~(. invite bowl) args wire)
  ?:  (handles:~(. bucket bowl) action)  (run:~(. bucket bowl) args wire)
  ?:  (handles:~(. club bowl) action)  (run:~(. club bowl) args wire sent)
  ?:  (handles:~(. group-tool bowl) action)
    (run:~(. group-tool bowl) args wire)
  ?:  =('get_channel_permissions' action)
    [(en:json:html (channel-permissions args)) ~]
  ?:  =('list_dms' action)  [(en:json:html (dms:~(. conversation bowl) args)) ~]
  ?:  &(=('search_history' action) !(has:spec args 'ship') !(has:spec args 'channel'))
    [(en:json:html (run:~(. search bowl) args)) ~]
  ?:  |(=('history' action) =('search_history' action))
    [(en:json:html (history:~(. conversation bowl) args =('search_history' action))) ~]
  ?:  =('get_profile' action)  [(en:json:html (profile args)) ~]
  ?:  =('list_contacts' action)
    ?>  .^(? %gu /(scot %p our.bowl)/contacts/(scot %da now.bowl)/$)
    =/  result  contacts:~(. io bowl)
    ?>  ?=(%a -.result)
    [(en:json:html (directory:spec args p.result)) ~]
  ?:  =('list_groups' action)  [(en:json:html (group-directory args)) ~]
  ?:  |(=('get_group' action) =('list_channels' action) =('list_members' action))
    [(en:json:html (group-details args action)) ~]
  =/  refusal=(unit @t)
    ?.  |(=('send_dm' action) =('send_channel' action))  ~
    =/  composed  (compose:attachment args (destination:spec args))
    ?:(?=(%| -.composed) `p.composed ~)
  ?^  refusal  [(cat 3 'error: ' u.refusal) ~]
  ::  Mutations build one native card; the adapter observes its receipt.
  =/  =card:agent:gall  (mutation args wire sent action)
  [(receipt args action) `card]
::
::  +receipt: a mutation's acknowledgement. Posts sent together differ only
::  in their last id digits, so a reaction quotes the post it landed on: the
::  model can see when a copied id named the wrong one.
++  receipt
  |=  [args=json action=@t]
  ^-  @t
  =/  body
    %-  rap
    :-  3
    :~  'accepted: local Tlon acknowledged '
        action
        '; remote delivery or completion is not confirmed'
    ==
  ?.  =('react' action)  body
  =/  target  text:(get:~(. message bowl) args)
  (rap 3 body '. The post reacted to reads: ' (clip:ht target 200) ~)
::
++  mutation
  |=  [args=json wire=wire sent=@da action=@t]
  ^-  card:agent:gall
  ?:  |(=('edit_message' action) =('delete_message' action))
    (change:~(. message bowl) args wire)
  ?:  |(=('accept_dm' action) =('decline_dm' action))
    =/  who  (ship:spec (required:spec args 'ship' 128))
    =/  invited=(set @p)
      .^((set @p) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/invited/ships)
    ?>  (~(has in invited) who)
    (rsvp:~(. io bowl) wire who =('accept_dm' action))
  ?:  |(=('add_channel_writers' action) =('remove_channel_writers' action))
    =/  flag  (flag:spec (required:spec args 'group' 256))
    =/  group  (~(got by groups) flag)
    ?>  (admin:policy our.bowl -.flag group)
    =/  nest  (nest:spec (required:spec args 'channel' 256))
    ?>  (~(has by channels.group) nest)
    =/  role  (slug:spec (required:spec args 'role' 64))
    ?>  (~(has by roles.group) role)
    =/  act=a-channels:v10:d
      ?:  =('add_channel_writers' action)  [%channel nest %add-writers (silt ~[role])]
      [%channel nest %del-writers (silt ~[role])]
    [%pass wire %agent [our.bowl %channels] %poke %channel-action-2 !>(act)]
  ?:  =('update_profile' action)
    (edit-profile:~(. io bowl) wire (decode:contact args))
  ?:  |(=('add_contact' action) =('remove_contact' action) =('refresh_contact' action))
    =/  who  (ship:spec (required:spec args 'ship' 128))
    =/  act=action:ct
      ?:  =('add_contact' action)  [%page who ~]
      ::  Refreshing subscribes to the peer's profile without adding a contact.
      ?:  =('refresh_contact' action)  [%meet ~[who]]
      [%wipe ~[who]]
    [%pass wire %agent [our.bowl %contacts] %poke %contact-action-1 !>(act)]
  ?:  |(=('react' action) =('unreact' action))
    =/  to  (destination:spec args)
    ?>  (available:~(. conversation bowl) to)
    =/  emoji=(unit @t)
      ?:  =('unreact' action)  ~
      `(required:spec args 'emoji' 64)
    (reaction:~(. io bowl) wire to (required:spec args 'message_id' 256) emoji)
  ?:  |(=('send_dm' action) =('send_channel' action))
    =/  to  (destination:spec args)
    ?>  =(=('send_dm' action) ?=(%dm -.to))
    =/  composed  (compose:attachment args to)
    ?>  ?=(%& -.composed)
    =/  [content=story:v9:d meta=(unit data:meta) blob=(unit @t)]  p.composed
    (publish-story:~(. io bowl) wire to content sent meta blob)
  (group-mutation args wire action)
::
++  group-mutation
  |=  [args=json wire=wire action=@t]
  ^-  card:agent:gall
  =/  flag  (flag:spec (required:spec args 'group' 256))
  ?:  |(=('update_group' action) =('update_channel' action))
    =/  group  (~(got by groups) flag)
    =/  act=a-group:v8:g
      ?:  =('update_group' action)  [%meta (metadata args meta.group)]
      =/  nest  (group-nest:spec (required:spec args 'channel' 256))
      =/  channel  (~(got by channels.group) nest)
      [%channel nest %edit channel(meta (metadata args meta.channel))]
    :*  %pass  wire  %agent  [our.bowl %groups]  %poke  %group-action-4
        !>(`a-groups:v8:g`[%group flag act])
    ==
  ?:  =('invite_to_group' action)
    =/  who  (ship:spec (required:spec args 'ship' 128))
    :*  %pass  wire  %agent  [our.bowl %groups]  %poke  %group-action-4
        !>(`a-groups:v8:g`[%invite flag (silt ~[who]) ~ ~])
    ==
  ?:  =('join_group' action)
    [%pass wire %agent [our.bowl %groups] %poke %group-join !>([flag &])]
  ?:  =('leave_group' action)
    [%pass wire %agent [our.bowl %groups] %poke %group-leave !>(flag)]
  ?>  =('create_channel' action)
  :*  %pass  wire  %agent  [our.bowl %channels]  %poke  %channel-action-2
      !>(`a-channels:v10:d`[%create (channel:policy args flag)])
  ==
--
