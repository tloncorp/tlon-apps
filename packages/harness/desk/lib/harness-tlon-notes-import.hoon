::  Bounded, lossless native Notes import payloads. No file-system reads.
/-  n=notes
/+  spec=harness-tlon-tool
|%
::
++  keys
  |=  [value=json allowed=(list @t)]
  ?>  ?=(%o -.value)
  ?>  %+  levy  ~(tap in ~(key by p.value))
      |=  key=@t
      (lien allowed |=(item=@t =(item key)))
  ~
::
++  tree
  |=  args=json
  ^-  (each (list import-node:n) @t)
  =/  raw  (mole |.((required:spec args 'tree' 65.536)))
  ?~  raw  |+'error: tree must be a nonempty JSON string of at most 65536 bytes.'
  =/  value  (de:json:html u.raw)
  ?~  value  |+'error: tree is not valid JSON. Pass a JSON array of note or folder nodes.'
  =/  parsed  (mole |.((nodes u.value 0 0)))
  ?:  |(?=(~ parsed) =(0 count.u.parsed))
    |+'error: tree must be a nonempty array of note (title, text) or folder (title, children).'
  &+items.u.parsed
::
++  nodes
  |=  [value=json depth=@ud count=@ud]
  ^-  [items=(list import-node:n) count=@ud]
  ?>  &(?=(%a -.value) (lte depth 8))
  =/  rows  p.value
  =/  reversed=(list import-node:n)  ~
  |-
  ?~  rows  [(flop reversed) count]
  ?>  (lth count 100)
  =/  row  i.rows
  ?>  ?=(%o -.row)
  =/  kind  (required:spec row 'type' 16)
  ?:  =('note' kind)
    ?>  =(~ (keys row ~['type' 'title' 'text']))
    ?>  (has:spec row 'text')
    =/  node=import-node:n
      [%note (required:spec row 'title' 128) (string:spec row 'text' '' 16.384)]
    $(rows t.rows, count +(count), reversed [node reversed])
  ?>  =('folder' kind)
  ?>  =(~ (keys row ~['type' 'title' 'children']))
  =/  title  (required:spec row 'title' 128)
  ?>  &(!=('.' title) !=('..' title) !=('/' title))
  ::  Carry the shared node budget through nested folders.
  =/  child  (nodes (~(got by p.row) 'children') +(depth) +(count))
  $(rows t.rows, count count.child, reversed [[%folder title items.child] reversed])
::
::  Native +se-batch-import-tree allocates one consecutive ID per node
::  in depth-first order, in one event. Its receipt names the final node.
++  imported
  |=  [args=json last=@ud]
  ^-  @t
  =/  parsed  (tree args)
  ?>  ?=(%& -.parsed)
  =/  totals  (sizes p.parsed)
  =/  rows  p.parsed
  =/  id  (sub last (add notes.totals folders.totals))
  =|  notes=(list json)
  |-
  ?~  rows
    %-  en:json:html
    %-  pairs:enjs:format
    :~  ['status' %s 'saved']
        ['count' (numb:enjs:format notes.totals)]
        ['notes' %a (flop notes)]
    ==
  =.  id  +(id)
  ?:  ?=(%folder -.i.rows)  $(rows (weld children.i.rows t.rows))
  =/  row  (pairs:enjs:format ~[['note_id' %s (scot %ud id)] ['revision' %s '0']])
  $(rows t.rows, notes [row notes])
::
++  sizes
  |=  items=(list import-node:n)
  ^-  [notes=@ud folders=@ud bytes=@ud]
  ?~  items  [0 0 0]
  =/  rest  $(items t.items)
  ?:  ?=(%note -.i.items)
    [+(notes.rest) folders.rest (add bytes.rest (met 3 body-md.i.items))]
  =/  child  $(items children.i.items)
  :*  (add notes.rest notes.child)
      +((add folders.rest folders.child))
      (add bytes.rest bytes.child)
  ==
--
