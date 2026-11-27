// Zone 30: Winter Holiday. ornaments shatter, cookies crumble, wool squashes.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const winter: Record<string, Builder> = {
  baubles: todo, // Ornaments
  gingerbread: todo, // Gingerbread Man
  stocking: todo, // Stocking
  minitree: todo, // Mini Tree
  nutcracker: todo, // Nutcracker
  mittens: todo, // Mittens
  wreath: todo, // Wreath
  candlelantern: todo, // Lantern
  snowballs: todo, // Snowballs
  gingerhouse: todo, // Gingerbread House
};
