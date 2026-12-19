::  workspace history reads one chat at v4 and its threads at v5
/-  d=channels-ver, sr=steward-roster, h=harness, hh=harness-hand, wr=harness-rooms
/+  *test, recall=harness-fleet-history, fleet=harness-fleet, timed=harness-room-tasks
|%
++  moon  `@p`(add 0x1.0000.0000 ~sampel-sampel)
++  seat
  ^-  seat:wr
  [0v9 moon [%chat ~sampel-sampel %general] [~sampel-sampel %team] ~2026.12.1 %mentions |]
++  early  ~2026.12.4
++  start  ~2026.12.5
++  top    ~2026.12.7
++  other  ~2026.12.8
++  reply  ~2026.12.9
++  last   ~2026.12.10
++  words
  |=  id=@da
  ^-  @t
  ?:  =(early id)  'note predates grant'
  ?:  =(top id)  'note parent'
  ?:  =(reply id)  'note child'
  'note concealed'
++  posts
  ^-  paged-posts:v9:d
  =/  page  *paged-posts:v9:d
  =.  posts.page
    %+  gas:on-posts:v9:d  ~
    %+  turn  `(list @da)`~[early top other]
    |=  id=@da
    =/  row  *post:v9:d
    [id %& row(id id, author ~bud, sent id, content ~[[%inline ~[(words id)]]])]
  page
++  exact
  ^-  paged-posts:v10:d
  =/  page  *paged-posts:v10:d
  =.  posts.page
    %+  gas:on-posts:v10:d  ~
    %+  turn  `(list @da)`~[early top other]
    |=  id=@da
    =/  row  *post:v10:d
    [id %& row(id id, author ~bud, sent id, content ~[[%inline ~[(words id)]]])]
  page
++  replies
  ^-  replies:v10:d
  %+  gas:on-replies:v10:d  ~
  %+  turn  `(list @da)`~[reply last]
  |=  id=@da
  =/  row  *reply:v10:d
  [id %& row(id id, parent-id top, author ~bud, sent id, content ~[[%inline ~[(words id)]]])]
++  invoke
  |=  [parent=(unit @da) hidden=hidden-posts:d action=@t id=@da]
  ^-  @t
  =/  bowl  *bowl:gall
  =.  bowl  bowl(our ~sampel-sampel, src ~sampel-sampel, now ~2026.12.17)
  =/  tools  ~(. recall bowl)
  =/  spec  (fresh:fleet moon 'Scout')
  =/  room=lane:wr  [seat (my ~[[0v2 [parent 0]]]) ~]
  =/  scoped  (window:tools `room (my ~[[moon start]]))
  =/  sid  sid:(target:timed seat parent)
  =/  hands  *state:hh
  =.  active.hands  (my ~[[sid 0v2]])
  =/  args=json
    ?:  =('history' action)  [%o ~]
    ?:  =('search' action)  (pairs:enjs:format ~[['query' %s 'note']])
    =/  extra=(list [@t json])  ?:(=('tlon_react' action) ~[['emoji' %s '👍']] ~)
    (pairs:enjs:format [['message_id' %s (scot %da id)] extra])
  =/  call=tool-call:h  ['test' action (en:json:html args)]
  =/  attempt
    |.
    ?:  ?=(?(%'tlon_react' %'tlon_unreact') action)
      ?:(?=(^ (react:tools spec hands sid scoped call)) 'accepted' 'refused')
    (here:tools spec hands sid scoped call args action)
  =/  out
    %+  mink  [attempt %9 2 %0 1]
    |=  [ref=* raw=*]
    ^-  (unit (unit noun))
    =/  path  ;;(path raw)
    ?:  ?=([%gu @ ?(%channels %steward %vouch %chat) @ %$ ~] path)  ``&
    ?:  ?=([%gu @ %channels @ %v4 %chat @ %general ~] path)  ``&
    ?:  ?=([%gx @ %vouch @ %status @ %noun ~] path)  ``%bot
    ?:  ?=([%gx @ %steward @ %v1 %roster %steward-roster-update-1 ~] path)
      =/  bot  *bot:v2:sr
      ``[%init (my ~[[moon bot(harness 'harness')]])]
    ?:  ?=([%gx @ %channels @ %v1 %hidden-posts %noun ~] path)  ``hidden
    ::  a hidden parent blocks every post and reply scry.
    ?:  &(?=(^ parent) (~(has in hidden) u.parent))  ~
    ?:  ?=([%gx @ %channels @ %v4 %chat @ %general %posts *] path)  ``posts
    ?:  ?=([%gx @ %channels @ %v5 %chat @ %general %posts %post %id @ %replies *] path)  ``replies
    ?:  ?=([%gx @ %channels @ %v5 %chat @ %general %posts %older *] path)  ``exact
    ~
  ?>  ?=(%0 -.out)
  ;;(@t product.out)
++  has
  |=  [text=@t needle=@t]
  ?=(^ (find (trip needle) (trip text)))
++  test-grant-window-is-per-moon-and-cannot-predate-enrollment
  =/  tools  ~(. recall *bowl:gall)
  =/  room=lane:wr  [seat ~ ~]
  =/  grants  (my ~[[moon start] [~bud last]])
  =/  later  room(since.place top)
  %-  expect
  !>  ?&  =(`room (window:tools `room ~))
          =(`room (window:tools `room (my ~[[~bud last]])))
          =(`room(since.place start) (window:tools `room grants))
          =(`later (window:tools `later grants))
          =(~ (window:tools ~ grants))
      ==
++  test-history-search-and-neighbors-skip-hidden-and-pre-grant-rows
  %-  expect
  !>  %+  levy  `(list @t)`~['history' 'search' 'history_around']
      |=  action=@t
      =/  main  (invoke ~ (silt ~[other]) action top)
      =/  thread  (invoke `top (silt ~[last]) action reply)
      ?&  (has main 'note parent')
          !(has main 'predates')
          !(has main 'concealed')
          (has thread 'note child')
          !(has thread 'concealed')
      ==
++  test-hidden-parent-blocks-every-path-into-thread
  =/  hidden  (silt ~[top])
  %-  expect
  !>  ?&  =('error: conversation unavailable' (invoke `top hidden 'history' reply))
          =('error: conversation unavailable' (invoke `top hidden 'get_message' reply))
          =('error: conversation unavailable' (invoke `top hidden 'history_around' reply))
          =('refused' (invoke `top hidden 'tlon_react' reply))
          =('refused' (invoke `top hidden 'tlon_unreact' top))
          =('error: no active conversation' (invoke `early ~ 'history' reply))
      ==
++  test-direct-reads-and-reactions-recheck-hidden-posts-and-replies
  =/  hidden  (silt ~[other last])
  %-  expect
  !>  ?&  (has (invoke ~ hidden 'get_message' top) 'note parent')
          (has (invoke `top hidden 'get_message' reply) 'note child')
          (has (invoke ~ hidden 'get_message' other) 'error:')
          (has (invoke ~ hidden 'get_message' early) 'error:')
          (has (invoke `top hidden 'get_message' last) 'error:')
          (has (invoke `top hidden 'history_around' last) 'error:')
          =('accepted' (invoke ~ hidden 'tlon_react' top))
          =('accepted' (invoke `top hidden 'tlon_unreact' reply))
          =('refused' (invoke ~ hidden 'tlon_react' other))
          =('refused' (invoke `top hidden 'tlon_unreact' last))
          =('refused' (invoke ~ hidden 'tlon_react' early))
      ==
--
