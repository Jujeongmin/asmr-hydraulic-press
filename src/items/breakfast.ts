// Zone 20: Breakfast. morning food: toast crumbles, jars shatter, eggs run.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const breakfast: Record<string, Builder> = {
  toast: todo, // Toast
  friedegg: todo, // Fried Egg
  cereal: todo, // Cereal Bowl
  jamjar: todo, // Jam Jar
  yogurt: todo, // Yogurt Cup
  bagel: todo, // Bagel
  sausages: todo, // Sausages
  avocado: todo, // Avocado
  honeyjar: todo, // Honey Jar
  sandwich: todo, // Giant Sandwich
};
