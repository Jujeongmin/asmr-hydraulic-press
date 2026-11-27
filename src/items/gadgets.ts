// Zone 14: Gadgets. screens crack, cases snap.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const gadgets: Record<string, Builder> = {
  phone: todo, // Phone
  earbuds: todo, // Earbuds
  mouse: todo, // Mouse
  remote: todo, // Remote
  cameralens: todo, // Camera Lens
  smartwatch: todo, // Smart Watch
  speaker: todo, // Speaker
  headphones: todo, // Headphones
  laptop: todo, // Laptop
  robot: todo, // Toy Robot
};
