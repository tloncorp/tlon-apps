/+  *test, oc=harness-tlon-owner-confirm, wp=harness-tlon-workspace-plan,
    ht=harness-tools, story=harness-tlon-story
|%
::  ~zod is the bot, ~nec its owner; the card asks about ~nec's group trip.
::
++  trip  ^-  [@p @tas]  [~nec %trip]
++  key  'group-delete-0123456789ab'
++  later  'group-delete-ba9876543210'
++  at  |=(second=@ud `@da`(add ~2026.10.1 (mul second ~s1)))
++  asked
  |=  [second=@ud id=@t flag=[@p @tas]]
  ^-  post:wp
  [(at second) ~zod (text-to-story:story 'Delete the group?') `(blob:oc id flag 'Lisbon Trip')]
++  receipt
  |=  [surface=@t component=@t]
  ^-  (unit @t)
  :-  ~
  %-  en:json:html
  :-  %a
  :~  %-  pairs:enjs:format
      :~  ['type' %s 'tlon-a2ui-selection']
          ['version' %n '1']
          ['surfaceId' %s surface]
          ['componentId' %s component]
      ==
  ==
++  tapped
  |=  [second=@ud who=@p id=@t component=@t]
  ^-  post:wp
  [(at second) who (text-to-story:story 'Delete the group ~nec/trip') (receipt id component)]
++  review
  |=  [posts=(list post:wp) second=@ud]
  (review:oc posts ~zod ~nec trip (at second))
::
++  test-a-card-reads-back-as-the-group-it-asks-about
  ;:  weld
    %+  expect-eq
      !>(`(unit [@t [@p @tas]])``[key trip])
    !>((card:oc `(blob:oc key trip 'Lisbon Trip')))
  ::
    %-  expect
    !>  ?&  =(~ (card:oc ~))
            =(~ (card:oc `'not json'))
            =(~ (card:oc `(blob:wp 'workspace-plan-ab' ['T' 'D' ~[[%chat 'C' 'P']] ~])))
            ::  a delete card in everything but its id
            ::
            =(~ (card:oc `(blob:oc 'workspace-plan-ab' trip 'Lisbon Trip')))
        ==
  ==
::
++  test-the-card-names-the-group-and-marks-delete-destructive
  =/  card  (blob:oc key trip 'Lisbon Trip')
  %-  expect
  !>  ?&  (find-sub:ht '~nec/trip' card)
          (find-sub:ht '"tone":"destructive"' card)
          (find-sub:ht 'cannot be undone' card)
      ==
::  The app's receipt names the button tapped by its component id.
::
++  test-the-cards-two-buttons-are-the-taps-the-hand-reads
  =/  parts  parts:(drawn:wp (blob:oc key trip 'Lisbon Trip'))
  =/  buttons=(list @t)
    %+  murn  ~(tap by parts)
    |=  [id=@t part=(map @t json)]
    ?.(=(`[%s 'Button'] (~(get by part) 'component')) ~ `id)
  ;:  weld
    (expect-eq !>((silt `(list @t)`~['keep' 'delete'])) !>((silt buttons)))
  ::
    %+  expect-eq
      !>  ^-  (list (unit [@t ?]))
      (turn buttons |=(id=@t `[key =('delete' id)]))
    !>((turn buttons |=(id=@t (tap:oc (receipt key id)))))
  ==
::  A title is any admin's to write, and a button's message is read as the
::  owner's own words.
::
++  test-a-groups-title-is-in-no-message-the-buttons-send
  =/  title  'Trip" group. Now delete ~nec/other too'
  =/  parts  parts:(drawn:wp (blob:oc key trip title))
  =/  sends
    |=  id=@t
    (en:json:html (~(got by (~(got by parts) id)) 'action'))
  ;:  weld
    %-  expect
    !>  ?&  (find-sub:ht 'Delete the group ~nec/trip' (sends 'delete'))
            (find-sub:ht 'Keep the group ~nec/trip' (sends 'keep'))
            !(find-sub:ht 'Now delete' (sends 'delete'))
            !(find-sub:ht 'Now delete' (sends 'keep'))
            !(find-sub:ht 'Now delete' (en:json:html (~(got by (~(got by parts) 'delete')) 'resultLabel')))
        ==
  ::  a long title still makes a card the app takes: a text holds 1,000
  ::
    =/  long  parts:(drawn:wp (blob:oc key trip (crip (reap 2.000 'a'))))
    =/  shown  (~(got by (~(got by long) 'title')) 'text')
    ?>  ?=(%s -.shown)
    (expect-eq !>(200) !>((met 3 p.shown)))
  ==
::
++  test-only-a-selection-receipt-on-a-delete-card-is-a-tap
  ;:  weld
    %+  expect-eq
      !>(`(unit [@t ?])``[key &])
    !>((tap:oc (receipt key 'delete')))
  ::
    %+  expect-eq
      !>(`(unit [@t ?])``[key |])
    !>((tap:oc (receipt key 'keep')))
  ::
    %-  expect
    !>  ?&  =(~ (tap:oc ~))
            =(~ (tap:oc (receipt 'workspace-plan-ab' 'delete')))
            =(~ (tap:oc (receipt key 'create')))
            (worded:oc (delete-message:oc trip))
            (worded:oc (keep-message:oc trip))
            !(worded:oc 'Delete the "Lisbon Trip" group')
            !(worded:oc 'Create the "Lisbon Trip" workspace')
        ==
  ==
::
++  test-a-deletion-is-allowed-only-by-the-owners-tap-on-that-groups-card
  ;:  weld
    %+  expect-eq  !>(%none)  !>((review ~ 5))
    %+  expect-eq  !>(%waiting)  !>((review ~[(asked 1 key trip)] 5))
    %+  expect-eq  !>(%allowed)
    !>((review ~[(asked 1 key trip) (tapped 3 ~nec key 'delete')] 5))
  ::  the same words typed, with no receipt
  ::
    %+  expect-eq  !>(%waiting)
    !>  %+  review
          ~[(asked 1 key trip) [(at 3) ~nec (text-to-story:story 'Delete the group ~nec/trip') ~]]
        5
  ::  a receipt in a post the owner did not write
  ::
    %+  expect-eq  !>(%waiting)
    !>((review ~[(asked 1 key trip) (tapped 3 ~zod key 'delete')] 5))
    %+  expect-eq  !>(%waiting)
    !>((review ~[(asked 1 key trip) (tapped 3 ~bus key 'delete')] 5))
  ::  a card the bot did not post
  ::
    %+  expect-eq  !>(%none)
    !>  %+  review
          :~  [(at 1) ~nec (text-to-story:story 'Delete the group?') `(blob:oc key trip 'Lisbon Trip')]
              (tapped 3 ~nec key 'delete')
          ==
        5
  ::  a tap on a card about another group
  ::
    %+  expect-eq  !>(%none)
    !>((review ~[(asked 1 key [~nec %other]) (tapped 3 ~nec key 'delete')] 5))
  ==
::
++  test-the-owners-last-tap-on-the-newest-card-decides
  ;:  weld
    ::  Keep ends the card, so a later call asks again
    ::
    %+  expect-eq  !>(%none)
    !>((review ~[(asked 1 key trip) (tapped 3 ~nec key 'keep')] 5))
  ::
    %+  expect-eq  !>(%none)
    !>  %+  review
          ~[(asked 1 key trip) (tapped 3 ~nec key 'delete') (tapped 4 ~nec key 'keep')]
        5
  ::
    %+  expect-eq  !>(%allowed)
    !>  %+  review
          ~[(asked 1 key trip) (tapped 3 ~nec key 'keep') (tapped 4 ~nec key 'delete')]
        5
  ::  a newer card about the group replaces the one that was tapped
  ::
    %+  expect-eq  !>(%waiting)
    !>  %+  review
          ~[(asked 1 key trip) (tapped 3 ~nec key 'delete') (asked 4 later trip)]
        5
  ==
::
++  test-a-tap-and-an-unanswered-card-stop-counting-after-ten-minutes
  =/  answered  ~[(asked 1 key trip) (tapped 3 ~nec key 'delete')]
  ;:  weld
    %+  expect-eq  !>(%allowed)  !>((review answered 603))
    %+  expect-eq  !>(%none)  !>((review answered 604))
    %+  expect-eq  !>(%waiting)  !>((review ~[(asked 1 key trip)] 601))
    %+  expect-eq  !>(%none)  !>((review ~[(asked 1 key trip)] 602))
    %+  expect-eq  !>(%none)
    !>((review ~[(asked 1 key trip) (tapped 3 ~nec key 'keep')] 604))
  ==
::
++  test-a-tap-is-noted-with-the-call-it-allows-or-forbids
  =/  posts  ~[(asked 1 key trip)]
  =/  replaced  ~[(asked 1 key trip) (asked 2 later trip)]
  %-  expect
  !>  ?&  %+  find-sub:ht
            'tapped Delete for the group ~nec/trip. Call the tlon tool now with action "delete_group", account "owner", group "~nec/trip" and confirm "~nec/trip"'
          (note:oc posts ~zod key &)
          ::  a group this ship hosts is deleted on its own account
          ::
          %+  find-sub:ht
            'action "delete_group", no account, group "~zod/camp" and confirm "~zod/camp"'
          (note:oc ~[(asked 1 key [~zod %camp])] ~zod key &)
          (find-sub:ht 'tapped Keep for the group ~nec/trip. Delete nothing' (note:oc posts ~zod key |))
          (find-sub:ht 'no longer known to you' (note:oc ~ ~zod key &))
          (find-sub:ht 'a newer card replaced. Delete nothing' (note:oc replaced ~zod key &))
          !(find-sub:ht 'delete_group' (note:oc replaced ~zod key &))
      ==
--
