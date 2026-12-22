import { Tag } from '@squilp/react-native';
import { destinationWords, type TeamDestination } from '@volleyxp/core';

// A team's destination beside its name (0148): Squilp's Tag, a link when it
// has an address, which the app may route itself. Its name says the team, as
// the tag sits apart from the name for someone moving through the screen.
export function Destination({ team, teamId, destination, onPress }: { team: string; teamId: string; destination: TeamDestination; onPress?: (teamId: string) => void }) {
  // Only a destination with somewhere to go presses: "Eliminated" stays words.
  const link = destination.href !== undefined;
  return (
    <Tag
      tone={destination.tone ?? 'neutral'}
      size="sm"
      href={destination.href}
      onPress={link && onPress ? () => onPress(teamId) : undefined}
      label={link ? destinationWords.advances(team, destination.label) : undefined}
    >
      {destination.label}
    </Tag>
  );
}
