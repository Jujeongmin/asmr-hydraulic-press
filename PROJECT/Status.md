# Status — Hydraulic Press

See `CLAUDE.md` for the design rules, deploy steps and code structure.

## Implemented
- 50 items in 5 zones (Squishy Shop, Crunchy Snacks, Glass Fruit, Keycaps & Toys, Treasure Vault), finale per zone,
  plus 8 daily specials and the delivery box
- Realistic crush per material: soft things squash on contact, shells bulge and burst, hard things hold then
  shatter, metal buckles; fountain-style juice with lingering splats
- Recorded sound per item (no synthesized audio), motor loop, tension loops
- Gold opens the next zone; after the last zone the world repeats (★2, ★3, ...)
- Daily special, delivery boxes while away, collection book with silhouettes
- Lever control, first-run tutorial, English/Korean, portrait and landscape layouts

## Next
- Grow the catalogue to 200+ items (new zones of 10)
- Server save (Verse8 Global User State)
- YouTube Playables port
