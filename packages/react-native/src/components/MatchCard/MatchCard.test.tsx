import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { MatchCard } from './MatchCard.js';

const match = {
  title: 'Women’s · Losers round 3',
  shortId: 'L9',
  status: 'upcoming',
  location: 'Court 4',
  team1: { name: 'Winner of L5', placeholder: true, winner: false },
  team2: { name: 'Shaw/Kent', seed: 6, placeholder: false, winner: false },
} as const;

describe('MatchCard', () => {
  test('shows its title with the teams, court and status', async () => {
    await render(<MatchCard {...match} />);
    for (const text of ['Women’s · Losers round 3', 'Winner of L5', 'Shaw/Kent', 'Court 4', 'Upcoming']) expect(screen.getByText(text)).toBeTruthy();
  });

  test('leaves the title out in a bracket and in a match’s details', async () => {
    const { rerender } = await render(<MatchCard {...match} centered />);
    expect(screen.queryByText(match.title)).toBeNull();
    await rerender(<MatchCard {...match} scoreOnly />);
    expect(screen.queryByText(match.title)).toBeNull();
    expect(screen.getByText('Shaw/Kent')).toBeTruthy();
  });
});
