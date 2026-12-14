import * as db from '@tloncorp/shared/db';
import { ReactNode } from 'react';

export interface MessageContextMenuProps {
  children: (usesNativeMenu: boolean) => ReactNode;
  enabled: boolean;
  previewKey: string;
  post: db.Post;
  onReply?: (post: db.Post) => void;
  onEdit?: () => void;
  onViewReactions?: (post: db.Post) => void;
  onViewBotRun?: (post: db.Post) => void;
  onShowEmojiPicker?: () => void;
}
