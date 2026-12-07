// Pure game rules (no three.js, no DOM) so they can be unit-tested.
//
// This is an ASMR toy first. Every item crushes the way the real thing would, in its own natural time:
// pudding and marshmallow give way the moment the press touches them; glass holds, then bursts.
// Nothing gets "harder" because of numbers, and there is no power stat to grind.
// Progress is only about seeing new things:
// - zones of 10 items (the 10th is the zone's finale), opened with gold
// - after the last zone the world repeats (★2, ★3, ...) with bigger gold numbers, so it never ends
// - reasons to come back (no attendance rewards, and nothing is paid for being away): collection silhouettes,
//   a daily special, surprises and fever in play

/** How it breaks: soft squashes flat, liquid splats, hard holds then shatters, metal folds. */
export type Material = "soft" | "liquid" | "hard" | "metal";
/** Recorded tension loop played while something resists the press. */
export type Strain = "wet" | "crunch" | "glass" | "plastic";

export type ItemDef = {
  id: string;
  zone: number;        // 0.. for world items, -1 for daily specials and the treasure chest
  mat: Material;
  time: number;        // seconds. soft/liquid/metal: how long the squash takes. hard (and burst): how long it holds before breaking
  names: { en: string; ko: string };
  sfx: string;         // recorded clip in public/sfx (never synthesized)
  juice?: number;      // colour of what sprays out
  boss?: boolean;      // zone finale: bigger payout, slow motion
  burst?: boolean;     // liquid with a shell (egg, melon): bulges for `time`, then bursts
  strain?: Strain;
  powder?: boolean;    // explodes into fine dust (Prince Rupert's drop)
  hits?: number;       // full presses it survives before breaking (default 1); `time` is per press
  crumble?: boolean;   // brittle pile (chips, cookies): crunches down steadily into crumbs instead of holding
  dust?: boolean;      // pressed powder (a bath bomb, a sand castle): with crumble, it slumps into a soft heap and a puff
                       // of powder; nothing hard flies at the screen
  air?: boolean;       // full of air (balls, balloons, a swim ring): bulges flat under the press, then pops; nothing sprays
  confetti?: boolean;  // a party popper or confetti cannon: confetti flies when it breaks
};
type Opt = Partial<Pick<ItemDef, "juice" | "boss" | "burst" | "strain" | "powder" | "hits" | "crumble" | "dust" | "air" | "confetti">>;
const I = (id: string, zone: number, mat: Material, time: number, en: string, ko: string, sfx: string, o: Opt = {}): ItemDef =>
  ({ id, zone, mat, time, names: { en, ko }, sfx, ...o });

/** The recorded clip a finger poke makes on the waiting item (public/sfx/poke-*.mp3), by what it is made of. */
export const pokeClip = (d: ItemDef): string =>
  "poke-" + (d.air ? "rubber" : d.dust ? "powder" : d.crumble ? "crisp" : d.burst ? "taut" : d.mat === "liquid" ? "jelly"
    : d.mat === "soft" ? "squish" : d.mat === "metal" ? "metal" : d.strain === "glass" ? "glass" : d.strain === "plastic" ? "plastic" : "hard");

/** True when the item holds against the press for `time`, then breaks all at once. */
export const resists = (d: ItemDef) => (d.mat === "hard" && !d.crumble) || !!d.burst || !!d.air;

const G = { strain: "glass" as Strain }, P = { strain: "plastic" as Strain }, K = { strain: "crunch" as Strain };

export const ITEMS: ItemDef[] = [
  // 0 Squishy Shop: flattens the moment it is touched
  I("pudding", 0, "liquid", 1.0, "Pudding", "푸딩", "crush-pudding", { juice: 0xf5c542 }),
  I("marshmallow", 0, "soft", 1.3, "Marshmallows", "마시멜로", "crush-marshmallow"),
  I("mochi", 0, "soft", 1.4, "Mochi", "찹쌀떡", "crush-mochi", { juice: 0xff7aa2 }),
  I("jelly", 0, "liquid", 1.1, "Jelly Cubes", "젤리", "crush-jelly", { juice: 0x45c8ff }),
  I("butter", 0, "soft", 1.3, "Butter", "버터", "crush-butter", { juice: 0xffe07a }),
  I("squishybun", 0, "soft", 1.2, "Bear Bun", "곰돌이 빵", "crush-bread-bun-v2"),
  I("stressball", 0, "soft", 1.2, "Cat Squishy", "고양이 말랑이", "crush-stress-ball-v2"),
  I("slime", 0, "liquid", 1.3, "Slime", "슬라임", "crush-slime", { juice: 0x58e04a }),
  I("duck", 0, "soft", 1.2, "Rubber Duck", "고무 오리", "crush-rubber-duck"),
  I("gsquishy", 0, "soft", 1.9, "Giant Peach Squishy", "거대 복숭아 말랑이", "crush-giant-squishy", { boss: true }),
  // 1 Crunchy Snacks: cracks and crumbles almost at once
  I("egg", 1, "liquid", 0.2, "Egg", "계란", "crush-egg", { juice: 0xffc21a, burst: true, ...K }),
  I("chips", 1, "hard", 0.9, "Potato Chips", "감자칩", "crush-chips-v3", { crumble: true }),
  I("cookie", 1, "hard", 0.8, "Cookies", "쿠키", "crush-cookie", { crumble: true }),
  I("macaron", 1, "hard", 0.7, "Macarons", "마카롱", "crush-macaron", { crumble: true }),
  I("dalgona", 1, "hard", 0.25, "Dalgona", "달고나", "crush-toffee-v3", K),
  I("chocolate", 1, "hard", 0.35, "Chocolate", "초콜릿", "crush-chocolate-v4", K),
  I("candy", 1, "hard", 0.5, "Peppermints", "박하사탕", "crush-hard-candy", G),
  I("lollipop", 1, "hard", 0.6, "Lollipop", "막대사탕", "crush-lollipop", G),
  I("brulee", 1, "hard", 0.15, "Creme Brulee", "크렘 브륄레", "crush-creme-brulee-v3", { juice: 0xf6d98a, ...K }),
  I("chocegg", 1, "hard", 0.7, "Giant Choco Egg", "거대 초콜릿 알", "crush-chocolate-egg", { boss: true, ...K }),
  // 2 Glass Fruit: holds, creaks, then bursts into shards and juice
  I("gstrawberry", 2, "hard", 0.5, "Glass Strawberry", "유리 딸기", "crush-glass-fruit-v3", { juice: 0xff2d55, ...G }),
  I("ggrape", 2, "hard", 0.5, "Glass Grapes", "유리 포도", "crush-glass-grapes-v3", { juice: 0x8e44ff, ...G }),
  I("gcherry", 2, "hard", 0.55, "Glass Cherries", "유리 체리", "crush-gcherry", { juice: 0xff3d7f, ...G }),
  I("gorange", 2, "hard", 0.6, "Glass Orange", "유리 오렌지", "crush-glass-juicy-v3", { juice: 0xff9a1f, ...G }),
  I("gbanana", 2, "hard", 0.6, "Glass Banana", "유리 바나나", "crush-glass-long", { juice: 0xffe14d, ...G }),
  I("gapple", 2, "hard", 0.7, "Glass Apple", "유리 사과", "crush-gapple", { juice: 0xff3b3b, ...G }),
  I("gmango", 2, "hard", 0.7, "Glass Mango", "유리 망고", "crush-gmango", { juice: 0xffb02e, ...G }),
  I("gpineapple", 2, "hard", 0.8, "Glass Pineapple", "유리 파인애플", "crush-gpineapple", { juice: 0xffd23f, ...G }),
  I("gmelon", 2, "hard", 1.0, "Glass Watermelon", "유리 수박", "crush-glass-watermelon", { juice: 0xff3b5c, ...G }),
  // the toughest thing in the game: it shrugs off two full presses and only gives up on the third
  I("rupert", 2, "hard", 2.2, "Prince Rupert's Drop", "루퍼트 왕자의 눈물", "crush-rupert-drop", { boss: true, powder: true, hits: 2, ...G }),
  // 3 Keycaps & Toys: plastic creaks, then snaps
  I("keycap", 3, "hard", 0.5, "Keycap", "키캡", "crush-keycap-v2", P),
  I("crayons", 3, "hard", 0.3, "Crayons", "크레파스", "crush-crayons-v2", P),
  I("popper", 3, "soft", 1.2, "Bubble Popper", "뽁뽁이 장난감", "crush-pop-it-v2"),
  I("cube", 3, "hard", 0.7, "Puzzle Cube", "퍼즐 큐브", "crush-plastic", P),
  I("toycar", 3, "metal", 1.4, "Toy Car", "장난감 자동차", "crush-toy-car"),
  I("gamepad", 3, "hard", 0.8, "Game Pad", "게임패드", "crush-gamepad", P),
  I("keytower", 3, "hard", 0.5, "Keycap Tower", "키캡 탑", "crush-keycap-stack", P),
  I("clock", 3, "metal", 1.5, "Alarm Clock", "자명종", "crush-alarm-clock"),
  I("globe", 3, "hard", 0.6, "Snow Globe", "스노우볼", "crush-snow-globe", { juice: 0xdff4ff, ...G }),
  I("keyboard", 3, "hard", 1.0, "Keyboard", "기계식 키보드", "crush-keyboard", { boss: true, ...P }),
  // 4 Treasure Vault: metal groans and folds, gems hold out
  I("coins", 4, "metal", 1.3, "Gold Coins", "금화 더미", "crush-coin-pile"),
  I("cup", 4, "metal", 1.4, "Silver Cup", "은 컵", "crush-silver-cup"),
  I("goldbar", 4, "metal", 1.8, "Gold Bars", "금괴", "crush-gold"),
  I("crown", 4, "metal", 1.5, "Crown", "왕관", "crush-crown"),
  I("ruby", 4, "hard", 1.2, "Ruby", "루비", "crush-ruby", G),
  I("emerald", 4, "hard", 1.3, "Emerald", "에메랄드", "crush-emerald", G),
  I("sapphire", 4, "hard", 1.4, "Sapphire", "사파이어", "crush-sapphire", G),
  I("trophy", 4, "metal", 1.6, "Gold Trophy", "황금 트로피", "crush-trophy"),
  I("safe", 4, "metal", 2.4, "Safe", "금고", "crush-safe"),
  I("diamond", 4, "hard", 2.6, "Diamond", "다이아몬드", "crush-diamond", { boss: true, ...G }),
  // 5 Fruit Stand: real fruit: juicy ones bulge, then burst into a fountain
  I("tomato", 5, "liquid", 0.35, "Tomato", "토마토", "crush-tomato", { juice: 0xe8281e, burst: true, strain: "wet" }),
  I("lemon", 5, "liquid", 0.45, "Lemon", "레몬", "crush-lemon-v3", { juice: 0xffe14d, burst: true, strain: "wet" }),
  I("tangerine", 5, "liquid", 0.4, "Tangerine", "귤", "crush-tangerine", { juice: 0xff9a1f, burst: true, strain: "wet" }),
  I("kiwi", 5, "soft", 1.0, "Kiwi", "키위", "crush-kiwi", { juice: 0x8fd43a }),
  I("peach", 5, "liquid", 0.45, "Peach", "복숭아", "crush-peach", { juice: 0xffb38a, burst: true, strain: "wet" }),
  I("grapes", 5, "liquid", 1.1, "Grapes", "포도", "crush-grapes-v2", { juice: 0x7a3fd1 }),
  I("strawberries", 5, "soft", 0.9, "Strawberries", "딸기", "crush-strawberries", { juice: 0xff2d55 }),
  I("banana", 5, "soft", 1.0, "Bananas", "바나나", "crush-banana", { juice: 0xfff0a8 }),
  I("coconut", 5, "hard", 1.4, "Coconut", "코코넛", "crush-coconut-v3", { juice: 0xffffff, ...K }),
  I("pineapple", 5, "liquid", 0.9, "Pineapple", "파인애플", "crush-pineapple", { juice: 0xffd23f, burst: true, strain: "wet", boss: true }),
  // 6 Bakery: bread and cakes: soft ones sink, crusty ones crumble
  I("donut", 6, "soft", 1.1, "Donut", "도넛", "crush-donut-v2"),
  I("croissant", 6, "hard", 0.8, "Croissant", "크루아상", "crush-croissant", { crumble: true }),
  I("cupcake", 6, "soft", 1.2, "Cupcake", "컵케이크", "crush-cupcake-v2", { juice: 0xff9ac8 }),
  I("creampuff", 6, "liquid", 1.0, "Cream Puff", "슈크림", "crush-creampuff-v2", { juice: 0xfff3d6 }),
  I("rollcake", 6, "soft", 1.2, "Roll Cake", "롤케이크", "crush-rollcake-v2", { juice: 0xfff3d6 }),
  I("pancakes", 6, "soft", 1.3, "Pancakes", "팬케이크", "crush-pancakes", { juice: 0xc8791a }),
  I("waffle", 6, "hard", 0.8, "Waffle", "와플", "crush-waffle", { crumble: true }),
  I("baguette", 6, "hard", 0.9, "Baguette", "바게트", "crush-baguette", { crumble: true }),
  I("pie", 6, "liquid", 1.1, "Cherry Pie", "체리 파이", "crush-pie", { juice: 0xc81e3a }),
  I("weddingcake", 6, "liquid", 1.8, "Wedding Cake", "웨딩 케이크", "crush-weddingcake", { juice: 0xfff6ec, boss: true }),
  // 7 Candy Shop: hard candy cracks, chewy candy stretches flat
  I("gummyworms", 7, "soft", 1.2, "Gummy Worms", "지렁이 젤리", "crush-gummyworms", { juice: 0xff5fa2 }),
  I("jawbreaker", 7, "hard", 1.2, "Jawbreaker", "왕사탕", "crush-jawbreaker", G),
  I("cottoncandy", 7, "soft", 0.9, "Cotton Candy", "솜사탕", "crush-cottoncandy"),
  I("candycane", 7, "hard", 0.4, "Candy Canes", "지팡이 사탕", "crush-candycane", G),
  I("gumballs", 7, "hard", 0.5, "Gumballs", "껌볼", "crush-gumballs", K),
  I("jellybeans", 7, "hard", 0.6, "Jelly Bean Jar", "젤리빈 병", "crush-jellybeans", G),
  I("candyapple", 7, "hard", 0.6, "Candy Apple", "사과 사탕", "crush-candyapple", { juice: 0xff3b3b, ...G }),
  I("tanghulu", 7, "hard", 0.45, "Tanghulu", "탕후루", "crush-tanghulu", { juice: 0xff2d55, ...G }),
  I("caramel", 7, "soft", 1.5, "Caramels", "캐러멜", "crush-caramel", { juice: 0xc8791a }),
  I("gumballmachine", 7, "hard", 1.0, "Gumball Machine", "껌볼 기계", "crush-gumballmachine-v2", { boss: true, ...G }),
  // 8 Bath Time: soap, foam and bottles
  I("soap", 8, "soft", 1.3, "Soap Bar", "비누", "crush-soap"),
  I("soapcubes", 8, "hard", 0.7, "Soap Cubes", "비누 큐브", "crush-soapcubes", { crumble: true }),
  I("bathbomb", 8, "hard", 0.7, "Bath Bomb", "입욕제", "crush-bathbomb-v2", { crumble: true, dust: true }),
  I("sponge", 8, "soft", 1.0, "Sponge", "스펀지", "crush-sponge", { juice: 0xbfe8ff }),
  I("toothpaste", 8, "liquid", 1.2, "Toothpaste", "치약", "crush-toothpaste", { juice: 0x7fe0d8 }),
  I("shampoo", 8, "liquid", 1.3, "Shampoo", "샴푸", "crush-shampoo", { juice: 0xff8fc8 }),
  I("candle", 8, "soft", 1.4, "Candle", "양초", "crush-candle"),
  I("bathsalt", 8, "hard", 0.6, "Bath Salts", "목욕 소금", "crush-bathsalt", G),
  I("loofah", 8, "soft", 1.1, "Shower Puff", "샤워볼", "crush-loofah"),
  I("giantsoap", 8, "soft", 1.9, "Giant Soap", "거대 비누", "crush-giantsoap", { boss: true }),
  // 9 ASMR Lab: the classics of crushing videos: sand, foam, clay, beads
  I("kineticsand", 9, "hard", 1.0, "Sand Castle", "모래성", "crush-kineticsand-v3", { crumble: true, dust: true }),
  I("floralfoam", 9, "hard", 1.0, "Floral Foam", "플로랄 폼", "crush-floralfoam", { crumble: true }),
  I("claystack", 9, "soft", 1.4, "Rainbow Clay", "무지개 점토", "crush-claystack"),
  I("waterbeads", 9, "liquid", 1.0, "Water Beads", "개구리알", "crush-waterbeads", { juice: 0x45c8ff }),
  I("chalk", 9, "hard", 0.7, "Chalk", "분필", "crush-chalk-v2", { crumble: true }),
  I("playdough", 9, "soft", 1.3, "Modeling Dough", "말랑 점토", "crush-playdough"),
  I("glitterslime", 9, "liquid", 1.3, "Glitter Slime", "반짝이 슬라임", "crush-glitterslime", { juice: 0xc86bff }),
  I("bubblewrap", 9, "soft", 1.5, "Bubble Sheet", "뽁뽁이", "crush-bubblewrap"),
  I("foambricks", 9, "soft", 1.2, "Foam Bricks", "스펀지 블록", "crush-foambricks"),
  I("foamtower", 9, "hard", 1.6, "Foam Tower", "플로랄 폼 탑", "crush-foamtower", { crumble: true, boss: true }),
  // 10 Desk: stationery: paper stacks sink, plastic snaps
  I("pencils", 10, "hard", 0.4, "Pencils", "연필", "crush-pencils", K),
  I("eraser", 10, "soft", 1.2, "Eraser", "지우개", "crush-eraser"),
  I("stickynotes", 10, "soft", 1.3, "Sticky Notes", "붙임쪽지", "crush-stickynotes"),
  I("tape", 10, "hard", 0.7, "Tape Roll", "테이프", "crush-tape", P),
  I("gluestick", 10, "liquid", 1.1, "Glue Stick", "고체 풀", "crush-gluestick-v2", { juice: 0xf4f0e6 }),
  I("carddeck", 10, "soft", 1.4, "Card Deck", "카드 한 벌", "crush-carddeck-v2"),
  I("book", 10, "soft", 1.6, "Book", "책", "crush-book-v2"),
  I("calculator", 10, "hard", 0.8, "Calculator", "계산기", "crush-calculator", P),
  I("stapler", 10, "metal", 1.5, "Stapler", "스테이플러", "crush-stapler"),
  I("schoolbag", 10, "soft", 1.9, "School Bag", "책가방", "crush-schoolbag-v2", { boss: true }),
  // 11 Kitchen: cans fold, crockery shatters
  I("sodacan", 11, "metal", 1.0, "Soda Can", "음료수 캔", "crush-sodacan", { juice: 0xffffff }),
  I("tincan", 11, "metal", 1.4, "Tin Can", "통조림", "crush-tincan", { juice: 0xe8281e }),
  I("eggcarton", 11, "liquid", 0.9, "Egg Carton", "계란 한 판", "crush-eggcarton-v2", { juice: 0xffc21a }),
  I("teacup", 11, "hard", 0.4, "Tea Cup", "찻잔", "crush-teacup", { juice: 0xc0702e, ...G }),
  I("platestack", 11, "hard", 0.6, "Plates", "접시 더미", "crush-platestack", G),
  I("bottle", 11, "hard", 0.7, "Glass Bottle", "유리병", "crush-bottle", G),
  I("pot", 11, "metal", 1.7, "Cooking Pot", "냄비", "crush-pot"),
  I("toaster", 11, "metal", 1.6, "Toaster", "토스터", "crush-toaster"),
  I("kettle", 11, "metal", 1.6, "Kettle", "주전자", "crush-kettle"),
  I("microwave", 11, "metal", 2.2, "Microwave", "전자레인지", "crush-microwave", { boss: true }),
  // 12 Drink Bar: cartons and cups that squirt
  I("juicebox", 12, "liquid", 0.9, "Juice Box", "주스 팩", "crush-juicebox", { juice: 0xff9a1f }),
  I("milkcarton", 12, "liquid", 1.0, "Milk Carton", "우유 팩", "crush-milkcarton-v2", { juice: 0xffffff }),
  I("waterbottle", 12, "liquid", 1.1, "Water Bottle", "생수병", "crush-waterbottle", { juice: 0xbfe8ff }),
  I("bubbletea", 12, "liquid", 1.0, "Bubble Tea", "버블티", "crush-bubbletea", { juice: 0xc89b6a }),
  I("coffeecup", 12, "liquid", 0.9, "Coffee Cup", "커피 컵", "crush-coffeecup", { juice: 0x6b3f1c }),
  I("sodabottle", 12, "liquid", 0.6, "Soda Bottle", "탄산음료", "crush-sodabottle", { juice: 0x5a2f14, burst: true, ...P }),
  I("juiceglass", 12, "hard", 0.3, "Juice Glass", "주스 잔", "crush-juiceglass", { juice: 0xff3b5c, ...G }),
  I("fizzycan", 12, "metal", 1.0, "Fizzy Can", "사이다 캔", "crush-fizzycan", { juice: 0x7cf03a }),
  I("milkshake", 12, "hard", 0.45, "Milkshake", "밀크셰이크", "crush-milkshake-v2", { juice: 0xffb3d1, ...G }),
  I("waterjug", 12, "liquid", 0.9, "Water Jug", "생수통", "crush-waterjug", { juice: 0x9fdcff, burst: true, boss: true, ...P }),
  // 13 Freezer: ice cracks, ice cream melts flat
  I("icecube", 13, "hard", 0.5, "Ice Cubes", "얼음", "crush-icecube", { juice: 0xdff4ff, ...G }),
  I("popsicle", 13, "hard", 0.5, "Ice Pop", "아이스바", "crush-popsicle", { juice: 0xff5a7a, ...K }),
  I("icecream", 13, "soft", 1.0, "Ice Cream Cone", "아이스크림 콘", "crush-icecream", { juice: 0xffd1e0 }),
  I("shavedice", 13, "soft", 0.9, "Shaved Ice", "빙수", "crush-shavedice", { juice: 0x7fd6ff }),
  I("icecreamtub", 13, "liquid", 1.2, "Ice Cream Tub", "아이스크림 통", "crush-icecreamtub", { juice: 0xfff3d6 }),
  I("icesandwich", 13, "soft", 1.1, "Ice Cream Sandwich", "아이스크림 샌드", "crush-icesandwich", { juice: 0xfff3d6 }),
  I("iceblock", 13, "hard", 1.2, "Ice Block", "얼음 덩어리", "crush-iceblock", { juice: 0xdff4ff, ...G }),
  I("icicles", 13, "hard", 0.3, "Icicles", "고드름", "crush-icicles", G),
  I("frozenpeas", 13, "hard", 0.6, "Frozen Peas", "냉동 완두콩", "crush-frozenpeas", { crumble: true, ...K }),
  I("iceswan", 13, "hard", 1.5, "Ice Swan", "얼음 백조", "crush-iceswan", { juice: 0xdff4ff, boss: true, ...G }),
  // 14 Gadgets: screens crack, cases snap
  I("phone", 14, "hard", 0.9, "Phone", "스마트폰", "crush-phone", G),
  I("earbuds", 14, "hard", 0.6, "Earbuds", "이어폰", "crush-earbuds", P),
  I("mouse", 14, "hard", 0.7, "Mouse", "마우스", "crush-mouse", P),
  I("remote", 14, "hard", 0.7, "Remote", "리모컨", "crush-remote", P),
  I("cameralens", 14, "hard", 1.0, "Camera Lens", "카메라 렌즈", "crush-cameralens", G),
  I("smartwatch", 14, "hard", 0.8, "Smart Watch", "스마트워치", "crush-smartwatch", G),
  I("speaker", 14, "hard", 0.9, "Speaker", "스피커", "crush-speaker", P),
  I("headphones", 14, "hard", 0.8, "Headphones", "헤드폰", "crush-headphones", P),
  I("laptop", 14, "metal", 1.8, "Laptop", "노트북", "crush-laptop"),
  I("robot", 14, "metal", 2.2, "Toy Robot", "장난감 로봇", "crush-robot", { boss: true }),
  // 15 Workshop: steel folds slowly, bulbs pop
  I("bolts", 15, "metal", 1.6, "Nuts & Bolts", "볼트와 너트", "crush-bolts"),
  I("woodblock", 15, "hard", 1.0, "Wood Block", "나무토막", "crush-woodblock", K),
  I("brick", 15, "hard", 1.3, "Brick", "벽돌", "crush-brick", K),
  I("pipe", 15, "metal", 1.6, "Steel Pipe", "쇠파이프", "crush-pipe"),
  I("paintcan", 15, "metal", 1.2, "Paint Can", "페인트 통", "crush-paintcan", { juice: 0x2f7bff }),
  I("lightbulb", 15, "hard", 0.25, "Light Bulb", "전구", "crush-lightbulb", G),
  I("padlock", 15, "metal", 1.9, "Padlock", "자물쇠", "crush-padlock"),
  I("hardhat", 15, "hard", 1.0, "Hard Hat", "안전모", "crush-hardhat", P),
  I("toolbox", 15, "metal", 1.9, "Toolbox", "공구함", "crush-toolbox"),
  I("anvil", 15, "hard", 2.0, "Anvil", "모루", "crush-anvil", { boss: true, hits: 2, ...K }),
  // 16 Sports: balls squash or pop
  I("tennisball", 16, "soft", 1.0, "Tennis Ball", "테니스공", "crush-tennisball"),
  I("golfball", 16, "hard", 1.1, "Golf Ball", "골프공", "crush-golfball", P),
  I("baseball", 16, "soft", 1.4, "Baseball", "야구공", "crush-baseball-v2"),
  I("basketball", 16, "soft", 1.0, "Basketball", "농구공", "crush-basketball", { air: true, ...P }),
  I("soccerball", 16, "soft", 0.9, "Soccer Ball", "축구공", "crush-soccerball", { air: true, ...P }),
  I("bowlingpin", 16, "hard", 0.9, "Bowling Pins", "볼링핀", "crush-bowlingpin", P),
  I("shuttlecock", 16, "soft", 0.8, "Shuttlecocks", "셔틀콕", "crush-shuttlecock-v2"),
  I("puck", 16, "soft", 1.6, "Hockey Puck", "하키 퍽", "crush-puck"),
  I("dumbbell", 16, "metal", 2.0, "Dumbbell", "아령", "crush-dumbbell"),
  I("bowlingball", 16, "hard", 2.0, "Bowling Ball", "볼링공", "crush-bowlingball", { boss: true, hits: 2, ...K }),
  // 17 Veggie Garden: crisp vegetables snap, soft ones squash
  I("carrot", 17, "hard", 0.5, "Carrots", "당근", "crush-carrot", { juice: 0xff8a1f, ...K }),
  I("corn", 17, "soft", 1.1, "Corn", "옥수수", "crush-corn", { juice: 0xffd23f }),
  I("broccoli", 17, "soft", 1.0, "Broccoli", "브로콜리", "crush-broccoli", { juice: 0x3f9b3a }),
  I("onion", 17, "hard", 0.5, "Onion", "양파", "crush-onion", { juice: 0xf4e8ff, ...K }),
  I("potato", 17, "soft", 1.4, "Potato", "감자", "crush-potato", { juice: 0xf2e2a8 }),
  I("pepper", 17, "hard", 0.4, "Bell Pepper", "피망", "crush-pepper", { juice: 0xe8322a, ...K }),
  I("cucumber", 17, "soft", 1.0, "Cucumber", "오이", "crush-cucumber", { juice: 0xb8f09a }),
  I("eggplant", 17, "soft", 1.2, "Eggplant", "가지", "crush-eggplant", { juice: 0x8a4fb8 }),
  I("mushroom", 17, "soft", 0.9, "Mushrooms", "버섯", "crush-mushroom"),
  I("cabbage", 17, "hard", 0.9, "Giant Cabbage", "거대 양배추", "crush-cabbage", { juice: 0xc8f0a0, boss: true, ...K }),
  // 18 Prank Shop: joke-shop toys: cheeky, never gross
  I("whoopee", 18, "soft", 1.4, "Whoopee Cushion", "방귀 쿠션", "crush-whoopee"),
  I("rubberchicken", 18, "soft", 1.3, "Rubber Chicken", "고무 닭", "crush-rubberchicken"),
  I("noiseputty", 18, "liquid", 1.2, "Noise Putty", "방귀 슬라임", "crush-noiseputty", { juice: 0xff5fd0 }),
  I("chatterteeth", 18, "hard", 0.7, "Chattering Teeth", "딱딱이 틀니", "crush-chatterteeth", P),
  I("snakecan", 18, "metal", 1.0, "Snake Can", "깜짝 뱀 캔", "crush-snakecan"),
  I("waterballoon", 18, "liquid", 0.35, "Water Balloons", "물풍선", "crush-waterballoon", { juice: 0x45c8ff, burst: true, strain: "wet" }),
  I("squirtflower", 18, "soft", 1.0, "Squirt Flower", "물총 꽃", "crush-squirtflower", { juice: 0x45c8ff }),
  I("rubberpoop", 18, "soft", 1.2, "Rubber Poop", "고무 똥", "crush-rubberpoop"),
  I("stinkbomb", 18, "hard", 0.4, "Stink Bomb", "방귀탄", "crush-stinkbomb", { juice: 0xa8e03a, ...G }),
  I("giantwhoopee", 18, "soft", 2.0, "Giant Whoopee Cushion", "거대 방귀 쿠션", "crush-giantwhoopee", { boss: true }),
  // 19 Mystery Box: made-up things from nowhere
  I("moonrock", 19, "hard", 1.3, "Moon Rock", "월석", "crush-moonrock", K),
  I("alienegg", 19, "liquid", 0.6, "Alien Egg", "외계인 알", "crush-alienegg", { juice: 0x7cf03a, burst: true, strain: "wet" }),
  I("starjelly", 19, "liquid", 1.1, "Star Jelly", "별 젤리", "crush-starjelly", { juice: 0xffe14d }),
  I("geode", 19, "hard", 1.2, "Crystal Geode", "수정 원석", "crush-geode", G),
  I("lavarock", 19, "hard", 1.1, "Lava Rock", "용암석", "crush-lavarock", { juice: 0xff5a10, ...K }),
  I("magicpotion", 19, "hard", 0.4, "Magic Potion", "마법 물약", "crush-magicpotion", { juice: 0xb46bff, ...G }),
  I("crystalball", 19, "hard", 0.9, "Crystal Ball", "수정 구슬", "crush-crystalball", G),
  I("rainbowcube", 19, "soft", 1.2, "Rainbow Cube", "무지개 큐브", "crush-rainbowcube-v2", { juice: 0xff5fa2 }),
  I("cloudpuff", 19, "soft", 0.9, "Cloud Puff", "구름 솜", "crush-cloudpuff"),
  I("dragonegg", 19, "hard", 2.0, "Dragon Egg", "용의 알", "crush-dragonegg", { juice: 0xff5a10, boss: true, hits: 2, ...K }),
  // 20 Breakfast: morning food: toast crumbles, jars shatter, eggs run
  I("toast", 20, "hard", 0.7, "Toast", "토스트", "crush-toast", { crumble: true }),
  I("friedegg", 20, "liquid", 0.9, "Fried Egg", "계란 프라이", "crush-friedegg", { juice: 0xffc21a }),
  I("cereal", 20, "liquid", 1.0, "Cereal Bowl", "시리얼", "crush-cereal", { juice: 0xffffff }),
  I("jamjar", 20, "hard", 0.6, "Jam Jar", "잼 병", "crush-jamjar", { juice: 0xc81e3a, ...G }),
  I("yogurt", 20, "liquid", 0.9, "Yogurt Cup", "요거트", "crush-yogurt-v2", { juice: 0xfff3f0 }),
  I("bagel", 20, "soft", 1.2, "Bagel", "베이글", "crush-bagel-v2"),
  I("sausages", 20, "soft", 1.1, "Sausages", "소시지", "crush-sausages", { juice: 0xffb38a }),
  I("avocado", 20, "soft", 1.1, "Avocado", "아보카도", "crush-avocado", { juice: 0xb8d94a }),
  I("honeyjar", 20, "hard", 0.6, "Honey Jar", "꿀단지", "crush-honeyjar", { juice: 0xf2a81d, ...G }),
  I("sandwich", 20, "soft", 1.6, "Giant Sandwich", "거대 샌드위치", "crush-sandwich", { juice: 0xffe07a, boss: true }),
  // 21 Burger Joint: fast food: buns squash, fried things crumble, sauce squirts
  I("burger", 21, "soft", 1.3, "Burger", "햄버거", "crush-burger", { juice: 0xe8281e }),
  I("fries", 21, "hard", 0.8, "French Fries", "감자튀김", "crush-fries", { crumble: true }),
  I("hotdog", 21, "soft", 1.2, "Hot Dog", "핫도그", "crush-hotdog-v2", { juice: 0xffd23f }),
  I("pizza", 21, "soft", 1.1, "Pizza Slice", "피자", "crush-pizza", { juice: 0xe8281e }),
  I("nuggets", 21, "hard", 0.8, "Nuggets", "너겟", "crush-nuggets", { crumble: true }),
  I("taco", 21, "hard", 0.7, "Taco", "타코", "crush-taco", { crumble: true }),
  I("onionrings", 21, "hard", 0.7, "Onion Rings", "어니언 링", "crush-onionrings", { crumble: true }),
  I("ketchup", 21, "liquid", 0.5, "Ketchup Bottle", "케첩", "crush-ketchup-v2", { juice: 0xd0201a, burst: true, ...P }),
  I("sodacup", 21, "liquid", 0.9, "Soda Cup", "콜라 컵", "crush-sodacup", { juice: 0x5a2f14 }),
  I("megaburger", 21, "soft", 2.0, "Mega Burger", "메가 버거", "crush-megaburger", { juice: 0xe8281e, boss: true }),
  // 22 Street Food: market snacks: soft, saucy, some crisp
  I("dumplings", 22, "soft", 1.1, "Dumplings", "만두", "crush-dumplings-v2", { juice: 0xfff3d6 }),
  I("cupnoodles", 22, "liquid", 1.0, "Instant Noodles", "컵라면", "crush-cupnoodles", { juice: 0xff8a1f }),
  I("ricerolls", 22, "soft", 1.0, "Rice Rolls", "김밥", "crush-ricerolls-v2"),
  I("riceball", 22, "soft", 1.1, "Rice Ball", "주먹밥", "crush-riceball"),
  I("takoyaki", 22, "soft", 1.0, "Takoyaki", "타코야키", "crush-takoyaki", { juice: 0x6b3f1c }),
  I("springrolls", 22, "hard", 0.7, "Spring Rolls", "춘권", "crush-springrolls", { crumble: true }),
  I("tteokbokki", 22, "liquid", 1.1, "Tteokbokki", "떡볶이", "crush-tteokbokki", { juice: 0xe8281e }),
  I("hotteok", 22, "soft", 1.2, "Sweet Pancake", "호떡", "crush-hotteok", { juice: 0xc8791a }),
  I("fishbread", 22, "soft", 1.1, "Fish Bread", "붕어빵", "crush-fishbread", { juice: 0x5b3a2e }),
  I("bento", 22, "soft", 1.8, "Lunch Box", "도시락", "crush-bento", { boss: true }),
  // 23 Chocolate Factory: chocolate: snaps when hard, oozes when soft
  I("truffles", 23, "soft", 1.2, "Truffles", "트러플 초콜릿", "crush-truffles", { juice: 0x5a2f14 }),
  I("brownie", 23, "soft", 1.3, "Brownies", "브라우니", "crush-brownie"),
  I("chococoins", 23, "soft", 1.0, "Chocolate Coins", "초콜릿 금화", "crush-chococoins", { juice: 0x5a2f14 }),
  I("cocoamug", 23, "hard", 0.4, "Cocoa Mug", "코코아 잔", "crush-cocoamug", { juice: 0x6b3f1c, ...G }),
  I("chocobunny", 23, "hard", 0.6, "Chocolate Bunny", "초콜릿 토끼", "crush-chocobunny", K),
  I("fudge", 23, "soft", 1.4, "Fudge Cubes", "퍼지", "crush-fudge"),
  I("pralines", 23, "hard", 0.6, "Chocolate Box", "초콜릿 상자", "crush-pralines", K),
  I("cocoapod", 23, "hard", 0.9, "Cocoa Pod", "카카오 열매", "crush-cocoapod", { juice: 0xfff3d6, ...K }),
  I("chocospread", 23, "hard", 0.6, "Chocolate Spread", "초코잼", "crush-chocospread", { juice: 0x4a2410, ...G }),
  I("chocofountain", 23, "liquid", 1.8, "Chocolate Fountain", "초콜릿 분수", "crush-chocofountain", { juice: 0x5a2f14, boss: true }),
  // 24 Party Time: party things: pop, rustle, squash
  I("balloons", 24, "soft", 0.3, "Balloons", "풍선", "crush-balloons", { air: true, ...P }),
  I("partypopper", 24, "hard", 0.5, "Party Popper", "파티 폭죽", "crush-partypopper", { confetti: true, ...P }),
  I("giftbox", 24, "soft", 1.3, "Gift Box", "선물 상자", "crush-giftbox"),
  I("pinata", 24, "hard", 0.8, "Pinata", "피냐타", "crush-pinata", K),
  I("partyhat", 24, "soft", 0.9, "Party Hats", "고깔모자", "crush-partyhat-v2"),
  I("confetti", 24, "hard", 0.5, "Confetti Cannon", "꽃가루 대포", "crush-confetti", { confetti: true, ...P }),
  I("glowsticks", 24, "hard", 0.5, "Glow Sticks", "야광봉", "crush-glowsticks", { juice: 0x7cf03a, ...P }),
  I("partyblower", 24, "soft", 1.0, "Party Blower", "피리 풍선", "crush-partyblower"),
  I("cakepops", 24, "soft", 1.0, "Cake Pops", "케이크 팝", "crush-cakepops", { juice: 0xff9ac8 }),
  I("giantgift", 24, "soft", 2.0, "Giant Gift", "거대 선물", "crush-giantgift", { boss: true }),
  // 25 Beach: beach gear: plastic pops and cracks, shells crunch
  I("sandbucket", 25, "hard", 0.8, "Sand Bucket", "모래 양동이", "crush-sandbucket", P),
  I("beachball", 25, "soft", 0.6, "Beach Ball", "비치볼", "crush-beachball", { air: true, ...P }),
  I("flipflops", 25, "soft", 1.3, "Flip Flops", "슬리퍼", "crush-flipflops"),
  I("seashells", 25, "hard", 0.5, "Seashells", "조개껍데기", "crush-seashells", K),
  I("starfish", 25, "soft", 1.0, "Rubber Starfish", "고무 불가사리", "crush-starfish"),
  I("sunscreen", 25, "liquid", 1.1, "Sunscreen", "선크림", "crush-sunscreen", { juice: 0xfff6ec }),
  I("swimring", 25, "soft", 0.7, "Swim Ring", "튜브", "crush-swimring", { air: true, ...P }),
  I("snorkel", 25, "hard", 0.8, "Snorkel Mask", "스노클", "crush-snorkel", P),
  I("tropicaldrink", 25, "hard", 0.4, "Tropical Drink", "열대 음료", "crush-tropicaldrink", { juice: 0xffb02e, ...G }),
  I("coolerbox", 25, "hard", 1.4, "Cooler Box", "아이스박스", "crush-coolerbox", { juice: 0x9fdcff, boss: true, ...P }),
  // 26 Block Room: classic toys: plastic cracks, wood splits, glass marbles scatter
  I("bricktower", 26, "hard", 0.6, "Brick Tower", "블록 탑", "crush-bricktower", P),
  I("woodblocks", 26, "hard", 0.9, "Wooden Blocks", "나무 블록", "crush-woodblocks", K),
  I("marbles", 26, "hard", 0.6, "Marble Jar", "구슬 병", "crush-marbles", G),
  I("yoyo", 26, "hard", 0.7, "Yo-Yo", "요요", "crush-yoyo", P),
  I("spintop", 26, "hard", 0.7, "Spinning Top", "팽이", "crush-spintop", P),
  I("slinky", 26, "metal", 1.2, "Spring Toy", "스프링", "crush-slinky"),
  I("toytrain", 26, "hard", 0.8, "Toy Train", "장난감 기차", "crush-toytrain", P),
  I("teddy", 26, "soft", 1.5, "Teddy Bear", "곰 인형", "crush-teddy"),
  I("bouncyballs", 26, "soft", 0.9, "Bouncy Balls", "탱탱볼", "crush-bouncyballs"),
  I("blockcastle", 26, "hard", 1.2, "Block Castle", "블록 성", "crush-blockcastle", { boss: true, ...P }),
  // 27 Music Room: small instruments: wood cracks, metal folds, plastic snaps
  I("maracas", 27, "hard", 0.7, "Maracas", "마라카스", "crush-maracas", K),
  I("tambourine", 27, "hard", 0.7, "Tambourine", "탬버린", "crush-tambourine", K),
  I("harmonica", 27, "metal", 1.2, "Harmonica", "하모니카", "crush-harmonica"),
  I("recorder", 27, "hard", 0.6, "Recorder", "리코더", "crush-recorder", P),
  I("toydrum", 27, "hard", 0.8, "Toy Drum", "장난감 북", "crush-toydrum", K),
  I("xylophone", 27, "hard", 0.8, "Xylophone", "실로폰", "crush-xylophone", K),
  I("ukulele", 27, "hard", 0.9, "Ukulele", "우쿨렐레", "crush-ukulele", K),
  I("cassette", 27, "hard", 0.5, "Cassette Tape", "카세트테이프", "crush-cassette", P),
  I("vinyl", 27, "hard", 0.5, "Vinyl Record", "레코드판", "crush-vinyl", P),
  I("boombox", 27, "hard", 1.4, "Boombox", "라디오", "crush-boombox", { boss: true, ...P }),
  // 28 Greenhouse: pots crack, plants squash
  I("flowerpot", 28, "hard", 0.6, "Flower Pot", "화분", "crush-flowerpot", K),
  I("cactus", 28, "soft", 1.1, "Cactus", "선인장", "crush-cactus", { juice: 0x8fd43a }),
  I("wateringcan", 28, "metal", 1.4, "Watering Can", "물뿌리개", "crush-wateringcan", { juice: 0x9fdcff }),
  I("seedpackets", 28, "soft", 1.2, "Seed Packets", "씨앗 봉투", "crush-seedpackets"),
  I("gnome", 28, "hard", 0.9, "Garden Gnome", "정원 요정", "crush-gnome", K),
  I("sunflower", 28, "soft", 1.0, "Sunflower", "해바라기", "crush-sunflower-v2"),
  I("succulent", 28, "soft", 1.0, "Succulent", "다육이", "crush-succulent-v2", { juice: 0x8fd43a }),
  I("birdhouse", 28, "hard", 0.9, "Bird House", "새집", "crush-birdhouse", K),
  I("terrarium", 28, "hard", 0.6, "Terrarium", "테라리움", "crush-terrarium", G),
  I("bonsai", 28, "hard", 1.3, "Bonsai", "분재", "crush-bonsai", { boss: true, ...K }),
  // 29 Spooky Night: friendly spooky things, never gory
  I("pumpkinlantern", 29, "liquid", 0.6, "Pumpkin Lantern", "호박 랜턴", "crush-pumpkinlantern", { juice: 0xff8a1f, burst: true, strain: "wet" }),
  I("candycorn", 29, "hard", 0.5, "Candy Corn", "캔디 콘", "crush-candycorn", K),
  I("toyskull", 29, "hard", 0.8, "Toy Skull", "해골 장난감", "crush-toyskull", P),
  I("witchhat", 29, "soft", 1.0, "Witch Hat", "마녀 모자", "crush-witchhat"),
  I("cauldron", 29, "metal", 1.6, "Cauldron", "가마솥", "crush-cauldron", { juice: 0x7cf03a }),
  I("eyegummies", 29, "soft", 1.0, "Eyeball Gummies", "눈알 젤리", "crush-eyegummies-v2", { juice: 0xffffff }),
  I("spidertoy", 29, "soft", 1.0, "Rubber Spider", "고무 거미", "crush-spidertoy-v2"),
  I("ghostplush", 29, "soft", 1.2, "Ghost Plush", "유령 인형", "crush-ghostplush-v2"),
  I("potionset", 29, "hard", 0.4, "Potion Bottles", "물약 병", "crush-potionset", { juice: 0xb46bff, ...G }),
  I("hauntedcake", 29, "liquid", 1.6, "Haunted Cake", "유령 케이크", "crush-hauntedcake", { juice: 0xb46bff, boss: true }),
  // 30 Winter Holiday: ornaments shatter, cookies crumble, wool squashes
  I("baubles", 30, "hard", 0.3, "Ornaments", "트리 장식", "crush-baubles", G),
  I("gingerbread", 30, "hard", 0.7, "Gingerbread Man", "진저브레드", "crush-gingerbread", { crumble: true }),
  I("stocking", 30, "soft", 1.2, "Stocking", "양말", "crush-stocking-v2"),
  I("minitree", 30, "hard", 0.8, "Mini Tree", "미니 트리", "crush-minitree", P),
  I("nutcracker", 30, "hard", 0.9, "Nutcracker", "호두까기 인형", "crush-nutcracker", K),
  I("mittens", 30, "soft", 1.2, "Mittens", "벙어리장갑", "crush-mittens"),
  I("wreath", 30, "soft", 1.1, "Wreath", "리스", "crush-wreath-v2"),
  I("candlelantern", 30, "hard", 0.5, "Lantern", "랜턴", "crush-candlelantern", G),
  I("snowballs", 30, "soft", 0.8, "Snowballs", "눈덩이", "crush-snowballs", { juice: 0xffffff }),
  I("gingerhouse", 30, "hard", 1.3, "Gingerbread House", "과자 집", "crush-gingerhouse", { crumble: true, boss: true }),
  // 31 Science Lab: glassware pops, metal folds
  I("testtubes", 31, "hard", 0.3, "Test Tubes", "시험관", "crush-testtubes", { juice: 0x45c8ff, ...G }),
  I("beaker", 31, "hard", 0.4, "Beaker", "비커", "crush-beaker", { juice: 0x7cf03a, ...G }),
  I("magnet", 31, "metal", 1.6, "Magnet", "자석", "crush-magnet"),
  I("batteries", 31, "metal", 1.4, "Batteries", "건전지", "crush-batteries"),
  I("petridish", 31, "hard", 0.3, "Petri Dishes", "페트리 접시", "crush-petridish", G),
  I("volcano", 31, "hard", 0.9, "Volcano Model", "화산 모형", "crush-volcano", { juice: 0xff5a10, ...K }),
  I("goggles", 31, "hard", 0.7, "Safety Goggles", "보안경", "crush-goggles", P),
  I("magnifier", 31, "hard", 0.5, "Magnifier", "돋보기", "crush-magnifier", G),
  I("goojar", 31, "hard", 0.5, "Goo Jar", "끈적이 병", "crush-goojar-v2", { juice: 0x7cf03a, ...G }),
  I("microscope", 31, "metal", 1.9, "Microscope", "현미경", "crush-microscope", { boss: true }),
  // 32 Art Studio: paint squirts, jars shatter
  I("painttubes", 32, "liquid", 0.9, "Paint Tubes", "물감", "crush-painttubes", { juice: 0x2f7bff }),
  I("palette", 32, "hard", 0.7, "Palette", "팔레트", "crush-palette", { juice: 0xff5fa2, ...K }),
  I("brushjar", 32, "hard", 0.5, "Brush Jar", "붓 통", "crush-brushjar", G),
  I("claypot", 32, "hard", 0.6, "Clay Pot", "도자기", "crush-claypot", K),
  I("sketchbook", 32, "soft", 1.4, "Sketchbook", "스케치북", "crush-sketchbook-v2"),
  I("spraycan", 32, "metal", 1.1, "Spray Paint", "스프레이 페인트", "crush-spraycan", { juice: 0xff4fa3 }),
  I("glitterjar", 32, "hard", 0.5, "Glitter Jar", "반짝이 병", "crush-glitterjar", G),
  I("markers", 32, "hard", 0.5, "Markers", "마커 세트", "crush-markers", P),
  I("inkbottle", 32, "hard", 0.4, "Ink Bottle", "잉크병", "crush-inkbottle", { juice: 0x1a1a2e, ...G }),
  I("paintbuckets", 32, "metal", 1.6, "Paint Buckets", "페인트 통 탑", "crush-paintbuckets", { juice: 0xff8a1f, boss: true }),
  // 33 Dress Up: accessories crack, shoes and bags squash
  I("sunglasses", 33, "hard", 0.5, "Sunglasses", "선글라스", "crush-sunglasses", P),
  I("wristwatch", 33, "hard", 0.8, "Wristwatch", "손목시계", "crush-wristwatch", G),
  I("perfume", 33, "hard", 0.4, "Perfume", "향수", "crush-perfume", { juice: 0xffb3d1, ...G }),
  I("lipstick", 33, "soft", 1.0, "Lipstick", "립스틱", "crush-lipstick", { juice: 0xe0245e }),
  I("sneakers", 33, "soft", 1.5, "Sneakers", "운동화", "crush-sneakers"),
  I("handbag", 33, "soft", 1.4, "Handbag", "핸드백", "crush-handbag"),
  I("ballcap", 33, "soft", 1.1, "Cap", "모자", "crush-ballcap-v2"),
  I("pearls", 33, "hard", 0.5, "Pearl Necklace", "진주 목걸이", "crush-pearls", K),
  I("hairdryer", 33, "hard", 0.9, "Hair Dryer", "헤어드라이어", "crush-hairdryer", P),
  I("jewelrybox", 33, "hard", 1.2, "Jewelry Box", "보석함", "crush-jewelrybox", { boss: true, ...K }),
  // 34 Campsite: camp gear: tin folds, glass pops, soft things squash
  I("flashlight", 34, "metal", 1.3, "Flashlight", "손전등", "crush-flashlight-v2"),
  I("camplantern", 34, "hard", 0.7, "Camp Lantern", "캠핑 랜턴", "crush-camplantern", G),
  I("thermos", 34, "metal", 1.6, "Camp Flask", "보온병", "crush-thermos", { juice: 0x6b3f1c }),
  I("compass", 34, "hard", 0.6, "Compass", "나침반", "crush-compass", G),
  I("smores", 34, "soft", 1.0, "S'mores", "스모어", "crush-smores", { juice: 0x5a2f14 }),
  I("tinmug", 34, "metal", 1.2, "Tin Mug", "양철 컵", "crush-tinmug-v2"),
  I("binoculars", 34, "hard", 0.9, "Binoculars", "쌍안경", "crush-binoculars", P),
  I("sleepingbag", 34, "soft", 1.6, "Sleeping Bag", "침낭", "crush-sleepingbag"),
  I("firewood", 34, "hard", 1.0, "Firewood", "장작", "crush-firewood", K),
  I("campstove", 34, "metal", 2.0, "Camp Stove", "캠핑 버너", "crush-campstove", { boss: true }),
  // 35 Pet Shop: pet toys and supplies (no animals)
  I("squeakybone", 35, "soft", 1.1, "Squeaky Bone", "삑삑이 뼈다귀", "crush-squeakybone"),
  I("dogbowl", 35, "metal", 1.3, "Dog Bowl", "강아지 밥그릇", "crush-dogbowl"),
  I("toymouse", 35, "soft", 1.0, "Toy Mouse", "쥐 장난감", "crush-toymouse"),
  I("hamsterwheel", 35, "hard", 0.8, "Hamster Wheel", "쳇바퀴", "crush-hamsterwheel", P),
  I("fishfood", 35, "metal", 1.0, "Fish Food Tin", "물고기 밥", "crush-fishfood-v2"),
  I("seedbell", 35, "hard", 0.7, "Seed Bell", "새 모이 종", "crush-seedbell", { crumble: true }),
  I("chewball", 35, "soft", 1.0, "Chew Ball", "강아지 공", "crush-chewball"),
  I("yarnball", 35, "soft", 1.1, "Yarn Ball", "털실 뭉치", "crush-yarnball"),
  I("tankcastle", 35, "hard", 0.8, "Aquarium Castle", "어항 성", "crush-tankcastle", K),
  I("fishbowl", 35, "liquid", 0.8, "Fish Bowl", "어항", "crush-fishbowl", { juice: 0x9fdcff, burst: true, boss: true, ...G }),
  // 36 Farm Shop: farm food: cheese sinks, jars shatter, sacks sag
  I("cheesewheel", 36, "soft", 1.5, "Cheese Wheel", "치즈 덩어리", "crush-cheesewheel", { juice: 0xffd23f }),
  I("milkbottle", 36, "hard", 0.4, "Milk Bottle", "우유병", "crush-milkbottle", { juice: 0xffffff, ...G }),
  I("honeycomb", 36, "liquid", 1.1, "Honeycomb", "벌집 꿀", "crush-honeycomb", { juice: 0xf2a81d }),
  I("breadloaf", 36, "soft", 1.4, "Bread Loaf", "식빵", "crush-breadloaf-v2"),
  I("haybale", 36, "soft", 1.5, "Hay Bale", "건초 더미", "crush-haybale-v2"),
  I("eggbasket", 36, "liquid", 0.8, "Egg Basket", "계란 바구니", "crush-eggbasket", { juice: 0xffc21a }),
  I("applecrate", 36, "hard", 0.9, "Apple Crate", "사과 상자", "crush-applecrate", { juice: 0xfff0a0, ...K }),
  I("picklejar", 36, "hard", 0.6, "Pickle Jar", "피클 병", "crush-picklejar", { juice: 0xb8d94a, ...G }),
  I("grainsack", 36, "soft", 1.3, "Grain Sack", "곡식 자루", "crush-grainsack", { juice: 0xf2d98a }),
  I("giantcheese", 36, "soft", 2.0, "Giant Cheese", "거대 치즈", "crush-giantcheese", { juice: 0xffd23f, boss: true }),
  // 37 Space Station: space toys: plastic cracks, metal folds
  I("toyrocket", 37, "hard", 0.9, "Toy Rocket", "장난감 로켓", "crush-toyrocket", P),
  I("spacehelmet", 37, "hard", 0.9, "Space Helmet", "우주 헬멧", "crush-spacehelmet", G),
  I("moonlamp", 37, "hard", 0.6, "Moon Lamp", "달 조명", "crush-moonlamp", G),
  I("planets", 37, "hard", 0.7, "Planet Set", "행성 모형", "crush-planets", P),
  I("toyufo", 37, "metal", 1.4, "Toy UFO", "장난감 UFO", "crush-toyufo"),
  I("satellite", 37, "metal", 1.5, "Satellite", "인공위성", "crush-satellite"),
  I("spacefood", 37, "liquid", 1.0, "Space Food", "우주 식량", "crush-spacefood", { juice: 0xff9a1f }),
  I("telescope", 37, "metal", 1.6, "Telescope", "망원경", "crush-telescope"),
  I("alienplush", 37, "soft", 1.2, "Alien Plush", "외계인 인형", "crush-alienplush-v2"),
  I("stationmodel", 37, "metal", 2.2, "Station Model", "우주 정거장 모형", "crush-stationmodel", { boss: true }),
  // 38 Garage: toy vehicles and road things
  I("toybus", 38, "metal", 1.4, "Toy Bus", "장난감 버스", "crush-toybus"),
  I("toytruck", 38, "metal", 1.5, "Toy Truck", "장난감 트럭", "crush-toytruck"),
  I("toyplane", 38, "hard", 0.8, "Toy Plane", "장난감 비행기", "crush-toyplane", P),
  I("toyboat", 38, "hard", 0.8, "Toy Boat", "장난감 배", "crush-toyboat", P),
  I("skateboard", 38, "hard", 1.0, "Skateboard", "스케이트보드", "crush-skateboard", K),
  I("bikehelmet", 38, "hard", 1.0, "Bike Helmet", "자전거 헬멧", "crush-bikehelmet", P),
  I("trafficcone", 38, "soft", 1.3, "Traffic Cone", "라바콘", "crush-trafficcone"),
  I("tire", 38, "soft", 1.8, "Tire", "타이어", "crush-tire"),
  I("rollerskate", 38, "hard", 0.9, "Roller Skate", "롤러스케이트", "crush-rollerskate", P),
  I("firetruck", 38, "metal", 2.0, "Toy Fire Truck", "장난감 소방차", "crush-firetruck", { boss: true }),
  // 39 Dino Park: dinosaur toys and fossils
  I("dinoegg", 39, "liquid", 0.6, "Dino Egg", "공룡 알", "crush-dinoegg", { juice: 0xb8d94a, burst: true, ...K }),
  I("fossil", 39, "hard", 1.2, "Fossil", "화석", "crush-fossil", K),
  I("toytrex", 39, "hard", 0.9, "Toy T-Rex", "장난감 티라노", "crush-toytrex", P),
  I("toytricera", 39, "hard", 0.9, "Toy Triceratops", "장난감 트리케라톱스", "crush-toytricera", P),
  I("amber", 39, "hard", 1.0, "Amber", "호박석", "crush-amber", G),
  I("dinoskull", 39, "hard", 1.1, "Dino Skull", "공룡 머리뼈", "crush-dinoskull", K),
  I("bigbone", 39, "hard", 1.1, "Big Bone", "큰 뼈다귀", "crush-bigbone", K),
  I("footprint", 39, "hard", 0.9, "Footprint Cast", "발자국 화석", "crush-footprint", { crumble: true }),
  I("dinogummies", 39, "soft", 1.1, "Dino Gummies", "공룡 젤리", "crush-dinogummies", { juice: 0x7cf03a }),
  I("gianttooth", 39, "hard", 2.0, "Giant Tooth", "거대 이빨", "crush-gianttooth", { boss: true, hits: 2, ...K }),
];
export const ZONES = 40;
export const PER_ZONE = 10;
/** The 40 zones are split into worlds of 10 (owner, 2026-11-30): a big "world clear" every 10 zones, and every
 *  world has its own studio look. After the last world the whole run repeats as a round (★2, ★3, ...). */
export const ZONES_PER_WORLD = 10;
export const WORLDS = ZONES / ZONES_PER_WORLD;
export const worldOf = (zone: number) => Math.floor(zone / ZONES_PER_WORLD);
/** The zone is the first of a world. */
export const startsWorld = (zone: number) => zone % ZONES_PER_WORLD === 0;
/** The zone's finale closes a world. */
export const endsWorld = (zone: number) => zone % ZONES_PER_WORLD === ZONES_PER_WORLD - 1;
/** Replay rounds (★2, ★3, ...): every item comes bigger, so the same pudding gives way bigger (1.3x, 1.45x ... 1.75x).
 *  Only the look grows: the crush takes the same time. The game shrinks it again to fit the plate and the head. */
export const roundScale = (cycle: number) => (cycle <= 0 ? 1 : Math.min(1.75, 1.15 + 0.15 * cycle));

// One special item per day (rotates by date), big payout, only once that day.
export const DAILY: ItemDef[] = [
  I("gummy", -1, "soft", 1.5, "Giant Gummy Bear", "거대 젤리곰", "crush-gummy", { juice: 0xff4d6d }),
  I("cake", -1, "liquid", 1.3, "Birthday Cake", "생일 케이크", "crush-cake", { juice: 0xfff3e0 }),
  I("disco", -1, "hard", 0.6, "Disco Ball", "디스코 볼", "crush-disco-ball", G),
  I("pumpkin", -1, "liquid", 0.6, "Pumpkin", "호박", "crush-pumpkin", { juice: 0xff8a1f, burst: true, strain: "wet" }),
  I("goldduck", -1, "metal", 1.4, "Golden Duck", "황금 오리", "crush-goldduck-v2"),
  I("rainbow", -1, "soft", 1.3, "Rainbow Squishy", "무지개 말랑이", "crush-rainbow-squishy"),
  I("snowman", -1, "soft", 1.2, "Snowman", "눈사람", "crush-snow", { juice: 0xffffff }),
  I("melon", -1, "liquid", 0.7, "Watermelon", "수박", "crush-watermelon", { juice: 0xe8344a, burst: true, strain: "wet" }),
  I("rockcandy", -1, "hard", 0.5, "Rock Candy", "얼음 사탕", "crush-rockcandy", G),
];
/** A treasure chest that a surprise drops onto the plate: it holds a moment, then bursts open in coins. */
export const CHEST: ItemDef = I("chest", -1, "hard", 0.7, "Treasure Chest", "보물상자", "crush-coin-pile", K);

// ---- gold ----
const STEP = 1.045; // each next item pays 4.5% more
const indexOf = (id: string) => ITEMS.findIndex((o) => o.id === id);
const ladder = (i: number, cycle: number) => 3 * Math.pow(STEP, i + ITEMS.length * cycle);
export const itemValue = (def: ItemDef, cycle: number) => Math.round(ladder(Math.max(0, indexOf(def.id)), cycle) * (def.boss ? 4 : 1));

export type Progress = {
  money: number; spd: number; inc: number;
  zone: number; cycle: number;
  found: Set<string>;        // "cycle:id"
  daily: string;             // date key of the last daily item crushed
  lastSeen: number;          // ms timestamp of the last save
  spawns: number;            // items spawned, to space out the daily item
  bonus: number;             // zone-clear bonus gold not yet claimed (survives a reload)
  counts: Record<string, number>; // "cycle:id" -> how many times it has been crushed (stars come from this)
  cleared: number;           // how many zones have paid their clear bonus (cycle * ZONES + zone + 1 of the latest)
  open: number;              // how many of the current zone's ten items have arrived so far (3..10)
  arrive: number;            // crushes counted toward the next arrival
  fever: number;             // crushes in the fever gauge (0..FEVER_FILL-1), when no fever is running
  feverLeft: number;         // seconds left in the running fever (0: none)
  chest: number;             // treasure chests a surprise has dropped, waiting to come onto the plate
};
export type UpgradeKey = "spd" | "inc";

export const SPD_EVEN = 20; // Speed levels that each take the same slice; there is no top level (owner, 2026-11-30)
export const DAILY_EVERY = 6; // the daily item shows up every 6th spawn until crushed

// ---- the machine: Speed ----
// Seconds the machine spends around one crush at Speed 1 (travel, lifting, clearing, bringing the next item),
// and how much of it the levels take off in all (Speed 20 is ~2.35x). Every level takes off the same slice: the
// early levels were front-loaded for a day, and players who come for the sounds found the start too fast (owner,
// 2026-11-30: "gentler Speed"). The crush itself always keeps the natural pace of the item.
const OVERHEAD = 2.58, SPEED_CUT = 1.482;
/** Seconds of machine time saved at this Speed level. */
// After level 20 every level still takes something off, 10% less each time, towards half a second of machine time
// around a crush: Speed can be bought forever and stays worth a look, but the machine never turns into a blur.
const TAIL_CUT = 0.58, TAIL_STEP = 0.9;
const speedCut = (spd: number) => spd <= SPD_EVEN
  ? SPEED_CUT * Math.max(0, (spd - 1) / (SPD_EVEN - 1))
  : SPEED_CUT + TAIL_CUT * (1 - Math.pow(TAIL_STEP, spd - SPD_EVEN));
export const pace = (p: Progress) => OVERHEAD / (OVERHEAD - speedCut(p.spd));
export const speed = (p: Progress) => 1.5 * pace(p);
/** Seconds the result stays on the plate before it is cleared away (finales stay longer). */
export const clearSeconds = (pc: number, finale: boolean) => (finale ? 1.6 : 1.0) / pc;
/** Seconds for the old item to leave and the next to hop in. */
export const swapSeconds = (pc: number) => 0.55 / pc;
/** Rough length of one whole cycle for an item that takes `crush` seconds (for balance checks). A fever speeds it all up. */
export const cycleSeconds = (p: Progress, crush: number) => {
  const m = feverMachine(p), pc = pace(p) * m;
  return 2 / (speed(p) * m * 1.3) + crushTime(p, crush) + clearSeconds(pc, false) + swapSeconds(pc);
};

// ---- zones ----
export const foundKey = (cycle: number, id: string) => `${cycle}:${id}`;
export const isFound = (p: Progress, def: ItemDef) => p.found.has(foundKey(p.cycle, def.id));
export const zoneItems = (z: number) => ITEMS.filter((o) => o.zone === z);
export const zoneFoundCount = (p: Progress, z: number) => zoneItems(z).filter((o) => isFound(p, o)).length;

// ---- a zone: ten items at once, and the Next bar ----
// All ten items are there the moment a zone opens and come in random order (owner, 2026-11-30: one-by-one arrivals
// made the same three items repeat for minutes). Each new item comes once before any repeat, the finale last.
// The Next bar fills with crushes in steps (`open` counts the steps, from START_OPEN to 10; one step every
// arrivalGap crushes, the same counts that used to bring the items), and the next zone opens when the bar is full,
// the finale has been crushed and the gate is paid. Nothing (gold, upgrades, ads) skips the bar; chests, the daily
// special and the jump surprise move it like a crush.
export const START_OPEN = 3;
/** Inside a zone the first two arrivals come quickly and the later ones a little slower (one entry per arrival, fourth
 *  item to finale). They add up to 7, so a zone is as long as its average says, but it does not open on the same three
 *  items for a minute. */
const ARRIVAL_SHAPE = [0.4, 0.7, 1.1, 1.2, 1.2, 1.2, 1.2];
/** No arrival ever waits for more crushes than this. Raised from 30 to 80 by the owner (2026-11-30) so the four
 *  worlds last 5 to 6 hours: late zones bring a new item about every two minutes instead of every minute. */
export const GAP_MAX = 80;
/** Crushes between two arrivals, averaged over a zone: 2 in the very first zone, 2.2 more per zone, up to GAP_MAX (rounds stay there). */
const zoneGap = (zone: number, cycle: number) => Math.min(GAP_MAX, Math.round(2 + 2.2 * (zone + cycle * ZONES)));
/** Crushes until item number `open` arrives (3 = the fourth item ... 9 = the finale), never more than GAP_MAX; without `open`, the average of the zone. */
export const arrivalGap = (zone: number, cycle = 0, open?: number) =>
  open === undefined ? zoneGap(zone, cycle)
    : Math.max(2, Math.min(GAP_MAX, Math.round(zoneGap(zone, cycle) * ARRIVAL_SHAPE[Math.min(ARRIVAL_SHAPE.length - 1, Math.max(0, open - START_OPEN))])));
/** The item that arrives next in the current zone (shown as a silhouette), or null when all ten are here. */
export const nextArrival = (p: Progress): ItemDef | null => (p.open < PER_ZONE ? zoneItems(p.zone)[p.open] : null);
/** How full the zone's Next bar is, 0..1 (all its steps together). */
export const zoneProgress = (p: Progress) =>
  p.open >= PER_ZONE ? 1 : (p.open - START_OPEN + p.arrive / arrivalGap(p.zone, p.cycle, p.open)) / (PER_ZONE - START_OPEN);
/** How close the next step of the Next bar is, 0..1. */
export const arrivalProgress = (p: Progress) => (p.open >= PER_ZONE ? 1 : p.arrive / arrivalGap(p.zone, p.cycle, p.open));
/** Crushes a zone takes at the very least (before its finale has even arrived). */
export const zoneCrushes = (zone: number, cycle = 0) => {
  let n = PER_ZONE;
  for (let open = START_OPEN; open < PER_ZONE; open++) n += arrivalGap(zone, cycle, open);
  return n;
};

// ---- stars: an item is worth crushing again ----
/** Crushes of one item needed for its 1st, 2nd and 3rd star. */
export const STAR_AT = [1, 3, 8]; // the second star comes in the first minutes of play, the third in the first session
export const MAX_STARS = STAR_AT.length;
export const starsFor = (count: number) => STAR_AT.filter((n) => count >= n).length;
export const countOf = (p: Progress, def: ItemDef) => p.counts[foundKey(p.cycle, def.id)] ?? 0;
export const itemStars = (p: Progress, def: ItemDef) => starsFor(countOf(p, def));
/** How far along the item is to its next star, 0..1 (1 when it has them all). */
export function starProgress(p: Progress, def: ItemDef) {
  const c = countOf(p, def), s = starsFor(c);
  if (s >= MAX_STARS) return 1;
  const from = s === 0 ? 0 : STAR_AT[s - 1];
  return (c - from) / (STAR_AT[s] - from);
}
export const zoneStars = (p: Progress, z: number) => zoneItems(z).reduce((n, o) => n + itemStars(p, o), 0);
/** Stars pay: an item with two stars pays double, with three it pays triple. */
export const starPay = (stars: number) => Math.max(1, stars);

// ---- gates and prices ----
// Everything gold buys is priced from one curve, so the upgrades can never outrun it: the gate of zone n costs
// about what that zone earns (its crushes x a middle item x the Gold level a player usually has by then).
const absZone = (p: Progress) => p.cycle * ZONES + p.zone;
export const GATE_SHARE = 0.9;
function gateOf(n: number) {
  const zone = n % ZONES, cycle = Math.floor(n / ZONES);
  const typical = ladder(PER_ZONE * zone + 4.5, cycle);
  const usualGold = 1 + 0.2 * n; // the Gold multiplier players have around zone n
  // the very first gate is half price: the first new zone must not wait for gold, even for a player who buys every upgrade that lights up
  return Math.max(40, Math.round(typical * zoneCrushes(zone, cycle) * usualGold * GATE_SHARE * (n === 0 ? 0.5 : 1)));
}
/** Gold needed to open what comes next (the next zone, or the next world after the last zone). */
export const nextPrice = (p: Progress) => gateOf(absZone(p));
/** The zone is finished once its finale (the tenth and last arrival) has been crushed. */
/** The zone is done: its Next bar is full and its finale has been crushed. */
export const zoneCleared = (p: Progress) => p.open >= PER_ZONE && zoneItems(p.zone).some((o) => o.boss && isFound(p, o));
export const canOpenNext = (p: Progress) => zoneCleared(p) && p.money >= nextPrice(p);
export function openNext(p: Progress): { zone: number; newCycle: boolean } | null {
  if (!canOpenNext(p)) return null;
  p.money -= nextPrice(p);
  p.open = START_OPEN; p.arrive = 0;
  if (p.zone < ZONES - 1) { p.zone++; return { zone: p.zone, newCycle: false }; }
  p.cycle++; p.zone = 0;
  return { zone: 0, newCycle: true };
}

export const incomeMul = (p: Progress) => 1 + 0.15 * (p.inc - 1);
/** The press grows parts as it is upgraded (looks only: the crush never changes). Speed adds machinery, Gold adds
 *  shine. A tier is reached at these levels; the pacing bot reaches the last Speed one near zone 35, the last Gold
 *  one near zone 30, the first ones within the first zones. */
export const PRESS_TIERS: Record<UpgradeKey, number[]> = { spd: [3, 6, 10, 15, 20], inc: [5, 12, 22, 35, 50] };
/** How many parts of each kind the press shows at these levels. */
export const pressParts = (spd: number, inc: number) => ({
  spd: PRESS_TIERS.spd.filter((l) => spd >= l).length,
  inc: PRESS_TIERS.inc.filter((l) => inc >= l).length,
});
const SPD_ZONES_PER_LEVEL = 2.2;
const SPD_SMOOTH_TO = 5;
export const cost: Record<UpgradeKey, (p: Progress) => number> = {
  // Speed level L costs a slice of the gate 2.2 zones further on for each level, so there is one to buy every
  // couple of zones and the last one comes near the end of the world (zone 36 for the pacing bot).
  spd: (p) => {
    // levels 2-4 sit evenly (same ratio each time) between level 1 (8) and the curve at level 5: the curve alone
    // jumped 8 -> 101 at the first step (owner, 2026-11-30)
    const curve = (spd: number) => Math.max(8, Math.round(0.14 * gateOf(SPD_ZONES_PER_LEVEL * (spd - 1))));
    if (p.spd >= SPD_SMOOTH_TO || p.spd <= 1) return curve(p.spd);
    return Math.round(8 * Math.pow(curve(SPD_SMOOTH_TO) / 8, (p.spd - 1) / (SPD_SMOOTH_TO - 1)));
  },
  inc: (p) => Math.round(25 * Math.pow(1.45, p.inc - 1)),
};
export const maxLevel: Record<UpgradeKey, number> = { spd: Infinity, inc: Infinity }; // no top level for either
export const canBuy = (p: Progress, key: UpgradeKey) => p[key] < maxLevel[key] && p.money >= cost[key](p);
/** One level for free (the reward for a watched ad). */
export function grantLevel(p: Progress, key: UpgradeKey): boolean {
  if (p[key] >= maxLevel[key]) return false;
  p[key]++;
  return true;
}
export function buy(p: Progress, key: UpgradeKey): boolean {
  if (!canBuy(p, key)) return false;
  p.money -= cost[key](p);
  p[key]++;
  return true;
}

// ---- surprises and fever: a crush you cannot predict ----
// Now and then an item carries a surprise (it glows before the crush, so the player sees it coming). Breaking it
// gives one of: a coin fountain (x3 pay), a jump of the Next bar, or a treasure chest that drops onto the plate.
// Every crush fills the fever gauge (the lever); when it is full, for FEVER_SECONDS every item carries a surprise.
// Fever is counted in crushes, never in seconds, so nobody is pushed to hurry past an item.
export type Surprise = "coins" | "jump" | "chest";
export const SURPRISE_SHARE = 1 / 8;
export const SURPRISE_COINS = 3;         // a coin fountain pays three times the item
export const SURPRISE_ODDS = { chest: 0.05, jump: 0.1 }; // the rest is coins
export const JUMP_SHARE = 0.25;           // a jump fills this much of the gap to the next arrival
// A fever lasts a time, not a number of crushes (owner, 2026-11-30): mashing the lever must get more out of it, never
// end it sooner. Its clock runs only while the game is on screen and playable (game.ts).
export const FEVER_FILL = 40, FEVER_SECONDS = 5;
/** Seconds without a crush before the gauge starts to drain, and seconds per crush drained after that. */
export const FEVER_IDLE = 8, FEVER_DRAIN_EVERY = 2;
export const CHEST_GATE_SHARE = 0.15, CHEST_MAX = 3;
export const inFever = (p: Progress) => p.feverLeft > 0;
/** In a fever the press goes wild (owner, 2026-11-30: "tap, splat, tap, splat"): it slams down the moment the lever is
 *  touched, everything gives way at once (even the tough ones, in one press), and the next item is there straight away.
 *  The one place the crush is ever sped up. */
export const FEVER_MACHINE = 10, FEVER_CRUSH_SECONDS = 0.1;
export const feverMachine = (p: Progress) => (inFever(p) ? FEVER_MACHINE : 1);
/** How long a crush of `seconds` (all presses together) takes right now. */
export const crushTime = (p: Progress, seconds: number) => (inFever(p) ? Math.min(seconds, FEVER_CRUSH_SECONDS) : seconds);
/** The lever's fill, 0..1: the gauge filling up, or what is left of a running fever. */
export const feverLevel = (p: Progress) => (inFever(p) ? p.feverLeft / FEVER_SECONDS : p.fever / FEVER_FILL);
/** Runs the fever clock; true the moment the fever ends. */
export function tickFever(p: Progress, dt: number): boolean {
  if (p.feverLeft <= 0) return false;
  p.feverLeft = Math.max(0, p.feverLeft - dt);
  return p.feverLeft === 0;
}
/** The player left the lever alone for a while: the gauge drops one crush (a running fever never drains). */
export function drainFever(p: Progress) { if (!inFever(p) && p.fever > 0) p.fever--; }
export function rollSurprise(p: Progress, rnd: () => number = Math.random): Surprise | undefined {
  if (!inFever(p) && rnd() >= SURPRISE_SHARE) return undefined;
  const r = rnd();
  if (r < SURPRISE_ODDS.chest) return "chest";
  // a jump only outside fever (in fever every item has a surprise: jumps would rush the arrivals); nothing left to arrive: coins
  if (r < SURPRISE_ODDS.chest + SURPRISE_ODDS.jump && !inFever(p) && p.open < PER_ZONE) return "jump";
  return "coins";
}

/** A spawn = which item, in which world, and what it pays. */
export type Spawn = { def: ItemDef; cycle: number; value: number; kind: "world" | "daily" | "chest"; count?: number; surprise?: Surprise };
/** Now and then an item the player already knows (two or more crushes, never a finale) comes as a row of three and pays three times. */
export const TRIPLE_SHARE = 0.1;

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function dailyFor(key: string): ItemDef {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DAILY[h % DAILY.length];
}
/** The daily special pays what clearing a zone pays, the same share of a gate in every zone. */
export const DAILY_GATE_SHARE = 0.3;

/** `pin`: an item of an earlier zone the player picked in the collection book (owner, 2026-11-30): it keeps coming,
 *  paid at its own value, until unpinned. Chests and the daily special still come; crushes still fill the Next bar. */
export function nextSpawn(p: Progress, prevId?: string, now = new Date(), rnd: () => number = Math.random, pin?: ItemDef | null): Spawn {
  p.spawns++;
  if (p.chest > 0) { // a surprise dropped a treasure chest: it comes next (and comes back after a reload until crushed)
    return { def: CHEST, cycle: p.cycle, value: Math.max(10, Math.round(nextPrice(p) * CHEST_GATE_SHARE)), kind: "chest" };
  }
  const today = dateKey(now);
  if (p.daily !== today && p.spawns % DAILY_EVERY === 0) {
    return { def: dailyFor(today), cycle: p.cycle, value: Math.max(10, Math.round(nextPrice(p) * DAILY_GATE_SHARE)), kind: "daily" };
  }
  const zone = zoneItems(p.zone), here = zone; // all ten, from the start
  const pick = (pool: ItemDef[]) => pool[Math.floor(rnd() * pool.length)];
  // every item of the zone comes once, in random order, before any repeat; the finale after all the others
  const unseen = here.filter((o) => !isFound(p, o)), fresh = unseen.filter((o) => !o.boss);
  if (unseen.length && !pin) { const def = fresh.length ? pick(fresh) : unseen[0]; return { def, cycle: p.cycle, value: itemValue(def, p.cycle), kind: "world" }; }
  /** Of two random picks, the one crushed less: stars fill evenly without a task list. */
  const lessCrushed = (pool: ItemDef[]) => { const a = pick(pool), b = pick(pool); return countOf(p, a) <= countOf(p, b) ? a : b; };
  const served = (def: ItemDef, value: number): Spawn => {
    const count = !def.boss && countOf(p, def) >= 2 && rnd() < TRIPLE_SHARE ? 3 : 1;
    const surprise = rollSurprise(p, rnd); // a brand-new arrival never carries one: its first crush is the show
    return { def, cycle: p.cycle, value: value * count, kind: "world", count, ...(surprise ? { surprise } : {}) };
  };
  if (pin) return served(pin, itemValue(pin, p.cycle)); // a pinned item from the book keeps coming
  // only this zone's items come onto the plate (owner, 2026-11-30: no guests from earlier zones; a bakery serves bread)
  const seen = here.filter((o) => o.id !== prevId);
  const def = lessCrushed(seen.length ? seen : here);
  return served(def, itemValue(def, p.cycle));
}

/** What a crush pays: Gold level, and for items of this world their stars (x2 with two, x3 with three) and a coin fountain (x3). */
export const reward = (p: Progress, s: Spawn) =>
  s.kind === "world" ? Math.round(s.value * incomeMul(p) * starPay(itemStars(p, s.def)) * (s.surprise === "coins" ? SURPRISE_COINS : 1)) : Math.round(s.value);

/** star: the star just earned by this crush (1..3), or 0. arrived: a new item of the zone has just come in. */
/** jumped: a surprise pushed the Next bar on. feverStart: this crush filled the gauge (a fever ends by time: tickFever). */
export type BreakResult = { firstTime: boolean; cleared: boolean; star: number; arrived: ItemDef | null; jumped: boolean; feverStart: boolean };

/** Record a crushed item. `cleared` is true the moment the current zone's finale is crushed for the first time. */
export function recordBreak(p: Progress, s: Spawn, now = new Date()): BreakResult {
  const res: BreakResult = { firstTime: false, cleared: false, star: 0, arrived: null, jumped: false, feverStart: false };
  if (s.kind === "daily") p.daily = dateKey(now);
  if (s.kind === "chest") p.chest = Math.max(0, p.chest - 1);
  if (s.surprise === "chest") p.chest = Math.min(CHEST_MAX, p.chest + 1);
  // every crush counts toward fever, whatever was on the plate
  if (p.feverLeft <= 0 && ++p.fever >= FEVER_FILL) { p.fever = 0; p.feverLeft = FEVER_SECONDS; res.feverStart = true; } // a running fever ends by its clock (tickFever)
  // every crush brings the next arrival closer, a chest or the daily special too
  if (s.cycle === p.cycle && p.open < PER_ZONE && ++p.arrive >= arrivalGap(p.zone, p.cycle, p.open)) {
    p.arrive = 0;
    res.arrived = zoneItems(p.zone)[p.open++];
  }
  if (s.surprise === "jump" && s.cycle === p.cycle && p.open < PER_ZONE) { // the Next bar jumps forward (it may bring the arrival at once)
    res.jumped = true;
    p.arrive += Math.max(1, Math.round(arrivalGap(p.zone, p.cycle, p.open) * JUMP_SHARE));
    if (!res.arrived && p.arrive >= arrivalGap(p.zone, p.cycle, p.open)) { p.arrive = 0; res.arrived = zoneItems(p.zone)[p.open++]; }
    else p.arrive = Math.min(p.arrive, arrivalGap(p.zone, p.cycle, p.open) - 1);
  }
  if (s.kind !== "world") return res;
  const key = foundKey(s.cycle, s.def.id);
  res.firstTime = !p.found.has(key);
  p.found.add(key);
  const before = p.counts[key] ?? 0;
  p.counts[key] = before + 1;
  if (starsFor(before + 1) > starsFor(before)) res.star = starsFor(before + 1);
  const zoneNo = s.cycle * ZONES + s.def.zone + 1;
  // done the moment both are true: the bar filled up (this crush) or the finale crushed (this crush)
  if (s.cycle === p.cycle && p.cleared < p.cycle * ZONES + p.zone + 1 && zoneCleared(p)) { res.cleared = true; p.cleared = p.cycle * ZONES + p.zone + 1; }
  return res;
}

export const newProgress = (): Progress => ({
  money: 0, spd: 1, inc: 1, zone: 0, cycle: 0, found: new Set(), daily: "", lastSeen: 0, spawns: 0, bonus: 0, counts: {}, cleared: 0,
  open: START_OPEN, arrive: 0, fever: 0, feverLeft: 0, chest: 0,
});

export function serialize(p: Progress): string {
  return JSON.stringify({ ...p, found: [...p.found], zones: ZONES }); // zones: how many the game had (the catalogue grows)
}
/** How far a save has got, to pick between this device's save and the account's (higher wins): the zone counted
 *  across rounds first, then every crush ever made. Gold and levels only grow with crushes, so they need no place here. */
export function progressRank(p: Progress): number {
  let crushes = 0;
  for (const v of Object.values(p.counts)) crushes += v;
  return (p.cycle * ZONES + p.zone) * 1e7 + Math.min(crushes, 1e7 - 1);
}
export function deserialize(raw: string | null): Progress {
  const p = newProgress();
  if (!raw) return p;
  try {
    const d = JSON.parse(raw);
    const num = (v: unknown, min: number) => (typeof v === "number" && isFinite(v) && v >= min ? v : min);
    p.money = num(d.money, 0);
    p.spd = Math.min(100000, Math.floor(num(d.spd, 1)));
    p.inc = Math.floor(num(d.inc, 1));
    p.zone = Math.min(ZONES - 1, Math.floor(num(d.zone, 0)));
    p.cycle = Math.floor(num(d.cycle, 0));
    // older saves may still hold delivery boxes (d.crates): they are gone, nothing is paid for time away
    p.lastSeen = num(d.lastSeen, 0);
    p.spawns = Math.floor(num(d.spawns, 0));
    p.bonus = Math.floor(num(d.bonus, 0));
    p.cleared = Math.floor(num(d.cleared, p.cycle * ZONES + p.zone)); // older saves: every zone before this one is done
    p.daily = typeof d.daily === "string" ? d.daily : "";
    p.fever = Math.min(FEVER_FILL - 1, Math.floor(num(d.fever, 0)));
    p.feverLeft = Math.min(FEVER_SECONDS, num(d.feverLeft, 0));
    p.chest = Math.min(CHEST_MAX, Math.floor(num(d.chest, 0)));
    if (d.counts && typeof d.counts === "object") {
      for (const [k, v] of Object.entries(d.counts)) {
        const id = k.split(":")[1];
        if (typeof v === "number" && v > 0 && isFinite(v) && ITEMS.some((o) => o.id === id)) p.counts[k] = Math.floor(v);
      }
    }
    if (Array.isArray(d.found)) {
      for (const k of d.found) {
        if (typeof k !== "string") continue;
        const [c, id] = k.includes(":") ? k.split(":") : ["0", k]; // very old saves had bare ids
        if (ITEMS.some((o) => o.id === id)) p.found.add(foundKey(Number(c) || 0, id));
      }
    }
    for (const k of p.found) if (!p.counts[k]) p.counts[k] = 1; // saves from before stars: found = crushed once
    for (const k of Object.keys(p.counts)) p.found.add(k);
    // a save from a game with fewer zones that had moved on to a later world: back to world 1, at the first zone
    // it has not cleared, so the zones added since are not skipped (its later-world finds count for world 1)
    const moved = Math.floor(num(d.zones, 0)) < ZONES && p.cycle > 0;
    if (moved) {
      const counts: Record<string, number> = {};
      for (const [k, v] of Object.entries(p.counts)) { const id = k.split(":")[1], k0 = foundKey(0, id); counts[k0] = (counts[k0] ?? 0) + v; }
      p.counts = counts; p.found = new Set(Object.keys(counts));
      p.cycle = 0; p.zone = 0;
      while (p.zone < ZONES - 1 && zoneItems(p.zone).some((o) => o.boss && isFound(p, o))) p.zone++; // its finale crushed
      p.cleared = p.zone; // every zone before this one has paid its clear bonus (in the new numbering)
    }
    // the Next bar: as saved (a save from before the bar, or one moved to new zones, starts it empty)
    p.open = Math.min(PER_ZONE, Math.max(START_OPEN, moved ? 0 : Math.floor(num(d.open, 0))));
    p.arrive = moved ? 0 : Math.min(arrivalGap(p.zone, p.cycle, p.open) - 1, Math.floor(num(d.arrive, 0)));
  } catch {
    /* corrupted save: start fresh */
  }
  return p;
}
