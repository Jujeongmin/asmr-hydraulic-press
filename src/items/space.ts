// Zone 37: Space Station. space toys: plastic cracks, metal folds.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const space: Record<string, Builder> = {
  toyrocket: todo, // Toy Rocket
  spacehelmet: todo, // Space Helmet
  moonlamp: todo, // Moon Lamp
  planets: todo, // Planet Set
  toyufo: todo, // Toy UFO
  satellite: todo, // Satellite
  spacefood: todo, // Space Food
  telescope: todo, // Telescope
  alienplush: todo, // Alien Plush
  stationmodel: todo, // Station Model
};
