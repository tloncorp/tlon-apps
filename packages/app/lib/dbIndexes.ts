// Add indexes to existing caches in place. Regenerating the shared baseline
// would discard snapshots, including pending sends, on every platform.
// The activity page seeks six rows per source. Incoming post batches can
// match pending sends by scanning only posts with a delivery status.
export const SHARED_DB_INDEXES = `
  CREATE INDEX IF NOT EXISTS activity_events_bucket_time
    ON activity_events(bucket_id, timestamp);
  CREATE INDEX IF NOT EXISTS activity_events_source_time
    ON activity_events(bucket_id, source_id, timestamp);
  CREATE INDEX IF NOT EXISTS posts_pending
    ON posts(channel_id, delivery_status) WHERE delivery_status IS NOT NULL;
`;

export const WEB_DB_INDEXES = `
  ${SHARED_DB_INDEXES}
  CREATE INDEX IF NOT EXISTS activity_events_time
    ON activity_events(timestamp);
  CREATE INDEX IF NOT EXISTS group_members_chat_joined
    ON group_members(chat_id, joined_at);
  CREATE INDEX IF NOT EXISTS contacts_blocked
    ON contacts(blocked) WHERE blocked = 1;
  CREATE INDEX IF NOT EXISTS contacts_suggested
    ON contacts(isContactSuggestion) WHERE isContactSuggestion = 1;
`;
