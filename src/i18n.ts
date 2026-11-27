// English is the default language; Korean is chosen from Settings.
// Keep every string short: players are as young as 10.
import { storage } from "./platform";

export type Lang = "en" | "ko";

type Strings = {
  coins: string; dex: string; go: string; leverAria: string;
  power: string; speed: string; income: string; max: string; isNew: string;
  settings: string; language: string; close: string; noGL: string;
  tutLever: string; tutUpgrade: string;
  today: string; crate: string; cratesArrived: string; jackpot: string; zoneOpen: string; boss: string;
  zones: [string, string, string, string, string];
  variants: string[]; // index = world cycle (0 = normal)
  unit: (kg: number) => string;
};

/** 1234 -> "1,234", 12345 -> "12.3K", ... */
export function short(n: number): string {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString("en-US");
  const units = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  let i = -1;
  let v = n;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + units[i];
}

export const STR: Record<Lang, Strings> = {
  en: {
    coins: "gold", dex: "Collection", go: "GO", leverAria: "Start the press",
    power: "Power", speed: "Speed", income: "Gold", max: "MAX", isNew: "NEW",
    settings: "Settings", language: "Language", close: "Close",
    noGL: "This device cannot show 3D. Please open it in another browser.",
    tutLever: "Pull!", tutUpgrade: "Upgrade!",
    today: "TODAY", crate: "Delivery Box", cratesArrived: "boxes arrived!", jackpot: "JACKPOT!", zoneOpen: "Open!", boss: "BOSS",
    zones: ["Squishy Shop", "Crunchy Snacks", "Glass Fruit", "Keycaps & Toys", "Treasure Vault"],
    variants: ["", "Golden", "Icy", "Lava", "Neon", "Chrome", "Candy", "Shadow"],
    unit: (kg) => (kg < 1000 ? `${short(kg)} kg` : `${short(kg / 1000)} t`),
  },
  ko: {
    coins: "골드", dex: "도감", go: "가동", leverAria: "프레스 가동 레버",
    power: "힘", speed: "속도", income: "골드", max: "최대", isNew: "새것",
    settings: "설정", language: "언어", close: "닫기",
    noGL: "이 기기에서는 3D 화면을 열 수 없습니다. 다른 브라우저로 열어 주세요.",
    tutLever: "당겨요!", tutUpgrade: "업그레이드!",
    today: "오늘", crate: "택배 상자", cratesArrived: "택배 도착!", jackpot: "대박!", zoneOpen: "열림!", boss: "보스",
    zones: ["말랑이 가게", "바삭 간식", "유리 과일", "키캡과 장난감", "보물 창고"],
    variants: ["", "황금", "얼음", "용암", "네온", "크롬", "사탕", "그림자"],
    unit: (kg) => (kg < 1000 ? `${short(kg)}kg` : `${short(kg / 1000)}톤`),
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
type TextKey = { [K in keyof Strings]: Strings[K] extends string ? K : never }[keyof Strings];
export function t(k: TextKey): string {
  return STR[lang][k] as string;
}
export const unitLabel = (kg: number) => STR[lang].unit(kg);
export const zoneName = (z: number) => STR[lang].zones[z];
export function variantName(cycle: number): string {
  if (cycle <= 0) return "";
  const v = STR[lang].variants;
  const base = v[1 + ((cycle - 1) % (v.length - 1))];
  const lap = Math.floor((cycle - 1) / (v.length - 1));
  return lap > 0 ? `${base} ${lap + 1}` : base;
}
