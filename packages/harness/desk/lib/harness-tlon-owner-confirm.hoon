::  The owner's say on a group their bot asks to delete, hosted by their
::  ship or the bot's: the card that asks, the owner's tap on it and whether
::  a call may go ahead.
::  Nothing is saved: the owner's DM holds the card and the tap, and these
::  arms read them from its posts. Pure; the Tlon hand owns the authority
::  checks and every effect.
::
::  The tool's confirm argument is the model's, written in the call it
::  guards. A tap is the owner's own post, which no text the model reads
::  can write.
/+  work-card=harness-tlon-work-card, wp=harness-tlon-workspace-plan,
    spec=harness-tlon-tool, text=harness-text
|%
::  What the DM says about deleting one group
::
::    %none: nothing is asked: no card, one the owner answered Keep, or
::      one asked or answered too long ago. A call posts a new card.
::    %waiting: a card asks, and the owner has not answered it
::    %allowed: the owner tapped Delete
::
+$  standing  ?(%none %waiting %allowed)
++  prefix  delete-prefix:wp
::  +window: how long a card or a tap counts. A tap lasts long enough to
::  send again a call that was not answered, and not so long that it
::  deletes a later group of the same name.
::
++  window  ~m10
::  The buttons' messages reach the model as the owner's own words, so they
::  name the group by its ID. Any admin of a group can write its title.
::
++  delete-message
  |=(flag=[@p @tas] (cat 3 'Delete the group ' (flag-id:spec flag)))
++  keep-message
  |=(flag=[@p @tas] (cat 3 'Keep the group ' (flag-id:spec flag)))
::  +shown: a title as the card shows it, within the app's limit on a text
::
++  shown
  |=(title=@t (clip-plain:text title 200))
::  +fallback: the card's text, for apps that cannot draw it
::
++  fallback
  |=  [flag=[@p @tas] title=@t]
  ^-  @t
  %+  rap  3
  :~  'Delete the group "'  (shown title)  '" ('  (flag-id:spec flag)
      ')? Update Tlon to answer from this card.'
  ==
::  +blob: the card. Its group line is the group it asks about, read back
::  by +card.
::
++  blob
  |=  [id=@t flag=[@p @tas] title=@t]
  ^-  @t
  =/  button
    |=  [id=@t label=@t variant=@t result=@t message=@t extra=(list [@t json])]
    ^-  (list json)
    :~  %-  pairs:enjs:format
        %+  weld  extra
        ^-  (list [@t json])
        :~  ['id' %s id]
            ['component' %s 'Button']
            ['child' %s (cat 3 id '-label')]
            ['variant' %s variant]
            ['resultLabel' %s result]
            ['action' (send-action:work-card message)]
        ==
        (text:work-card (cat 3 id '-label') label ~)
    ==
  =/  kicker
    %-  pairs:enjs:format
    :~  ['id' %s 'kicker']  ['component' %s 'Text']  ['text' %s 'Delete group']
        ['role' %s 'kicker']
    ==
  =/  components=(list json)
    ;:  weld
        :~  (pairs:enjs:format ~[['id' %s 'root'] ['component' %s 'Card'] ['child' %s 'body']])
            %-  pairs:enjs:format
            :~  ['id' %s 'body']
                ['component' %s 'Column']
                :+  'children'  %a
                ~[[%s 'kicker'] [%s 'title'] [%s 'group'] [%s 'warning'] [%s 'actions']]
            ==
            kicker
            (text:work-card 'title' (shown title) `'h3')
            (text:work-card 'group' (flag-id:spec flag) `'caption')
            %^  text:work-card  'warning'
              'Your bot asked to delete this group and everything in it. This cannot be undone.'
            ~
            %-  pairs:enjs:format
            :~  ['id' %s 'actions']
                ['component' %s 'Row']
                ['children' %a ~[[%s 'keep'] [%s 'delete']]]
            ==
        ==
        (button 'keep' 'Keep' 'secondary' 'You kept the group.' (keep-message flag) ~)
        %:  button
          'delete'
          'Delete'
          'primary'
          'You asked to delete the group.'
          (delete-message flag)
          ~[['tone' %s 'destructive']]
        ==
    ==
  (surface:work-card id components &)
::  +worded: is this the message one of the card's buttons sends?
::
++  worded
  |=  message=@t
  ^-  ?
  =/  words  (trip message)
  |(=("Delete the group ~" (scag 18 words)) =("Keep the group ~" (scag 16 words)))
::  +tap: the owner's Delete (&) or Keep (|) on a card, from the selection
::  receipt the app puts in the message's blob
::
++  tap
  |=  blob=(unit @t)
  ^-  (unit [id=@t delete=?])
  =/  found  (pick:wp blob prefix)
  ?~  found  ~
  ?:  =('delete' component.u.found)  `[surface.u.found &]
  ?:  =('keep' component.u.found)  `[surface.u.found |]
  ~
::  +card: the card a bot post carries, read back from its blob
::
++  card
  |=  blob=(unit @t)
  ^-  (unit [id=@t flag=[@p @tas]])
  ?~  blob  ~
  %-  mole
  |.
  =/  [id=@t parts=(map @t (map @t json))]  (drawn:wp u.blob)
  ?>  =(prefix (end [3 (met 3 prefix)] id))
  =/  group  (~(got by (~(got by parts) 'group')) 'text')
  ?>  ?=(%s -.group)
  [id (flag:spec p.group)]
::  +cards: the cards .our posted, oldest first
::
++  cards
  |=  [posts=(list post:wp) our=@p]
  ^-  (list [at=@da id=@t flag=[@p @tas]])
  %+  murn  posts
  |=  =post:wp
  ?.  =(our author.post)  ~
  =/  found  (card blob.post)
  ?~(found ~ `[at.post u.found])
::  +review: what the DM says about deleting .flag. Posts are oldest first;
::  .our wrote the cards, .owner the taps. Only the newest card about the
::  group counts, and only the owner's last tap on it. A Keep ends its
::  card, so an owner who then asks for the deletion gets a new one.
::
++  review
  |=  [posts=(list post:wp) our=@p owner=@p flag=[@p @tas] now=@da]
  ^-  standing
  =/  asked
    (skim (cards posts our) |=([* * about=[@p @tas]] =(flag about)))
  ?~  asked  %none
  =/  this  (rear asked)
  =/  taps=(list [at=@da delete=?])
    %+  murn  posts
    |=  =post:wp
    ?.  =(owner author.post)  ~
    =/  found  (tap blob.post)
    ?~  found  ~
    ?.  =(id.this id.u.found)  ~
    `[at.post delete.u.found]
  ?~  taps
    ?:((lte now (add at.this window)) %waiting %none)
  =/  last  (rear taps)
  ?:(&(delete.last (lte now (add at.last window))) %allowed %none)
::  +note: what the model is told about a tap, appended to the owner's
::  message
::
++  note
  |=  [posts=(list post:wp) our=@p id=@t delete=?]
  ^-  @t
  =/  known  (cards posts our)
  =/  found  (skim known |=([* card=@t *] =(id card)))
  ?~  found
    '\0a[Delete card: this card is no longer known to you, so nothing will be deleted from it. Say so in one line.]'
  =/  flag  flag.i.found
  =/  name  (flag-id:spec flag)
  =/  about  (skim known |=([* * about=[@p @tas]] =(flag about)))
  ?.  =(id id:(rear about))
    %+  rap  3
    :~  '\0a[Delete card: the owner tapped a card about '  name
        ' that a newer card replaced. Delete nothing; say in one line to use the latest card.]'
    ==
  ?.  delete
    %+  rap  3
    :~  '\0a[Delete card: the owner tapped Keep for the group '  name
        '. Delete nothing, say in one line that it is kept, and do not call delete_group for it again unless they ask.]'
    ==
  ::  A group this ship hosts is deleted on its own account.
  %+  rap  3
  :~  '\0a[Delete card: the owner tapped Delete for the group '  name
      '. Call the tlon tool now with action "delete_group", '
      ?:(=(our -.flag) 'no account, ' 'account "owner", ')
      'group "'  name  '" and confirm "'  name
      '", and follow its result. Delete nothing else.]'
  ==
--
