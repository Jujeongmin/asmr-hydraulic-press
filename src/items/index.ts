// All item models by id. One file per zone keeps each list short as the catalogue grows.
import type { Builder } from "./kit";
import { daily } from "./daily";
import { glass } from "./glass";
import { snacks } from "./snacks";
import { squishy } from "./squishy";
import { toys } from "./toys";
import { treasure } from "./treasure";

export const BUILDERS: Record<string, Builder> = { ...squishy, ...snacks, ...glass, ...toys, ...treasure, ...daily };
