import { router } from 'expo-router';
import { ScrollView } from 'react-native';
import { Button, Header, Screen } from '@/components/ui';
import { WeekView } from '@/components/WeekView';

export default function Planning() {
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
        <Header eyebrow="Tandem" title="Planning" />
        <Button title="Historique des tâches" variant="ghost" onPress={() => router.push('/historique')} />
        <WeekView />
      </ScrollView>
    </Screen>
  );
}
