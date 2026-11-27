// Zone 31: Science Lab. glassware pops, metal folds.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const lab: Record<string, Builder> = {
  testtubes: todo, // Test Tubes
  beaker: todo, // Beaker
  magnet: todo, // Magnet
  batteries: todo, // Batteries
  petridish: todo, // Petri Dishes
  volcano: todo, // Volcano Model
  goggles: todo, // Safety Goggles
  magnifier: todo, // Magnifier
  goojar: todo, // Goo Jar
  microscope: todo, // Microscope
};
