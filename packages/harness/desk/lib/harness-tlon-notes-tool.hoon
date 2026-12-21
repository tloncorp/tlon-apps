::  Native Notes, including explicitly confirmed inert public snapshots.
/-  n=notes, g=groups-ver
/+  spec=harness-tlon-tool, hp=harness-tlon-history-page,
    publish-html=harness-tlon-publish-html, imports=harness-tlon-notes-import,
    policy=harness-tlon-group-policy
|_  bowl=bowl:gall
::
++  handles
  |=  action=@t
  ?:  (targets-note action)  &
  =/  actions=(list @t)
    :~  'list_notebooks'
        'list_notebook_invites'
        'get_notebook'
        'list_notebook_members'
        'list_folders'
        'list_notes'
        'search_notes'
        'create_notebook'
        'rename_notebook'
        'delete_notebook'
        'set_notebook_visibility'
        'invite_to_notebook'
        'join_notebook'
        'leave_notebook'
        'accept_notebook_invite'
        'decline_notebook_invite'
        'create_folder'
        'rename_folder'
        'move_folder'
        'delete_folder'
        'create_note'
        'list_published_notes'
        'plan_notes_import'
        'import_notes'
    ==
  (lien actions |=(value=@t =(value action)))
::
++  targets-note
  |=  action=@t
  ?|  ?=(?(%'get_note' %'note_revisions' %'get_note_publication') action)
      ?=(?(%'edit_note' %'rename_note' %'move_note' %'delete_note' %'restore_note') action)
      ?=(?(%'publish_note' %'unpublish_note') action)
  ==
::
++  id
  |=  flag=flag:n
  (rap 3 (scot %p ship.flag) '/' name.flag ~)
::
++  mutates
  |=  action=@t
  =/  reads=(list @t)
    :~  'list_notebooks'
        'list_notebook_invites'
        'get_notebook'
        'list_notebook_members'
        'list_folders'
        'list_notes'
        'search_notes'
        'get_note'
        'note_revisions'
        'list_published_notes'
        'get_note_publication'
        'plan_notes_import'
    ==
  &((handles action) !(lien reads |=(item=@t =(item action))))
::
++  groups
  ^-  groups:v9:g
  .^(groups:v9:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun)
::
++  readers
  |=  args=json
  ^-  (set @tas)
  =/  value  (need (de:json:html (string:spec args 'readers' '[]' 4.096)))
  ?>  &(?=(%a -.value) (lte (lent p.value) 64))
  =/  rows  (turn p.value |=(item=json (slug:spec (so:dejs:format item))))
  =/  roles  (silt rows)
  ?>  =((lent rows) ~(wyt in roles))
  roles
::
++  affiliations
  |=  flag=flag:n
  ^-  (list [flag=flag:n channel=channel:v9:g])
  %+  murn  ~(tap by groups)
  |=  [group-flag=flag:n group=group:v9:g]
  =/  channel  (~(get by channels.group) [%notes flag])
  ?~  channel  ~
  `[group-flag u.channel]
::
++  created
  |=  [args=json item=notebook-summary:n]
  =/  linked  (has:spec args 'group')
  =/  verified
    ?.  linked  &
    =/  group-flag  (flag:spec (required:spec args 'group' 256))
    =/  rows  (affiliations flag.item)
    %+  lien  rows
    |=  row=[flag=flag:n channel=channel:v9:g]
    &(=(group-flag flag.row) =((readers args) readers.channel.row))
  %-  pairs:enjs:format
  :~  ['status' %s ?:(verified 'saved' 'uncertain')]
      ['notebook' %s (id flag.item)]
      ['root_folder_id' %s (scot %ud +(id.notebook.item))]
      ['channel' ?:(linked [%s (cat 3 'notes/' (id flag.item))] ~)]
      ['group_listing_verified' %b &(linked verified)]
      :-  'note'
      :-  %s
      ?:  verified  'Native Notes creation confirmed.'
      'Notebook created; group listing/readers are not yet verified. Inspect get_notebook before writing; do not repeat creation.'
  ==
::
++  run-import
  |=  [args=json flag=flag:n prefix=path suffix=path wire=wire plan=?]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  parsed  (tree:imports args)
  ?:  ?=(%| -.parsed)  [p.parsed ~]
  =/  folder  (number:spec args 'folder_id' 0)
  =/  folders  (live-folders prefix suffix)
  ?.  (lien folders |=(item=folder:n =(folder id.item)))
    ?:  =(ship.flag our.bowl)  [missing-folder ~]
    ['error: not_found(folder) in the local copy. Check list_folders and plan again.' ~]
  =/  notes  (live-notes prefix suffix)
  ::  The plan token binds the tree to the current destination contents.
  =/  revision  (scot %uv (sham [%notes-import flag folder folders notes p.parsed]))
  =/  confirm  (rap 3 (id flag) '/folder/' (scot %ud folder) ~)
  ?:  plan  (run-plan-import p.parsed revision confirm)
  ?>  =(revision (required:spec args 'revision' 128))
  ?>  =(confirm (required:spec args 'confirm' 384))
  (send wire [%notebook flag %batch-import-tree folder p.parsed])
::
++  deletion-confirmed
  |=  args=json
  ^-  ?
  =/  action  (required:spec args 'action' 32)
  ?.  |(=('delete_notebook' action) =('delete_channel' action))  |
  =/  flag
    ?:  =('delete_notebook' action)  (flag:spec (required:spec args 'notebook' 256))
    =/  nest  (group-nest:spec (required:spec args 'channel' 256))
    ?>  =(%notes kind.nest)
    +.nest
  !(lien notebooks |=(item=notebook-summary:n =(flag flag.item)))
::
::  +notebooks: the notebooks this ship can read
::
++  notebooks
  ^-  (list notebook-summary:n)
  .^  (list notebook-summary:n)  %gx
    /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0/notebooks/noun
  ==
::
++  publication-confirmed
  |=  args=json
  ^-  ?
  =/  action  (required:spec args 'action' 32)
  ?>  |(=('publish_note' action) =('unpublish_note' action))
  =/  flag  (flag:spec (required:spec args 'notebook' 256))
  =/  note-id  (number:spec args 'note_id' 0)
  =/  rows=(list published-record:n)
    .^  (list published-record:n)  %gx
      /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0/published/notes-published
    ==
  =/  visible  (lien rows |=(item=published-record:n &(=(flag flag.item) =(note-id note-id.item))))
  =(visible =('publish_note' action))
::
++  notebook-json
  |=  item=notebook-summary:n
  %-  pairs:enjs:format
  :~  ['notebook' %s (id flag.item)]
      ['title' %s title.notebook.item]
      ['root_folder_id' %s (scot %ud +(id.notebook.item))]
      ['visibility' %s visibility.item]
  ==
::
++  chunk
  |=  [args=json body=@t]
  ^-  json
  =/  start  (offset:spec args)
  =/  total  (met 3 body)
  ?>  (lte start total)
  ?>  (boundary:spec body start)
  =/  rest  (rsh [3 start] body)
  =/  text  (clip-text:hp rest 2.000)
  =/  next-offset  (add start (met 3 text))
  %-  pairs:enjs:format
  :~  ['text' %s text]
      ['total_bytes' (numb:enjs:format total)]
      ['next_offset' ?:((lth next-offset total) [%s (scot %ud next-offset)] ~)]
  ==
::
++  run
  |=  [args=json wire=wire]
  ^-  [body=@t effect=(unit card:agent:gall)]
  ?.  .^(? %gu /(scot %p our.bowl)/notes/(scot %da now.bowl)/$)
    [(stopped:spec %notes) ~]
  =/  action  (required:spec args 'action' 32)
  ?:  &((targets-note action) !=(`& (mole |.((gth (number:spec args 'note_id' 0) 0)))))
    =/  source  ?:(=('get_note_publication' action) 'list_published_notes' 'list_notes')
    [(cat 3 'error: invalid_arg(note_id) supply a positive decimal string from ' source) ~]
  ?:  =('search_notes' action)
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
      [(stopped:spec %groups) ~]
    =/  needle  (mole |.((query:hp args)))
    ?~  needle  ['error: invalid_arg(query) supply 1..128 bytes of nonblank text' ~]
    =/  books  notebooks
    ?.  (has:spec args 'notebook')  [(search-notes args u.needle books) ~]
    =/  target  (mole |.((flag:spec (required:spec args 'notebook' 256))))
    ?~  target
      ['error: invalid_arg(notebook) copy ~ship/name from list_notebooks or omit notebook to search all readable notebooks' ~]
    =.  books  (skim books |=(item=notebook-summary:n =(u.target flag.item)))
    ?~  books  [(absent:spec 'notebook') ~]
    [(search-notes args u.needle books) ~]
  ?:  =('list_published_notes' action)
    (run-published args)
  ?:  =('list_notebooks' action)
    (run-notebooks args)
  ?:  =('list_notebook_invites' action)
    (run-invites args)
  =/  target=(unit flag:n)
    ?:  =('create_notebook' action)  `[our.bowl %unused]
    (mole |.((flag:spec (required:spec args 'notebook' 256))))
  ?~  target
    =/  source
      ?+  action  'list_notebooks'
        %'join_notebook'  'the shared notebook link or the requester'
        ?(%'accept_notebook_invite' %'decline_notebook_invite')  'list_notebook_invites'
      ==
    [(cat 3 'error: invalid_arg(notebook) copy the exact ~ship/name from ' source) ~]
  =/  =flag:n  u.target
  =/  prefix=path  /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0
  =/  suffix=path  /(scot %p ship.flag)/[name.flag]
  ?:  =('get_note_publication' action)
    (run-publication args flag)
  =/  refusal=(unit @t)
    =/  check-write
      ?|  ?=(?(%'create_folder' %'move_folder' %'delete_folder') action)
          ?=(?(%'create_note' %'edit_note' %'delete_note') action)
      ==
    ?:  &(!check-write !=('import_notes' action) (mutates action))  ~
    ::  A joined notebook can lose its group read grant. Only the notebook
    ::  directory filters those books before a per-notebook read can fail.
    =/  root=path  /(scot %p our.bowl)/notes/(scot %da now.bowl)
    ?.  .^(? %gu (weld root (weld /joined suffix)))  `(absent:spec 'notebook')
    ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
      `(stopped:spec %groups)
    ?.  (lien notebooks |=(item=notebook-summary:n =(flag flag.item)))
      `'error: this ship is not allowed to read that notebook; ask for access, or for the text'
    ?.  check-write  ~
    (write-error args action prefix suffix =(ship.flag our.bowl))
  ?^  refusal  [u.refusal ~]
  ?:  &(=('get_note' action) ?=(~ (mole |.((offset:spec args)))))
    ['error: invalid_arg(offset) copy the decimal string next_offset from get_note or omit it to start at the beginning' ~]
  ?:  &(=('edit_note' action) !(has:spec args 'revision'))
    ['error: missing required argument "revision"; copy the current revision from get_note' ~]
  ?:  ?&  ?=(?(%'edit_note' %'get_note') action)
          (has:spec args 'revision')
          ?=(~ (mole |.((number:spec args 'revision' 0))))
      ==
    ['error: invalid_arg(revision) use the current decimal string from get_note for edits or one from note_revisions for archived reads' ~]
  ?:  &(=('edit_note' action) !(has:spec args 'text'))
    ['error: missing required argument "text"; supply the full replacement Markdown' ~]
  ?:  &(=('edit_note' action) ?=(~ (mole |.((string:spec args 'text' '' 16.384)))))
    ['error: invalid_arg(text) supply the full replacement Markdown as a string up to 16384 bytes' ~]
  ?:  |(=('plan_notes_import' action) =('import_notes' action))
    (run-import args flag prefix suffix wire =('plan_notes_import' action))
  ?:  =('get_notebook' action)
    (run-notebook flag prefix suffix)
  ?:  =('list_notebook_members' action)
    (run-members args prefix suffix)
  ?:  =('list_folders' action)
    (run-folders args prefix suffix)
  ?:  =('list_notes' action)
    (run-notes args prefix suffix)
  =/  refusal=(unit @t)
    ?.  |(=('restore_note' action) =('note_revisions' action))  ~
    (revision-error args flag prefix suffix =('restore_note' action))
  ?^  refusal  [u.refusal ~]
  ?:  |(=('get_note' action) =('note_revisions' action))
    (run-note args action prefix suffix)
  (send wire (mutation args action flag prefix suffix))
::
::  Native Notes reports mutation outcomes through the request subscription.
++  send
  |=  [wire=wire command=a-notes:n]
  ^-  [body=@t effect=(unit card:agent:gall)]
  ?>  ?=([@ @ ~] wire)
  =/  request-id=@uv  (slav %uv i.t.wire)
  :*  'pending: awaiting native Notes result'
      :-  ~
      :*  %pass  wire  %agent  [our.bowl %notes]  %poke  %notes-action-1
          !>(`action:v1:n`[request-id command])
      ==
  ==
::
::  An empty archive can mean a new note or a deleted one. Check the
::  live notes first, even if a subscriber still has cached revisions.
::
++  revision-error
  |=  [args=json flag=flag:n prefix=path suffix=path restore=?]
  ^-  (unit @t)
  ?.  (lien notebooks |=(book=notebook-summary:n =(flag flag.book)))
    `'error: cannot read this notebook to check its revisions'
  =/  nid  (number:spec args 'note_id' 0)
  ?>  (gth nid 0)
  =/  live=(list note:n)
    .^((list note:n) %gx (weld prefix (weld /notes (weld suffix /noun))))
  ?.  (lien live |=(item=note:n =(nid id.item)))
    `'error: note not found. Deletion removes all revisions. Only live notes can be restored.'
  ?.  restore  ~
  ?.  (has:spec args 'revision')  `'error: choose a revision from note_revisions'
  =/  wanted  (number:spec args 'revision' 0)
  =/  history=(list note-revision:n)
    .^  (list note-revision:n)  %gx
      (weld prefix (weld /note-history (weld suffix /(scot %ud nid)/noun)))
    ==
  ?:  (lien history |=(item=note-revision:n =(wanted rev.item)))  ~
  `'error: revision not archived. Choose a revision from note_revisions.'
::
++  run-plan-import
  |=  [tree=(list import-node:n) revision=@t confirm=@t]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  sizes  (sizes:imports tree)
  =/  preview
    %-  pairs:enjs:format
    :~  ['revision' %s revision]
        ['notes' (numb:enjs:format notes.sizes)]
        ['folders' (numb:enjs:format folders.sizes)]
        ['body_bytes' (numb:enjs:format bytes.sizes)]
        ['confirm' %s confirm]
        :*  'note'  %s
            'Adds new items without overwriting existing items. Confirm this exact tree and destination. Never repeat an uncertain import automatically.'
        ==
    ==
  [(en:json:html preview) ~]
::
++  run-published
  |=  args=json
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows=(list published-record:n)
    .^  (list published-record:n)  %gx
      /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0/published/notes-published
    ==
  =/  items
    %+  turn  rows
    |=  item=published-record:n
    %-  pairs:enjs:format
    :~  ['notebook' %s (id flag.item)]
        ['note_id' %s (scot %ud note-id.item)]
        ['public_path' %s (rap 3 '/notes/pub/' (id flag.item) '/' (scot %ud note-id.item) ~)]
    ==
  [(en:json:html (directory:spec args items)) ~]
::
++  run-notebooks
  |=  args=json
  ^-  [body=@t effect=(unit card:agent:gall)]
  [(en:json:html (directory:spec args (turn notebooks notebook-json))) ~]
::
++  run-invites
  |=  args=json
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows=(list invite-record:n)
    .^((list invite-record:n) %gx /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0/invites/noun)
  =/  items
    %+  turn  rows
    |=  item=invite-record:n
    %-  pairs:enjs:format
    :~  ['notebook' %s (id flag.item)]
        ['title' %s title.invite-info.item]
        ['from' %s (scot %p from.invite-info.item)]
    ==
  [(en:json:html (directory:spec args items)) ~]
::
++  run-publication
  |=  [args=json flag=flag:n]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  note-id  (number:spec args 'note_id' 0)
  ?>  (gth note-id 0)
  =/  rows=(list published-record:n)
    .^  (list published-record:n)  %gx
      /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0/published/notes-published
    ==
  =/  visible
    %+  lien
      rows
    |=(item=published-record:n &(=(flag flag.item) =(note-id note-id.item)))
  =/  publication
    %-  pairs:enjs:format
    :~  ['published' %b visible]
        :*  'public_path'
            ?:(visible [%s (rap 3 '/notes/pub/' (id flag) '/' (scot %ud note-id) ~)] ~)
        ==
        :*  'note'  %s
            'Public HTML is a snapshot, not live Markdown. Unpublishing cannot erase copies or caches held by other people.'
        ==
    ==
  [(en:json:html publication) ~]
::
++  run-notebook
  |=  [flag=flag:n prefix=path suffix=path]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  item=notebook-detail:n
    .^(notebook-detail:n %gx (weld prefix (weld /notebook (weld suffix /noun))))
  =/  linked  (affiliations flag)
  =/  links
    %+  turn  linked
    |=  row=[flag=flag:n channel=channel:v9:g]
    %-  pairs:enjs:format
    :~  ['group' %s (id flag.row)]
        ['readers' %a (turn ~(tap in readers.channel.row) |=(role=@tas [%s role]))]
    ==
  =/  base  (notebook-json item)
  ?>  ?=(%o -.base)
  =/  body  (en:json:html [%o (~(put by p.base) 'group_channels' [%a links])])
  ?>  (lte (met 3 body) 23.000)
  [body ~]
::
++  run-members
  |=  [args=json prefix=path suffix=path]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows=(list member-record:n)
    .^((list member-record:n) %gx (weld prefix (weld /members (weld suffix /noun))))
  =/  items
    %+  turn  rows
    |=  item=member-record:n
    (pairs:enjs:format ~[['ship' %s (scot %p ship.item)] ['role' %s role.item]])
  [(en:json:html (directory:spec args items)) ~]
::
++  live-folders
  |=  [prefix=path suffix=path]
  .^((list folder:n) %gx (weld prefix (weld /folders (weld suffix /noun))))
::
++  live-notes
  |=  [prefix=path suffix=path]
  .^((list note:n) %gx (weld prefix (weld /notes (weld suffix /noun))))
::
++  run-folders
  |=  [args=json prefix=path suffix=path]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows  (live-folders prefix suffix)
  =/  items
    %+  turn  rows
    |=  folder=folder:n
    %-  pairs:enjs:format
    :~  ['folder_id' %s (scot %ud id.folder)]
        ['name' %s name.folder]
        :*  'parent_folder_id'
            ?~(parent-folder-id.folder ~ [%s (scot %ud u.parent-folder-id.folder)])
        ==
    ==
  [(en:json:html (directory:spec args items)) ~]
::
++  run-notes
  |=  [args=json prefix=path suffix=path]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows  (live-notes prefix suffix)
  [(en:json:html (directory:spec args (turn rows note-json))) ~]
::
++  note-json
  |=  note=note:n
  ^-  json
  %-  pairs:enjs:format
  :~  ['note_id' %s (scot %ud id.note)]
      ['title' %s title.note]
      ['folder_id' %s (scot %ud folder-id.note)]
      ['revision' %s (scot %ud revision.note)]
  ==
::
++  matching
  |=  [needle=@t note=note:n]
  ^-  ?
  =/  contains  |=(text=@t ?=(^ (find (trip needle) (cass (trip text)))))
  |((contains title.note) (contains body-md.note))
::
::  The cursor counts books as well as notes, including empty notebooks.
::  Only read the current, access-filtered directory on each call.
++  search-notes
  |=  [args=json needle=@t books=(list notebook-summary:n)]
  ^-  @t
  =/  scope  (sham [%notes-search needle (turn books |=(b=notebook-summary:n flag.b))])
  =/  position
    %-  mole
    |.
    ^-  [@ud @ud]
    =/  token  (string:spec args 'cursor' '' 256)
    ?:  =('' token)  [0 0]
    =/  page  ;;([key=@uv book=@ud note=@ud] (cue (slav %uv token)))
    ?>  =(scope key.page)
    [book.page note.page]
  ?~  position
    'error: invalid_arg(cursor) use next_cursor from the same query and notebook or omit cursor to restart'
  =/  [index=@ud skip=@ud]  u.position
  =.  books  (slag index books)
  =/  prefix=path  /(scot %p our.bowl)/notes/(scot %da now.bowl)/v0
  =|  hits=(list json)
  =|  scanned=@ud
  =|  bytes=@ud
  =|  rows=(list note:n)
  =/  book=@t  ''
  |-
  ^-  @t
  =/  more  |(?=(^ books) ?=(^ rows))
  ?:  |(!more (gte scanned 64) (gte bytes 16.000))
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['items' %a (flop hits)]
        ['has_more' %b more]
        ['next_cursor' ?:(more [%s (scot %uv (jam [scope index skip]))] ~)]
    ==
  ?~  rows
    ?>  ?=(^ books)
    =/  flag  flag.i.books
    =/  all  (live-notes prefix /(scot %p ship.flag)/[name.flag])
    =/  tail  (slag skip all)
    %=  $
      books  t.books
      book  (id flag)
      rows  tail
      scanned  +(scanned)
      index  ?~(tail +(index) index)
      skip  ?~(tail 0 skip)
    ==
  =?  index  ?=(~ t.rows)  +(index)
  =.  skip  ?~(t.rows 0 +(skip))
  =.  scanned  +(scanned)
  ?.  (matching needle i.rows)  $(rows t.rows)
  =/  row  (note-json i.rows(title (clip-text:hp title.i.rows 512)))
  ?>  ?=(%o -.row)
  =.  p.row  (~(put by p.row) 'notebook' [%s book])
  $(rows t.rows, hits [row hits], bytes (add bytes (met 3 (en:json:html row))))
::
++  run-note
  |=  [args=json action=@t prefix=path suffix=path]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  note-id  (number:spec args 'note_id' 0)
  ?>  (gth note-id 0)
  ?:  =('note_revisions' action)
    =/  rows=(list note-revision:n)
      .^  (list note-revision:n)  %gx
        (weld prefix (weld /note-history (weld suffix /(scot %ud note-id)/noun)))
      ==
    =/  items
      %+  turn  rows
      |=  revision=note-revision:n
      %-  pairs:enjs:format
      :~  ['revision' %s (scot %ud rev.revision)]
          ['title' %s title.revision]
          ['author' %s (scot %p author.revision)]
          ['at' %s (scot %da at.revision)]
      ==
    [(en:json:html (directory:spec args items)) ~]
  ::  The exact note scry fails on a miss. The directory includes the body.
  =/  rows  (live-notes prefix suffix)
  =/  current  (skim rows |=(item=note:n =(note-id id.item)))
  ?~  current  [(missing:spec 'that note') ~]
  =/  =note:n  i.current
  ?:  (has:spec args 'revision')
    =/  revision  (number:spec args 'revision' 0)
    =/  rows=(list note-revision:n)
      .^  (list note-revision:n)  %gx
        (weld prefix (weld /note-history (weld suffix /(scot %ud note-id)/noun)))
      ==
    =/  found  (skim rows |=(item=note-revision:n =(revision rev.item)))
    ?~  found  [(missing:spec 'that revision') ~]
    ?^  error=(chunk-error:spec args body-md.i.found)  [u.error ~]
    =/  result
      %-  pairs:enjs:format
      :~  ['note_id' %s (scot %ud note-id)]
          ['revision' %s (scot %ud revision)]
          ['title' %s title.i.found]
          ['body' (chunk args body-md.i.found)]
      ==
    [(en:json:html result) ~]
  ?^  error=(chunk-error:spec args body-md.note)  [u.error ~]
  =/  result
    %-  pairs:enjs:format
    :~  ['note_id' %s (scot %ud note-id)]
        ['revision' %s (scot %ud revision.note)]
        ['title' %s title.note]
        ['folder_id' %s (scot %ud folder-id.note)]
        ['body' (chunk args body-md.note)]
    ==
  [(en:json:html result) ~]
::
++  missing-folder
  'error: not_found(folder). Use list_folders or get_notebook to find a folder_id.'
::
::  Walk up from the proposed parent. Bound the walk even for a damaged tree.
++  move-error
  |=  [folders=(list folder:n) fid=@ud parent=@ud]
  ^-  (unit @t)
  =/  parents  (malt (turn folders |=(f=folder:n [id.f parent-folder-id.f])))
  =/  left  (lent folders)
  |-
  ?:  |(=(fid parent) =(0 left))
    `'error: cycle. A folder cannot move into itself or one of its descendants.'
  =/  next  (~(get by parents) parent)
  ?~  next  `'error: not_found(folder). Choose an existing new_parent from list_folders.'
  ?~  u.next  ~
  $(parent u.u.next, left (dec left))
::
::  A remote host can acknowledge a write before its update reaches this
::  ship. Only the host's directory can rule out a note or folder change.
++  write-error
  |=  [args=json action=@t prefix=path suffix=path local=?]
  ^-  (unit @t)
  ?:  |(=('edit_note' action) =('delete_note' action))
    =/  nid  (number:spec args 'note_id' 0)
    ?>  (gth nid 0)
    ?:  &(=('delete_note' action) !=(`[%s (scot %ud nid)] (argument:spec args 'confirm')))
      `'error: confirmation_mismatch. To delete a note, confirm must match note_id exactly.'
    ?.  local  ~
    ?:  (lien (live-notes prefix suffix) |=(item=note:n =(nid id.item)))  ~
    `'error: not_found(note). The note may have been deleted. Check list_notes.'
  =/  fid  (number:spec args 'folder_id' 0)
  ?>  (gth fid 0)
  ?.  local  ~
  =/  folders  (live-folders prefix suffix)
  =/  found  (skim folders |=(item=folder:n =(fid id.item)))
  ?~  found  `missing-folder
  ?:  =('move_folder' action)
    (move-error folders fid (number:spec args 'new_parent' 0))
  ?.  =('delete_folder' action)  ~
  ?~  parent-folder-id.i.found  `'error: the root folder cannot be deleted.'
  ?:  =('true' (string:spec args 'recursive' 'false' 5))  ~
  ?:  ?|  (lien folders |=(item=folder:n =(`fid parent-folder-id.item)))
          (lien (live-notes prefix suffix) |=(item=note:n =(fid folder-id.item)))
      ==
    `'error: folder_not_empty. Move contents or authorize deleting them with recursive="true".'
  ~
::
++  mutation
  |=  [args=json action=@t flag=flag:n prefix=path suffix=path]
  ^-  a-notes:n
  ?:  =('create_notebook' action)
    =/  title  (required:spec args 'title' 128)
    ?.  (has:spec args 'group')
      ?>  !(has:spec args 'readers')
      [%create-notebook title]
    =/  group-flag=flag:n  (flag:spec (required:spec args 'group' 256))
    =/  group  (~(got by groups) group-flag)
    ?>  (admin:policy our.bowl ship.group-flag group)
    =/  allowed  (readers args)
    ?>  (levy ~(tap in allowed) |=(role=@tas (~(has by roles.group) role)))
    [%create-group-notebook title group-flag allowed]
  ?:  =('join_notebook' action)  [%join flag]
  ?:  =('leave_notebook' action)  [%leave flag]
  ?:  =('accept_notebook_invite' action)  [%accept-invite flag]
  ?:  =('decline_notebook_invite' action)  [%decline-invite flag]
  :-  %notebook
  :-  flag
  ?:  =('set_notebook_visibility' action)
    ?>  =((id flag) (required:spec args 'confirm' 256))
    ?>  =(~ (affiliations flag))
    =/  visibility  (required:spec args 'visibility' 16)
    ?>  ?=(?(%public %private) visibility)
    [%visibility visibility]
  ?:  =('rename_notebook' action)  [%rename (required:spec args 'title' 128)]
  ?:  =('delete_notebook' action)
    ?>  =((id flag) (required:spec args 'confirm' 256))
    [%delete ~]
  ?:  =('invite_to_notebook' action)
    [%invite (ship:spec (required:spec args 'ship' 128))]
  ?:  =('create_folder' action)
    [%create-folder (number:spec args 'folder_id' 0) (required:spec args 'title' 128)]
  ?:  =('create_note' action)
    :*  %create-note  (number:spec args 'folder_id' 0)  (required:spec args 'title' 128)
        (string:spec args 'text' '' 16.384)
    ==
  ?:  ?|  =('rename_folder' action)
          =('move_folder' action)
          =('delete_folder' action)
      ==
    =/  folder-id  (number:spec args 'folder_id' 0)
    ?>  (gth folder-id 0)
    :-  %folder
    :-  folder-id
    ?:  =('rename_folder' action)
      [%rename (required:spec args 'title' 128)]
    ?:  =('move_folder' action)
      [%move (number:spec args 'new_parent' 0)]
    ?>  =((scot %ud folder-id) (required:spec args 'confirm' 256))
    [%delete =('true' (string:spec args 'recursive' 'false' 5))]
  (note-mutation args action flag prefix suffix)
::
++  note-mutation
  |=  [args=json action=@t flag=flag:n prefix=path suffix=path]
  ^-  a-notebook:n
  =/  note-id  (number:spec args 'note_id' 0)
  ?>  (gth note-id 0)
  :-  %note
  :-  note-id
  ?:  |(=('publish_note' action) =('unpublish_note' action))
    =/  target  (rap 3 (id flag) '/note/' (scot %ud note-id) ~)
    ?>  =(target (required:spec args 'confirm' 384))
    ?:  =('unpublish_note' action)  [%unpublish ~]
    =/  =note:n
      .^(note:n %gx (weld prefix (weld /note (weld suffix /(scot %ud note-id)/noun))))
    ?>  (has:spec args 'revision')
    ?>  =((number:spec args 'revision' 0) revision.note)
    =/  html=(unit @t)
      ?:((has:spec args 'html') `(required:spec args 'html' 16.384) ~)
    [%publish (page:publish-html title.note body-md.note html)]
  ?:  =('rename_note' action)
    [%rename (required:spec args 'title' 128)]
  ?:  =('move_note' action)  [%move (number:spec args 'folder_id' 0)]
  ?:  =('delete_note' action)
    ?>  =((scot %ud note-id) (required:spec args 'confirm' 256))
    [%delete ~]
  ?>  (has:spec args 'revision')
  ?:  =('restore_note' action)
    [%restore (number:spec args 'revision' 0)]
  ?>  =('edit_note' action)
  ?>  (has:spec args 'text')
  [%update (string:spec args 'text' '' 16.384) (number:spec args 'revision' 0)]
--
