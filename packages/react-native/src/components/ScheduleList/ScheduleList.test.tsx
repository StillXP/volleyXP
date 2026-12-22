import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import type { ScheduleMatch } from '@volleyxp/core';
import { ScheduleList } from './ScheduleList.js';

const matches: ScheduleMatch[] = [
  { matchId: 'm1', team1: 'Dig Deep', team2: 'Net Gains VC', start: '2026-03-14T15:00:00Z', court: 'Court 2', round: 'Pool A', status: 'completed', result: '2–0' },
  { matchId: 'm2', team1: 'Block Party', team2: 'Sandstorm', start: '2026-03-14T16:00:00Z', court: 'Court 10', round: 'Pool A', status: 'live' },
  { matchId: 'm3', team1: 'Sandstorm', team2: 'Ace Ventura', start: '2026-03-15T14:00:00Z', court: 'Court 10', round: 'Pool B', status: 'upcoming' },
];

describe('ScheduleList', () => {
  test('shows a heading and a list for each day', async () => {
    await render(<ScheduleList matches={matches} timeZone="America/Chicago" />);
    expect(screen.getAllByRole('heading').map((node) => node.props.children)).toEqual(['Sat, Mar 14, 2026', 'Sun, Mar 15, 2026']);
    expect(screen.getByText('Block Party vs Sandstorm')).toBeTruthy();
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText('2–0')).toBeTruthy();
  });

  test('changes grouping with its tabs, and presses matches', async () => {
    const onMatchPress = jest.fn();
    await render(<ScheduleList matches={matches} timeZone="America/Chicago" groupings={['day', 'court']} onMatchPress={onMatchPress} />);
    const user = userEvent.setup();
    await user.press(screen.getByRole('tab', { name: 'Court' }));
    expect(screen.getAllByRole('heading').map((node) => node.props.children)).toEqual(['Court 2', 'Court 10']);
    await user.press(screen.getByRole('button', { name: /Dig Deep vs Net Gains VC/ }));
    expect(onMatchPress).toHaveBeenCalledWith('m1');
  });
});
