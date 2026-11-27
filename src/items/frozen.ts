// Zone 13: Freezer. ice cracks, ice cream melts flat.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const frozen: Record<string, Builder> = {
  icecube: todo, // Ice Cubes
  popsicle: todo, // Popsicle
  icecream: todo, // Ice Cream Cone
  shavedice: todo, // Shaved Ice
  icecreamtub: todo, // Ice Cream Tub
  icesandwich: todo, // Ice Cream Sandwich
  iceblock: todo, // Ice Block
  icicles: todo, // Icicles
  frozenpeas: todo, // Frozen Peas
  iceswan: todo, // Ice Swan
};
