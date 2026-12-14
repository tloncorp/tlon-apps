// Install the composite logger before the screen modules evaluate.
import './logic/analytics';
import { ENABLED_LOGGERS } from '@tloncorp/app/constants';
import { loadConstants } from '@tloncorp/app/lib/constants';
import { addCustomEnabledLoggers } from '@tloncorp/shared';

export { setupDb } from './database';

loadConstants();
addCustomEnabledLoggers(ENABLED_LOGGERS);
