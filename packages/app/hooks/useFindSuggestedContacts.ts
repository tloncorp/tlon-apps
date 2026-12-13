import * as store from '@tloncorp/shared/store';
import { useEffect } from 'react';

export function useFindSuggestedContacts() {
  const { data: groupIds } = store.useSuggestionGroupIds();

  useEffect(() => {
    if (groupIds?.length) {
      store.findContactSuggestions(groupIds);
    }
  }, [groupIds]);
}
