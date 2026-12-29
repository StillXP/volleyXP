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

## Pool sheet

New (0146). Stories: VolleyXP/Pool sheet (One set matches, Set scores, In progress, Pressable matches, Phone). Native: VolleyXP/Pool sheet.

- [ ] Web: the table is announced with its caption, "Pool A sheet", and its size. Table navigation (Ctrl+Alt+arrows in NVDA, VO+arrows in VoiceOver) moves cell by cell.
- [ ] Web: moving across a row reads the column header (the opponent) once, then the result as one sentence from the row team's side, such as "Dig Deep lost to Sandstorm, 15 to 21". The score and the icon are not read a second time.
- [ ] Web: moving down a column reads the row header, such as "Seed 5 Sandstorm", then the result.
- [ ] A team's own cell is read as blank, with nothing else.
- [ ] Set scores: a longer match is read as sets, such as "won against Block Party, 2 sets to 1". A forfeit says "by forfeit".
- [ ] In progress: a live match says "live" and its score; an upcoming one says "upcoming" with its court and time; one without a time says "not scheduled".
- [ ] Pressable matches: each result is a button with the same sentence, Tab reaches each in turn, and Enter or Space opens it. A team's own cell is not a stop.
- [ ] Phone: each team is a card, its name read first, then each opponent's name and the result. There is no line for the team itself.
- [ ] iOS and Android: each team's name is read with its seed, and each result as the same sentence; pressable ones are buttons.
- [ ] A win and a loss are clear without color, by the check or cross and the words, in light, dark and high contrast.
- [ ] Text scaling: at 200% browser zoom and at the largest Dynamic Type and font scale, results stay readable and nothing is cut off.

## Destination tags

New (0148), on Squilp's link Tag (Squilp's 0147). Stories: VolleyXP/Pool sheet (Final, Final on phone, Not final yet) and VolleyXP/Standings table (Destinations, Destinations on phone). Native: the Final and Destinations stories.

- [ ] Tab reaches each destination link once, after the team, and it is read as a link with the team in its name, such as "Net Gains advances to Gold bracket, link". "Eliminated" is not a stop.
- [ ] Web: moving down the Team column, the row header reads the name and the destination once each. Note how much repeats: the link's name says the team again.
- [ ] Enter follows the link on the web; a double tap follows it on iOS and Android.
- [ ] iOS and Android: the team's name and its seed are read as one element, then the destination as its own link. "Eliminated" is read as text.
- [ ] Not final yet: no destination is read while a match is unfinished.
- [ ] Standings table: a team with a destination has no "Playoffs" badge, and the note under the table still reads.
- [ ] Gold, Silver and Eliminated are clear without color, by the words and the arrow, in light, dark and high contrast.

## Formatted text and its field

New (0150), web only. Stories: VolleyXP/Formatted text and VolleyXP/Formatted text field. In the app: a tournament page, signed in as its owner.

- [ ] Formatted text: headings are read with their level, one under the section's, and the heading list in NVDA and the rotor in VoiceOver reach them. Lists are read with their item count.
- [ ] A link to another site says "opens in a new tab". An image in the text reads as its description, once.
- [ ] The field: the Write and Preview tabs are read as tabs, and arrow keys move between them. The Formatting group and each button are read by name.
- [ ] Select a word and press Bold: focus returns to the field, and the screen reader reads the new selection. Ctrl or ⌘ with B, I and K do the same without leaving the field.
- [ ] The count is read near the limit, and an error is read when Save fails.
- [ ] Preview reads the formatted text as above, and Write returns to the same text.
- [ ] On the tournament page: after Save or Cancel, focus goes to the About heading and it is read.
- [ ] Text scaling: at 200% browser zoom the toolbar wraps and nothing is cut off.

## Site header

Web only. Stories: VolleyXP/Site header (Signed out, Signed in, Account loading, Phone).

- [ ] The name is a link to the home page. The places are links in a navigation landmark named "Main", and the one you are in is announced as the current page.
- [ ] Signed out: "Sign in" is a link. While the account loads, neither Sign in nor an account is announced.
- [ ] Signed in: "Your account" with the person's name, "button" and "collapsed", once. The picture is not announced on its own.
- [ ] Opening it: the menu has the same name. Arrow keys move, Enter follows an item, and Escape closes it and returns focus to the button.
- [ ] Phone: "Open menu" is a button. It opens a dialog named "VolleyXP" with the places; focus moves into it, and closing it returns focus to the button.
- [ ] The current place is clear without color, by its line, in light, dark and high contrast.
- [ ] Text scaling: at 200% browser zoom nothing is cut off, and at 400% the phone layout shows.

## Recording the results

Write the dates in the Accessibility section of [Bracket](components/bracket.md), [Pool sheet](components/pool-sheet.md), [Standings table](components/standings-table.md), [Formatted text](components/formatted-text.md) or [Site header](components/site-header.md). Anything that fails: open an issue with the component, platform, technology, what was said and what should have been said.
