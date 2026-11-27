// Zone 10: Desk. stationery: paper stacks sink, plastic snaps.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const desk: Record<string, Builder> = {
  pencils: todo, // Pencils
  eraser: todo, // Eraser
  stickynotes: todo, // Sticky Notes
  tape: todo, // Tape Roll
  gluestick: todo, // Glue Stick
  carddeck: todo, // Card Deck
  book: todo, // Book
  calculator: todo, // Calculator
  stapler: todo, // Stapler
  schoolbag: todo, // School Bag
};
