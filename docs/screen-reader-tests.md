# Screen reader tests

The setup, and the gestures for each screen reader, are in [Squilp's screen reader tests](https://github.com/StillXP/squilp/blob/main/docs/screen-reader-tests.md#setup). Run the web stories with `pnpm storybook:ui` and the native ones with `pnpm storybook:native`.

## Bracket, Match card and MatchView

Retest after the redesign to match VolleyXP (0088, 0090, 0091). Stories: VolleyXP/Bracket (Single elimination, Match details, Double elimination, Phone) and VolleyXP/MatchView (Completed, Live, Upcoming). Native: VolleyXP/Bracket and VolleyXP/MatchView.

- [ ] Web: the bracket is announced as a tree named "Bracket". Tab reaches one match and Tab again leaves the bracket.
- [ ] Web: each match is announced by its summary, such as "Quarterfinal - W1: Lopez/Reyes against Fischer/Mbeki, Completed, 2 to 0 in sets, won by Lopez/Reyes", with its level. A name cut short on the card is read in full.
- [ ] Web: Up and Down move within a round. Right goes to the match the winner plays next, and Left to the first match that feeds it. Home and End go to the first and last match.
- [ ] Web, NVDA: in browse mode the matches are read in order, and focus mode starts on the tree.
- [ ] Enter or Space opens the details, announced as a dialog named for the match, with focus on the dialog. Its heading and status are read, then the score, the time and court, and "Bracket paths".
- [ ] Each path is announced as a group, such as "Lopez/Reyes advance to Semifinal - W5", with its View button. View moves the details to that match, and its name is announced.
- [ ] Video unavailable is announced as dimmed or unavailable. Share says "Link copied" after it copies (web), or opens the share sheet.
- [ ] Web: Escape, Close or a press outside closes the details, and focus returns to the match, which is announced. iOS: the escape gesture closes the sheet. Android: the back button closes it.
- [ ] Phone (the Phone story, and native on a phone): the round's name is announced when Next round or Previous round changes it, and only that round's matches are read.
- [ ] iOS and Android: each match is a button with the same summary and the hint to open its details.
- [ ] The winner is clear without color, in bold with a filled set count and named "won", in light, dark and high contrast. The team path highlight on hover is extra and needs no announcement.
- [ ] Text scaling: at 200% browser zoom and at the largest Dynamic Type and font scale, the details stay readable and their actions reachable.

## Recording the results

Write the dates in the Accessibility section of [Bracket](components/bracket.md). Anything that fails: open an issue with the component, platform, technology, what was said and what should have been said.
