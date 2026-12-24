# Contacts and profiles

Finding, adding, inviting and blocking people, looking at someone's profile, and editing or verifying your own profile.

## Find your contacts list
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/SettingsScreen.tsx, packages/app/features/top/ContactsScreen.tsx, packages/app/ui/components/ContactsScreenView.tsx, packages/app/navigation/desktop/TopLevelDrawer.tsx, packages/app/navigation/desktop/ProfileNavigator.tsx, packages/app/ui/components/Activity/ActivityScreenView.tsx -->
<!-- covers: route:Contacts -->

Phone: open the Settings tab and tap `Contacts`. There is no Contacts tab in the tab bar.
Desktop: click your own avatar in the left rail. Your contacts are listed in the sidebar, and a profile opens beside them.
Notes: you are always first in the list, marked `You`, followed by your contacts. Below them there can be a `Suggested from %pals and DMs` section and, on the phone, a `From your address book` section. Tap a contact or a suggestion to open their profile. When the Activity tab is empty, the phone also shows a `View Contacts` button there.

## Add a contact by nickname or ID
<!-- src: packages/app/features/contacts/AddContactsScreen.tsx, packages/app/ui/components/AddContactsView.tsx, packages/app/ui/components/ContactBook.tsx, packages/app/ui/hooks/contactSorters.ts, packages/app/features/top/ContactsScreen.tsx, packages/app/navigation/desktop/ProfileNavigator.tsx -->
<!-- covers: route:AddContacts -->

Phone: open the Settings tab, tap `Contacts`, then tap the plus icon at the top right. In the `Filter by nickname, @p` box, type the start of the person's nickname or ID. Tap each person you want so they are checked, then tap the button at the bottom, which reads "Add 1 contact" or similar.
Desktop: click your avatar in the left rail, then the plus icon at the top of the Contacts sidebar.
Notes: search covers people the app already has a profile for. To add anyone else, type their full ID (it starts with ~) and they appear as a result. People who are already contacts show a blue check and can't be unticked here.

## Add or remove a contact from their profile
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/shared/src/store/contactActions.ts -->

Phone: open the person's profile. In the row of buttons under their name, tap `Add`; it then reads `Added`. To remove them later, open the three-dot menu at the top right and tap `Remove contact`.
Notes: it happens on the tap, with no confirmation, and the button flips to the other label. Removing a contact does not block them or delete your DM with them.

## Add or dismiss a suggested contact
<!-- src: packages/app/ui/components/ContactsScreenView.tsx, packages/app/features/top/ContactsScreen.tsx, packages/app/navigation/desktop/ProfileNavigator.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx -->

Phone: open the Settings tab and tap `Contacts`. People under `Suggested from %pals and DMs` have an `Add` badge. Tap the badge to add them. Press and hold a suggestion to choose `Add Contact` or `Decline Suggestion`. You can also open their profile, open the three-dot menu at the top right and tap `Clear suggestion`.
Desktop: click the `Add` badge in the Contacts sidebar. There is no press-and-hold menu, so to dismiss a suggestion open the profile, open its three-dot menu and click `Clear suggestion`.
Notes: `Clear suggestion` only shows on the profile of someone who is currently a suggestion.

## What changes when you add someone as a contact
<!-- src: packages/app/ui/components/ContactsScreenView.tsx, packages/app/ui/components/ContactBook.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/shared/src/store/contactActions.ts -->

Notes: they appear in your contacts list. They also show up straight away, without searching, wherever the app asks you to pick people, such as starting a message or inviting to a group. A pencil icon appears at the top right of their profile so you can give them your own nickname and picture. Adding a contact is not needed to message someone, and it is not a request the other person has to accept in the app.
<!-- absent: friend request -->

## Give a contact your own nickname or picture
<!-- src: packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/shared/src/store/contactActions.ts, packages/app/ui/components/IconEditor.tsx -->

Phone: open the contact's profile and tap the pencil icon at the top right. Fill in `Nickname`, or tap the picture at the top to choose one (`Choose photo` or `Take photo`), then tap `Save`.
Who: only for people in your contacts. The pencil is not shown on anyone else's profile.
Notes: these are your own labels for that person. Their real profile does not change. The nickname box shows their own nickname as a hint until you type one. Clear the box and save to go back to theirs. Their bio and pinned groups are shown on this screen but can't be edited.

## Find friends from your phone's address book
<!-- src: packages/app/features/top/ContactsScreen.tsx, packages/app/ui/components/SystemNotices.tsx, packages/app/ui/components/ContactsScreenView.tsx, packages/app/hooks/useContactPermissions.native.ts, packages/shared/src/store/sync/sync.ts, packages/app/lib/notifications.ts -->

Phone: open the Settings tab and tap `Contacts`. Until you share your address book, a `Find people you know` card is at the top. Tap `Continue` and allow access. The app confirms with `Success`.
Who: phone app only. Matching only runs once your own profile has a verified phone number on it.
Notes: matches are added to your contacts and marked `New`. Later matches also send a notification. Everyone else is listed under `From your address book`. The access prompt is the phone's own, so its choices vary by phone; the app has no contact-by-contact picker. If you tapped `Not now`, the card does not come back. Allow Contacts access for Tlon Messenger in the phone's settings instead.

## Invite people from your address book
<!-- src: packages/app/features/contacts/InviteSystemContactsScreen.tsx, packages/app/ui/components/PersonalInviteSheet.tsx, packages/app/features/top/ContactsScreen.tsx, packages/app/ui/components/ContactsScreenView.tsx, packages/app/ui/components/listItems/SystemContactListItem.tsx, packages/app/hooks/useInviteSystemContactHandler.ts, packages/app/features/top/ChatListScreen.tsx, apps/tlon-mobile/src/lib/contactsHelpers.ts -->
<!-- covers: route:InviteSystemContacts -->

Phone: open the Settings tab and tap `Contacts`. Under `From your address book`, tap a person marked `Invite`. Your messaging app opens with a draft that holds your invite link, or your mail app if the person only has an email address. Send it. To invite several people at once, tap the person-with-a-plus icon at the top left of the Workspaces tab, tap `Invite your friends`, tick up to 10 people, all by text or all by email, and tap `Invite` at the top right.
Who: phone app only, after you have shared your address book. You also need a personal invite link.
Notes: the app only opens the draft. Nothing is sent until you send it. People you have invited show `Invited`. On the multi-select screen they can't be picked again for two weeks.

## Share your personal invite link or QR code
<!-- src: packages/app/features/top/ChatListScreen.tsx, packages/app/ui/components/PersonalInviteSheet.tsx, packages/app/ui/components/PersonalInviteButton.tsx, packages/app/navigation/desktop/TopLevelDrawer.tsx, packages/app/ui/components/Activity/ActivityScreenView.tsx -->

Phone: on the Workspaces tab, tap the person-with-a-plus icon at the top left. A sheet titled `Invite Friends to Sato` shows a QR code and your link. Tap `Share link` to send it with another app, or `Copy`.
Desktop: click the person-with-a-plus icon near the bottom of the left rail. If the browser has no share menu, `Share link` copies the link.
Who: on the phone the icon only appears once the app has a personal invite link for your node.
Notes: desktop shows the icon either way. Without a link the sheet stays on `Preparing invite link` and shows no QR code. When the Activity tab is empty, its `Invite Friends` button opens the same sheet.

## What happens when someone uses your invite link
<!-- src: packages/app/ui/components/PersonalInviteSheet.tsx, apps/tlon-mobile/src/hooks/useDeepLinkListener.ts, packages/app/hooks/useInviteParam.ts, packages/app/hooks/useBootSequence.ts -->

Notes: the invite sheet puts it this way: anyone you invite skips the waitlist and is added to your contacts, and you get a DM when they join. For a new person, the DM with you is accepted for them during setup, so it is waiting when they arrive. Someone who is already on Tlon Messenger and opens your link is taken to your profile, where they can message you or add you as a contact.

## Open someone's profile
<!-- src: packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/AuthorRow.tsx, packages/app/ui/components/PostContent/InlineRenderer.tsx, packages/app/ui/components/Channel/ChannelHeader.tsx, packages/app/features/top/ContactsScreen.tsx, packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/ProfileBlock.tsx, packages/app/ui/components/GroupMemberProfileSheet.tsx -->
<!-- covers: route:UserProfile -->

Phone: tap the person's avatar or name on any message they sent. Other ways in: tap an @mention of them, tap their name at the top of a one-to-one DM, or tap them in your contacts list. In a group's member list, tap the member, then tap the card with their name at the top of the sheet.
Desktop: the same clicks work, and the profile opens in the main pane.
Notes: the member sheet in a group also has `Block`, and admin actions if you are an admin there.

## What's on someone's profile
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/Profile/ConnectedAccountsWidget.tsx -->
<!-- absent: share profile, last seen -->

Notes: at the top are their avatar, nickname and ID. Tap the avatar to see the picture full screen, if they have set one. Under that is a row of buttons: `Message`, `Add` (`Added` once they are a contact), and `Mute` where you can, with `Block` or `Unblock` in the three-dot menu. `Remove contact` is in that menu too. Then come their `Status` and `About` text if they wrote any, tiles for a verified `𝕏 Account` or `Phone`, two tiles marked `Node` and `Sponsor`, and any groups they pinned. Tap a pinned group to open its preview. There is no button to share a profile, and the app does not show when someone was last active.

## Message someone from their profile
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx -->

Phone: open their profile and tap `Message`. Your DM with them opens.
Notes: `Message` is hidden while you have the person blocked. Tap `Unblock` first. The row of buttons is not shown on your own profile.

## Copy someone's ID, or your own
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx -->

Phone: open the profile and tap the person's name. The app copies their ID and shows `Copied!`.
Notes: this works the same on your own profile. The ID is the name that starts with ~. When someone has a nickname, the ID is the smaller line under it. Tapping either line copies the ID, never the nickname.

## Check whether someone's node is online
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/useShipConnectionStatus.tsx, packages/app/ui/components/ConnectionStatus.tsx, packages/app/ui/components/InfoCards.tsx -->

Phone: open their profile and look at the two tiles marked `Node` and `Sponsor`. Each one reads `Online`, `Offline` or `Pending`.
Notes: `Pending` means the check has not finished yet, and it can take a moment after the profile opens. `Node` reads `Online` only when your node reached theirs. Any other result reads `Offline`, even a problem on your own connection. `Sponsor` is the node theirs connects through. It reads `Offline` only when the check failed at their sponsor or the root node above it, so it can read `Online` while `Node` reads `Offline`. Your own profile always shows both as `Online`.

## Tell whether an account is a bot
<!-- src: packages/app/ui/components/BotBadge.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/ui/components/AuthorRow.tsx -->

Phone: look for a small `Bot` badge beside the name, on the profile and on messages. The badge reads `Bot · Offline` when the bot is reported offline. On the profile of your own bot there is also a `Bot settings` row, which opens its settings.
Desktop: `Bot settings` shows only on hosted accounts that have a DM with their bot, and it opens Tlon's bot settings page in a new browser tab.
Who: `Bot settings` is only on your own bot's profile, never on someone else's bot.
Notes: apart from that, a bot's profile works like a person's, with the same `Message`, `Add` and `Block` options. Your own bot has no `Block` button.

## Check how someone's phone or X account was verified
<!-- src: packages/app/ui/components/Profile/ConnectedAccountsWidget.tsx, packages/app/ui/components/Profile/HiddenPhoneDisplay.tsx, packages/app/ui/components/AttestationSheet.tsx, packages/app/ui/components/AttestationPane.tsx -->

Phone: open their profile and tap the `𝕏 Account` or `Phone` tile. A sheet shows `Verified`, then `Verified by` with `Tlon Corp`, and `Verified on` with the date. For an X account there are also `View 𝕏 Post` and `View 𝕏 Account` buttons.
Notes: a tile only appears once verification has finished. Other people never see a phone number, only dots in its place. If the check fails, the sheet reads `Could not Verify` or `Invalid` instead.

## Block someone
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/ui/components/ProfileSheet.tsx, packages/app/ui/components/GroupMemberProfileSheet.tsx, packages/app/ui/components/Channel/DmInviteOptions.tsx -->

Phone: open the person's profile and tap `Block` in the row of buttons under their name. In a group's member list, you can instead tap the member and then `Block` at the bottom of the sheet. When someone new sends you a DM, the request screen offers `Accept`, `Deny` and `Block`. That `Block` turns the request down and blocks the sender.
Notes: there is no confirmation. It happens on the tap. You can't block yourself, and the DM request `Block` is only offered for one-to-one DMs.

## What happens when you block someone
<!-- src: packages/app/ui/components/PostModeration.tsx, packages/app/ui/components/ListItem.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/ui/components/ProfileSheet.tsx, packages/shared/src/store/dmActions.ts, packages/shared/src/db/queries.ts -->

Notes: in chats you both belong to, their messages are replaced with `Message from a blocked user.` and a `Show anyway` link, so you can still read one if you choose. Gallery and notebook posts read `Post from a blocked user.` Chat previews in your list read `(Post from blocked user)`. `Message` disappears from their profile, and they stop appearing when you type @ to mention someone. The app does not remove them from your contacts or from any group you share. To take someone out of a group, an admin has to remove them there.

## Unblock someone or see who you've blocked
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/BlockedUsersScreen.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/shared/src/store/blockingActions.ts, packages/app/navigation/desktop/SettingsNavigator.tsx -->
<!-- covers: route:BlockedUsers -->

Phone: open the Settings tab and tap `Blocked users`. Everyone you have blocked is listed with an `Unblock` badge. Tap a person, then confirm with `Unblock`.
Desktop: open Settings from the left rail and click `Blocked users`. The browser asks you to confirm.
Notes: an empty list reads `No blocked users`. You can also unblock from the person's profile, where the `Block` button reads `Unblock` once they are blocked. This screen only unblocks. To block someone, use their profile.

## Find your own profile
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/SettingsScreen.tsx, packages/app/navigation/desktop/TopLevelDrawer.tsx, packages/app/navigation/desktop/ProfileNavigator.tsx, packages/app/navigation/desktop/SettingsNavigator.tsx, packages/app/ui/components/ContactsScreenView.tsx -->

Phone: open the Settings tab and tap `Your profile`. It is the first row, above your bot's rows if you have one.
Desktop: click your avatar in the left rail. Your own profile is what opens. In the Contacts sidebar you are the first row, marked `You`.
Notes: desktop's Settings sidebar has no profile row. On the phone you can also reach your profile by tapping the `You` row at the top of your contacts list.

## Edit your nickname, status or bio
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/top/UserProfileScreen.tsx, packages/app/features/settings/EditProfileScreen.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/api/src/client/utils.ts -->
<!-- covers: route:EditProfile -->

Phone: open the Settings tab, tap `Your profile`, then tap the pencil icon at the top right. On `Edit profile`, change `Nickname`, `Status` or `Bio` and tap `Save`.
Desktop: click your avatar in the left rail, then the pencil icon at the top right of your profile.
Notes: a nickname can be up to 30 characters, a status 50 and a bio 300. A nickname can't include an ID other than your own, or characters that imitate ~. With no nickname, people see your ID. Leaving with unsaved changes asks `Discard changes?`. There is no cover image field in the editor.

## Change your profile picture or avatar colour
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/ui/components/IconEditor.tsx, packages/app/ui/components/AttachmentSheet.tsx -->

Phone: open the Settings tab, tap `Your profile`, then the pencil icon at the top right. Tap the picture at the top, choose `Choose photo` or `Take photo`, wait for it to finish uploading, then tap `Save`. To remove the picture, tap it again and choose `Remove photo`. Under the picture, a row of colour dots sets the avatar colour: tap one to pick it, and tap the chosen one again to go back to no colour.
Notes: the colour shows on the avatar you get when you have no picture. With a picture the dots are faded, under the caption `Avatar color, shown when you have no photo`. The preview beside your nickname updates as you choose.

## Set your status quickly
<!-- src: packages/app/features/settings/SettingsScreen.tsx, packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/ProfileStatusSheet.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/ui/components/ContactsScreenView.tsx, packages/app/ui/components/UserProfileScreenView.tsx, packages/app/navigation/desktop/SettingsNavigator.tsx -->

Phone: on the Settings tab, press and hold your profile row at the top. On an iPhone a menu opens; tap `Set status`. On Android the sheet opens straight away. It is headed `Update your status`. Type up to 50 characters and tap the arrow button.
Desktop: there is no shortcut. Edit your profile and change `Status` there.
Notes: people see your status under your name in their contacts list and in a `Status` block on your profile. To clear it, save an empty status.

## Pin groups to your profile
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/ui/components/GroupSelectorSheet.tsx, packages/app/ui/components/UserProfileScreenView.tsx -->

Phone: open the Settings tab, tap `Your profile`, then tap the pencil icon at the top right. Under `Pinned workspaces`, tap `Add a workspace` (or `Choose workspaces` once you have some), tap the groups you want, and tap `Save` on the sheet. To take one off, tap `Remove` beside it.
Desktop: click your avatar in the left rail, then the pencil icon, and use the same `Pinned workspaces` box.
Notes: you can pin up to 5. Only groups you are a member of can be pinned, and secret groups can't be. Changes here apply straight away, without the `Save` at the top of the screen. People who open your profile see the groups as tiles and can tap one to preview it.

## Change your ID or username
<!-- src: packages/app/ui/components/UserProfileScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/shared/src/store/contactActions.ts, packages/app/ui/components/ContactBook.tsx, packages/app/ui/hooks/contactSorters.ts -->
<!-- absent: change username -->

Notes: you can't. Your ID, the name that starts with ~, stays tied to your node, and the profile editor has no field for changing it. Your profile nickname is editable display information that other people normally see with your ID still available on your profile and when copied. A contact can separately set a private nickname for you without changing your profile. Contact search accepts the start of a nickname or ID; entering a valid full ID also creates a selectable result even when that person is not already in the local contact list.

## Verify your phone number
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/features/profile/AttestationScreen.tsx, packages/app/ui/components/PhoneAttestationPane.tsx, packages/app/ui/components/Profile/ConnectedAccountsWidget.tsx, packages/app/navigation/desktop/ProfileNavigator.tsx -->
<!-- covers: route:Attestation -->

Phone: open the Settings tab, tap `Your profile`, then tap the pencil icon at the top right. Under `Connected accounts`, tap `Phone`. Enter your number and tap `Connect Phone Number`. Then type the 6-digit code sent to that number. It submits by itself.
Desktop: click your avatar in the left rail, then the pencil icon, and use the same rows.
Notes: your profile then shows a `Phone` tile with a check mark. The number itself is hidden from everyone else. A number can be attached to one account only. If you mistyped it, tap `Wrong phone number?` and start again. The row reads `In progress` until the code is confirmed, then `Verified`.

## Verify your X (Twitter) account
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/features/profile/AttestationScreen.tsx, packages/app/ui/components/TwtitterAttestationPane.tsx, packages/app/ui/components/AttestationPane.tsx, packages/app/ui/components/Profile/ConnectedAccountsWidget.tsx -->

Phone: open the Settings tab, tap `Your profile`, then tap the pencil icon at the top right. Under `Connected accounts`, tap `𝕏 Account`. Type your handle in `Handle` and tap `Submit`. The app shows a post for you to copy. Post it from that X account, paste the link to the post into `Attesting Post`, and tap `Submit`.
Notes: protected X accounts are not supported. The post text includes your personal invite link if you have one. `Wrong account?` starts over. Afterwards your profile shows an `𝕏 Account` tile with your handle, and anyone can tap it for `View 𝕏 Post` and `View 𝕏 Account`. A handle can be attached to one account only.

## Remove a verified phone number or X account
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/ui/components/EditProfileScreenView.tsx, packages/app/ui/components/AttestationPane.tsx, packages/app/ui/components/Profile/ConnectedAccountsWidget.tsx, packages/shared/src/store/lanyardActions.ts -->

Phone: open the Settings tab, tap `Your profile`, then tap the pencil icon at the top right. Under `Connected accounts`, tap `Phone` or `𝕏 Account`, then tap `Revoke` at the bottom.
Notes: you can also tap the tile on your own profile. It opens the same details with `Revoke` at the bottom. Once revoked, the tile comes off your profile, and you can verify a different number or handle the same way you did the first. `Revoke` is only shown to the owner of the account.

## Control who can find you by phone number
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/PrivacyScreen.tsx, packages/app/ui/components/PhoneAttestationPane.tsx, packages/shared/src/store/lanyardActions.ts -->

Phone: open the Settings tab and tap `Privacy`, and use the `Phone number discovery` switch.
Who: the switch only appears once you have a verified phone number on your profile.
Notes: it starts switched on when you verify. While it is on, friends who already have your phone number can find you on Tlon Messenger. Switch it off and they can't find you that way. Either way, your number is never shown on your profile.

## Show IDs instead of nicknames, or hide profile pictures
<!-- src: packages/app/ui/components/SettingsScreenView.tsx, packages/app/features/settings/PrivacyScreen.tsx -->

Phone: open the Settings tab and tap `Privacy`. Turn on `Hide nicknames` to see everyone's real ID in place of their nickname. Turn on `Hide avatars` to hide avatar images throughout the app.
Notes: if you only ever see names that start with ~, check whether `Hide nicknames` is on. These switches change what you see. They do not change anyone's profile.
