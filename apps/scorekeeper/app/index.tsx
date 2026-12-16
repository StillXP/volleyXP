import { useRouter } from 'expo-router';
import { MatchesScreen } from '../src/MatchesScreen';

export default function Index() {
  const router = useRouter();
  return <MatchesScreen onOpen={(id) => router.push({ pathname: '/match/[id]', params: { id } })} />;
}
