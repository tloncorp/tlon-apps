import type { ChannelContentConfiguration } from '@tloncorp/api/client/channelContentConfig';
import {
  BASE_UNREADS_SINGLETON_KEY as API_BASE_UNREADS_SINGLETON_KEY,
  SETTINGS_SINGLETON_KEY as API_SETTINGS_SINGLETON_KEY,
} from '@tloncorp/api/types/models';
import type {
  ActivityBucket as ApiActivityBucket,
  AttestationDiscoverability as ApiAttestationDiscoverability,
  AttestationStatus as ApiAttestationStatus,
  AttestationType as ApiAttestationType,
  ChannelType as ApiChannelType,
  GroupJoinStatus as ApiGroupJoinStatus,
  GroupPrivacy as ApiGroupPrivacy,
  PinType as ApiPinType,
  PostDeliveryStatus as ApiPostDeliveryStatus,
} from '@tloncorp/api/types/models';
import {
  ExtendedEventType,
  NotificationLevel,
  Rank,
} from '@tloncorp/api/urbit';
import { SQL, relations, sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const boolean = (name: string) => {
  return integer(name, { mode: 'boolean' });
};

const timestamp = (name: string) => {
  return integer(name);
};

const metaFields = {
  iconImage: text('icon_image'),
  iconImageColor: text('icon_image_color'),
  coverImage: text('cover_image'),
  coverImageColor: text('cover_image_color'),
  title: text('title'),
  description: text('description'),
};

export const SETTINGS_SINGLETON_KEY = API_SETTINGS_SINGLETON_KEY;
export const settings = sqliteTable('settings', {
  id: text('id').primaryKey().default(SETTINGS_SINGLETON_KEY),
  theme: text('theme'),
  disableAppTileUnreads: boolean('disable_app_tile_unreads'),
  disableAvatars: boolean('disable_avatars'),
  disableRemoteContent: boolean('disable_remote_content'),
  disableSpellcheck: boolean('disable_spellcheck'),
  disableNicknames: boolean('disable_nicknames'),
  orderedGroupPins: text('ordered_group_pins', { mode: 'json' }),
  sideBarSort: text('side_bar_sort').$type<
    'alphabetical' | 'arranged' | 'recent'
  >(),
  groupSideBarSort: text('group_side_bar_sort', { mode: 'json' }),
  showActivityMessage: boolean('show_activity_message'),
  // DEPRECATED: use `enableTelemetry` instead, retained for setting migration
  logActivity: boolean('log_activity'),
  enableTelemetry: boolean('enable_telemetry'),
  analyticsId: text('analytics_id'),
  seenWelcomeCard: boolean('seen_welcome_card'),
  newGroupFlags: text('new_group_flags', { mode: 'json' }),
  groupsNavState: text('groups_nav_state'),
  messagesNavState: text('messages_nav_state'),
  messagesFilter: text('messages_filter'),
  gallerySettings: text('gallery_settings'),
  notebookSettings: text('notebook_settings', { mode: 'json' }),
  activitySeenTimestamp: timestamp('activity_seen_timestamp'),
  completedWayfindingSplash: boolean('completed_wayfinding_splash'),
  completedWayfindingTutorial: boolean('completed_wayfinding_tutorial'),
  disableTlonInfraEnhancement: boolean('disable_tlon_infra_enhancement'),
  webAppSplashDismissed: boolean('web_app_splash_dismissed'),
  mobileAppPromoDismissed: boolean('mobile_app_promo_dismissed'),
  contextLensEnabled: boolean('context_lens_enabled'),
  showDeleteMarkers: boolean('show_delete_markers'),
  tabBarPins: text('tab_bar_pins', { mode: 'json' }).$type<string[]>(),
});

export const systemContacts = sqliteTable(
  'system_contacts',
  {
    id: text('id').primaryKey(),
    firstName: text('first_name'),
    lastName: text('last_name'),
    phoneNumber: text('phone_number'),
    email: text('email'),
    contactId: text('contact_id'),
  },
  (table) => {
    return {
      contactIdIndex: index('system_contacts_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const systemContactRelations = relations(
  systemContacts,
  ({ one, many }) => ({
    contact: one(contacts, {
      fields: [systemContacts.contactId],
      references: [contacts.id],
    }),
    sentInvites: many(systemContactSentInvites),
  })
);

export const systemContactSentInvites = sqliteTable(
  'system_contact_sent_invites',
  {
    invitedTo: text('invited_to'),
    systemContactId: text('system_contact_id'),
    invitedAt: timestamp('invited_at'),
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.invitedTo, table.systemContactId],
    }),
    systemContactIdIndex: index(
      'system_contact_sent_invites_system_contact_id_index'
    ).on(table.systemContactId),
  })
);

export const systemContactSentInviteRelations = relations(
  systemContactSentInvites,
  ({ one }) => ({
    systemContact: one(systemContacts, {
      fields: [systemContactSentInvites.systemContactId],
      references: [systemContacts.id],
    }),
  })
);

export const contacts = sqliteTable(
  'contacts',
  {
    id: text('id').primaryKey(),

    peerNickname: text('peerNickname'),
    customNickname: text('customNickname'),
    nickname: text('nickname').generatedAlwaysAs(
      (): SQL =>
        sql`COALESCE(${contacts.customNickname}, ${contacts.peerNickname})`,
      { mode: 'stored' }
    ),

    peerAvatarImage: text('peerAvatarImage'),
    customAvatarImage: text('customAvatarImage'),
    avatarImage: text('avatarImage').generatedAlwaysAs(
      (): SQL =>
        sql`COALESCE(${contacts.customAvatarImage}, ${contacts.peerAvatarImage})`,
      { mode: 'stored' }
    ),

    bio: text('bio'),
    status: text('status'),
    color: text('color'),
    coverImage: text('coverImage'),
    // Raw JSON of the bot's self-published identity claim (harness and
    // versions), read off its contact profile. Validated at read; see
    // docs/harness/bot-info.md.
    botInfo: text('bot_info'),
    // Raw JSON of the bot's self-published liveness claim (`bot-liveness`
    // contact key), read off its contact profile. Validated at read by
    // `parseBotLiveness`; see docs/harness/bot-liveness.md.
    botLiveness: text('bot_liveness'),
    isBlocked: boolean('blocked'),
    isContact: boolean('isContact'),
    isContactSuggestion: boolean('isContactSuggestion'),
    systemContactId: text('systemContactId'),
    matchedAt: timestamp('matched_at'),
  },
  (table) => {
    return {
      systemContactIdIndex: index('contacts_system_contact_id_index').on(
        table.systemContactId
      ),
    };
  }
);

export const contactsRelations = relations(contacts, ({ one, many }) => ({
  pinnedGroups: many(contactGroups),
  attestations: many(contactAttestations),
  systemContact: one(systemContacts, {
    fields: [contacts.systemContactId],
    references: [systemContacts.id],
  }),
}));

export const contactGroups = sqliteTable(
  'contact_group_pins',
  {
    contactId: text('contact_id')
      .references(() => contacts.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.contactId, table.groupId] }),
      contactIdIndex: index('contact_group_pins_contact_id_index').on(
        table.contactId
      ),
      groupIdIndex: index('contact_group_pins_group_id_index').on(
        table.groupId
      ),
    };
  }
);

export const contactGroupRelations = relations(contactGroups, ({ one }) => ({
  contact: one(contacts, {
    fields: [contactGroups.contactId],
    references: [contacts.id],
  }),
  group: one(groups, {
    fields: [contactGroups.groupId],
    references: [groups.id],
  }),
}));

export const contactAttestations = sqliteTable(
  'contact_attestations',
  {
    contactId: text('contact_id')
      .references(() => contacts.id, { onDelete: 'cascade' })
      .notNull(),
    attestationId: text('attestation_id')
      .references(() => attestations.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.contactId, table.attestationId],
      }),
      contactIdIndex: index('contact_attestations_contact_id_index').on(
        table.contactId
      ),
      attestationIdIndex: index('contact_attestations_attestation_id_index').on(
        table.attestationId
      ),
    };
  }
);

export const contactAttestationRelations = relations(
  contactAttestations,
  ({ one }) => ({
    contact: one(contacts, {
      fields: [contactAttestations.contactId],
      references: [contacts.id],
    }),
    attestation: one(attestations, {
      fields: [contactAttestations.attestationId],
      references: [attestations.id],
    }),
  })
);

export type AttestationType = ApiAttestationType;
export type AttestationDiscoverability = ApiAttestationDiscoverability;
export type AttestationStatus = ApiAttestationStatus;
export const attestations = sqliteTable(
  'attestations',
  {
    id: text('id').primaryKey(),
    provider: text('provider').notNull(),
    type: text('type').$type<AttestationType>().notNull(),
    value: text('value'),
    initiatedAt: timestamp('initiated_at'),
    discoverability: text('discoverability')
      .$type<AttestationDiscoverability>()
      .notNull(),
    status: text('status').$type<AttestationStatus>().notNull(),
    statusMessage: text('status_message'),
    contactId: text('contact_id').notNull(),
    providerUrl: text('provider__url'),
    provingTweetId: text('proving_tweet_id'),
    signature: text('signature'),
  },
  (table) => {
    return {
      contactIdIndex: index('attestations_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const attestationRelations = relations(attestations, ({ one }) => ({
  contact: one(contacts, {
    fields: [attestations.contactId],
    references: [contacts.id],
  }),
}));

/**
 * A group's activity as %stretches keeps it on the ship: closed stretches of
 * talk, posts that mention us, and stretches still open, each at when it was
 * filed or will close.
 */
export const workspaceActivityItems = sqliteTable(
  'workspace_activity_items',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id').notNull(),
    at: timestamp('at').notNull(),
    isMention: boolean('is_mention').notNull(),
    channelId: text('channel_id').notNull(),
    parentId: text('parent_id'),
    firstPostId: text('first_post_id').notNull(),
    lastPostId: text('last_post_id').notNull(),
    count: integer('count').notNull(),
    authorIds: text('author_ids', { mode: 'json' }).$type<string[]>().notNull(),
    firstAt: timestamp('first_at').notNull(),
    lastAt: timestamp('last_at').notNull(),
    previewText: text('preview_text'),
  },
  (table) => ({
    groupAtIndex: index('workspace_activity_items_group_at').on(
      table.groupId,
      table.at
    ),
  })
);

export const channelUnreads = sqliteTable(
  'channel_unreads',
  {
    channelId: text('channel_id').primaryKey(),
    type: text('type').$type<'channel' | 'dm'>().notNull(),
    notify: boolean('notify').notNull(),
    count: integer('count').notNull(),
    countWithoutThreads: integer('count_without_threads').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
    firstUnreadPostId: text('first_unread_post_id'),
    firstUnreadPostReceivedAt: timestamp('first_unread_post_received_at'),
  },
  (table) => {
    return {
      channelIdIndex: index('channel_unreads_channel_id_index').on(
        table.channelId
      ),
    };
  }
);

export const unreadsRelations = relations(channelUnreads, ({ one, many }) => ({
  channel: one(channels, {
    fields: [channelUnreads.channelId],
    references: [channels.id],
  }),
  threadUnreads: many(threadUnreads),
}));

export const threadUnreads = sqliteTable(
  'thread_unreads',
  {
    channelId: text('channel_id'),
    threadId: text('thread_id'),
    notify: boolean('notify'),
    count: integer('count'),
    updatedAt: timestamp('updated_at').notNull(),
    firstUnreadPostId: text('first_unread_post_id'),
    firstUnreadPostReceivedAt: timestamp('first_unread_post_received_at'),
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.channelId, table.threadId],
    }),
  })
);

export const threadUnreadsRelations = relations(threadUnreads, ({ one }) => ({
  channel: one(channels, {
    fields: [threadUnreads.channelId],
    references: [channels.id],
  }),
  channelUnread: one(channelUnreads, {
    fields: [threadUnreads.channelId],
    references: [channelUnreads.channelId],
  }),
}));

export const groupUnreads = sqliteTable('group_unreads', {
  groupId: text('group_id').primaryKey(),
  notify: boolean('notify'),
  count: integer('count'),
  notifyCount: integer('notify_count'),
  updatedAt: timestamp('updated_at').notNull(),
});

export const groupUnreadsRelations = relations(groupUnreads, ({ one }) => ({
  group: one(groups, {
    fields: [groupUnreads.groupId],
    references: [groups.id],
  }),
}));

export const BASE_UNREADS_SINGLETON_KEY = API_BASE_UNREADS_SINGLETON_KEY;
export const baseUnreads = sqliteTable('base_unreads', {
  id: text('id').primaryKey().default(BASE_UNREADS_SINGLETON_KEY),
  notify: boolean('notify'),
  count: integer('count'),
  notifyCount: integer('notify_count'),
  updatedAt: timestamp('updated_at').notNull(),
  notifTimestamp: text('notif_timestamp'), // used for ordering against notification identifiers (uid)
});

export type ActivityBucket = ApiActivityBucket;
export const activityEvents = sqliteTable(
  'activity_events',
  {
    id: text('id').notNull(),
    bucketId: text('bucket_id').$type<ActivityBucket>().notNull(),
    sourceId: text('source_id').notNull(),
    type: text('type').$type<ExtendedEventType>().notNull(),
    timestamp: timestamp('timestamp').notNull(),
    postId: text('post_id'),
    authorId: text('author_id'),
    parentId: text('parent_id'),
    parentAuthorId: text('parent_author_id'),
    channelId: text('channel_id'),
    groupId: text('group_id'),
    isMention: boolean('is_mention'),
    shouldNotify: boolean('should_notify'),
    content: text('content', { mode: 'json' }),
    groupEventUserId: text('group_event_user_id'),
    contactUserId: text('contact_user_id'),
    contactUpdateType: text('contact_update_type'),
    contactUpdateValue: text('contact_update_value'),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.id, table.bucketId] }),
      channelTimestampIndex: index(
        'activity_events_channel_id_timestamp_index'
      ).on(table.channelId, table.timestamp),
    };
  }
);

export const activityEventContactGroups = sqliteTable(
  'activity_event_contact_group_pins',
  {
    activityEventId: text('activity_event_id')
      .references(() => activityEvents.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.activityEventId, table.groupId] }),
      activityEventIdIndex: index(
        'activity_event_contact_groups_activity_event_id_index'
      ).on(table.activityEventId),
      groupIdIndex: index('activity_event_contact_groups_group_id_index').on(
        table.groupId
      ),
    };
  }
);

export const activityEventContactGroupRelations = relations(
  activityEventContactGroups,
  ({ one }) => ({
    activityEvent: one(activityEvents, {
      fields: [activityEventContactGroups.activityEventId],
      references: [activityEvents.id],
    }),
    group: one(groups, {
      fields: [activityEventContactGroups.groupId],
      references: [groups.id],
    }),
  })
);

export const activityRelations = relations(activityEvents, ({ one, many }) => ({
  post: one(posts, {
    fields: [activityEvents.postId],
    references: [posts.id],
  }),
  parent: one(posts, {
    fields: [activityEvents.parentId],
    references: [posts.id],
  }),
  channel: one(channels, {
    fields: [activityEvents.channelId],
    references: [channels.id],
  }),
  group: one(groups, {
    fields: [activityEvents.groupId],
    references: [groups.id],
  }),
  author: one(contacts, {
    fields: [activityEvents.authorId],
    references: [contacts.id],
  }),
  parentAuthor: one(contacts, {
    fields: [activityEvents.parentAuthorId],
    references: [contacts.id],
  }),
  groupEventUser: one(contacts, {
    fields: [activityEvents.groupEventUserId],
    references: [contacts.id],
  }),
  contactUpdateGroups: many(activityEventContactGroups),
}));

export type PinType = ApiPinType;
export const pins = sqliteTable(
  'pins',
  {
    type: text('type').$type<PinType>().notNull(),
    index: integer('pin_index').notNull(),
    itemId: text('item_id').notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.itemId] }),
    };
  }
);

export const pinRelations = relations(pins, ({ one }) => ({
  group: one(groups, {
    fields: [pins.itemId],
    references: [groups.id],
  }),
  channel: one(channels, {
    fields: [pins.itemId],
    references: [channels.id],
  }),
}));

export type GroupJoinStatus = ApiGroupJoinStatus;
export type GroupPrivacy = ApiGroupPrivacy;

export const groups = sqliteTable('groups', {
  id: text('id').primaryKey(),
  ...metaFields,
  blob: text('blob'),
  privacy: text('privacy').$type<GroupPrivacy>(),
  haveInvite: boolean('have_invite'),
  haveRequestedInvite: boolean('have_requested_invite'),
  currentUserIsMember: boolean('current_user_is_member').notNull(),
  currentUserIsHost: boolean('current_user_is_host').notNull(),
  hostUserId: text('host_user_id').notNull(),
  isNew: boolean('is_new'),
  isPersonalGroup: boolean('is_personal_group').default(false),
  joinStatus: text('join_status').$type<GroupJoinStatus>(),
  lastPostId: text('last_post_id'),
  lastPostAt: timestamp('last_post_at'),
  syncedAt: timestamp('synced_at'),
  pendingMembersDismissedAt: timestamp('pending_members_dismissed_at'),
  memberCount: integer('member_count'),
});

export const groupsRelations = relations(groups, ({ one, many }) => ({
  pin: one(pins),
  roles: many(groupRoles),
  members: many(chatMembers),
  joinRequests: many(groupJoinRequests),
  bannedMembers: many(groupMemberBans),
  navSections: many(groupNavSections),
  flaggedPosts: many(groupFlaggedPosts),
  channels: many(channels),
  posts: many(posts),
  lastPost: one(posts, {
    fields: [groups.lastPostId],
    references: [posts.id],
  }),
  unread: one(groupUnreads, {
    fields: [groups.id],
    references: [groupUnreads.groupId],
  }),
  volumeSettings: one(volumeSettings, {
    fields: [groups.id],
    references: [volumeSettings.itemId],
  }),
}));

export const groupRoles = sqliteTable(
  'group_roles',
  {
    id: text('id').notNull(),
    groupId: text('group_id').references(() => groups.id, {
      onDelete: 'cascade',
    }),
    ...metaFields,
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.groupId, table.id] }),
      groupIdIndex: index('group_roles_group_id_index').on(table.groupId),
    };
  }
);

export const groupRolesRelations = relations(groupRoles, ({ one, many }) => ({
  members: many(chatMemberGroupRoles),
  group: one(groups, {
    fields: [groupRoles.groupId],
    references: [groups.id],
  }),
  writeChannels: many(channelWriters),
  readChannels: many(channelReaders),
}));

export const chatMembers = sqliteTable(
  'group_members',
  {
    membershipType: text('membership_type')
      .$type<'group' | 'channel'>()
      .notNull(),
    chatId: text('chat_id'),
    contactId: text('contact_id').notNull(),
    joinedAt: timestamp('joined_at'),
    status: text('status').$type<'invited' | 'joined'>(),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.chatId, table.contactId],
      }),
      chatIdIndex: index('group_members_chat_id_index').on(table.chatId),
      contactIdIndex: index('group_members_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const groupFlaggedPosts = sqliteTable(
  'group_flagged_posts',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    postId: text('post_id').notNull(),
    channelId: text('channel_id').notNull(),
    flaggedByContactId: text('flagged_by_contact_id').notNull(),
    flaggedAt: timestamp('flagged_at'),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.postId],
      }),
      groupIdIndex: index('group_flagged_posts_group_id_index').on(
        table.groupId
      ),
      postIdIndex: index('group_flagged_posts_post_id_index').on(table.postId),
      channelIdIndex: index('group_flagged_posts_channel_id_index').on(
        table.channelId
      ),
      flaggedByContactIdIndex: index(
        'group_flagged_posts_flagged_by_contact_id_index'
      ).on(table.flaggedByContactId),
    };
  }
);

export const groupFlaggedPostsRelations = relations(
  groupFlaggedPosts,
  ({ one }) => ({
    group: one(groups, {
      fields: [groupFlaggedPosts.groupId],
      references: [groups.id],
    }),
    post: one(posts, {
      fields: [groupFlaggedPosts.postId],
      references: [posts.id],
    }),
    channel: one(channels, {
      fields: [groupFlaggedPosts.channelId],
      references: [channels.id],
    }),
    flaggedBy: one(contacts, {
      fields: [groupFlaggedPosts.flaggedByContactId],
      references: [contacts.id],
    }),
  })
);

export const groupMemberInvites = sqliteTable(
  'group_member_invites',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    contactId: text('contact_id').notNull(),
    invitedAt: timestamp('invited_at'),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.contactId],
      }),
      groupIdIndex: index('group_member_invites_group_id_index').on(
        table.groupId
      ),
      contactIdIndex: index('group_member_invites_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const groupMemberInviteRelations = relations(
  groupMemberInvites,
  ({ one }) => ({
    group: one(groups, {
      fields: [groupMemberInvites.groupId],
      references: [groups.id],
    }),
    contact: one(contacts, {
      fields: [groupMemberInvites.contactId],
      references: [contacts.id],
    }),
  })
);

export const groupJoinRequests = sqliteTable(
  'group_join_requests',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    contactId: text('contact_id').notNull(),
    requestedAt: timestamp('requested_at'),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.contactId],
      }),
      groupIdIndex: index('group_join_requests_group_id_index').on(
        table.groupId
      ),
      contactIdIndex: index('group_join_requests_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const groupJoinRequestRelations = relations(
  groupJoinRequests,
  ({ one }) => ({
    group: one(groups, {
      fields: [groupJoinRequests.groupId],
      references: [groups.id],
    }),
    contact: one(contacts, {
      fields: [groupJoinRequests.contactId],
      references: [contacts.id],
    }),
  })
);

export const groupMemberBans = sqliteTable(
  'group_member_bans',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    contactId: text('contact_id').notNull(),
    bannedAt: timestamp('banned_at'),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.contactId],
      }),
      groupIdIndex: index('group_member_bans_group_id_index').on(table.groupId),
      contactIdIndex: index('group_member_bans_contact_id_index').on(
        table.contactId
      ),
    };
  }
);

export const groupMemberBanRelations = relations(
  groupMemberBans,
  ({ one }) => ({
    group: one(groups, {
      fields: [groupMemberBans.groupId],
      references: [groups.id],
    }),
    contact: one(contacts, {
      fields: [groupMemberBans.contactId],
      references: [contacts.id],
    }),
  })
);

export const groupRankBans = sqliteTable(
  'group_rank_bans',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    rankId: text('rank_id').notNull().$type<Rank>(),
    bannedAt: timestamp('banned_at'),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.rankId],
      }),
      groupIdIndex: index('group_rank_bans_group_id_index').on(table.groupId),
    };
  }
);

export const groupRankBanRelations = relations(groupRankBans, ({ one }) => ({
  group: one(groups, {
    fields: [groupRankBans.groupId],
    references: [groups.id],
  }),
}));

export const channelReaders = sqliteTable(
  'channel_readers',
  {
    channelId: text('channel_id').notNull(),
    roleId: text('role_id').notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.channelId, table.roleId],
      }),
      channelIdIndex: index('channel_readers_channel_id_index').on(
        table.channelId
      ),
      roleIdIndex: index('channel_readers_role_id_index').on(table.roleId),
    };
  }
);

export const channelReaderRelations = relations(channelReaders, ({ one }) => {
  return {
    channel: one(channels, {
      fields: [channelReaders.channelId],
      references: [channels.id],
    }),
    role: one(groupRoles, {
      fields: [channelReaders.roleId],
      references: [groupRoles.id],
    }),
  };
});

/**
 * One Bucket's manifest, and the revision it is at.
 *
 * A Bucket's contents live here for the same reason posts do: the app-wide
 * %buckets subscription is the only thing that receives them, and a view
 * should read what has been received rather than fetch and hold its own copy.
 * Everything else about a Bucket is already a channel, so this is the
 * revision and nothing more.
 *
 * Keyed by channel without a foreign key to it, as every other per-channel
 * table here is. A key would order the two writes, and they are not ordered:
 * the subscription's first snapshot races the init fetch that creates channel
 * rows, so on a cold start the manifest could arrive first and be rejected --
 * leaving the Bucket empty until something forced a resubscribe. Cleanup is
 * explicit in +deleteChannels instead, which also makes it the same on every
 * platform: whether a cascade runs at all depends on a PRAGMA no driver here
 * agrees on.
 */
export const buckets = sqliteTable('buckets', {
  channelId: text('channel_id').primaryKey(),
  revision: integer('revision').notNull().default(0),
});

export const bucketsRelations = relations(buckets, ({ one, many }) => ({
  channel: one(channels, {
    fields: [buckets.channelId],
    references: [channels.id],
  }),
  entries: many(bucketEntries),
}));

/**
 * Entries are per-Bucket, so the key is the pair.
 *
 * `entryId` is only unique within its own Bucket -- which is why a view
 * holding one Bucket's entries while pointed at another could act on the
 * wrong one.
 */
export const bucketEntries = sqliteTable(
  'bucket_entries',
  {
    channelId: text('channel_id').notNull(),
    entryId: integer('entry_id').notNull(),
    parentId: integer('parent_id'),
    name: text('name').notNull(),
    kind: text('kind').$type<'folder' | 'file'>().notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedBy: text('updated_by').notNull(),
    updatedAt: integer('updated_at').notNull(),
    // File-only, and null on a folder.
    mime: text('mime'),
    size: integer('size'),
    checksum: text('checksum'),
    objectKey: text('object_key'),
    status: text('status').$type<'pending' | 'ready' | 'failed'>(),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.channelId, table.entryId] }),
      channelIdIndex: index('bucket_entries_channel_id_index').on(
        table.channelId
      ),
      parentIndex: index('bucket_entries_parent_index').on(
        table.channelId,
        table.parentId
      ),
    };
  }
);

export const bucketEntriesRelations = relations(bucketEntries, ({ one }) => ({
  bucket: one(buckets, {
    fields: [bucketEntries.channelId],
    references: [buckets.channelId],
  }),
}));

/**
 * An upload in flight, as far as it can be written down.
 *
 * The bytes cannot be: the source is a File handle or a local URI belonging to
 * the process that picked it, so it lives in a module-level registry
 * alongside the transfer task. What is here is everything else -- enough for
 * a second pane to show the upload, for it to survive leaving the Bucket,
 * and, if the app is closed mid-transfer, for the next launch to find the
 * abandoned session and cancel it rather than leaving the host holding a
 * reservation and its quota until they lapse.
 */
export const bucketUploads = sqliteTable(
  'bucket_uploads',
  {
    id: text('id').primaryKey(),
    channelId: text('channel_id').notNull(),
    parentId: integer('parent_id'),
    name: text('name').notNull(),
    size: integer('size').notNull(),
    mime: text('mime'),
    progress: integer('progress').notNull().default(0),
    // 'completed' rows are kept until the batch they belong to has no active
    // uploads left. The aggregate progress bar sums every row, so dropping
    // one the moment it finished shrank the total and made the bar jump --
    // which is what a second parallel structure used to exist to avoid.
    state: text('state')
      .$type<'queued' | 'uploading' | 'failed' | 'completed'>()
      .notNull()
      .default('queued'),
    error: text('error'),
    // The host's names for this upload, once it has them.
    sessionId: text('session_id'),
    serverEntryId: integer('server_entry_id'),
    // The id of the request whose answer is outstanding: begin-upload's
    // until the row has a session, finish-upload's after. Kept across a
    // failure so a retry re-asks under the id the host may already have
    // answered, rather than opening a second session or uploading twice.
    openRequestId: text('open_request_id'),
    startedAt: integer('started_at').notNull(),
  },
  (table) => {
    return {
      channelIdIndex: index('bucket_uploads_channel_id_index').on(
        table.channelId
      ),
    };
  }
);

export const bucketUploadsRelations = relations(bucketUploads, ({ one }) => ({
  channel: one(channels, {
    fields: [bucketUploads.channelId],
    references: [channels.id],
  }),
}));

export const channelWriters = sqliteTable(
  'channel_writers',
  {
    channelId: text('channel_id').notNull(),
    roleId: text('role_id').notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.channelId, table.roleId],
      }),
      channelIdIndex: index('channel_writers_channel_id_index').on(
        table.channelId
      ),
      roleIdIndex: index('channel_writers_role_id_index').on(table.roleId),
    };
  }
);

export const channelWriterRelations = relations(channelWriters, ({ one }) => {
  return {
    channel: one(channels, {
      fields: [channelWriters.channelId],
      references: [channels.id],
    }),
    role: one(groupRoles, {
      fields: [channelWriters.roleId],
      references: [groupRoles.id],
    }),
  };
});

export const chatMembersRelations = relations(chatMembers, ({ one, many }) => ({
  roles: many(chatMemberGroupRoles),
  group: one(groups, {
    fields: [chatMembers.chatId],
    references: [groups.id],
  }),
  channel: one(channels, {
    fields: [chatMembers.chatId],
    references: [channels.id],
  }),
  contact: one(contacts, {
    fields: [chatMembers.contactId],
    references: [contacts.id],
  }),
}));

export const chatMemberGroupRoles = sqliteTable(
  'chat_member_roles',
  {
    groupId: text('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    contactId: text('contact_id').notNull(),
    roleId: text('role_id').notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({
        columns: [table.groupId, table.contactId, table.roleId],
      }),
      groupIdIndex: index('chat_member_roles_group_id_index').on(table.groupId),
      contactIdIndex: index('chat_member_roles_contact_id_index').on(
        table.contactId
      ),
      roleIdIndex: index('chat_member_roles_role_id_index').on(table.roleId),
    };
  }
);

export const chatMemberRolesRelations = relations(
  chatMemberGroupRoles,
  ({ one }) => ({
    groupMember: one(chatMembers, {
      fields: [chatMemberGroupRoles.groupId, chatMemberGroupRoles.contactId],
      references: [chatMembers.chatId, chatMembers.contactId],
    }),
    groupRole: one(groupRoles, {
      fields: [chatMemberGroupRoles.groupId, chatMemberGroupRoles.roleId],
      references: [groupRoles.groupId, groupRoles.id],
    }),
  })
);

export const groupNavSections = sqliteTable(
  'group_nav_sections',
  {
    // `{groupId}-{sectionId}` is the primary key
    id: text('id').primaryKey(),
    // this separate ID is necessary for the groupNavSectionChannels table
    // because every group has a `default` section/zone, so we can't use that as
    // the primary key, but we still need to use the sectionId when communicating
    // with the backend
    sectionId: text('section_id').notNull(),
    groupId: text('group_id').references(() => groups.id, {
      onDelete: 'cascade',
    }),
    ...metaFields,
    // a column cannot be named "index" because it's a reserved word in SQLite
    sectionIndex: integer('section_index'),
  },
  (table) => {
    return {
      groupIdIndex: index('group_nav_sections_group_id_index').on(
        table.groupId
      ),
    };
  }
);

export const groupNavSectionRelations = relations(
  groupNavSections,
  ({ one, many }) => ({
    channels: many(groupNavSectionChannels),
    group: one(groups, {
      fields: [groupNavSections.groupId],
      references: [groups.id],
    }),
  })
);

export const groupNavSectionChannels = sqliteTable(
  'group_nav_section_channels',
  {
    groupNavSectionId: text('group_nav_section_id').references(
      () => groupNavSections.id,
      {
        onDelete: 'cascade',
      }
    ),
    channelId: text('channel_id').references(() => channels.id, {
      onDelete: 'cascade',
    }),
    channelIndex: integer('channel_index'),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.groupNavSectionId, table.channelId] }),
    groupNavSectionIdIndex: index(
      'group_nav_section_channels_group_nav_section_id_index'
    ).on(table.groupNavSectionId),
    channelIdIndex: index('group_nav_section_channels_channel_id_index').on(
      table.channelId
    ),
  })
);

export const groupNavSectionChannelsRelations = relations(
  groupNavSectionChannels,
  ({ one }) => ({
    groupNavSection: one(groupNavSections, {
      fields: [groupNavSectionChannels.groupNavSectionId],
      references: [groupNavSections.id],
    }),
    channel: one(channels, {
      fields: [groupNavSectionChannels.channelId],
      references: [channels.id],
    }),
  })
);

export const volumeSettings = sqliteTable(
  'volume_settings',
  {
    itemId: text('item_id').primaryKey(),
    itemType: text('item_type')
      .$type<'group' | 'channel' | 'thread' | 'base'>()
      .notNull(),
    level: text('level').$type<NotificationLevel>().notNull(),
  },
  (table) => {
    return {
      itemIdIndex: index('volume_settings_item_id_index').on(table.itemId),
    };
  }
);

export type ChannelType = ApiChannelType;

export const channels = sqliteTable(
  'channels',
  {
    id: text('id').primaryKey(),
    type: text('type').$type<ChannelType>().notNull(),
    groupId: text('group_id').references(() => groups.id, {
      onDelete: 'cascade',
    }),
    ...metaFields,
    contactId: text('contact_id'),
    addedToGroupAt: timestamp('added_to_group_at'),
    currentUserIsMember: boolean('current_user_is_member'),
    currentUserIsHost: boolean('current_user_is_host'),
    postCount: integer('post_count'),
    unreadCount: integer('unread_count'),
    firstUnreadPostId: text('first_unread_post_id'),
    lastPostId: text('last_post_id'),
    lastPostAt: timestamp('last_post_at'),
    lastPostSequenceNum: integer('last_post_sequence_num'),
    isPendingChannel: boolean('is_cached_pending_channel'),
    isNewMatchedContact: boolean('is_new_matched_contact'),
    isDmInvite: boolean('is_dm_invite').default(false),

    /**
     * Last time we ran a sync, in local time
     */
    syncedAt: timestamp('synced_at'),
    /**
     * Remote time that this channel was last updated.
     * From `recency` on unreads on the Urbit side
     */
    remoteUpdatedAt: timestamp('remote_updated_at'),

    /**
     * Local time that this channel was last viewed by this client;
     * null if never viewed (or after a database reset)
     */
    lastViewedAt: timestamp('last_viewed_at'),

    contentConfiguration: text('content_configuration', {
      mode: 'json',
    }).$type<ChannelContentConfiguration>(),

    order: text('posts_order', {
      mode: 'json',
    }).$type<string[]>(),
  },
  (table) => ({
    lastPostIdIndex: index('last_post_id').on(table.lastPostId),
    lastPostAtIndex: index('last_post_at').on(table.lastPostAt),
    groupIdIndex: index('channels_group_id_index').on(table.groupId),
    contactIdIndex: index('channels_contact_id_index').on(table.contactId),
  })
);

export const channelRelations = relations(channels, ({ one, many }) => ({
  pin: one(pins),
  group: one(groups, {
    fields: [channels.groupId],
    references: [groups.id],
  }),
  contact: one(contacts, {
    fields: [channels.contactId],
    references: [contacts.id],
  }),
  posts: many(posts),
  lastPost: one(posts, {
    fields: [channels.lastPostId],
    references: [posts.id],
  }),
  unread: one(channelUnreads, {
    fields: [channels.id],
    references: [channelUnreads.channelId],
  }),
  threadUnreads: many(threadUnreads),
  members: many(chatMembers),
  writerRoles: many(channelWriters),
  readerRoles: many(channelReaders),
  volumeSettings: one(volumeSettings, {
    fields: [channels.id],
    references: [volumeSettings.itemId],
  }),
}));

export type NotesVisibility = 'public' | 'private';
export type NotesRole = 'owner' | 'editor' | 'viewer';

export const notesNotebooks = sqliteTable(
  'notes_notebooks',
  {
    id: text('id').primaryKey(),
    host: text('host').notNull(),
    flagName: text('flag_name').notNull(),
    notebookId: integer('notebook_id').notNull(),
    title: text('title').notNull(),
    visibility: text('visibility').$type<NotesVisibility>(),
    rootFolderId: integer('root_folder_id'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at'),
    syncedAt: timestamp('synced_at'),
    lastOpenedAt: timestamp('last_opened_at'),
    currentUserRole: text('current_user_role').$type<NotesRole>(),
  },
  (table) => ({
    hostFlagNameIndex: uniqueIndex('notes_notebooks_host_flag_name_index').on(
      table.host,
      table.flagName
    ),
    updatedAtIndex: index('notes_notebooks_updated_at_index').on(
      table.updatedAt
    ),
  })
);

export const notesNotebooksRelations = relations(
  notesNotebooks,
  ({ many }) => ({
    folders: many(notesFolders),
    notes: many(notesNotes),
    members: many(notesMembers),
  })
);

export const notesFolders = sqliteTable(
  'notes_folders',
  {
    id: text('id').primaryKey(),
    notebookFlag: text('notebook_flag')
      .references(() => notesNotebooks.id, { onDelete: 'cascade' })
      .notNull(),
    folderId: integer('folder_id').notNull(),
    notebookId: integer('notebook_id').notNull(),
    name: text('name').notNull(),
    parentFolderId: integer('parent_folder_id'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at'),
    syncedAt: timestamp('synced_at'),
  },
  (table) => ({
    notebookFlagIndex: index('notes_folders_notebook_flag_index').on(
      table.notebookFlag
    ),
    notebookParentIndex: index('notes_folders_notebook_parent_index').on(
      table.notebookFlag,
      table.parentFolderId
    ),
    notebookFolderIdIndex: uniqueIndex(
      'notes_folders_notebook_folder_id_index'
    ).on(table.notebookFlag, table.folderId),
  })
);

export const notesFoldersRelations = relations(
  notesFolders,
  ({ one, many }) => ({
    notebook: one(notesNotebooks, {
      fields: [notesFolders.notebookFlag],
      references: [notesNotebooks.id],
    }),
    notes: many(notesNotes),
  })
);

export const notesNotes = sqliteTable(
  'notes_notes',
  {
    id: text('id').primaryKey(),
    notebookFlag: text('notebook_flag')
      .references(() => notesNotebooks.id, { onDelete: 'cascade' })
      .notNull(),
    noteId: integer('note_id').notNull(),
    notebookId: integer('notebook_id').notNull(),
    folderId: integer('folder_id').notNull(),
    title: text('title').notNull(),
    slug: text('slug'),
    bodyMd: text('body_md').notNull(),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at'),
    revision: integer('revision').notNull(),
    syncedAt: timestamp('synced_at'),
  },
  (table) => ({
    notebookFlagIndex: index('notes_notes_notebook_flag_index').on(
      table.notebookFlag
    ),
    notebookFolderIndex: index('notes_notes_notebook_folder_index').on(
      table.notebookFlag,
      table.folderId
    ),
    notebookUpdatedAtIndex: index('notes_notes_notebook_updated_at_index').on(
      table.notebookFlag,
      table.updatedAt
    ),
    notebookNoteIdIndex: uniqueIndex('notes_notes_notebook_note_id_index').on(
      table.notebookFlag,
      table.noteId
    ),
  })
);

export const notesNotesRelations = relations(notesNotes, ({ one }) => ({
  notebook: one(notesNotebooks, {
    fields: [notesNotes.notebookFlag],
    references: [notesNotebooks.id],
  }),
  folder: one(notesFolders, {
    fields: [notesNotes.notebookFlag, notesNotes.folderId],
    references: [notesFolders.notebookFlag, notesFolders.folderId],
  }),
}));

// A fetch-completion timestamp cannot prove that a lagging notebook replica
// causally includes an activity event. Record only deletions that the Notes
// action path explicitly confirmed against the host-facing API.
export const notesActivityEventTombstones = sqliteTable(
  'notes_activity_event_tombstones',
  {
    channelId: text('channel_id').notNull(),
    noteId: text('note_id').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.channelId, table.noteId] }),
  })
);

export const notesMembers = sqliteTable(
  'notes_members',
  {
    notebookFlag: text('notebook_flag')
      .references(() => notesNotebooks.id, { onDelete: 'cascade' })
      .notNull(),
    contactId: text('contact_id').notNull(),
    role: text('role').$type<NotesRole | null>(),
    syncedAt: timestamp('synced_at'),
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.notebookFlag, table.contactId, table.role],
    }),
    contactIdIndex: index('notes_members_contact_id_index').on(table.contactId),
  })
);

export const notesMembersRelations = relations(notesMembers, ({ one }) => ({
  notebook: one(notesNotebooks, {
    fields: [notesMembers.notebookFlag],
    references: [notesNotebooks.id],
  }),
  contact: one(contacts, {
    fields: [notesMembers.contactId],
    references: [contacts.id],
  }),
}));

export type PostDeliveryStatus = ApiPostDeliveryStatus;

export const posts = sqliteTable(
  'posts',
  {
    id: text('id').primaryKey().notNull(),
    authorId: text('author_id').notNull(),
    channelId: text('channel_id').notNull(),
    groupId: text('group_id'),
    parentId: text('parent_id'),
    type: text('type')
      .$type<'block' | 'chat' | 'notice' | 'note' | 'reply' | 'delete'>()
      .notNull(),
    title: text('title'),
    image: text('image'),
    description: text('description'),
    cover: text('cover'),
    content: text('content', { mode: 'json' }),
    receivedAt: timestamp('received_at').notNull(),
    sentAt: timestamp('sent_at').notNull(),
    // client-side time
    replyCount: integer('reply_count'),
    replyTime: timestamp('reply_time'),
    replyContactIds: text('reply_contact_ids', {
      mode: 'json',
    }).$type<string[]>(),
    optimisticReplyBumpCount: integer('optimistic_reply_bump_count')
      .notNull()
      .default(0),
    textContent: text('text_content'),
    hasAppReference: boolean('has_app_reference'),
    hasChannelReference: boolean('has_channel_reference'),
    hasGroupReference: boolean('has_group_reference'),
    hasLink: boolean('has_link'),
    hasImage: boolean('has_image'),
    hidden: boolean('hidden').default(false),
    isEdited: boolean('is_edited'),
    isDeleted: boolean('is_deleted'),
    isBot: boolean('is_bot').default(false),
    isSequenceStub: boolean('is_sequence_stub').default(false),
    deletedAt: timestamp('deleted_at'),
    deliveryStatus: text('delivery_status').$type<PostDeliveryStatus>(),
    editStatus: text('edit_status').$type<PostDeliveryStatus>(),
    deleteStatus: text('delete_status').$type<PostDeliveryStatus>(),
    lastEditContent: text('last_edit_content', { mode: 'json' }),
    lastEditTitle: text('last_edit_title'),
    lastEditImage: text('last_edit_image'),
    sequenceNum: integer('sequence_number'),
    /**
     * If `syncedAt` is null, it indicates that the post is unconfirmed by sync.
     */
    syncedAt: timestamp('synced_at'),
    // backendTime translates to an unfortunate alternative timestamp that is used
    // in some places by the backend agents as part of a composite key for identifying a post.
    // You should not be accessing this field except in very particular contexts.
    backendTime: text('backend_time'),
    /** freeform data associated with this post */
    blob: text('blob'),
    /**
     * Serialized PostDataDraft for posts with pending uploads.
     * Used by retry logic to re-send with the original draft data.
     * Cleared when post is successfully sent.
     */
    draft: text('draft', { mode: 'json' }),
  },
  (table) => ({
    cacheId: uniqueIndex('cache_id').on(
      table.channelId,
      table.authorId,
      table.sentAt,
      table.sequenceNum
    ),
    channelId: index('posts_channel_id').on(table.channelId, table.id),
    groupId: index('posts_group_id').on(table.groupId, table.id),
    authorIdIndex: index('posts_author_id_index').on(table.authorId),
    parentIdIndex: index('posts_parent_id_index').on(table.parentId),
    // Partial index over outstanding optimistic top-level writes.
    // Replies also carry sequence_number = 0 (see toPostReplyData), so the
    // parent_id IS NULL clause keeps the index tiny — only rows that could
    // actually be replaced by an incoming top-level post.
    cachedPostsIndex: index('posts_cached_index')
      .on(table.channelId, table.sentAt, table.authorId)
      .where(sql`sequence_number = 0 AND parent_id IS NULL`),
    // Supports setLastPosts's "latest previewable post per channel" subqueries
    // (lastPostId, lastPostAt). Partial so only top-level, non-deleted rows
    // are indexed — keeps size down and turns the subqueries into seeks.
    lastPreviewablePostIndex: index('posts_channel_last_preview')
      .on(table.channelId, table.receivedAt)
      .where(sql`type != 'reply' AND (is_deleted IS NULL OR is_deleted = 0)`),
    // Supports setLastPosts's lastPostSequenceNum subquery and
    // getLatestChannelSequenceNum.
    lastSequencedPostIndex: index('posts_channel_last_seq')
      .on(table.channelId, table.sequenceNum)
      .where(sql`type != 'reply' AND sequence_number IS NOT NULL`),
  })
);

export const postsRelations = relations(posts, ({ one, many }) => ({
  channel: one(channels, {
    fields: [posts.channelId],
    references: [channels.id],
  }),
  group: one(groups, {
    fields: [posts.groupId],
    references: [groups.id],
  }),
  reactions: many(postReactions),
  author: one(contacts, {
    fields: [posts.authorId],
    references: [contacts.id],
  }),
  parent: one(posts, {
    fields: [posts.parentId],
    references: [posts.id],
    relationName: 'parent',
  }),
  threadUnread: one(threadUnreads, {
    fields: [posts.channelId, posts.id],
    references: [threadUnreads.channelId, threadUnreads.threadId],
  }),
  replies: many(posts, { relationName: 'parent' }),
  images: many(postImages),
  volumeSettings: one(volumeSettings, {
    fields: [posts.id],
    references: [volumeSettings.itemId],
  }),
}));

export const postImages = sqliteTable(
  'post_images',
  {
    postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
    src: text('src'),
    alt: text('alt'),
    width: integer('width'),
    height: integer('height'),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.postId, table.src] }),
    postIdIndex: index('post_images_post_id_index').on(table.postId),
  })
);

export const postImageRelations = relations(postImages, ({ one }) => ({
  post: one(posts, {
    fields: [postImages.postId],
    references: [posts.id],
  }),
}));

export const postReactions = sqliteTable(
  'post_reactions',
  {
    contactId: text('contact_id').notNull(),
    postId: text('post_id')
      .references(() => posts.id, { onDelete: 'cascade' })
      .notNull(),
    value: text('value').notNull(),
  },
  (table) => {
    return {
      pk: primaryKey({ columns: [table.contactId, table.postId] }),
      contactIdIndex: index('post_reactions_contact_id_index').on(
        table.contactId
      ),
      postIdIndex: index('post_reactions_post_id_index').on(table.postId),
    };
  }
);

export const postReactionsRelations = relations(postReactions, ({ one }) => ({
  post: one(posts, {
    fields: [postReactions.postId],
    references: [posts.id],
  }),
  contact: one(contacts, {
    fields: [postReactions.contactId],
    references: [contacts.id],
  }),
}));

export const botReplyFeedback = sqliteTable(
  'bot_reply_feedback',
  {
    messageId: text('message_id').primaryKey().notNull(),
    postId: text('post_id').notNull(),
    feedbackId: text('feedback_id').notNull(),
    revision: integer('revision').notNull(),
    rating: text('rating').$type<'up' | 'down' | null>(),
    categories: text('categories', { mode: 'json' })
      .$type<string[]>()
      .notNull(),
    submittedAt: timestamp('submitted_at').notNull(),
  },
  (table) => ({
    postIdIndex: index('bot_reply_feedback_post_id_index').on(table.postId),
    submittedAtIndex: index('bot_reply_feedback_submitted_at_index').on(
      table.submittedAt
    ),
  })
);

// Per-run bot introspection records synced from the %steward agent's lens
// module. Payload is the gateway's run record as structured JSON (inner
// schemaVersion); see docs/backend/desk/app/steward.md.
export const contextLensRuns = sqliteTable(
  'context_lens_runs',
  {
    botShip: text('bot_ship').notNull(),
    lensId: text('lens_id').notNull(),
    complete: boolean('complete').notNull().default(false),
    receivedAt: timestamp('received_at').notNull(),
    payload: text('payload', { mode: 'json' }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.botShip, table.lensId] }),
    receivedAtIndex: index('context_lens_runs_received_at_index').on(
      table.receivedAt
    ),
  })
);
