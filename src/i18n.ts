// English is the default language; Korean is chosen from Settings.
// Keep every string short: players are as young as 10.
import { storage } from "./platform";

export type Lang = "en" | "ko";

type Strings = {
  coins: string; dex: string; go: string; leverAria: string;
  speed: string; income: string; next: string; max: string; isNew: string;
  settings: string; language: string; close: string; noGL: string; music: string; sounds: string; pinBack: string;
  tutLever: string; tutUpgrade: string; tutWipe: string;
  today: string; zoneOpen: string; cleared: string;
  ad: string; claim: string; goldenPress: string; free: string; adNone: string; adFull: string; bonus: string;
  splat: string; squish: string; crunch: string; crash: string; crack: string; clang: string; boom: string;
  zones: string[];
  sec: string; fever: string; feverTag: string; treasure: string; speedUp: string; goldUp: string; world: string; worldClear: string;
};

/** 1234 -> "1,234", 12345 -> "12.3K", ... after "Dc" the units go on as aa, ab, ac ... (never more than 6 characters) */
const UNITS = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
const unit = (i: number) => (i < UNITS.length ? UNITS[i] : String.fromCharCode(97 + Math.floor((i - UNITS.length) / 26), 97 + ((i - UNITS.length) % 26)));
export function short(n: number): string {
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString("en-US");
  let i = -1, v = n;
  while (v >= 999.95 && i < UNITS.length + 26 * 26 - 1) { v /= 1000; i++; } // 999.95 would round up to "1000"
  return (v >= 99.95 ? v.toFixed(0) : v.toFixed(1)) + unit(i);
}

export const STR: Record<Lang, Strings> = {
  en: {
    coins: "gold", dex: "Collection", go: "GO", leverAria: "Start the press",
    speed: "Speed", income: "Gold", next: "Next", max: "MAX", isNew: "NEW",
    settings: "Settings", language: "Language", close: "Close", music: "Music", sounds: "Sounds", pinBack: "Back to my zone",
    noGL: "This device cannot show 3D. Please open it in another browser.",
    tutLever: "Tap!", tutUpgrade: "Upgrade!", tutWipe: "Wipe!",
    today: "TODAY", zoneOpen: "open!", cleared: "clear!",
    ad: "AD", claim: "Claim", goldenPress: "Golden Press", free: "FREE", adNone: "No ad right now", adFull: "Watch to the end to get it", bonus: "Bonus",
    splat: "SPLAT!", squish: "SQUISH!", crunch: "CRUNCH!", crash: "CRASH!", crack: "CRACK!", clang: "CLANG!", boom: "BOOM!",
    zones: ["Squishy Shop", "Crunchy Snacks", "Glass Fruit", "Keycaps & Toys", "Treasure Vault",
      "Fruit Stand", "Bakery", "Candy Shop", "Bath Time", "ASMR Lab", "Desk", "Kitchen", "Drink Bar", "Freezer", "Gadgets", "Workshop", "Sports", "Veggie Garden", "Prank Shop", "Mystery Box",
      "Breakfast", "Burger Joint", "Street Food", "Chocolate Factory", "Party Time", "Beach", "Block Room", "Music Room", "Greenhouse", "Spooky Night", "Winter Holiday", "Science Lab", "Art Studio", "Dress Up", "Campsite", "Pet Shop", "Farm Shop", "Space Station", "Garage", "Dino Park"],
    sec: "s", fever: "FEVER!", feverTag: "FEVER", treasure: "TREASURE!", speedUp: "FASTER!", goldUp: "MORE GOLD!", world: "WORLD", worldClear: "WORLD CLEAR!",
  },
  ko: {
    coins: "골드", dex: "도감", go: "가동", leverAria: "프레스 가동 레버",
    speed: "속도", income: "골드", next: "다음", max: "최대", isNew: "새것",
    settings: "설정", language: "언어", close: "닫기", music: "배경음", sounds: "효과음", pinBack: "원래 구역으로",
    noGL: "이 기기에서는 3D 화면을 열 수 없습니다. 다른 브라우저로 열어 주세요.",
    tutLever: "눌러요!", tutUpgrade: "업그레이드!", tutWipe: "닦아요!",
    today: "오늘", zoneOpen: "열림!", cleared: "완료!",
    ad: "광고", claim: "받기", goldenPress: "황금 프레스", free: "무료", adNone: "지금은 광고가 없어요", adFull: "끝까지 봐야 받아요", bonus: "보너스",
    splat: "철퍽!", squish: "꾸욱!", crunch: "와작!", crash: "쨍그랑!", crack: "빠직!", clang: "콰직!", boom: "펑!",
    zones: ["말랑이 가게", "바삭 간식", "유리 과일", "키캡과 장난감", "보물 창고",
      "과일 가게", "빵집", "사탕 가게", "목욕 시간", "ASMR 실험실", "책상", "부엌", "음료 바", "냉동고", "전자제품", "공구 상자", "스포츠", "채소밭", "장난 가게", "신비한 상자",
      "아침 식사", "버거 가게", "길거리 음식", "초콜릿 공장", "파티", "해변", "블록 방", "음악실", "온실", "으스스한 밤", "겨울 축제", "과학실", "미술실", "옷장", "캠핑장", "애완용품점", "농장 가게", "우주 정거장", "차고", "공룡 공원"],
    sec: "초", fever: "피버!", feverTag: "피버", treasure: "보물!", speedUp: "빨라짐!", goldUp: "골드 UP!", world: "월드", worldClear: "월드 클리어!",
  },
};

const LANG_KEY = "hydraulic-press-lang";
// Default: the browser language (Korean if it asks for Korean, English otherwise). A choice made in Settings wins.
let lang: Lang = typeof navigator !== "undefined" && /^ko/i.test(navigator.language || "") ? "ko" : "en";
const saved = storage.get(LANG_KEY);
if (saved === "en" || saved === "ko") lang = saved;

export const getLang = (): Lang => lang;
export function setLang(l: Lang) {
  lang = l;
  storage.set(LANG_KEY, l);
}
type TextKey = { [K in keyof Strings]: Strings[K] extends string ? K : never }[keyof Strings];
export type { TextKey };
export const t = (k: TextKey): string => STR[lang][k] as string;
export const zoneName = (z: number) => STR[lang].zones[z];
/** Replay rounds keep the same items; only a star tier marks them: "", "★2", "★3", ... */
export const worldName = (cycle: number) => (cycle > 0 ? `★${cycle + 1}` : "");
/** A world of ten zones: "WORLD 2" / "월드 2" (w counts from 0). */
export const worldLabel = (w: number) => `${STR[lang].world} ${w + 1}`;
