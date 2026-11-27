// All item models by id. One file per zone keeps each list short as the catalogue grows.
import type { Builder } from "./kit";
import { daily } from "./daily";
import { glass } from "./glass";
import { snacks } from "./snacks";
import { squishy } from "./squishy";
import { toys } from "./toys";
import { treasure } from "./treasure";
import { fruit } from "./fruit";
import { bakery } from "./bakery";
import { candyshop } from "./candyshop";
import { bath } from "./bath";
import { asmr } from "./asmr";
import { desk } from "./desk";
import { kitchen } from "./kitchen";
import { drinks } from "./drinks";
import { frozen } from "./frozen";
import { gadgets } from "./gadgets";
import { workshop } from "./workshop";
import { sports } from "./sports";
import { veggies } from "./veggies";
import { prank } from "./prank";
import { mystery } from "./mystery";

export const BUILDERS: Record<string, Builder> = { ...squishy, ...snacks, ...glass, ...toys, ...treasure,
  ...fruit, ...bakery, ...candyshop, ...bath, ...asmr, ...desk, ...kitchen, ...drinks, ...frozen, ...gadgets, ...workshop, ...sports, ...veggies, ...prank, ...mystery,
  ...daily,
};
