/-  n=notes, s=story, d=channels-ver
/+  *test, imports=harness-tlon-notes-import, md=harness-tlon-notes-markdown,
    migration=harness-tlon-notes-migration, notes=harness-tlon-notes-tool, spec=harness-tlon-tool
|%
++  args
  |=  raw=@t
  (pairs:enjs:format ~[['tree' %s raw]])
++  test-import-flat-and-tree
  =/  tree
    %-  tree:imports
    %-  args
    '[{"type":"note","title":"First","text":""},{"type":"folder","title":"Folder","children":[{"type":"note","title":"Nested","text":"Body"}]}]'
  ?>  ?=(%& -.tree)
  (expect-eq !>([2 1 4]) !>((sizes:imports p.tree)))
++  test-import-ids-skip-folders-in-creation-order
  =/  items
    %-  args
    '[{"type":"folder","title":"A","children":[{"type":"note","title":"B","text":""}]},{"type":"folder","title":"C","children":[]}]'
  %+  expect-eq
    !>((de:json:html '{"status":"saved","count":1,"notes":[{"note_id":"42","revision":"0"}]}'))
  !>((de:json:html (imported:imports items 43)))
++  test-import-rejects-malformed-or-lossy-payload
  =/  bad=(list @t)
    :~  '[]'  '{}'  '[{"type":"note","title":"A"}]'
        '[{"type":"note","title":"A","text":3}]'
        '[{"type":"note","title":"A","text":"body","typo":"lost"}]'
        '[{"type":"folder","title":"..","children":[]}]'
        '[{"type":"folder","title":"A","children":{}}]'
        '[{"type":"unknown","title":"A"}]'
    ==
  (expect !>((levy bad |=(raw=@t ?=([%| @] (tree:imports (args raw)))))))
++  test-import-node-cap
  =/  value=json  [%a (reap 101 (need (de:json:html '{"type":"note","title":"A","text":""}')))]
  (expect !>(?=([%| @] (tree:imports (args (en:json:html value))))))
++  test-import-depth-cap
  =/  value=json  [%a ~[[%o (~(put by *(map @t json)) 'unused' ~)]]]
  (expect !>(=(~ (mole |.((nodes:imports value 9 0))))))
++  test-notes-role-parsing-is-strict
  =/  lib  ~(. notes *bowl:gall)
  =/  bad=(list @t)  ~['{}' '[3]' '["admin","admin"]' '["not a role"]']
  %-  expect
  !>((levy bad |=(raw=@t =(~ (mole |.((readers:lib (pairs:enjs:format ~[['readers' %s raw]]))))))))
++  test-group-nest-notes-is-not-a-message-destination
  =/  nest  (group-nest:spec 'notes/~lux/book')
  (expect !>(&(=(%notes kind.nest) =(~ (mole |.((nest:spec 'notes/~lux/book')))))))
++  test-migration-widening
  =/  lib  ~(. migration *bowl:gall)
  %-  expect
  !>  ?&  (widening:lib ~ (silt ~[%editors]) ~ |)  (widening:lib ~ ~ ~ &)
          (widening:lib (silt ~[%readers]) (silt ~[%editors]) ~ |)
          !(widening:lib (silt ~[%editors]) (silt ~[%editors]) ~ |)
          !(widening:lib (silt ~[%admins]) (silt ~[%editors]) (silt ~[%admins]) |)
          !(widening:lib ~ ~ ~ |)
      ==
++  test-markdown-preserves-rich-content
  =/  value=story:s
    :~  [%block %header %h2 ~['Heading']]
        :*  %inline
            :~  [%bold ~['bold']]  ' '  [%italics ~['italic']]  [%tag 'tag']  [%block 1 'reference']
                [%sect ~]  [%task & ~['task']]
            ==
        ==
        [%block %image 'https://example.com/a.png' 1 1 'alt']
        [%block %listing %list %ordered ~[[%item ~['one']] [%item ~['two']]] ~]
        [%block %code '```\0aexample' 'hoon']
    ==
  =/  out  (markdown:md value)
  =/  expected=(list @t)
    :~  '## Heading'  '**bold**'  '*italic*'  'reference'  'tag'  '@all'  '[x] task'
        '![alt](https://example.com/a.png)'  '1. one'  '````hoon'
    ==
  (expect !>((levy expected |=(part=@t ?=(^ (find (trip part) (trip out)))))))
++  test-markdown-escapes-prose-and-url-delimiters
  %-  expect
  !>  ?&  =('&lt;script&gt;' (escape:md '<script>'))
          =('https://example.com/a%28b%29' (url:md 'https://example.com/a(b)'))
          =(~ (mole |.((url:md 'https://example.com/\0abad'))))
      ==
++  test-migration-records-attribution-and-source
  =/  lib  ~(. migration *bowl:gall)
  =/  =post:v10:d  *post:v10:d
  =.  post  post(id ~2026.9.9, seq 1, sent ~2026.9.9, author ~lux, content ~[[%inline ~['Body']]])
  =/  note  (converted:lib 'diary/~lux/source' post)
  %-  expect
  !>  ?&  ?=(^ (find "Originally posted by ~lux" (trip body.note)))
          ?=(^ (find "/1/chan/diary/~lux/source/note/" (trip body.note)))
          ?=(^ (find (trip marker.note) (trip body.note)))
      ==
++  test-migration-rejects-unknown-payload
  =/  lib  ~(. migration *bowl:gall)
  =/  =post:v10:d  *post:v10:d
  =.  post  post(blob `'custom')
  (expect !>(=(~ (mole |.((converted:lib 'diary/~lux/source' post))))))
++  test-migration-provenance-is-a-complete-final-line
  =/  lib  ~(. migration *bowl:gall)
  =/  marker  '<!-- harness-notes-migrate: diary/~lux/source 123 -->'
  %-  expect
  !>  ?&  =(`marker (provenance:lib (cat 3 'body\0a' marker)))
          =(~ (provenance:lib (cat 3 marker '\0aunrelated')))
      ==
::
++  notes-request
  |=  [args=json changed=?]
  ^-  [body=@t action=(unit action:v1:n)]
  =/  =bowl:gall  *bowl:gall
  =.  bowl  bowl(our ~lux, src ~lux, now ~2026.10.1)
  =/  folder  *folder:n
  =.  folder  folder(id 1, name 'Root')
  =/  note  *note:n
  =.  note  note(id 2, folder-id 1, title 'Existing')
  =/  attempt
    |.
    =/  result  (run:~(. notes bowl) args /tlon-tool/0v1)
    ?~  effect.result  [body.result ~]
    ?>  ?=([%pass * %agent [@ %notes] %poke %notes-action-1 *] u.effect.result)
    =/  [pass=* wire=* agent=* who=* poke=* mark=* data=vase]  u.effect.result
    [body.result `!<(action:v1:n data)]
  =/  checked
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  =(%$ (rear path))  ``&
    ?:  ?=([%gu @ %notes @ %joined @ %book ~] path)  ``&
    ?:  ?=([%gx @ %notes @ %v0 %notebooks %noun ~] path)
      =/  book  *notebook-summary:n
      ``~[book(flag [~lux %book]) book(flag [~nec %book])]
    ?:  (lien path |=(part=@ta =(%folders part)))
      =/  parent  folder(id 3, parent-folder-id `1, name 'Parent')
      =/  child  folder(id 4, parent-folder-id `3, name 'Child')
      ``~[folder parent child folder(id 5, parent-folder-id `4, name 'Grandchild')]
    ?:  ?=([%gx @ %notes @ %v0 %notes *] path)
      ``?:(changed ~[note] `(list note:n)`~)
    ~
  ?>  ?=(%0 -.checked)
  ;;([body=@t action=(unit action:v1:n)] product.checked)
::
++  test-moves-check-the-parent-chain-before-sending
  =/  move
    |=  [book=@t fid=@t parent=@t]
    =/  args
      %-  pairs:enjs:format
      :~  ['action' %s 'move_folder']
          ['notebook' %s book]
          ['folder_id' %s fid]
          ['new_parent' %s parent]
      ==
    (notes-request args |)
  =/  self  (move '~lux/book' '3' '3')
  =/  child  (move '~lux/book' '3' '4')
  =/  grandchild  (move '~lux/book' '3' '5')
  =/  missing  (move '~lux/book' '3' '999')
  =/  source  (move '~lux/book' '999' '1')
  =/  allowed  (move '~lux/book' '4' '1')
  ::  The host can already have moved 4 out of 3.
  =/  remote  (move '~nec/book' '3' '4')
  %-  expect
  !>  ?&  =(~ action.self)
          =(~ action.child)
          =(~ action.grandchild)
          =(~ action.missing)
          =(~ action.source)
          =(`0 (find "error: cycle" (trip body.self)))
          =(`0 (find "error: cycle" (trip body.child)))
          =(`0 (find "error: cycle" (trip body.grandchild)))
          =(`0 (find "error: not_found(folder)" (trip body.missing)))
          =(`0 (find "error: not_found(folder)" (trip body.source)))
          ?=([~ @ %notebook * %folder %4 %move %1] action.allowed)
          =(`[0v1 %notebook [~nec %book] %folder 3 %move 4] action.remote)
      ==
::
++  test-invalid-notebook-ids-point-to-the-right-source
  =/  check
    |=  [action=@t extra=(list [@t json]) source=@t]
    =/  args  (pairs:enjs:format [['action' %s action] extra])
    =/  out  (notes-request args |)
    ?&  =(~ action.out)
        =(body.out (cat 3 'error: invalid_arg(notebook) copy the exact ~ship/name from ' source))
    ==
  =/  bad  ~[['notebook' %s 'bad']]
  %-  expect
  !>  ?&  (check 'accept_notebook_invite' ~ 'list_notebook_invites')
          (check 'accept_notebook_invite' bad 'list_notebook_invites')
          (check 'decline_notebook_invite' ~ 'list_notebook_invites')
          (check 'decline_notebook_invite' bad 'list_notebook_invites')
          (check 'join_notebook' ~ 'the shared notebook link or the requester')
          (check 'join_notebook' bad 'the shared notebook link or the requester')
          (check 'get_notebook' bad 'list_notebooks')
      ==
::
++  test-invalid-note-ids-name-the-field-without-dispatching-a-write
  =/  invalid
    |=  [action=@t value=json source=tape]
    =/  args
      %-  pairs:enjs:format
      ~[['action' %s action] ['notebook' %s '~lux/book'] ['note_id' value]]
    =/  out  (notes-request args |)
    ?&  =(~ action.out)
        =(`0 (find "error: invalid_arg(note_id)" (trip body.out)))
        ?=(^ (find source (trip body.out)))
    ==
  %-  expect
  !>  ?&  (invalid 'get_note' [%s 'abc'] "list_notes")
          (invalid 'get_note' ~ "list_notes")
          (invalid 'note_revisions' [%s '0'] "list_notes")
          (invalid 'delete_note' [%s '02'] "list_notes")
          (invalid 'edit_note' [%n '2'] "list_notes")
          (invalid 'get_note_publication' [%s 'bogus'] "list_published_notes")
          (invalid 'get_note_publication' ~ "list_published_notes")
      ==
::
++  test-remote-writes-check-confirmation-without-requiring-a-local-note
  =/  edit
    %-  pairs:enjs:format
    :~  ['action' %s 'edit_note']  ['notebook' %s '~nec/book']
        ['note_id' %s '2']  ['revision' %s '1']  ['text' %s 'Edit']
    ==
  =/  delete
    %-  pairs:enjs:format
    :~  ['action' %s 'delete_note']  ['notebook' %s '~nec/book']
        ['note_id' %s '2']  ['confirm' %s '3']
    ==
  =/  sent  (notes-request edit |)
  =/  refused  (notes-request delete |)
  =/  expected=action:v1:n  [0v1 %notebook [~nec %book] %note 2 %update 'Edit' 1]
  ;:  weld
      (expect-eq !>(`expected) !>(action.sent))
      (expect-eq !>(~) !>(action.refused))
      (expect !>(=(`0 (find "error: confirmation_mismatch" (trip body.refused)))))
  ==
::
++  test-folder-children-require-explicit-recursion
  =/  args
    %-  pairs:enjs:format
    :~  ['action' %s 'delete_folder']
        ['notebook' %s '~lux/book']
        ['folder_id' %s '3']
        ['confirm' %s '3']
    ==
  =/  refused  (notes-request args |)
  ?>  ?=(%o -.args)
  =.  p.args  (~(put by p.args) 'recursive' [%s 'true'])
  =/  allowed  (notes-request args |)
  =.  p.args  (~(put by p.args) 'folder_id' [%s '1'])
  =.  p.args  (~(put by p.args) 'confirm' [%s '1'])
  =/  root  (notes-request args |)
  %-  expect
  !>  ?&  =(~ action.refused)
          =(`0 (find "error: folder_not_empty" (trip body.refused)))
          ?=([~ @ %notebook * %folder %3 %delete %&] action.allowed)
          =(~ action.root)
          =('error: the root folder cannot be deleted.' body.root)
      ==
::
++  test-import-plan-binds-tree-and-current-destination
  =/  args
    %-  pairs:enjs:format
    :~  ['action' %s 'plan_notes_import']
        ['notebook' %s '~lux/book']
        ['folder_id' %s '1']
        ['tree' %s '[{"type":"note","title":"Title","text":"Body"}]']
    ==
  =/  planned  (notes-request args |)
  =/  preview  (need (de:json:html body.planned))
  ?>  ?=(%o -.preview)
  ?>  ?=(%o -.args)
  =.  p.args  (~(put by p.args) 'action' [%s 'import_notes'])
  =.  p.args  (~(put by p.args) 'revision' (~(got by p.preview) 'revision'))
  =.  p.args  (~(put by p.args) 'confirm' (~(got by p.preview) 'confirm'))
  =/  applied  (notes-request args |)
  =/  absent  (~(put by p.args) 'folder_id' [%s '999'])
  =/  missing  (notes-request [%o absent] |)
  =/  remote  (notes-request [%o (~(put by absent) 'notebook' [%s '~nec/book'])] |)
  =/  changed-tree
    args(p (~(put by p.args) 'tree' [%s '[{"type":"note","title":"Title","text":"Changed"}]']))
  =/  expected=action:v1:n
    [0v1 %notebook [~lux %book] %batch-import-tree 1 ~[[%note 'Title' 'Body']]]
  ;:  weld
      (expect-eq !>(~) !>(action.planned))
      (expect-eq !>(`expected) !>(action.applied))
      (expect-eq !>(~) !>(action.missing))
      (expect !>(=(`0 (find "error: not_found(folder)" (trip body.missing)))))
      (expect-eq !>(~) !>(action.remote))
      (expect !>(=(`0 (find "error: not_found(folder) in the local copy" (trip body.remote)))))
      (expect-eq !>(~) !>((mole |.((notes-request changed-tree |)))))
      (expect-eq !>(~) !>((mole |.((notes-request args &)))))
  ==
--
