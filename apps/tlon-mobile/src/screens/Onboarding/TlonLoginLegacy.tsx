import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useLoginBack } from '../../hooks/useLoginBack';
import { useOnboardingHelpers } from '../../hooks/useOnboardingHelpers';
import type { OnboardingStackParamList } from '../../types';
import { HostingLoginForm } from './HostingLoginForm';

type Props = NativeStackScreenProps<
  OnboardingStackParamList,
  'TlonLoginLegacy'
>;

export const TlonLoginLegacy = ({ navigation }: Props) => {
  const loginBack = useLoginBack(navigation);
  const { handleLogin } = useOnboardingHelpers();
  return (
    <HostingLoginForm
      onLogin={handleLogin}
      back={loginBack}
      showTerms={() => navigation.navigate('EULA')}
      forgotPassword={(email) =>
        navigation.navigate('ResetPassword', { email })
      }
    />
  );
};
