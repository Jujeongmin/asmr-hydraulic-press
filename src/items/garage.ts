// Zone 38: Garage. toy vehicles and road things.
// PLACEHOLDER: every model below is still a grey box.
import { RB, mat, type Builder } from "./kit";

const todo: Builder = (g) => { RB(g, 0.6, 0.6, 0.6, 0.08, mat("todoGrey", 0xb8bcc4, 0.6), 0, 0.3, 0); };

export const garage: Record<string, Builder> = {
  toybus: todo, // Toy Bus
  toytruck: todo, // Toy Truck
  toyplane: todo, // Toy Plane
  toyboat: todo, // Toy Boat
  skateboard: todo, // Skateboard
  bikehelmet: todo, // Bike Helmet
  trafficcone: todo, // Traffic Cone
  tire: todo, // Tire
  rollerskate: todo, // Roller Skate
  firetruck: todo, // Toy Fire Truck
};
