import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { TeamIdentity } from './TeamIdentity.js';

describe('TeamIdentity', () => {
  test('shows the name and detail, with a crest hidden from screen readers', async () => {
    await render(<TeamIdentity name="Net Gains VC" detail="Seed 3" />);
    expect(screen.getByText('Net Gains VC')).toBeTruthy();
    expect(screen.getByText('Seed 3')).toBeTruthy();
    expect(screen.queryByRole('image')).toBeNull();
  });

  test('with onPress, is one button named by the team', async () => {
    const onPress = jest.fn();
    await render(<TeamIdentity name="Dig Deep" detail="Seed 2" onPress={onPress} />);
    await userEvent.setup().press(screen.getByRole('button', { name: 'Dig Deep, Seed 2' }));
    expect(onPress).toHaveBeenCalled();
  });

  test('with href, is one link that opens it', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await render(<TeamIdentity name="Dig Deep" href="https://volleyxp.com/teams/dig-deep" />);
    await userEvent.setup().press(screen.getByRole('link', { name: 'Dig Deep' }));
    expect(open).toHaveBeenCalledWith('https://volleyxp.com/teams/dig-deep');
  });
});
