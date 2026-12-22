import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import { StatTile } from './StatTile.js';

describe('StatTile', () => {
  test('reads its label and figure together', async () => {
    await render(<StatTile label="Matches won" value={9} detail="of 12 played" change={{ text: '+3', label: 'up 3 since last week', tone: 'positive' }} />);
    expect(screen.getByLabelText('Matches won: 9, of 12 played, up 3 since last week')).toBeTruthy();
    expect(screen.getByText('+3')).toBeTruthy();
  });

  test('with onPress, is one button', async () => {
    const onPress = jest.fn();
    await render(<StatTile label="Record" value="7–2" valueLabel="7 wins, 2 losses" onPress={onPress} />);
    await userEvent.setup().press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByLabelText('Record: 7 wins, 2 losses')).toBeTruthy();
  });
});
