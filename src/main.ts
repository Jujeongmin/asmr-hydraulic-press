import "./style.css";
import { sound } from "./audio";
import { startGame } from "./game";

const stage = document.getElementById("stage")!;
// Any touch on the scene also unlocks audio (browsers block sound until the first gesture).
stage.addEventListener("pointerdown", () => sound.init());
startGame(stage);
document.getElementById("boot")?.remove();
