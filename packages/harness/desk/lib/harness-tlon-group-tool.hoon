::  Group administration and invitation workflows: one durable native effect.
/-  g=groups-ver
/+  spec=harness-tlon-tool, policy=harness-tlon-group-policy,
    project=harness-tlon-project
|_  bowl=bowl:gall
::
++  handles
  |=  action=@t
  =/  actions=(list @t)
    :~  'create_group'
        'list_roles'
        'create_role'
        'update_role'
        'assign_role'
        'remove_role'
        'promote_member'
        'demote_member'
        'set_group_privacy'
        'list_group_requests'
        'approve_join_request'
        'reject_join_request'
        'revoke_group_invite'
        'list_group_invites'
        'request_group_invite'
        'accept_group_invite'
        'decline_group_invite'
        'cancel_group_join'
        'delete_group'
        'delete_channel'
        'delete_role'
        'kick_member'
        'ban_member'
        'unban_member'
        'add_channel_readers'
        'remove_channel_readers'
        'set_main_chat'
        'pin_channel'
        'unpin_channel'
    ==
  (lien actions |=(value=@t =(value action)))
::
++  groups
  ^-  groups:v9:g
  .^(groups:v9:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v2/groups/noun)
::
::  +project-groups: every group with its blob, which Groups reads out from
::  its third version of the path on. A read it does not serve would crash
::  the event, so its desk is asked for that version's mark first.
::
++  project-groups
  ^-  (unit groups:v11:g)
  ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)  ~
  =/  =desk  .^(desk %gd /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
  ?.  .^(? %cu /(scot %p our.bowl)/[desk]/(scot %da now.bowl)/mar/groups-3/hoon)  ~
  `.^(groups:v11:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v3/groups/noun)
::  The receipt uses the resolved group even when a pin names only a channel.
++  workspace-key
  |=  =flag:g
  (cat 3 workspace-prefix (group-id flag))
::
++  workspace-prefix  'pending: workspace '
::
++  workspace-pending
  |=  body=@t
  =(workspace-prefix (end [3 (met 3 workspace-prefix)] body))
::
++  workspace-visible
  |=  [key=@t action=@t args=json]
  ^-  ?
  =/  target  (need (read-nest:project (required:spec args 'channel' 256)))
  %+  lien  ~(tap by (need project-groups))
  |=  [=flag:g =group:v11:g]
  ?.  =(key (workspace-key flag))  |
  =/  layout  (read-layout:project blob.group)
  ?:  =('set_main_chat' action)
    &((~(has by channels.group) target) =(`target main.layout))
  =/  pinned  (lien pins.layout |=(=nest:g =(target nest)))
  =(pinned =('pin_channel' action))
::
++  foreigns
  ^-  foreigns:v8:g
  .^(foreigns:v8:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v1/foreigns/noun)
::
++  group-id
  |=  flag=[@p @tas]
  (rap 3 (scot %p -.flag) '/' +.flag ~)
::
++  invited
  |=  foreign=foreign:v8:g
  (lien invites.foreign |=(invite=invite:v8:g valid.invite))
::  +invited-by: whether .foreign holds a pending invite from .who
::
++  invited-by
  |=  [foreign=foreign:v8:g who=@p]
  (lien invites.foreign |=(invite=invite:v8:g &(valid.invite =(who from.invite))))
::  +join: join .flag and its channels with the invite on the ship
::
++  join
  |=  [=wire flag=[@p @tas]]
  ^-  card:agent:gall
  [%pass wire %agent [our.bowl %groups] %poke %group-join !>([flag &])]
::  +decline: decline the invites to .flag on the ship
::
++  decline
  |=  [=wire flag=[@p @tas]]
  ^-  card:agent:gall
  [%pass wire %agent [our.bowl %groups] %poke %invite-decline !>(flag)]
::
++  run
  |=  [args=json wire=wire]
  ^-  [body=@t effect=(unit card:agent:gall)]
  ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
    [(stopped:spec %groups) ~]
  =/  action  (required:spec args 'action' 32)
  ?>  (handles action)
  ?:  =('list_group_invites' action)
    (list-invites args)
  ?:  |(=('list_roles' action) =('list_group_requests' action))
    =/  flag  (flag:spec (required:spec args 'group' 256))
    =/  group  (~(get by groups) flag)
    ?~  group  [(absent:spec 'group') ~]
    ?:  =('list_roles' action)
      (list-roles args u.group)
    (list-requests args flag u.group)
  ::  The policy refuses a taken name outright; say why, or the model takes
  ::  over the group that holds the name instead of creating its own.
  ?:  ?&  =('create_group' action)
          (~(has by groups) [our.bowl (slug:spec (required:spec args 'name' 64))])
      ==
    :_  ~
    %+  rap  3
    :~  'error: this ship already has a group named '  (required:spec args 'name' 64)
        '; choose a name no group uses. An existing group is not a stand-in for a new one.'
    ==
  ?:  =('set_main_chat' action)
    (workspace args wire %main)
  ?:  |(=('pin_channel' action) =('unpin_channel' action))
    (pin args wire =('pin_channel' action))
  =/  effect  (command args wire action)
  ?~  effect  ['error: permission_denied only a group admin can make this change' ~]
  =/  body
    %+  rap  3
    :~  'accepted: local Tlon acknowledged '
        action
        '; verify with list_roles/list_members/list_group_requests/list_group_invites; remote completion is not confirmed'
    ==
  [body effect]
::
++  list-invites
  |=  args=json
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows  ~(tap by foreigns)
  =/  items
    %+  turn  rows
    |=  [flag=[@p @tas] foreign=foreign:v8:g]
    =/  fields=(list [@t json])
      :~  ['group' %s (group-id flag)]
          ['title' %s ?~(preview.foreign '' title.meta.u.preview.foreign)]
          ['has_invite' %b (invited foreign)]
          ['progress' ?~(progress.foreign ~ [%s u.progress.foreign])]
      ==
    %-  pairs:enjs:format
    ?.  =(`%error progress.foreign)  fields
    :-  ['warning' %s 'Group operation failed. Only has_invite=true indicates a valid invitation.']
    fields
  [(en:json:html (directory:spec args items)) ~]
::
++  list-roles
  |=  [args=json group=group:v9:g]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  rows  ~(tap by roles.group)
  =/  items
    %+  turn  rows
    |=  [id=@tas role=role:v9:g]
    %-  pairs:enjs:format
    :~  ['role' %s id]
        ['title' %s title.meta.role]
        ['description' %s description.meta.role]
        ['admin' %b (~(has in admins.group) id)]
    ==
  [(en:json:html (directory:spec args items)) ~]
::
++  list-requests
  |=  [args=json flag=[@p @tas] group=group:v9:g]
  ^-  [body=@t effect=(unit card:agent:gall)]
  ?.  (admin:policy our.bowl -.flag group)
    ['error: permission_denied only a group admin can read requests' ~]
  ::  Never expose invitation tokens, referral links or request bodies.
  =/  pending  ~(tap in ~(key by pending.admissions.group))
  =/  requests  ~(tap in ~(key by requests.admissions.group))
  =/  invites  ~(tap in ~(key by invited.admissions.group))
  =/  ships
    |=  rows=(list @p)
    :-  %a
    %+  turn  (scag 100 (slag (offset:spec args) rows))
    |=  who=@p
    [%s (scot %p who)]
  =/  result
    =/  next-offset  (add (offset:spec args) 100)
    =/  more
      ?|  (gth (lent pending) next-offset)
          (gth (lent requests) next-offset)
          (gth (lent invites) next-offset)
      ==
    %-  pairs:enjs:format
    :~  ['pending' (ships pending)]
        ['requests' (ships requests)]
        ['invited' (ships invites)]
        ['has_more' %b more]
        ['next_offset' ?:(more [%s (scot %ud next-offset)] ~)]
    ==
  [(en:json:html result) ~]
::
++  command
  |=  [args=json wire=wire action=@t]
  ^-  (unit card:agent:gall)
  ?:  =('create_group' action)
    :-  ~
    :*  %pass  wire  %agent  [our.bowl %groups]  %poke  %group-command
        !>(`c-groups:v8:g`[%create (create:policy args our.bowl groups)])
    ==
  =/  flag  (flag:spec (required:spec args 'group' 256))
  ?:  =('request_group_invite' action)
    ?>  !(~(has by groups) flag)
    `[%pass wire %agent [our.bowl %groups] %poke %group-knock !>(flag)]
  ?:  ?|  =('accept_group_invite' action)
          =('decline_group_invite' action)
          =('cancel_group_join' action)
      ==
    ?>  !(~(has by groups) flag)
    =/  foreign  (~(got by foreigns) flag)
    ?:  =('cancel_group_join' action)
      ?>  ?=(^ progress.foreign)
      `[%pass wire %agent [our.bowl %groups] %poke %group-cancel !>(flag)]
    ?>  (invited foreign)
    ?:  =('accept_group_invite' action)
      `(join wire flag)
    `(decline wire flag)
  =/  group  (~(got by groups) flag)
  ?.  (admin:policy our.bowl -.flag group)  ~
  :-  ~
  :*  %pass  wire  %agent  [our.bowl %groups]  %poke  %group-action-4
      !>(`a-groups:v8:g`[%group flag (manage:policy args our.bowl flag group)])
  ==
++  pin
  |=  [args=json =wire pinning=?]
  (workspace args wire ?:(pinning %pin %unpin))
::  A pin can name any uniquely listed channel. Changing the main chat
::  names the workspace explicitly and takes only a chat listed there.
::
++  workspace
  |=  [args=json =wire edit=?(%main %pin %unpin)]
  ^-  [body=@t effect=(unit card:agent:gall)]
  =/  main  =(%main edit)
  =/  pinning  =(%pin edit)
  =/  parsed  (read-nest:project (string:spec args 'channel' '' 256))
  ?~  parsed
    :_  ~
    'error: channel must be a channel ID like chat/~ship/name; use list_channels for it'
  =/  =nest:g  u.parsed
  ?:  &(main !=(%chat p.nest))
    ['error: set_main_chat requires a chat channel in the group' ~]
  =/  target=(unit flag:g)
    ?.  main  ~
    (mole |.((flag:spec (required:spec args 'group' 256))))
  ?:  &(main ?=(~ target))  ['error: set_main_chat requires group=~ship/name' ~]
  ?.  blob-writes
    :_  ~
    'error: this ship cannot write workspace settings'
  =/  all
    .^(groups:v11:g %gx /(scot %p our.bowl)/groups/(scot %da now.bowl)/v3/groups/noun)
  =/  listing
    %+  skim  ~(tap by all)
    |=  [=flag:g =group:v11:g]
    &(?~(target & =(u.target flag)) (~(has by channels.group) nest))
  ?.  ?=([* ~] listing)
    :_  ~
    ?:  main  'error: choose a chat listed in this group by list_channels'
    'error: that channel is not in exactly one of your groups; use list_channels for its exact ID'
  =/  =flag:g  p.i.listing
  =/  =group:v11:g  q.i.listing
  =/  seat  (~(get by seats.group) our.bowl)
  ?.  ?|  =(our.bowl p.flag)
          &(?=(^ seat) !=(~ (~(int in roles.u.seat) admins.group)))
      ==
    [(rap 3 'error: only an admin of ' (group-id flag) ' can change its workspace settings' ~) ~]
  ?:  &(pinning =(`nest (main-chat:project group)))
    :_  ~
    'error: that is the main chat; pins are the other channels shown on it'
  =/  next
    ?:  main  (with-main:project blob.group nest)
    (with-pin:project blob.group nest pinning `~(key by channels.group))
  ?-  -.next
      %same
    :_  ~
    ?:  main  'ok: already the main chat'
    ?:(pinning 'ok: already pinned' 'ok: was not pinned')
  ::
      %full
    :_  ~
    'error: the main chat already has 8 pins; unpin one first'
  ::
      %foreign
    :_  ~
    'error: this workspace\'s settings are in a form this tool does not write; change it in the app'
  ::
      %ok
    :-  (workspace-key flag)
    :-  ~
    :*  %pass  wire  %agent  [our.bowl %groups]  %poke  %group-action-5
        !>(`a-groups:v11:g`[%group flag [%blob blob.next]])
    ==
  ==
::  +blob-writes: whether this ship's Groups takes a blob through the action
::  version that carries it. Asking an older one would fail the poke.
::
++  blob-writes
  ^-  ?
  ?.  .^(? %gu /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)  |
  =/  =desk  .^(desk %gd /(scot %p our.bowl)/groups/(scot %da now.bowl)/$)
  ?&  .^(? %cu /(scot %p our.bowl)/[desk]/(scot %da now.bowl)/mar/groups-3/hoon)
      .^(? %cu /(scot %p our.bowl)/[desk]/(scot %da now.bowl)/mar/group/action-5/hoon)
  ==
--
