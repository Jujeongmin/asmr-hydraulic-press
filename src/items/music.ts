// Zone 27: Music Room. small instruments: wood cracks, metal folds, plastic snaps.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const music: Record<string, Builder> = {
  maracas: todo, // Maracas
  tambourine: todo, // Tambourine
  harmonica: todo, // Harmonica
  recorder: todo, // Recorder
  toydrum: todo, // Toy Drum
  xylophone: todo, // Xylophone
  ukulele: todo, // Ukulele
  cassette: todo, // Cassette Tape
  vinyl: todo, // Vinyl Record
  boombox: todo, // Boombox
};
