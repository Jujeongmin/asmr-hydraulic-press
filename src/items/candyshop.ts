// Zone 7: Candy Shop. hard candy cracks, chewy candy stretches flat.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const candyshop: Record<string, Builder> = {
  gummyworms: todo, // Gummy Worms
  jawbreaker: todo, // Jawbreaker
  cottoncandy: todo, // Cotton Candy
  candycane: todo, // Candy Canes
  gumballs: todo, // Gumballs
  jellybeans: todo, // Jelly Bean Jar
  candyapple: todo, // Candy Apple
  rockcandy: todo, // Rock Candy
  caramel: todo, // Caramels
  gumballmachine: todo, // Gumball Machine
};
