// Zone 28: Greenhouse. pots crack, plants squash.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const plants: Record<string, Builder> = {
  flowerpot: todo, // Flower Pot
  cactus: todo, // Cactus
  wateringcan: todo, // Watering Can
  seedpackets: todo, // Seed Packets
  gnome: todo, // Garden Gnome
  sunflower: todo, // Sunflower
  succulent: todo, // Succulent
  birdhouse: todo, // Bird House
  terrarium: todo, // Terrarium
  bonsai: todo, // Bonsai
};
