import { useLocalSearchParams, useRouter } from 'expo-router';
import { MatchScreen } from '../../src/MatchScreen';

export default function Match() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return <MatchScreen matchId={id} onBack={() => router.back()} />;
}
