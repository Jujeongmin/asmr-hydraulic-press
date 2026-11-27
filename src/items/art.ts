// Zone 32: Art Studio. paint squirts, jars shatter.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const art: Record<string, Builder> = {
  painttubes: todo, // Paint Tubes
  palette: todo, // Palette
  brushjar: todo, // Brush Jar
  claypot: todo, // Clay Pot
  sketchbook: todo, // Sketchbook
  spraycan: todo, // Spray Paint
  glitterjar: todo, // Glitter Jar
  markers: todo, // Markers
  inkbottle: todo, // Ink Bottle
  paintbuckets: todo, // Paint Buckets
};
