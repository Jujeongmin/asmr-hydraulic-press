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
import { breakfast } from "./breakfast";
import { fastfood } from "./fastfood";
import { street } from "./street";
import { choco } from "./choco";
import { party } from "./party";
import { beach } from "./beach";
import { blocks } from "./blocks";
import { music } from "./music";
import { plants } from "./plants";
import { spooky } from "./spooky";
import { winter } from "./winter";
import { lab } from "./lab";
import { art } from "./art";
import { fashion } from "./fashion";
import { camping } from "./camping";
import { pets } from "./pets";
import { dairy } from "./dairy";
import { space } from "./space";
import { garage } from "./garage";
import { dino } from "./dino";

export const BUILDERS: Record<string, Builder> = { ...squishy, ...snacks, ...glass, ...toys, ...treasure,
  ...fruit, ...bakery, ...candyshop, ...bath, ...asmr, ...desk, ...kitchen, ...drinks, ...frozen, ...gadgets, ...workshop, ...sports, ...veggies, ...prank, ...mystery,
  ...breakfast, ...fastfood, ...street, ...choco, ...party, ...beach, ...blocks, ...music, ...plants, ...spooky, ...winter, ...lab, ...art, ...fashion, ...camping, ...pets, ...dairy, ...space, ...garage, ...dino,
  ...daily,
};
