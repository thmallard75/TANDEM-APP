import { ScrollView } from 'react-native';
import { Header, Screen } from '@/components/ui';
import { WeekView } from '@/components/WeekView';

export default function Planning() {
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
        <Header eyebrow="Tandem" title="Planning" />
        <WeekView />
      </ScrollView>
    </Screen>
  );
}
