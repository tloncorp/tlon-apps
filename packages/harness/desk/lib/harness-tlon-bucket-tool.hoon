::  Native bucket manifests and group permissions. The hand transfers bytes.
/-  b=buckets, g=groups-ver
/+  spec=harness-tlon-tool, group-tool=harness-tlon-group-tool,
    policy=harness-tlon-group-policy, document=harness-document
|_  bowl=bowl:gall
+$  result  [body=@t effect=(unit card:agent:gall)]
::
++  handles
  |=  action=@t
  =/  actions=(list @t)
    :~  'list_buckets'  'list_bucket_files'  'search_bucket_files'  'create_bucket'
        'create_bucket_folder'  'rename_bucket_entry'  'move_bucket_entry'
        'delete_bucket_folder'  'set_bucket_writers'  'delete_bucket'
    ==
  (lien actions |=(value=@t =(value action)))
::
++  agent  /(scot %p our.bowl)/buckets/(scot %da now.bowl)
++  no-agent  'error: this ship does not run %buckets; it needs a newer Tlon'
++  no-bucket  'error: no bucket with that ID on this ship; use list_buckets'
++  running  .^(? %gu (weld agent /$))
::  +missing: why this ship has no copy of the bucket to read, if it has none
::
::    the snapshot scry answers [~ ~], which crashes, both for a bucket this
::    ship has not joined and for one joined before the host's first snapshot
::    arrived. The summaries list only buckets that have a snapshot.
::
++  missing
  |=  =flag:b
  ^-  (unit @t)
  ?.  .^(? %gu :(weld agent /joined/(scot %p ship.flag) /[name.flag]))
    `no-bucket
  ?:  (lien summaries |=(=summary:b =(flag flag.summary)))  ~
  `'error: this bucket has not finished syncing to this ship yet; try again shortly'
::
++  run
  |=  [args=json wire=wire]
  ^-  result
  =/  action  (required:spec args 'action' 32)
  ?>  (handles action)
  ?.  running  [no-agent ~]
  ?:  =('list_buckets' action)
    [(en:json:html (directory:spec args (turn summaries summary-json))) ~]
  ?:  =('create_bucket' action)  (create args wire)
  =/  =flag:b  (flag:spec (required:spec args 'bucket' 256))
  ?^  absent=(missing flag)  [u.absent ~]
  =/  state  (snapshot flag)
  ?:  |(=('list_bucket_files' action) =('search_bucket_files' action))
    [(en:json:html (files args action state)) ~]
  =/  change  (entry-change args action flag state)
  ?:  ?=(%| -.change)  [(cat 3 'error: ' p.change) ~]
  (command action [%bucket flag p.change] wire)
::
++  upload-target
  |=  args=json
  ^-  [flag=flag:b parent=(unit @ud) name=@t]
  =/  =flag:b  (flag:spec (required:spec args 'bucket' 256))
  ?>  running
  ?>  ?=(~ (missing flag))
  =/  parent  (folder args 'folder_id' (snapshot flag))
  ?>  ?=(%& -.parent)
  [flag p.parent (string:spec args 'name' '' 255)]
::
++  command
  |=  [action=@t act=a-buckets:b wire=wire]
  ^-  result
  =/  =command:b  [(sham [now.bowl eny.bowl act]) act]
  :_  `[%pass wire %agent [our.bowl %buckets] %poke %buckets-action-1 !>(command)]
  %+  rap  3
  :~  'accepted: local Tlon acknowledged '  action
      '; the bucket host applies it; verify with list_bucket_files or list_buckets'
  ==
::
++  summaries
  ^-  (list summary:b)
  .^((list summary:b) %gx (weld agent /v1/buckets/noun))
::
++  snapshot
  |=  =flag:b
  ^-  bucket-state:b
  =/  =response:b
    .^(response:b %gx :(weld agent /v1/buckets/(scot %p ship.flag) /[name.flag] /noun))
  ?>  ?=(%snapshot -.response)
  bucket-state.response
::
++  flag-id
  |=  flag=[@p @tas]
  (rap 3 (scot %p -.flag) '/' +.flag ~)
::
++  role-list
  |=  roles=(set @tas)
  ^-  json
  [%a (turn ~(tap in roles) |=(role=@tas [%s role]))]
::
++  summary-json
  |=  =summary:b
  ^-  json
  %-  pairs:enjs:format
  :~  ['bucket' %s (flag-id flag.summary)]
      ['title' %s title.bucket.summary]
      ['group' %s (flag-id group.summary)]
      ['writers' (role-list writers.summary)]
  ==
::
++  files
  |=  [args=json action=@t state=bucket-state:b]
  ^-  json
  =/  rows  ~(val by entries.state)
  =/  picked
    ?:  =('search_bucket_files' action)
      =/  needle  (crip (cass (trip (required:spec args 'query' 128))))
      (skim rows |=(=entry:b (matches needle entry)))
    =/  parent=(unit @ud)
      ?.((has:spec args 'folder_id') ~ `(number:spec args 'folder_id' 0))
    (skim rows |=(=entry:b =(parent parent.entry)))
  %-  pairs:enjs:format
  :~  ['title' %s title.bucket.state]
      ['writers' (role-list writers.state)]
      :*  'entries'
          %+  directory:spec  args
          (turn (sort picked |=([a=entry:b z=entry:b] (aor name.a name.z))) entry-json)
      ==
      :*  'note'  %s
          'Use bucket_file_url(bucket,entry_id) to read a ready file and upload_to_bucket to add files. Deleting a file is done in the app.'
      ==
  ==
::
++  matches
  |=  [needle=@t =entry:b]
  ^-  ?
  =/  in  |=(text=@t ?=(^ (find (trip needle) (cass (trip text)))))
  ?|  (in name.entry)
      (in (scot %p created-by.entry))
      &(?=(%file -.kind.entry) (in mime.file.kind.entry))
  ==
::
++  entry-json
  |=  =entry:b
  ^-  json
  =/  base=(list [@t json])
    :~  ['entry_id' %s (crip (a-co:co id.entry))]
        ['parent' ?~(parent.entry ~ [%s (crip (a-co:co u.parent.entry))])]
        ['name' %s name.entry]
        ['created_by' %s (scot %p created-by.entry)]
        ['updated' %s (scot %da updated-at.entry)]
    ==
  =/  kind=(list [@t json])
    ?:  ?=(%folder -.kind.entry)  ~[['kind' %s 'folder']]
    :~  ['kind' %s 'file']
        ['mime' %s mime.file.kind.entry]
        ['size' (numb:enjs:format size.file.kind.entry)]
        ['status' %s status.file.kind.entry]
    ==
  (pairs:enjs:format (weld base kind))
::
::  +folder: an optional folder argument, which must name a folder
::
++  folder
  |=  [args=json key=@t state=bucket-state:b]
  ^-  (each (unit @ud) @t)
  ?.  (has:spec args key)  [%& ~]
  =/  id  (number:spec args key 0)
  =/  found  (~(get by entries.state) id)
  ?:  |(?=(~ found) !?=(%folder -.kind.u.found))
    [%| 'that folder ID is not a folder in this bucket; use list_bucket_files']
  [%& `id]
::
::  +roles: a JSON-array string of a group's role IDs; [] means every member
::
++  roles
  |=  [raw=@t group=group:v9:g]
  ^-  (unit (set @tas))
  =/  parsed  (de:json:html raw)
  ?.  ?=([~ %a *] parsed)  ~
  =/  ids
    %+  murn  p.u.parsed
    |=  item=json
    ?.  ?=(%s -.item)  ~
    (rush p.item sym)
  ?.  =((lent ids) (lent p.u.parsed))  ~
  ::  An unknown role would be dropped, quietly widening the set.
  ?.  (levy ids |=(role=@tas (~(has by roles.group) role)))  ~
  `(silt ids)
::
++  entry-change
  |=  [args=json action=@t =flag:b state=bucket-state:b]
  ^-  (each a-bucket:b @t)
  ?:  =('delete_bucket' action)
    ?.  =((flag-id flag) (string:spec args 'confirm' '' 256))
      [%| 'confirm must match the exact bucket ID']
    =/  group  (~(get by groups:~(. group-tool bowl)) group.state)
    ?.  &(?=(^ group) (admin:policy our.bowl -.group.state u.group))
      [%| 'deleting a bucket needs the group host or an admin']
    [%& %delete ~]
  ?:  =('create_bucket_folder' action)
    =/  parent  (folder args 'folder_id' state)
    ?:  ?=(%| -.parent)  [%| p.parent]
    [%& %create-folder p.parent (required:spec args 'name' 255)]
  ?:  =('set_bucket_writers' action)
    =/  group  (~(get by groups:~(. group-tool bowl)) group.state)
    ?~  group  [%| 'this ship is not in the bucket\'s group']
    =/  writers  (roles (required:spec args 'writers' 4.096) u.group)
    ?~  writers
      [%| 'writers must be a JSON array of the group\'s role IDs, or [] for every member']
    [%& %set-writers u.writers]
  =/  id  (number:spec args 'entry_id' 0)
  =/  entry  (~(get by entries.state) id)
  ?~  entry  [%| 'no entry with that entry_id; use list_bucket_files']
  ?:  =('rename_bucket_entry' action)
    [%& %entry id %rename (required:spec args 'name' 255)]
  ?:  =('move_bucket_entry' action)
    =/  parent  (folder args 'new_parent' state)
    ?:  ?=(%| -.parent)  [%| p.parent]
    [%& %entry id %move p.parent]
  ?>  =('delete_bucket_folder' action)
  ?.  ?=(%folder -.kind.u.entry)
    [%| 'only empty folders can be deleted here; delete files in the app']
  ?:  (lien ~(val by entries.state) |=(=entry:b =(`id parent.entry)))
    [%| 'that folder is not empty']
  [%& %entry id %delete |]
::
++  creation
  |=  [args=json group=group:v9:g]
  ^-  (each [name=@tas title=@t readers=(set @tas) writers=(set @tas)] @t)
  =/  name  (mole |.((slug:spec (required:spec args 'name' 63))))
  ?~  name  |+'error: invalid_arg(name) supply a lowercase slug up to 63 bytes, e.g. design-files'
  =/  title  (mole |.((required:spec args 'title' 128)))
  ?~  title  |+'error: invalid_arg(title) supply a display title of 1..128 bytes'
  =/  grants
    |=  key=@t
    (mole |.((need (roles (string:spec args key '[]' 4.096) group))))
  =/  readers  (grants 'readers')
  ?~  readers  |+'error: invalid_arg(readers) supply a JSON-array string of role IDs from list_roles'
  =/  writers  (grants 'writers')
  ?~  writers  |+'error: invalid_arg(writers) supply a JSON-array string of role IDs from list_roles'
  &+[u.name u.title u.readers u.writers]
::
++  create
  |=  [args=json wire=wire]
  ^-  result
  ?.  (has:spec args 'group')  ['error: missing required argument "group"; copy ~ship/name from list_groups' ~]
  =/  group-flag  (flag:spec (required:spec args 'group' 256))
  =/  group  (~(get by groups:~(. group-tool bowl)) group-flag)
  ?~  group  ['error: this ship is not in that group; use list_groups' ~]
  ?.  (admin:policy our.bowl -.group-flag u.group)
    ['error: making a bucket needs the group host or an admin' ~]
  ::  The host refuses this asynchronously, where a tool result can't see it.
  ?.  ?=(%duke (clan:title -.group-flag))
    ['error: only a group hosted on a planet can have a bucket' ~]
  =/  fields  (creation args u.group)
  ?:  ?=(%| -.fields)  [p.fields ~]
  ?:  (lien summaries |=(=summary:b =(flag.summary [-.group-flag name.p.fields])))
    ['error: the group already has a bucket with that name' ~]
  %^  command  'create_bucket'
    [%create name.p.fields title.p.fields group-flag readers.p.fields writers.p.fields]
  wire
::
::  +read-target: the ready file bucket_file_url links to, from this ship's
::  copy of the bucket
::
++  read-target
  |=  args=json
  ^-  (each [=flag:b =entry:b =file:b] @t)
  ?.  running  [%| no-agent]
  =/  =flag:b  (flag:spec (required:spec args 'bucket' 256))
  ?^  absent=(missing flag)  [%| u.absent]
  =/  found  (ready-file (snapshot flag) (number:spec args 'entry_id' 0))
  ?:  ?=(%| -.found)  found
  [%& flag p.found]
::
++  ready-file
  |=  [state=bucket-state:b id=@ud]
  ^-  (each [=entry:b =file:b] @t)
  =/  entry  (~(get by entries.state) id)
  ?~  entry  [%| 'error: no entry with that entry_id; use list_bucket_files']
  ?.  ?=(%file -.kind.u.entry)
    [%| 'error: that entry is a folder; list its files with list_bucket_files(bucket,folder_id)']
  ?-  status.file.kind.u.entry
    %ready  [%& u.entry file.kind.u.entry]
    %pending  [%| 'error: that file is still uploading; it can be read once list_bucket_files shows it ready']
    %failed  [%| 'error: that file\'s upload failed, so it has no contents to read']
  ==
::
::  +grant: the request that exchanges this ship's read token for a link to
::  one file, as the app makes it
::
++  grant
  |=  [args=json token=@t]
  ^-  (each request:http @t)
  =/  target  (read-target args)
  ?:  ?=(%| -.target)  target
  ::  Every %buckets that answers a read token also serves this.
  =/  base  .^(json %gx (weld agent /v1/broker/base/json))
  ?>  ?=(%s -.base)
  [%& (grant-request p.base token [flag entry file]:p.target)]
::
++  grant-request
  |=  [base=@t token=@t =flag:b =entry:b =file:b]
  ^-  request:http
  =/  key  (crip (en-urlt:html (trip object-key.file)))
  =/  body
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['host' %s (rsh 3^1 (scot %p ship.flag))]
        ['displayFilename' %s name.entry]
    ==
  :^  %'POST'  (rap 3 base '/objects/' key '/read-grant' ~)
    :~  ['Authorization' (cat 3 'Bearer ' token)]
        ['Content-Type' 'application/json']
    ==
  `(as-octs:mimes:html body)
::
::  +print: what is kept of the read token while the broker answers, so
::  that an answer repeating it can be refused without keeping the token
::
+$  print  [size=@ud hash=@uvH]
++  print-of  |=(token=@t `print`[(met 3 token) (sham token)])
::
::  +grant-answer: the tool result for the broker's answer. It never quotes
::  the answer's body, and the link appears only on success.
::
++  grant-answer
  |=  [=entry:b =file:b =print code=@ud body=(unit octs)]
  ^-  @t
  ?:  |(=(401 code) =(403 code))
    %+  rap  3
    :~  'failed: storage refused this ship\'s read token (HTTP '  (scot %ud code)
        '); this ship may not read this bucket. Nothing was read.'
    ==
  ?.  =(200 code)
    (rap 3 'failed: storage answered HTTP ' (scot %ud code) ' and gave no link. Nothing was read.' ~)
  =/  link  (read-link body)
  =/  bad  'failed: storage answered without a usable https link. Nothing was read.'
  ?~  link  bad
  ::  The broker knows the token, so an answer that repeats it is refused.
  ?:  |((holds url.u.link print) (holds expires.u.link print))  bad
  %-  en:json:html
  %-  pairs:enjs:format
  :~  ['name' %s name.entry]
      ['mime' %s mime.file]
      ['size' (numb:enjs:format size.file)]
      ['url' %s url.u.link]
      ['expires' %s expires.u.link]
      :*  'note'  %s
          %+  rap  3
          :~  'Read text with http_fetch(url), passing offset to read on; read PDF, Office or ZIP files '
              'with the doc-inspector MCP server. The link stops working at expires; '
              'call bucket_file_url again for a new one.'
      ==  ==
  ==
::
::  +read-link: readUrl and expiresAt from the broker's answer
::
++  read-link
  |=  body=(unit octs)
  ^-  (unit [url=@t expires=@t])
  ?~  body  ~
  ?:  (gth p.u.body 16.384)  ~
  =/  value  (de:json:html q.u.body)
  ?.  ?=([~ %o *] value)  ~
  =/  url  (~(get by p.u.value) 'readUrl')
  =/  expires  (~(get by p.u.value) 'expiresAt')
  ?.  &(?=([~ %s *] url) ?=([~ %s *] expires))  ~
  ?.  =('https://' (end 3^8 p.u.url))  ~
  ?:  (gth (met 3 p.u.url) 8.192)  ~
  ?.  (safe-url:document p.u.url)  ~
  ?:  (lien (trip p.u.url) |=(c=@t (gte c 127)))  ~
  ::  Only what an ISO 8601 date-time is made of.
  ?:  (gth (met 3 p.u.expires) 40)  ~
  ?.  (levy (trip p.u.expires) |=(c=@t |(&((gte c '0') (lte c '9')) ?=(?(%'-' %':' %'.' %'T' %'Z' %'+') c))))
    ~
  `[p.u.url p.u.expires]
::
++  holds
  |=  [text=@t =print]
  ^-  ?
  =/  last  (met 3 text)
  ?:  (lth last size.print)  |
  =/  at  0
  |-
  ?:  (gth (add at size.print) last)  |
  ?:  =(hash.print (sham (cut 3 [at size.print] text)))  &
  $(at +(at))
--
