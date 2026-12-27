import { createContext, useContext } from 'react';

export const ShipSwitcherContext = createContext<
  | {
      open: () => void;
      ship?: string;
      multiple: boolean;
    }
  | undefined
>(undefined);

export const useShipSwitcher = () => useContext(ShipSwitcherContext);
