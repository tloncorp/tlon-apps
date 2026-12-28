import { isTauri } from '@tauri-apps/api/core';

import * as desktopDb from './desktopDb';
import * as webDb from './webDb';

export const resetDb = isTauri() ? desktopDb.resetDb : webDb.resetDb;
