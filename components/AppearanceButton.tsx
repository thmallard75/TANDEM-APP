import { Platform, Pressable, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { dark, theme } from '@/lib/theme';

export function AppearanceButton() {
  if (Platform.OS !== 'web') return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={dark ? 'Mode clair' : 'Mode sombre'}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.card, borderWidth: 1,
        borderColor: theme.line, justifyContent: 'center', alignItems: 'center' }}
      onPress={() => {
        try {
          window.localStorage.setItem('tandem.appearance', dark ? 'light' : 'dark');
          window.location.reload();
        } catch { Alert.alert('Le navigateur bloque la sauvegarde du thème.'); }
      }}>
      <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={21} color={theme.mint} />
    </Pressable>
  );
}
