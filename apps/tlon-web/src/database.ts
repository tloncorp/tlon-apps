import * as electronDb from '@tloncorp/app/lib/electronDb';
import * as webDb from '@tloncorp/app/lib/webDb';

import { isElectron } from './electron-bridge';

export const { setupDb, checkDb, useMigrations } = isElectron()
  ? electronDb
  : webDb;
