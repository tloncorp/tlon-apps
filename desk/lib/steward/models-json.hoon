::  steward models JSON boundary. a client sends only %edit; the harness
::  sends its actions as nouns
::
/-  m=steward-models
|%
++  dejs
  =,  dejs:format
  |%
  ++  choice  (ot provider+so model+so ~)
  ++  edit
    |=  jon=json
    ^-  edit:v1:m
    %.  jon
    %-  of
    :~  [%set (ot address+so choice+choice ~)]
        [%clear (ot address+so ~)]
    ==
  ++  action
    |=  jon=json
    ^-  action:v1:m
    %.  jon
    (of edit+(ot 'requestId'^(se %uv) bot+(se %p) action+edit ~) ~)
  --
::
++  enjs
  =,  enjs:format
  |%
  ++  choice
    |=  =choice:v1:m
    ^-  json
    (pairs ~[['provider' s+provider.choice] ['model' s+model.choice]])
  ::
  ++  models
    |=  =models:v1:m
    ^-  json
    %-  pairs
    :~  ['default' (choice default.models)]
        ['pinned' [%o (~(run by pinned.models) choice)]]
        ['partial' b+partial.models]
    ==
  ::
  ++  entries
    |=  entries=(map @p models:v1:m)
    ^-  json
    %-  pairs
    %+  turn  ~(tap by entries)
    |=  [who=@p ms=models:v1:m]
    [(scot %p who) (models ms)]
  ::
  ++  update
    |=  =update:v1:m
    ^-  json
    ?-  -.update
        %set
      %+  frond  'set'
      (pairs ~[['ship' s+(scot %p ship.update)] ['models' (models models.update)]])
    ::
        %gone
      (frond 'gone' (frond 'ship' s+(scot %p ship.update)))
    ==
  ::
  ++  body
    |=  =body:v1:m
    ^-  json
    ?-  -.body
        %ok
      (pairs ~[['type' s+'ok'] ['message' s+message.body]])
    ::
        %error
      %-  pairs
      :~  ['type' s+'error']
          ['errorType' s+type.body]
          ['message' s+message.body]
      ==
    ==
  ::
  ++  response
    |=  =response:v1:m
    ^-  json
    %-  pairs
    :~  ['requestId' s+(scot %uv id.response)]
        ['body' (body body.response)]
    ==
  ::
  ++  catalog
    |=  =catalog:v1:m
    ^-  json
    ?-  -.catalog
        %providers
      %+  frond  'providers'
      %-  pairs
      :~  ['providers' a+(turn providers.offer.catalog |=(p=@t `json`s+p))]
          ['zdr' b+zdr.offer.catalog]
      ==
    ::
        %models
      %+  frond  'models'
      %-  pairs
      :~  ['provider' s+provider.catalog]
          ['models' a+(turn models.listing.catalog listed)]
          ['partial' b+partial.listing.catalog]
          ['zdr' b+zdr.listing.catalog]
      ==
    ::
        %error
      %+  frond  'error'
      (pairs ~[['type' s+type.catalog] ['message' s+message.catalog]])
    ==
  ::
  ++  listed
    |=  =entry:v1:m
    ^-  json
    %-  pairs
    :~  ['id' s+id.entry]
        ['name' s+name.entry]
        :-  'price'
        ?~  price.entry  ~
        %-  pairs
        :~  ['prompt' s+prompt.u.price.entry]
            ['completion' s+completion.u.price.entry]
        ==
    ==
  --
--
