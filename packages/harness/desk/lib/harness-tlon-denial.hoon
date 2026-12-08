::  Silent, rate-limited audit of unpermissioned addressed activity.
::  No outgoing message, inference or Harness grant. Also the rate limit on
::  notices to senders whose admission the hand ledger refused.
/-  t=harness-tlon, a=activity-ver
|%
++  sender
  |=  [our=@p event=incoming-event:v8:a]
  ^-  (unit @p)
  =/  who=(unit @p)
    ?+  -.event  ~
      %dm-invite  ?:(?=(%ship -.whom.event) `p.whom.event ~)
      %dm-post  ?:(&(?=(%ship -.whom.event) =(p.whom.event p.id.key.event)) `p.id.key.event ~)
      %dm-reply  ?:(&(?=(%ship -.whom.event) =(p.whom.event p.id.key.event)) `p.id.key.event ~)
      %post  ?:(mention.event `p.id.key.event ~)
      %reply  ?:(|(mention.event =(our p.id.parent.event)) `p.id.key.event ~)
    ==
  ?~  who  ~
  ?:(=(our u.who) ~ who)
++  allowed
  |=  [now=@da who=@p event=@t notices=(list notice:t)]
  ^-  ?
  =/  denied  (skim notices |=(n=notice:t =('permission-denied' kind.n)))
  ?.  (lth (lent (skim denied |=(n=notice:t (gth (add at.n ~m1) now)))) 8)  |
  !(lien denied |=(n=notice:t |(=(event event.n) &(=(who actor.n) (gth (add at.n ~m5) now)))))
::  A sender the hand ledger refused hears so once per conversation per five
::  minutes, for as long as the feed keeps the earlier notice.
++  refusal-allowed
  |=  [now=@da who=@p address=@t notices=(list notice:t)]
  ^-  ?
  =/  told  (skim notices |=(n=notice:t =('refusal-notice' kind.n)))
  !(lien told |=(n=notice:t &(=(who actor.n) =(address address.n) (gth (add at.n ~m5) now))))
::  Bots answering each other in one conversation stop after three admitted
::  bot messages in a row, for as long as the feed keeps them. A `bot-limit`
::  since the conversation's last person counts as reported even when older
::  than the newest three, as after the feed evicted a run that then rebuilt.
++  bot-run
  |=  [address=@t notices=(list notice:t)]
  ^-  [capped=? reported=?]
  (run 'bot-message' 'bot-limit' address notices)
::  Reactions start at most three turns in a row in one conversation, the
::  same way: a reaction carries no bot marker, so two bots could otherwise
::  trade turns by reacting to each other's posts.
++  reaction-run
  |=  [address=@t notices=(list notice:t)]
  ^-  [capped=? reported=?]
  (run 'reaction' 'reaction-limit' address notices)
::  +run: whether three .counted entries since the conversation's last
::  `message` are in the feed, and whether a .limit entry is
::
::    Every other kind neither counts nor ends the run.
++  run
  |=  [counted=@t limit=@t address=@t notices=(list notice:t)]
  ^-  [capped=? reported=?]
  =/  count=@ud  0
  =/  reported=?  |
  |-
  ?~  notices  [(gte count 3) reported]
  ?.  =(address address.i.notices)  $(notices t.notices)
  ?:  =('message' kind.i.notices)  [(gte count 3) reported]
  %=  $
    notices  t.notices
    count  ?:(=(counted kind.i.notices) +(count) count)
    reported  |(reported =(limit kind.i.notices))
  ==
--
