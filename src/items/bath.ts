// Zone 8: Bath Time. soap, foam and bottles.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const bath: Record<string, Builder> = {
  soap: todo, // Soap Bar
  soapcubes: todo, // Soap Cubes
  bathbomb: todo, // Bath Bomb
  sponge: todo, // Sponge
  toothpaste: todo, // Toothpaste
  shampoo: todo, // Shampoo
  candle: todo, // Candle
  bathsalt: todo, // Bath Salts
  loofah: todo, // Shower Puff
  giantsoap: todo, // Giant Soap
};
