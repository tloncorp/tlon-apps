import { Alert, Platform } from 'react-native';

export function showAttachmentError(message: string) {
  if (Platform.OS === 'web') {
    window.alert(message);
  } else {
    Alert.alert('Unable to attach', message);
  }
}
