import type { Action } from '../ActionSheet';
import type { ScreenHeaderAction } from '../ScreenHeader';

type NotesCreateActionOptions = Pick<Action, 'action' | 'disabled' | 'testID'>;

export function createNotesNewNoteAction(
  options: NotesCreateActionOptions
): Action {
  return { ...options, title: 'New note', startIcon: 'ChannelNote' };
}

export function createNotesNewFolderAction(
  options: NotesCreateActionOptions
): Action {
  return { ...options, title: 'New folder', startIcon: 'Folder' };
}

interface NotesHeaderActionOptions {
  canEdit: boolean;
  onNew: () => void;
  onSearch?: () => void;
}

export function createNotesHeaderActions({
  canEdit,
  onNew,
  onSearch,
}: NotesHeaderActionOptions): ScreenHeaderAction[] {
  return [
    {
      id: 'NotesSearchHeaderAction',
      icon: 'Search',
      label: 'Search notes',
      onPress: onSearch,
      visible: !!onSearch,
      testID: 'NotesSearchHeaderAction',
    },
    {
      id: 'NotesRootNewHeaderAction',
      icon: 'Add',
      label: 'New',
      onPress: onNew,
      visible: canEdit,
      testID: 'NotesRootNewHeaderAction',
    },
  ];
}
