// Zone 11: Kitchen. cans fold, crockery shatters.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const kitchen: Record<string, Builder> = {
  sodacan: todo, // Soda Can
  tincan: todo, // Tin Can
  eggcarton: todo, // Egg Carton
  teacup: todo, // Tea Cup
  platestack: todo, // Plates
  bottle: todo, // Glass Bottle
  pot: todo, // Cooking Pot
  toaster: todo, // Toaster
  kettle: todo, // Kettle
  microwave: todo, // Microwave
};
