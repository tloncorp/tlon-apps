::  stretches-json: json for %stretches updates and feeds
::
/-  st=stretches
/+  aj=activity-json, gj=groups-json, sj=story-json
|%
++  enjs
  =,  enjs:format
  |%
  ++  update
    |=  =update:v1:st
    ^-  json
    ?-  -.update
      %open   (frond %open (pairs ~[at+s+(scot %da at.update) stretch+(stretch stretch.update)]))
      %close  (frond %close (dated at.update item.update))
      %ready  (frond %ready ~)
    ==
  ::
  ++  items
    |=  =filed:v1:st
    ^-  json
    a+(turn filed |=([at=@da =item:v1:st] (dated at item)))
  ::
  ++  dated
    |=  [at=@da one=item:v1:st]
    ^-  json
    (pairs ~[at+s+(scot %da at) item+(item one)])
  ::
  ++  item
    |=  =item:v1:st
    ^-  json
    ?-  -.item
      %stretch  (frond %stretch (stretch stretch.item))
    ::
        %mention
      %+  frond  %mention
      %-  pairs
      :~  key+(msg-key:enjs:aj key.item)
          stream+(stream stream.item)
          group+(flag:enjs:gj group.item)
          content+(story:enjs:sj content.item)
      ==
    ==
  ::
  ++  stream
    |=  =stream:v1:st
    ^-  json
    %-  pairs
    :~  channel+(nest:enjs:gj channel.stream)
        parent+?~(parent.stream ~ (msg-key:enjs:aj u.parent.stream))
    ==
  ::
  ++  stretch
    |=  =stretch:v1:st
    ^-  json
    %-  pairs
    :~  stream+(stream stream.stretch)
        group+(flag:enjs:gj group.stretch)
        first+(msg-key:enjs:aj first.stretch)
        last+(msg-key:enjs:aj last.stretch)
        count+(numb count.stretch)
        authors+a+(turn authors.stretch |=(who=@p s+(scot %p who)))
        start+s+(scot %da start.stretch)
        end+s+(scot %da end.stretch)
        preview+(story:enjs:sj preview.stretch)
    ==
  --
--
