import { isTauri } from '@tauri-apps/api/core';
import * as desktopDb from '@tloncorp/app/lib/desktopDb';
import * as webDb from '@tloncorp/app/lib/webDb';

export const { setupDb, checkDb, useMigrations } = isTauri()
  ? desktopDb
  : webDb;
