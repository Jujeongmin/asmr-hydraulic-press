// Zone 19: Mystery Box. made-up things from nowhere.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const mystery: Record<string, Builder> = {
  moonrock: todo, // Moon Rock
  alienegg: todo, // Alien Egg
  starjelly: todo, // Star Jelly
  geode: todo, // Crystal Geode
  lavarock: todo, // Lava Rock
  magicpotion: todo, // Magic Potion
  crystalball: todo, // Crystal Ball
  rainbowcube: todo, // Rainbow Cube
  cloudpuff: todo, // Cloud Puff
  dragonegg: todo, // Dragon Egg
};
