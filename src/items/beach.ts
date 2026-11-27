// Zone 25: Beach. beach gear: plastic pops and cracks, shells crunch.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const beach: Record<string, Builder> = {
  sandbucket: todo, // Sand Bucket
  beachball: todo, // Beach Ball
  flipflops: todo, // Flip Flops
  seashells: todo, // Seashells
  starfish: todo, // Rubber Starfish
  sunscreen: todo, // Sunscreen
  swimring: todo, // Swim Ring
  snorkel: todo, // Snorkel Mask
  tropicaldrink: todo, // Tropical Drink
  coolerbox: todo, // Cooler Box
};
