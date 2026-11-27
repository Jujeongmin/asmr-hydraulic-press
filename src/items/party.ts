// Zone 24: Party Time. party things: pop, rustle, squash.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const party: Record<string, Builder> = {
  balloons: todo, // Balloons
  partypopper: todo, // Party Popper
  giftbox: todo, // Gift Box
  pinata: todo, // Pinata
  partyhat: todo, // Party Hats
  confetti: todo, // Confetti Cannon
  glowsticks: todo, // Glow Sticks
  partyblower: todo, // Party Blower
  cakepops: todo, // Cake Pops
  giantgift: todo, // Giant Gift
};
