// Zone 35: Pet Shop. pet toys and supplies (no animals).
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const pets: Record<string, Builder> = {
  squeakybone: todo, // Squeaky Bone
  dogbowl: todo, // Dog Bowl
  toymouse: todo, // Toy Mouse
  hamsterwheel: todo, // Hamster Wheel
  fishfood: todo, // Fish Food Tin
  seedbell: todo, // Seed Bell
  chewball: todo, // Chew Ball
  yarnball: todo, // Yarn Ball
  tankcastle: todo, // Tank Castle
  fishbowl: todo, // Fish Bowl
};
