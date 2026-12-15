::  Maintenance, request expiry and bounded Activity catch-up only. Publication retries never
::  create timers: native head invalidations and receipts drive delivery.
/-  t=harness-tlon
/+  ask=harness-tlon-approval
|%
::
++  seat-prefix  'pending: admin seat in '
++  awaiting-seat
  |=  body=@t
  =(seat-prefix (end [3 (met 3 seat-prefix)] body))
::
++  deadline
  |=  [now=@da state=state-11:t]
  ^-  (unit @da)
  =/  presence-deadlines=(list @da)
    ?.  enabled.policy.state  ~
    %+  turn  ~(val by computing.state)
    |=  lease=presence-lease:t
    (add at.lease ~s10)
  =/  tool-deadlines=(list @da)
    %+  murn  ~(tap by tool-receipts.state)
    |=  [id=@uv receipt=tool-receipt:t]
    ?.  &(=(%sending stage.receipt) !(~(has by browser-entries.state) id))  ~
    ?:  (awaiting-seat body.receipt)  `(add now ~s1)
    `(add at.receipt ~m1)
  =/  times  (weld presence-deadlines tool-deadlines)
  =.  times  (weld times (turn ~(val by browser-entries.state) |=(entry=browser-entry:t next.entry)))
  =?  times  &(enabled.policy.state enabled.lens.state)
    %+  weld  times
    %+  murn  ~(val by records.lens.state)
    |=  record=lens-record:t
    next.record
  =/  expiry  ?.(enabled.policy.state ~ (next-expiry:ask approvals.state))
  =?  times  ?=(^ expiry)  [u.expiry times]
  =?  times  &(enabled.policy.state !watching.state)  [(add now ~s2) times]
  =?  times  &(enabled.policy.state catching-up.state)  [(add now ~s1) times]
  ?~  times  ~
  =/  earliest=@da
    =/  least  i.times
    =/  rest  t.times
    |-
    ?~  rest  least
    $(least (min least i.rest), rest t.rest)
  ::  Overdue work gets a fresh wake, at least one second from now.
  `(max (add now ~s1) earliest)
--
