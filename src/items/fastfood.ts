// Zone 21: Burger Joint. fast food: buns squash, fried things crumble, sauce squirts.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const fastfood: Record<string, Builder> = {
  burger: todo, // Burger
  fries: todo, // French Fries
  hotdog: todo, // Hot Dog
  pizza: todo, // Pizza Slice
  nuggets: todo, // Nuggets
  taco: todo, // Taco
  onionrings: todo, // Onion Rings
  ketchup: todo, // Ketchup Bottle
  sodacup: todo, // Soda Cup
  megaburger: todo, // Mega Burger
};
