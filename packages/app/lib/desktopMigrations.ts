import type { migrations } from '@tloncorp/shared/db/migrations';

// null means the installed schema and the generated journal diverged.
export function pendingDesktopMigrations(
  config: typeof migrations,
  applied: string[]
) {
  const { entries } = config.journal;
  if (applied.some((tag, i) => tag !== entries[i]?.tag)) return null;

  return entries.slice(applied.length).map(({ tag }) => {
    const sql = config.migrations[`m${tag.split('_')[0]}`];
    if (!sql) throw new Error(`Missing SQL for migration ${tag}`);
    return { tag, sql };
  });
}
