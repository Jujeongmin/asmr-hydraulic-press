// Zone 22: Street Food. market snacks: soft, saucy, some crisp.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const street: Record<string, Builder> = {
  dumplings: todo, // Dumplings
  cupnoodles: todo, // Cup Noodles
  ricerolls: todo, // Rice Rolls
  riceball: todo, // Rice Ball
  takoyaki: todo, // Takoyaki
  springrolls: todo, // Spring Rolls
  tteokbokki: todo, // Tteokbokki
  hotteok: todo, // Sweet Pancake
  fishbread: todo, // Fish Bread
  bento: todo, // Lunch Box
};
