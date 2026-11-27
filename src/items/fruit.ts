// Zone 5: Fruit Stand. real fruit: juicy ones bulge, then burst into a fountain.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const fruit: Record<string, Builder> = {
  tomato: todo, // Tomato
  lemon: todo, // Lemon
  tangerine: todo, // Tangerine
  kiwi: todo, // Kiwi
  peach: todo, // Peach
  grapes: todo, // Grapes
  strawberries: todo, // Strawberries
  banana: todo, // Bananas
  coconut: todo, // Coconut
  pineapple: todo, // Pineapple
};
