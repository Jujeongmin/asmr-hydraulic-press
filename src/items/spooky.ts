// Zone 29: Spooky Night. friendly spooky things, never gory.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const spooky: Record<string, Builder> = {
  pumpkinlantern: todo, // Pumpkin Lantern
  candycorn: todo, // Candy Corn
  toyskull: todo, // Toy Skull
  witchhat: todo, // Witch Hat
  cauldron: todo, // Cauldron
  eyegummies: todo, // Eyeball Gummies
  spidertoy: todo, // Rubber Spider
  ghostplush: todo, // Ghost Plush
  potionset: todo, // Potion Bottles
  hauntedcake: todo, // Haunted Cake
};
