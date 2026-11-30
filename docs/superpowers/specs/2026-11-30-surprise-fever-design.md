# Surprises inside items + fever (feature 1 of 3)

Approved by the owner 2026-11-30. Order agreed: 1 surprises/fever → 3 overnight grower → 2 press evolution + heads.

## Why
The owner: the game needs dopamine and must be intuitive. Today every crush of a known item pays the same, so only
new arrivals feel exciting. A reward you cannot predict, and a bar that is almost full, give a reason to press once more.

## Design
- **Surprise inside**: about 1 spawn in 8 carries a surprise (not crates, not the daily special). It is visible before
  the crush: light leaks out and sparkles rise from the item. On the break one of:
  - 70% coin fountain: coins burst out of the item, pays 3x that item's reward.
  - 25% Next jump: the Next bar jumps forward (like delivery boxes do), the next arrival comes sooner.
  - 5% treasure chest: a chest falls onto the plate as the next spawn; crushing it pays big.
- **Fever**: the lever is the gauge. Each crush fills it (about 15 crushes to fill). It drains slowly only after the
  player stops pressing for a while. Full: the lever burns rainbow and fever starts. Fever lasts 10 crushes (counted,
  not timed); every item in fever carries a surprise; coin rain and a glowing screen edge.
- Fever is not a gold multiplier (that is the golden press ad's job).

## Constraints
- The crush itself never changes (speed, feel). Nothing to lose.
- Pacing bot bounds in `economy.test.ts` still hold (world 1: 3.5 to 6 h); tune surprise pay, never slow the crush.
- Sounds are recorded clips from PixelLab: surprise reveal, coin fountain, fever start, fever end. Missing = silence.
- No text needed to understand it.

## Approaches considered
- Fever filled by fast consecutive taps (arcade): more thrill, but pushes players to rush past the ASMR. Rejected.
- Fever as a gold multiplier: overlaps the golden press ad. Rejected.

## Left to the builder
Exact glow look, gauge drain timing, chest model, numbers within the pacing bounds.
