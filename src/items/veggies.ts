// Zone 17: Veggie Garden. crisp vegetables snap, soft ones squash.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const veggies: Record<string, Builder> = {
  carrot: todo, // Carrots
  corn: todo, // Corn
  broccoli: todo, // Broccoli
  onion: todo, // Onion
  potato: todo, // Potato
  pepper: todo, // Bell Pepper
  cucumber: todo, // Cucumber
  eggplant: todo, // Eggplant
  mushroom: todo, // Mushrooms
  cabbage: todo, // Giant Cabbage
};
