// Zone 9: ASMR Lab. the classics of crushing videos: sand, foam, clay, beads.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const asmr: Record<string, Builder> = {
  kineticsand: todo, // Sand Castle
  floralfoam: todo, // Floral Foam
  claystack: todo, // Rainbow Clay
  waterbeads: todo, // Water Beads
  chalk: todo, // Chalk
  playdough: todo, // Play Dough
  glitterslime: todo, // Glitter Slime
  bubblewrap: todo, // Bubble Wrap
  foambricks: todo, // Foam Bricks
  foamtower: todo, // Foam Tower
};
