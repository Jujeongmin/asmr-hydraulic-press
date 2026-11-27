// Zone 39: Dino Park. dinosaur toys and fossils.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const dino: Record<string, Builder> = {
  dinoegg: todo, // Dino Egg
  fossil: todo, // Fossil
  toytrex: todo, // Toy T-Rex
  toytricera: todo, // Toy Triceratops
  amber: todo, // Amber
  dinoskull: todo, // Dino Skull
  bigbone: todo, // Big Bone
  footprint: todo, // Footprint Cast
  dinogummies: todo, // Dino Gummies
  gianttooth: todo, // Giant Tooth
};
