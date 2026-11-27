// Zone 23: Chocolate Factory. chocolate: snaps when hard, oozes when soft.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const choco: Record<string, Builder> = {
  truffles: todo, // Truffles
  brownie: todo, // Brownies
  chococoins: todo, // Chocolate Coins
  cocoamug: todo, // Cocoa Mug
  chocobunny: todo, // Chocolate Bunny
  fudge: todo, // Fudge Cubes
  pralines: todo, // Praline Box
  cocoapod: todo, // Cocoa Pod
  chocospread: todo, // Chocolate Spread
  chocofountain: todo, // Chocolate Fountain
};
