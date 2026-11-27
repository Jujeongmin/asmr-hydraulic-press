// Zone 15: Workshop. steel folds slowly, bulbs pop.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const workshop: Record<string, Builder> = {
  bolts: todo, // Nuts & Bolts
  woodblock: todo, // Wood Block
  brick: todo, // Brick
  pipe: todo, // Steel Pipe
  paintcan: todo, // Paint Can
  lightbulb: todo, // Light Bulb
  padlock: todo, // Padlock
  hardhat: todo, // Hard Hat
  toolbox: todo, // Toolbox
  anvil: todo, // Anvil
};
