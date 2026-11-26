// English is the default language; Korean is chosen from Settings.
import { storage } from "./platform";

export type Lang = "en" | "ko";

type Strings = {
  coins: string; dex: string; go: string; leverAria: string;
  power: string; speed: string; income: string; max: string; holds: string; firstSeen: string;
  found: string; settings: string; language: string; close: string; noGL: string;
  tutLever: string; tutUpgrade: string;
  force: (kg: number) => string;
};

export const STR: Record<Lang, Strings> = {
  en: {
    coins: "coins", dex: "Collection", go: "GO", leverAria: "Start the press",
    power: "Power", speed: "Speed", income: "Income", max: "MAX", holds: "Withstands", firstSeen: "New",
    found: "New item found! ", settings: "Settings", language: "Language", close: "Close",
    noGL: "This device cannot show 3D. Please open it in another browser.",
    tutLever: "Tap or pull the lever!", tutUpgrade: "Upgrade Power to crush tougher stuff!",
    force: (kg) => (kg < 1000 ? `~${kg} kg` : `~${kg / 1000} t`),
  },
  ko: {
    coins: "코인", dex: "도감", go: "가동", leverAria: "프레스 가동 레버",
    power: "힘", speed: "속도", income: "수익", max: "최대", holds: "버티는 힘", firstSeen: "처음 보는 물건",
    found: "새 물건 발견! ", settings: "설정", language: "언어", close: "닫기",
    noGL: "이 기기에서는 3D 화면을 열 수 없습니다. 다른 브라우저로 열어 주세요.",
    tutLever: "레버를 누르거나 당기세요!", tutUpgrade: "힘을 올려서 더 단단한 걸 부숴 보세요!",
    force: (kg) => (kg < 1000 ? `약 ${kg}kg` : `약 ${kg / 1000}톤`),
  },
};

const LANG_KEY = "hydraulic-press-lang";
let lang: Lang = "en";
const saved = storage.get(LANG_KEY);
if (saved === "en" || saved === "ko") lang = saved;

export const getLang = (): Lang => lang;
export function setLang(l: Lang) {
  lang = l;
  storage.set(LANG_KEY, l);
}
export function t<K extends Exclude<keyof Strings, "force">>(k: K): string {
  return STR[lang][k];
}
export const forceLabel = (kg: number) => STR[lang].force(kg);
