import { lazyWithReload } from '../../../lib/lazyWithReload';

// Keep the country picker and phone format data out of the initial web bundle.
export const PhoneNumberInput = lazyWithReload(() =>
  import('./PhoneNumberInput').then(({ PhoneNumberInput }) => ({
    default: PhoneNumberInput,
  }))
);
