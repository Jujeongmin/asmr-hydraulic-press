// Zone 36: Farm Shop. farm food: cheese sinks, jars shatter, sacks sag.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const dairy: Record<string, Builder> = {
  cheesewheel: todo, // Cheese Wheel
  milkbottle: todo, // Milk Bottle
  honeycomb: todo, // Honeycomb
  breadloaf: todo, // Bread Loaf
  haybale: todo, // Hay Bale
  eggbasket: todo, // Egg Basket
  applecrate: todo, // Apple Crate
  picklejar: todo, // Pickle Jar
  grainsack: todo, // Grain Sack
  giantcheese: todo, // Giant Cheese
};
