import { useNotesSearch } from '@tloncorp/shared';
import { noteSearchQueryIsCurrent } from '@tloncorp/shared/logic';
import { TlonText } from '@tloncorp/ui';
import { debounce } from 'lodash';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TextInputKeyPressEvent } from 'react-native';
import { XStack, YStack } from 'tamagui';

import { TextInput } from '../Form';
import { SearchDialog } from '../SearchDialog';
import {
  type NotesSearchResultNote,
  NotesSearchResults,
} from './NotesSearchResults';

const isMacPlatform =
  typeof navigator !== 'undefined' && navigator.platform?.includes('Mac');

const QUERY_DEBOUNCE_MS = 300;

/**
 * Desktop notebook search: a quick-jump-style overlay masking the whole app, so
 * the tree and the open note stay put behind it. Web-only by construction —
 * narrow layouts navigate to the search screen instead.
 */
export function NotesSearchModal({
  getFolderPath,
  notebookFlag,
  onOpenChange,
  onSelectNote,
  open,
}: {
  getFolderPath?: (note: NotesSearchResultNote) => string | null;
  notebookFlag: string | null | undefined;
  onOpenChange: (open: boolean) => void;
  onSelectNote: (note: NotesSearchResultNote) => void;
  open: boolean;
}) {
  // The input's live text and the debounced term driving the search are tracked
  // separately: Enter has to know whether what's on screen has been searched
  // yet, which it can't ask a search field that owns its own value.
  const [inputValue, setInputValue] = useState('');
  const [query, setQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);

  const commitQuery = useMemo(
    () =>
      debounce(setQuery, QUERY_DEBOUNCE_MS, { leading: false, trailing: true }),
    []
  );
  useEffect(() => () => commitQuery.cancel(), [commitQuery]);

  const handleChangeText = useCallback(
    (text: string) => {
      setInputValue(text);
      const next = text.trim();
      if (next === '') {
        // Clearing should empty the results at once rather than after a beat.
        commitQuery.cancel();
        setQuery('');
        return;
      }
      commitQuery(next);
    },
    [commitQuery]
  );

  // What's typed hasn't been searched yet, so `notes` still belongs to the
  // previous term.
  const queryIsCurrent = noteSearchQueryIsCurrent(inputValue, query);

  const { notes, loading, errored, hasMore, loadMore, searchComplete } =
    useNotesSearch(open ? notebookFlag : null, open ? query : '');

  const search = useMemo(
    () => ({ loading, errored, hasMore, loadMore, searchComplete }),
    [loading, errored, hasMore, loadMore, searchComplete]
  );
  const visibleNotes = useMemo(
    () => (queryIsCurrent ? notes : []),
    [notes, queryIsCurrent]
  );
  const visibleSearch = useMemo(
    () =>
      queryIsCurrent
        ? search
        : {
            ...search,
            loading: true,
            errored: false,
            hasMore: false,
            searchComplete: false,
          },
    [queryIsCurrent, search]
  );

  // Cleared on close rather than on open: the input remounts empty, and a query
  // still in state at open time would search the previous term for a render —
  // flashing stale results and firing a request for them.
  useEffect(() => {
    if (open) return;
    commitQuery.cancel();
    setInputValue('');
    setQuery('');
    setSelectedNoteId(null);
  }, [commitQuery, open]);

  // Keep the highlight on the first result as pages stream in, and drop it if
  // the note it pointed at is no longer in the list.
  useEffect(() => {
    if (visibleNotes.length === 0) {
      setSelectedNoteId(null);
      return;
    }
    setSelectedNoteId((current) =>
      current !== null && visibleNotes.some((note) => note.noteId === current)
        ? current
        : visibleNotes[0].noteId
    );
  }, [visibleNotes]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  const selectNote = useCallback(
    (note: NotesSearchResultNote) => {
      onSelectNote(note);
      close();
    },
    [close, onSelectNote]
  );

  const moveSelection = useCallback(
    (delta: number) => {
      if (visibleNotes.length === 0) return;
      const currentIndex = visibleNotes.findIndex(
        (note) => note.noteId === selectedNoteId
      );
      const nextIndex = Math.min(
        visibleNotes.length - 1,
        Math.max(0, (currentIndex === -1 ? 0 : currentIndex) + delta)
      );
      setSelectedNoteId(visibleNotes[nextIndex].noteId);
      // Arrowing to the end is the same "give me more" signal as scrolling to
      // it, and the list's own onEndReached can't see keyboard movement.
      if (nextIndex === visibleNotes.length - 1 && hasMore && !loading) {
        loadMore();
      }
    },
    [hasMore, loadMore, loading, selectedNoteId, visibleNotes]
  );

  const handleNavigationKey = useCallback(
    (key: string) => {
      switch (key) {
        case 'ArrowDown':
          moveSelection(1);
          break;
        case 'ArrowUp':
          moveSelection(-1);
          break;
        case 'Enter': {
          if (!queryIsCurrent) {
            // Mid-debounce the current results are hidden because they belong
            // to the previous term. Enter commits what's typed immediately.
            commitQuery.cancel();
            setQuery(inputValue.trim());
            break;
          }
          const selected = visibleNotes.find(
            (note) => note.noteId === selectedNoteId
          );
          if (selected) {
            selectNote(selected);
          }
          break;
        }
      }
    },
    [
      commitQuery,
      inputValue,
      moveSelection,
      queryIsCurrent,
      selectNote,
      selectedNoteId,
      visibleNotes,
    ]
  );

  const handleKeyPress = useCallback(
    (e: TextInputKeyPressEvent) => {
      const key = e.nativeEvent.key;
      if (key === 'Escape') {
        e.preventDefault();
        close();
      } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter') {
        e.preventDefault();
        handleNavigationKey(key);
      }
    },
    [close, handleNavigationKey]
  );

  if (!open) return null;

  return (
    <SearchDialog
      title="Search notes"
      maxWidth={640}
      onOpenChange={onOpenChange}
      testID="NotesSearchModal"
    >
      <TextInput
        aria-label="Search notes"
        autoCapitalize="none"
        autoCorrect={false}
        icon="Search"
        onChangeText={handleChangeText}
        onKeyPress={handleKeyPress}
        placeholder="Search notes"
        rightControls={<TextInput.InnerButton label="Close" onPress={close} />}
        spellCheck={false}
        testID="NotesSearchInput"
        value={inputValue}
      />

      <YStack height={400} flexShrink={1} minHeight={0}>
        <NotesSearchResults
          getFolderPath={getFolderPath}
          notes={visibleNotes}
          query={inputValue.trim()}
          search={visibleSearch}
          selectedNoteId={selectedNoteId}
          onPressNote={selectNote}
        />
      </YStack>

      <XStack justifyContent="center" gap="$l" paddingTop="$xs">
        <KeyHint keys={['↑↓']} label="to navigate" />
        <KeyHint keys={['enter']} label="to open" />
        <KeyHint
          keys={[isMacPlatform ? '⌘⇧F' : 'Ctrl+Shift+F']}
          label="to toggle"
        />
      </XStack>
    </SearchDialog>
  );
}

function KeyHint({ keys, label }: { keys: string[]; label: string }) {
  return (
    <XStack gap="$xs" alignItems="center">
      {keys.map((key) => (
        <TlonText.Text key={key} size="$label/s" color="$primaryText">
          {key}
        </TlonText.Text>
      ))}
      <TlonText.Text size="$label/s" color="$secondaryText">
        {label}
      </TlonText.Text>
    </XStack>
  );
}
