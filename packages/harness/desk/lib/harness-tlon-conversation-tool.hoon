::  Explicit ship-wide destinations; callers must hold the broad Tlon grant.
/-  t=harness-tlon, a=activity-ver
/+  spec=harness-tlon-tool, hp=harness-tlon-history-page, reader=harness-tlon-history-read,
    paths=harness-tlon-paths
|_  bowl=bowl:gall
+*  read-path  ~(. paths [our now]:bowl)
++  available
  |=  to=destination:t
  ^-  ?
  ?-  -.to
      %dm
    ?.  .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/$)  |
    .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/(scot %p who.to))
      %channel
    ?.  .^(? %gu /(scot %p our.bowl)/channels/(scot %da now.bowl)/$)  |
    .^  ?  %gu
      (channel:read-path %v4 nest.to)
    ==
      %notes
    |
  ==
++  history
  |=  [args=json search=?]
  ^-  json
  =/  to  (destination:spec args)
  ?>  (available to)
  =/  needle  ?:(search (query:hp args) '')
  =/  f  (filters:hp args)
  =/  scope  (sham [%tlon our.bowl to needle f])
  =/  before  (position:hp scope (string:spec args 'cursor' '' 256))
  =/  snapshot  (load:~(. reader bowl) to before ?:(search 65 21))
  =/  page  (scan:hp (select:hp f rows.snapshot) needle)
  (encode:hp scope page (matching-message:hp f parent.snapshot) needle)
++  dms
  |=  [args=json nickname=$-(@p (unit @t))]
  ^-  json
  ?>  .^(? %gu /(scot %p our.bowl)/chat/(scot %da now.bowl)/$)
  =/  accepted=(set @p)
    .^((set @p) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/ships)
  =/  invited=(set @p)
    .^((set @p) %gx /(scot %p our.bowl)/chat/(scot %da now.bowl)/dm/invited/ships)
  =/  rows  ~(tap in (~(uni in accepted) invited))
  =/  activity=path  /(scot %p our.bowl)/activity/(scot %da now.bowl)
  =/  unread=(unit (map source:v8:a activity-summary:v8:a))
    ?.  .^(? %gu (snoc activity %$))  ~
    =/  path  (weld activity /v4/activity/unreads/noun)
    `(my .^((list [p=source:v8:a q=activity-summary:v8:a]) %gx path))
  =/  start  (offset:spec args)
  =/  items
    %+  turn  (scag 25 (slag start rows))
    |=  who=@p
    =/  count=json
      ?~  unread  ~
      =/  summary  (~(get by u.unread) [%dm %ship who])
      (numb:enjs:format ?~(summary 0 count.u.summary))
    =/  last=json
      ?.  (available [%dm who ~])  ~
      =/  recent  rows:(load:~(. reader bowl) [%dm who ~] ~ 1)
      ?~  recent  ~
      ?~  message.i.recent  ~
      (message-json:hp u.message.i.recent)
    %-  pairs:enjs:format
    :~  ['ship' %s (scot %p who)]
        ['invited' %b (~(has in invited) who)]
        ['nickname' %s (clip-text:hp (fall (nickname who) '') 128)]
        ['last_message' last]
        ['unread' count]
    ==
  (directory-page:spec start (lent rows) items)
--
