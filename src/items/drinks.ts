// Zone 12: Drink Bar. cartons and cups that squirt.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const drinks: Record<string, Builder> = {
  juicebox: todo, // Juice Box
  milkcarton: todo, // Milk Carton
  waterbottle: todo, // Water Bottle
  bubbletea: todo, // Bubble Tea
  coffeecup: todo, // Coffee Cup
  sodabottle: todo, // Soda Bottle
  juiceglass: todo, // Juice Glass
  fizzycan: todo, // Fizzy Can
  milkshake: todo, // Milkshake
  waterjug: todo, // Water Jug
};
