// Zone 16: Sports. balls squash or pop.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const sports: Record<string, Builder> = {
  tennisball: todo, // Tennis Ball
  golfball: todo, // Golf Ball
  baseball: todo, // Baseball
  basketball: todo, // Basketball
  soccerball: todo, // Soccer Ball
  bowlingpin: todo, // Bowling Pins
  shuttlecock: todo, // Shuttlecocks
  puck: todo, // Hockey Puck
  dumbbell: todo, // Dumbbell
  bowlingball: todo, // Bowling Ball
};
