// Zone 34: Campsite. camp gear: tin folds, glass pops, soft things squash.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const camping: Record<string, Builder> = {
  flashlight: todo, // Flashlight
  camplantern: todo, // Camp Lantern
  thermos: todo, // Thermos
  compass: todo, // Compass
  smores: todo, // Smores
  tinmug: todo, // Tin Mug
  binoculars: todo, // Binoculars
  sleepingbag: todo, // Sleeping Bag
  firewood: todo, // Firewood
  campstove: todo, // Camp Stove
};
