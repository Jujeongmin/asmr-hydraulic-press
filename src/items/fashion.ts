// Zone 33: Dress Up. accessories crack, shoes and bags squash.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const fashion: Record<string, Builder> = {
  sunglasses: todo, // Sunglasses
  wristwatch: todo, // Wristwatch
  perfume: todo, // Perfume
  lipstick: todo, // Lipstick
  sneakers: todo, // Sneakers
  handbag: todo, // Handbag
  ballcap: todo, // Cap
  pearls: todo, // Pearl Necklace
  hairdryer: todo, // Hair Dryer
  jewelrybox: todo, // Jewelry Box
};
