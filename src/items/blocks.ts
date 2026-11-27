// Zone 26: Block Room. classic toys: plastic cracks, wood splits, glass marbles scatter.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const blocks: Record<string, Builder> = {
  bricktower: todo, // Brick Tower
  woodblocks: todo, // Wooden Blocks
  marbles: todo, // Marble Jar
  yoyo: todo, // Yo-Yo
  spintop: todo, // Spinning Top
  slinky: todo, // Spring Toy
  toytrain: todo, // Toy Train
  teddy: todo, // Teddy Bear
  bouncyballs: todo, // Bouncy Balls
  blockcastle: todo, // Block Castle
};
