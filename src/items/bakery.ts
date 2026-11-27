// Zone 6: Bakery. bread and cakes: soft ones sink, crusty ones crumble.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const bakery: Record<string, Builder> = {
  donut: todo, // Donut
  croissant: todo, // Croissant
  cupcake: todo, // Cupcake
  creampuff: todo, // Cream Puff
  rollcake: todo, // Roll Cake
  pancakes: todo, // Pancakes
  waffle: todo, // Waffle
  baguette: todo, // Baguette
  pie: todo, // Cherry Pie
  weddingcake: todo, // Wedding Cake
};
