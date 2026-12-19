# Groups

Creating, joining, leaving and running a group, which the phone app calls a workspace: group types and templates, invite links and join requests, the group info and settings screen, privacy, members, roles, inviting people, leaving and deleting.

## Make a new workspace with my Tlonbot in it
<!-- src: packages/app/features/top/CreateChatSheet.tsx, packages/app/features/top/ChatListScreen.tsx, packages/app/navigation/desktop/HomeSidebar.tsx, packages/shared/src/store/agentGroupOnboarding.ts, packages/shared/src/store/groupActions.ts -->

Phone: on the Workspaces tab, tap the plus icon at the top right, then `New Workspace`. The workspace is made straight away and its chat opens.
Desktop: click the plus icon at the top of the `Home` sidebar. In the `Start a conversation` box, pick `New Workspace`. If it isn't listed, the app on your computer doesn't know about your bot; make the workspace from the phone, or ask your bot to make one.
Who: accounts with a hosted Tlonbot. Without one, `New Workspace` is not in the menu.
Notes: there is nothing to choose: no type, name or people. It is a group with your bot in it and a `General` chat, named `My agent workspace` until someone renames it. Invite other people afterwards.

## Create a group without my bot
<!-- src: packages/app/features/top/CreateChatSheet.tsx, packages/app/features/groups/GroupTypeSelectionSheet.tsx, packages/app/features/top/ChatListScreen.tsx, packages/app/navigation/desktop/HomeSidebar.tsx, packages/shared/src/store/groupActions.ts, packages/app/navigation/utils.ts -->

Phone: on the Workspaces tab, tap the plus icon at the top right, then `New custom workspace`. On `Create a workspace`, pick `Quick workspace`, `Basic workspace` or a template. `Basic workspace` asks for a name; the others skip that. Pick people, or nobody, and tap `Create workspace`.
Desktop: click the plus icon at the top of the `Home` sidebar and pick `New custom workspace`. The same steps follow in dialogs.
Who: on the phone, `New custom workspace` only shows on accounts without a hosted Tlonbot; accounts with one get `New Workspace` instead. Desktop always shows `New custom workspace`.
Notes: new groups start out secret. On the phone, a group with one channel opens straight into its chat, and one with several opens on its channel list.

## Pick a group type or template
<!-- src: packages/app/features/groups/GroupTypeSelectionSheet.tsx, packages/api/src/types/groupTemplates.ts, packages/shared/src/store/groupActions.ts -->

Phone: the `Create a workspace` sheet offers three kinds. `Quick workspace` is `Start chatting right away with default settings`: one chat called `General`, and no name asked. `Basic workspace` is `Workspace with chat, gallery, and notebook channels`, and you name it. Below those is a template card; swipe it sideways to see the others.
Desktop: click the arrows on either side of the template card.
Notes: the templates are `Book Club`, `Cooking Club`, `Music`, `Running Club`, `Cinema Club` and `Garden Club`. Each makes a chat, a gallery and a notebook named for the theme, for example `Book chat`, `Now reading` and `Reviews`, and the group takes the template's name. Channels can be added or removed afterwards.

## Name a group while creating it
<!-- src: packages/app/features/groups/GroupTitleInputSheet.tsx, packages/app/features/groups/GroupTypeSelectionSheet.tsx, packages/app/features/top/CreateChatSheet.tsx, packages/app/ui/utils/channelUtils.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: only `Basic workspace` asks for a name. After you pick it, `Name your workspace` opens. Type in the `Workspace name` box and tap `Next`. `Next` stays greyed out until you type something.
Notes: a `Quick workspace` gets no name, so it shows its members' names, or `Untitled workspace` while you're the only one in it. A template group takes the template's name. An admin can rename any of them later with `Edit` on `Workspace info & settings`.

## Add people while creating a group
<!-- src: packages/app/features/top/CreateChatSheet.tsx, packages/app/ui/components/ContactBook.tsx, packages/app/ui/hooks/contactSorters.ts -->

Phone: the last step of `New custom workspace` is headed `Select contacts to invite`. Your contacts are listed. Tap each person you want, and tap again to unselect. To find someone, type in `Filter by nickname or id`; typing a person's full ID finds them even when they aren't a contact. Then tap `Create workspace`.
Notes: `Create workspace` works with nobody selected, so you can make the group first and invite people later. A contact marked `App version mismatch` can't be picked. `New Workspace` has no people step.

## Join a group with a code
<!-- src: packages/app/features/top/CreateChatSheet.tsx, packages/app/hooks/useGroupSearch.ts, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: on the Workspaces tab, tap the plus icon at the top right, then `Join a workspace with a code (reference)` at the bottom of the menu. Type or paste the code into `Enter workspace code` and tap `Go`. The group's preview appears, with a button to join or ask for an invite.
Desktop: the same link is at the bottom of the `Start a conversation` box.
Who: on the phone the link only shows on accounts without a hosted Tlonbot. Desktop always has it.
Notes: the code is the group's ID, like "~host/group-name", or a group reference containing it. A member gets the ID from `Copy ID` on the group's info screen. If the code isn't a valid ID, `Go` just closes the sheet. `Workspace not found` means nothing matched.

## Open a group invite link
<!-- src: apps/tlon-mobile/src/hooks/useDeepLinkListener.ts, packages/shared/src/store/inviteActions.ts, packages/app/features/top/ChatListScreen.tsx, packages/app/ui/components/GroupPreviewSheet.tsx -->

Phone: tap the link while you're signed in. Tlon Messenger opens on the Workspaces tab with that group's preview sheet. Tap the button it offers: `Accept invite`, or `Join workspace` for a public group. If you're already a member it says `Go to workspace`.
Notes: the app redeems the link for your account in the background, so the sheet can take a moment to appear. Which button you get depends on the group: a private group you hold no invite for shows `Request invite`. If the sheet doesn't appear, look for the group in your list on the Workspaces tab and tap it there.

## See a group's details before joining
<!-- src: packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/ui/components/ConnectionStatus.tsx, packages/app/features/top/ChatListScreen.tsx, packages/app/ui/components/Channel/index.tsx -->

Phone: the preview sheet shows the group's icon, name and host, a badge reading `Public Workspace`, `Private Workspace` or `Secret Workspace`, whether the host's node is `Online` or `Offline`, and the `Description` if one is set. Under that is the action: `Join workspace`, `Request invite`, `Accept invite` with `Reject invite`, or `Go to workspace` if you're already in.
Notes: the preview opens when you tap a group that's waiting in your list, a group reference someone posted in a chat, or a group invite link or notification. An `Incompatible` badge means the group's host runs an incompatible version of the app; joining is blocked until one of you updates.

## Join a public group
<!-- src: packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/hooks/useGroupActions.tsx, packages/app/ui/components/listItems/listItemUtils.tsx -->

Phone: open the group's preview from a link, a reference in a chat or a code, and tap `Join workspace`. The button changes to `Joining, please wait...`. Once you're in, the sheet closes and the group is in your list with a `NEW` badge.
Notes: `Join workspace` only shows for public groups. A private group shows `Request invite`, and a secret group needs an invite.

## Accept or decline a group invite
<!-- src: packages/app/ui/components/listItems/GroupListItem.tsx, packages/app/ui/components/listItems/listItemUtils.tsx, packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/features/top/ChatListScreen.tsx, packages/app/features/top/groupInvitePreview.ts, packages/app/navigation/desktop/HomeSidebar.tsx -->

Phone: the invite shows in your list on the Workspaces tab with an `Invite` badge. Tap it, then tap `Accept invite` to join or `Reject invite` to decline.
Desktop: the invite is in the `Home` sidebar. Click it for the same preview.
Notes: after accepting you see `Joining, please wait...`; the sheet closes when you're in. Rejecting removes the invite from your list. Tapping a group-invite notification opens the same sheet. If the invite hasn't reached your node yet, the sheet shows a spinner and closes by itself after about 15 seconds; open the invite from the list once it appears. Invites in the list have no press-and-hold menu.

## Ask to join a private group, or cancel the request
<!-- src: packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/ui/components/listItems/listItemUtils.tsx, packages/shared/src/db/queries.ts -->

Phone: open the group's preview and tap `Request invite`. To take it back, tap the group in your list on the Workspaces tab, where it now has a `Requested` badge, and tap `Cancel request`.
Notes: while you wait, the preview says `Invite requested`. An admin of the group has to accept the request. Only private groups take requests. A secret group's preview says `This workspace is secret` and `You need an invite to join this workspace`, with nothing to tap.

## Fix a group that is stuck joining or failed to join
<!-- src: packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/ui/components/listItems/listItemUtils.tsx, packages/shared/src/db/queries.ts -->

Phone: on the Workspaces tab the group has a `Joining` or `Errored` badge. Tap it to open its preview, then tap `Cancel join`. That clears the attempt so you can start again from the invite, link or code.
Notes: while joining, the preview says `Joining, please wait...`. After a failure it says `Joining failed` with `Something went wrong while trying to join this workspace.` If instead it says `The workspace host is running an incompatible version of the app.`, trying again won't help until you or the host updates.

## Open a group's info and settings
<!-- src: packages/app/ui/components/ChatOptionsSheet.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/GroupChannelsScreenView.tsx, packages/app/features/top/ChannelScreen.tsx, packages/app/ui/components/listItems/GroupListItem.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:ChatDetails -->

Phone: on the Workspaces tab, press and hold the group and tap `Workspace info & settings`. Or open the group and tap its name at the top.
Desktop: hover the group in the sidebar and open its three-dot menu, or right-click the group, then pick `Workspace info & settings`. Clicking the group's name above its channel list also works.
Notes: in a group with several channels, the name at the top of an open channel leads to that channel's info instead. Go back to the group's channel list and tap the group's name there.

## What's on the Workspace info & settings screen
<!-- src: packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx, packages/app/ui/components/InfoCards.tsx -->
<!-- covers: route:GroupSettings -->

Phone: every member sees, from the top: the group's icon and name with a line like "4 members"; a row of buttons (`Invite` if you're allowed to invite, `Mark read` when something is unread, `Pin` or `Unpin`, `Forward`); the `Description` if one is set; a `Your settings` card with `Notifications` and `Scheduled tasks` with a count, when your bot has tasks posting to the group or could post there; the first five members under a heading with the member count; a `Privacy` box; and "Leave workspace" at the bottom. The three-dot icon at the top right has `Copy ID`.
Who: admins also get `Edit` at the top right, and a `Workspace settings` card marked `Admins only` with `Roles`, `Channels` and `Sato instructions`. Everyone sees the `Privacy` box, but only admins can tap it. The group's host gets "Delete workspace" in place of "Leave workspace".
Notes: `Roles` and `Channels` show a count and open their own screen. `Forward` sends the group into a chat. An admin of a group with no description sees `Add a description`, which opens the edit screen. Managing members is under `See all` on the member list.

## Find out why a group's settings are greyed out
<!-- src: packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/ui/components/ConnectionStatus.tsx, packages/app/ui/components/MetaEditorScreenView.tsx, packages/app/features/top/useShipConnectionStatus.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`. While the group's host can't be reached, admins see a note under the settings reading `The workspace’s host is offline, so these settings can’t be changed right now.`, or `Checking the connection to the workspace’s host…` while the app is still checking.
Who: only admins see `Edit`, `Roles` and `Channels` at all. Everyone sees the `Privacy` box, but only admins can tap it.
Notes: those controls only work while the host's node can be reached. Until then they are greyed out, `Save` on the edit screen is disabled, admins of a private or secret group lose the `Invite` button on this screen. If you host the group yourself it always counts as connected. If the note stays, the host's node is offline or unreachable, so try again later.

## Share a group in a chat, or copy its ID
<!-- src: packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/ui/components/ForwardGroupSheet.tsx, packages/app/ui/components/useForwardToChannelSheet.tsx, packages/app/ui/components/Channel/index.tsx, packages/app/features/top/CreateChatSheet.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`. To post the group into a chat, tap `Forward`, pick the chat on the `Forward workspace` sheet, then tap the button at the bottom, which reads "Forward to" and the chat's name. To copy the group's ID instead, open the three-dot icon at the top right and tap `Copy ID`; you'll see `Copied!`.
Notes: people in that chat can tap the reference to open the group's preview. The ID is what `Join a workspace with a code (reference)` asks for. Neither one gets around privacy: a private group still needs an admin to accept, and a secret group still needs an invite.

## Rename a group, or change its icon or description
<!-- src: packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/GroupMetaScreen.tsx, packages/app/ui/components/MetaEditorScreenView.tsx, packages/app/ui/components/IconEditor.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx, packages/app/ui/components/Channel/EmptyChannelNotice.tsx -->
<!-- covers: route:GroupMeta -->

Phone: open `Workspace info & settings` and tap `Edit` at the top right. On `Edit workspace info`, change the `Name`, tap the icon to choose a picture (`Choose photo` or `Take photo`), or edit the `Description`. Tap `Save`.
Who: admins, while the group's host can be reached.
Notes: `Edit` is the usual way in, and it covers the icon and description too. In a new group with a single channel and no messages yet, an admin also sees `Edit workspace` on the empty channel, which opens the same screen. In a group with more channels that button reads `Edit channel` and edits the channel instead. The name can be up to 30 characters and the description up to 300. To remove an icon, tap it and choose `Remove icon`. Groups have no cover image setting.

## Change a group's privacy
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/GroupPrivacyScreen.tsx, packages/shared/src/store/groupActions.ts, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:Privacy -->

Phone: open `Workspace info & settings` and tap `Privacy`. On the `Workspace privacy` screen tap `Public`, `Private` or `Secret`. The change applies as soon as you tap; there is no save button.
Who: admins, while the group's host can be reached.
Notes: the `Privacy` row shows the current setting. New groups start out secret.

## Understand public, private and secret groups
<!-- src: packages/app/features/groups/GroupPrivacyScreen.tsx, packages/app/ui/components/GroupPreviewSheet.tsx, packages/app/ui/components/ChatOptionsSheet.tsx -->

Notes: the app's own wording on the `Workspace privacy` screen, and what follows from each:

- `Public`: `Anyone can join this workspace without needing an invite.` Someone who finds the group gets a `Join workspace` button, and any member can invite people.
- `Private`: `Users must be invited to join this workspace.` Someone who finds it can tap `Request invite` and wait for an admin to accept. Only admins can invite.
- `Secret`: `Membership is invite only and private. Only administrators can invite new members.` Someone without an invite sees `This workspace is secret` and can't ask to join.

## See who's in a group, or find a member
<!-- src: packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/groups/GroupMembersScreen.tsx, packages/app/ui/components/GroupMembersScreenView.tsx, packages/app/ui/components/GroupMemberProfileSheet.tsx, packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/ProfileBlock.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:GroupMembers -->

Phone: open `Workspace info & settings`. The member block lists the first five people. Tap `See all` to open `Members`, and type in `Search by name or ID` to find someone. Tap a person to open their card; tap the top of the card for their full profile.
Notes: people are grouped under each role's name, then `Invited` for invites not yet accepted, then `Members` for everyone without a role. Admins also see `Join Requests` and `Banned Users`. The `See all` row only appears when the group has more than five members or you're allowed to invite; in a smaller group everyone is already listed. In a large group the `Members` list loads a page at a time: tap `Load more members` at the bottom, and search only finds the members loaded so far. Another person's card always has `Block`, or `Unblock` if you've blocked them.

## Give a member a role, or make them an admin
<!-- src: packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/GroupMemberProfileSheet.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/RoleFormScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, tap `See all`, tap the person, then `Assign role`. Tap a role to give it to them. Roles they already hold have a checkmark; tap one of those to take it away.
Who: admins.
Notes: to make someone an admin, give them the `Admin` role the same way. The group's host can't have their admin role removed. People who have only been invited can't be given a role until they join. To change a role's whole member list at once, use the `Roles` screen instead.

## Remove someone from a group
<!-- src: packages/app/ui/components/ProfileSheet.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, tap `See all`, tap the person, then `Kick User`. Confirm with `Kick User`, or tap `Cancel`.
Desktop: the confirmation is a plain browser dialog.
Who: admins. You can't kick yourself.
Notes: the confirmation says `This user will be removed from the workspace.` and warns that kicking them cancels every invitation they've sent. Kicking only removes them. To keep someone out, use `Ban User` instead.

## Ban or unban someone
<!-- src: packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/GroupMembersScreenView.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/shared/src/store/groupActions.ts, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: to ban, open `Workspace info & settings`, tap `See all`, tap the person, then `Ban User`. To unban, find them under `Banned Users` on the same screen, tap them, then `Unban User`.
Who: admins. The group's host, other admins and you yourself can't be banned.
Notes: there is no confirmation; the ban happens on the tap. Banning removes the person from the group and lists them under `Banned Users`. Unbanning only lifts the ban. It doesn't put them back in the group. To bring them back, invite them again with the `Invite` button on `Workspace info & settings`.

## Approve or reject a request to join
<!-- src: packages/app/ui/components/SystemNotices.tsx, packages/app/ui/components/GroupMembersScreenView.tsx, packages/app/ui/components/GroupJoinRequestSheet.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/shared/src/store/groupActions.ts, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: when someone asks to join, a `New join requests` notice shows in the group; tap `Review`. Or open `Workspace info & settings` and tap `See all`. Under `Join Requests`, tap the person, then `Accept request` or `Reject request`.
Who: admins. Only private groups get requests.
Notes: the `Join request` sheet also has a row that opens the person's profile, so you can check who they are first. Dismissing the notice doesn't answer anything; requests stay under `Join Requests` until you accept or reject them.

## Cancel an invite that hasn't been accepted
<!-- src: packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/GroupMembersScreenView.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, tap `See all`, find the person under `Invited`, tap them, then `Revoke Invite`.
Who: admins.
Notes: there is no confirmation. `Invited` lists people who were invited by name and haven't joined yet. Revoking takes them off that list.

## See a group's roles, or create one
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/GroupRolesScreen.tsx, packages/app/features/groups/RoleFormScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:GroupRoles, route:AddRole -->

Phone: open `Workspace info & settings` and tap `Roles`. `Workspace roles` lists each role with the number of members who hold it. To make one, tap the plus icon at the top right. On `Add role`, fill in `Name`, add a `Description` if you like, tap `Members` to choose who gets it, then tap `Save` at the top right.
Who: admins, while the group's host can be reached.
Notes: `Name` is required. A role is only a name, a description and a list of members; what it unlocks is set channel by channel, in each channel's permissions. The last row, `Members`, stands for `All workspace members`. Tapping it opens the group's member list instead, and its count is everyone who has joined.

## Rename or edit a role
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/GroupRolesScreen.tsx, packages/app/features/groups/RoleFormScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:EditRole -->

Phone: open `Workspace info & settings`, tap `Roles`, then tap the role. Change the `Name` or `Description`, or tap `Members` to change who holds it, then tap `Save` at the top right.
Who: admins.
Notes: the screen is headed "Edit" and the role's name. If any channels use the role, they are listed at the top under `Channels using this role`. Going back with unsaved changes asks `Discard changes?`; tap `Discard` to drop them. The `Admin` role's title and description can't be edited.

## Choose which members have a role
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/RoleFormScreen.tsx, packages/app/features/groups/SelectRoleMembersScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->
<!-- covers: route:SelectRoleMembers -->

Phone: open `Workspace info & settings`, tap `Roles`, tap the role, then tap `Members`. On the role's member list, tap people to tick or untick them; `Search by name or ID` narrows the list. Tap the back arrow at the top, then tap `Save` on the role.
Who: admins.
Notes: each person's current roles show under their name, or `No roles`. Nothing changes until you tap `Save` on the role screen. People who have been invited but haven't joined aren't listed.

## Delete a role
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/groups/RoleFormScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, tap `Roles`, tap the role, then tap `Delete role`.
Who: admins.
Notes: there is no confirmation. `Delete role` is greyed out while any member still holds the role or any channel uses it, and the screen says `This role cannot be deleted, it is still in use for some users or channels.` First take everyone off it (tap `Members`, untick them all, go back, `Save`) and remove it from the channels listed under `Channels using this role` at the top of the screen, then open the role again. The `Admin` role has no delete button.

## Understand the Admin role
<!-- src: packages/app/features/groups/RoleFormScreen.tsx, packages/app/features/groups/GroupRolesScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/ChatOptionsSheet.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Notes: `Admin` is the built-in role on the `Workspace roles` screen. It can't be renamed or deleted. In the app, admins are the people who see `Edit`, `Roles` and `Channels` on the group's info screen, and the only ones who can tap `Privacy` there. They can assign roles, kick and ban members, answer join requests, revoke invites, and invite people to a private or secret group. An admin who isn't the group's host still can't delete the group; only the host sees `Delete workspace`. The host's own admin role can't be taken away.

## Invite people who already use Tlon Messenger to a group
<!-- src: packages/app/ui/components/ChatOptionsSheet.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/InviteUsersScreen.tsx, packages/app/ui/components/InviteUsersSheet.tsx, packages/app/ui/components/InviteUsersWidget.tsx, packages/app/hooks/useInviteUsers.ts, packages/app/navigation/desktop/HomeSidebar.tsx -->
<!-- covers: route:InviteUsers -->

Phone: on the Workspaces tab, press and hold the group and tap `Invite people`. On the `Invite People` screen, tap the people you want, or type in `Filter by nickname, @p` to find someone. The button at the bottom changes from `Select people to invite` to "Invite 2 and continue", with your own count; tap it.
Desktop: hover the group in the sidebar, open its three-dot menu and pick `Invite people`. The picker opens as a panel over the page, not a full screen.
Who: any member of a public group. In a private or secret group, only admins.
Notes: `Invite` on `Workspace info & settings` opens the same picker. A contact marked `App version mismatch` can't be picked.

## Share a link that invites people to a group
<!-- src: packages/app/ui/components/InviteFriendsToTlonButton.tsx, packages/app/features/InviteUsersScreen.tsx, packages/app/ui/components/InviteUsersWidget.tsx, packages/app/ui/components/ChatOptionsSheet.tsx -->

Phone: on the Workspaces tab, press and hold the group and tap `Invite people`. The link is at the top. Tap `Share link` to send it through another app, or `Copy` to copy it.
Desktop: `Share link` uses the browser's own share sheet where there is one, and otherwise copies the link.
Who: any member of a public group. In a private or secret group, only admins.
Notes: while the link is being made, the box says `Generating invite link...` and both buttons wait. `Invite links are disabled` or `Error generating invite link` mean there is no link to share right now; invite people by name from the list underneath instead.

## Find out why I can't invite people to a group
<!-- src: packages/app/ui/components/ChatOptionsSheet.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/features/top/chatDetails.tsx, packages/app/features/groups/GroupPrivacyScreen.tsx -->

Notes: in a private or secret group, only admins can invite. Everyone else sees `Invites disabled` with `Only admins may invite people to this workspace.` in the group's press-and-hold menu, and no `Invite` button on `Workspace info & settings`. In a public group every member can invite. If you are an admin and `Invite` is missing from the info screen, the group's host can't be reached right now; the press-and-hold menu still has `Invite people`. To let every member invite, an admin can set the group to `Public` under `Privacy`.

## Leave a group
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/ChatOptionsSheet.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, scroll to the bottom and tap "Leave workspace". Confirm with `Leave Workspace`, or tap `Cancel`.
Desktop: the confirmation is a plain browser dialog.
Who: every member except the group's host. The host has no leave option, only `Delete workspace`.
Notes: the confirmation says `You will no longer receive updates from this workspace.` and warns that leaving cancels any invitations you've sent. The group then drops out of your list. Leaving is only on this screen; the group's press-and-hold menu doesn't have it.

## Delete a group
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/top/ChatDetailsScreen.tsx, packages/app/ui/components/ChatDetailsScreenView.tsx -->

Phone: open `Workspace info & settings`, scroll to the bottom and tap `Delete workspace`. A box asks "Delete" and the group's name, with `This action cannot be undone.` Tap `Delete workspace` to confirm, or `Cancel`.
Who: only the group's host, the person whose node the group was made on. Other admins don't see `Delete workspace`.
Notes: the host can't leave their own group, so deleting is the host's only way out of it.

## Hand a group over to a different owner
<!-- absent: transfer ownership, transfer group -->
<!-- src: packages/app/features/top/chatDetails.tsx, packages/app/features/groups/RoleFormScreen.tsx -->

Notes: Tlon Messenger has no way to move a group to another host or owner. The host is the node the group was made on, and that never changes. What you can do is give other people the `Admin` role, which lets them run the group day to day. Only the host can delete it, and the host can't leave it.
