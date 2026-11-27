// Zone 18: Prank Shop. joke-shop toys: cheeky, never gross.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const prank: Record<string, Builder> = {
  whoopee: todo, // Whoopee Cushion
  rubberchicken: todo, // Rubber Chicken
  noiseputty: todo, // Noise Putty
  chatterteeth: todo, // Chattering Teeth
  snakecan: todo, // Snake Can
  waterballoon: todo, // Water Balloons
  squirtflower: todo, // Squirt Flower
  rubberpoop: todo, // Rubber Poop
  stinkbomb: todo, // Stink Bomb
  giantwhoopee: todo, // Giant Whoopee Cushion
};
