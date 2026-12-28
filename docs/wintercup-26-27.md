# Wintercup 26/27

This registration and scheduling flow is scoped to `wintercup-26-27`.

## Dates (Europe/Vienna)

- Registration closes at the end of 7 January 2027.
- The administrator runs **Echte Paarungen auslosen** on 8 January (available until 10 January).
- Players confirm at least eight three-hour proposals by the end of 9 January.
- All four preliminary rounds share 10 January–27 February. The blackout makes 24 February the last playable day.
- Blackout: 25 February 00:00 through 28 February 15:00, enforced for everyone.
- Intermediate round: 28 February–3 March; quarterfinals: 4–6 March.
- Semifinals and final: 7 March.

At 24 players, four appearances in groups of three require 32 flights. There are 46 playable preliminary days; 1.5 flights/day gives capacity for 69 flights. Common availability, rather than total capacity, can still prevent scheduling.

## Admissions and profiles

The 23 admission codes reserve existing dummy Participant rows. Only hashes are stored in `CompetitionAdmission`; plaintext links are delivered privately and must not be committed. A GET or link preview never consumes a code. The explicit join confirmation, conditional token claim, account/profile update and dummy conversion share a serializable transaction. Existing participants cannot consume another invitation.

New users choose a password; existing users with a password log in before confirming. An administrator may bind an invitation to an existing ordinary player account. If that account has no password, the bound link opens its profile and lets its intended recipient set the first password and join atomically, retaining the user ID and all historical participation. A generic invitation cannot claim an existing account by typing its email. Conditional password initialization prevents overwriting an existing or concurrently set password; older profile-recovery links and sessions are invalidated. Privileged accounts cannot use anonymous first-password setup. Email changes for an authenticated account require its current password. Photos are resized and reencoded server-side. Forgotten passwords direct players to Christoph. Historical honors use the existing account IDs, not user-editable names.

## Draw and publication

Until the real draw, visible matches are explicitly labeled dummy pairings. The real draw replaces only unscored preliminary matches and removes unused dummy participants. It requires a participant count divisible by three, between 12 and 24, to retain the existing top-12 qualification format. Each player appears once in each of four rounds and meets eight distinct opponents. Multiple valid draws are compared for average opponent handicap and handicap-band distribution.

The draw is stored on 8 January. The public server response omits actual MatchPlayer assignments before 10 January, including the React payload. After that date every round is visible.

## Availability and scheduling

Each proposal is a block of at least three hours, e.g. 09:00–14:00, with its own start and end. Daily playing hours are 09:00–23:00; matches start no later than 20:00. Overlapping or adjacent proposals form continuous availability. The scheduler finds common windows at half-hour intervals, handles the most constrained flights first, and uses bounded branch-and-bound to improve the number scheduled. It reports remaining flights and whether its search budget was reached; a globally optimal solution is not guaranteed.

Scheduling runs when a real draw exists and all actual participants have confirmed at least eight proposals: either immediately after drawing, or when the last player confirms. Confirmation and automatic booking are atomic. The administrator can retry open flights. Existing bookings are retained, and every booking exclusively occupies the facility for three hours. Manual preliminary bookings must also be covered by all players' availability. New proposals cannot overlap bookings; previously saved proposals may be retained after becoming bookings.

Participant-owned availability is fetched only after authentication. The public competition payload does not contain availability windows or admission tokens.

## Database and verification

Migration `20261226160000_wintercup_admission` adds registration; `20261227190000_availability_blocks` adds block end times and preserves existing proposals as three-hour windows; `20261228090000_bound_admission_accounts` adds optional recipient-account binding. Backup/restore supports schema version 12. Tests cover token reuse/concurrent claims, existing/new account admission, first-password setup and its authorization boundaries, registration deadlines, blackout boundaries, full-block collision handling, shared windows, and distinct opponents for all supported group sizes. Other competitions and their scores are not changed by the operational Wintercup setup.

## Courses and simulator

Adamstal, Dachstein Tauern (Schladming), Gut Altentann, Fontana 2022 are played once in the preliminary rounds and again in that order from intermediate round through final. Yellow/red lengths and simulator previews come from the supplied screenshots. Course ratings are not inferred from them. Men use yellow, women red. Simulator handicap is `(real handicap + 4) * 0.75 - 4`, rounded to whole strokes with halves away from zero; master player handicaps remain unchanged.
