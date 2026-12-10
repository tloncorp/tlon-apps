import { createContext, useContext } from 'react';

// True on a cold start; false after web switches between mobile and desktop
// navigators on resize so a restored Home list is not replaced by the bot DM.
export const InitialBotClaimContext = createContext(true);

export function useAllowInitialBotClaim() {
  return useContext(InitialBotClaimContext);
}
