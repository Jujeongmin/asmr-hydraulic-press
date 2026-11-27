// Pure game rules (no three.js, no DOM) so they can be unit-tested.
//
// This is an ASMR toy first. Every item crushes the way the real thing would, in its own natural time:
// pudding and marshmallow give way the moment the press touches them; glass holds, then bursts.
// Nothing gets "harder" because of numbers, and there is no power stat to grind.
// Progress is only about seeing new things:
// - zones of 10 items (the 10th is the zone's finale), opened with gold
// - after the last zone the world repeats (★2, ★3, ...) with bigger gold numbers, so it never ends
// - reasons to come back (no attendance rewards): collection silhouettes, a daily special,
//   delivery boxes that pile up while the game is closed (1 per hour, up to 8)

/** How it breaks: soft squashes flat, liquid splats, hard holds then shatters, metal folds. */
export type Material = "soft" | "liquid" | "hard" | "metal";
/** Recorded tension loop played while something resists the press. */
export type Strain = "wet" | "crunch" | "glass" | "plastic";

export type ItemDef = {
  id: string;
  zone: number;        // 0.. for world items, -1 for daily specials and the delivery box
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
};
type Opt = Partial<Pick<ItemDef, "juice" | "boss" | "burst" | "strain" | "powder" | "hits" | "crumble">>;
const I = (id: string, zone: number, mat: Material, time: number, en: string, ko: string, sfx: string, o: Opt = {}): ItemDef =>
  ({ id, zone, mat, time, names: { en, ko }, sfx, ...o });

/** True when the item holds against the press for `time`, then breaks all at once. */
export const resists = (d: ItemDef) => (d.mat === "hard" && !d.crumble) || !!d.burst;

const G = { strain: "glass" as Strain }, P = { strain: "plastic" as Strain }, K = { strain: "crunch" as Strain };

export const ITEMS: ItemDef[] = [
  // 0 Squishy Shop: flattens the moment it is touched
  I("pudding", 0, "liquid", 1.0, "Pudding", "푸딩", "crush-pudding", { juice: 0xf5c542 }),
  I("marshmallow", 0, "soft", 1.3, "Marshmallows", "마시멜로", "crush-marshmallow"),
  I("mochi", 0, "soft", 1.4, "Mochi", "찹쌀떡", "crush-mochi", { juice: 0xe0233f }),
  I("jelly", 0, "liquid", 1.1, "Jelly Cubes", "젤리", "crush-jelly", { juice: 0x45c8ff }),
  I("butter", 0, "soft", 1.3, "Butter", "버터", "crush-butter", { juice: 0xffe07a }),
  I("squishybun", 0, "soft", 1.2, "Bear Bun", "곰돌이 빵", "crush-bread-bun"),
  I("stressball", 0, "soft", 1.2, "Cat Squishy", "고양이 말랑이", "crush-stress-ball"),
  I("slime", 0, "liquid", 1.3, "Slime", "슬라임", "crush-slime", { juice: 0x58e04a }),
  I("duck", 0, "soft", 1.2, "Rubber Duck", "고무 오리", "crush-rubber-duck"),
  I("gsquishy", 0, "soft", 1.9, "Giant Peach Squishy", "거대 복숭아 말랑이", "crush-giant-squishy", { boss: true }),
  // 1 Crunchy Snacks: cracks and crumbles almost at once
  I("egg", 1, "liquid", 0.2, "Egg", "계란", "crush-egg", { juice: 0xffc21a, burst: true, ...K }),
  I("chips", 1, "hard", 0.9, "Potato Chips", "감자칩", "crush-chips", { crumble: true }),
  I("cookie", 1, "hard", 0.8, "Cookies", "쿠키", "crush-cookie", { crumble: true }),
  I("macaron", 1, "hard", 0.7, "Macarons", "마카롱", "crush-macaron", { crumble: true }),
  I("dalgona", 1, "hard", 0.25, "Dalgona", "달고나", "crush-toffee", K),
  I("chocolate", 1, "hard", 0.35, "Chocolate", "초콜릿", "crush-chocolate", K),
  I("candy", 1, "hard", 0.5, "Peppermints", "박하사탕", "crush-hard-candy", G),
  I("lollipop", 1, "hard", 0.6, "Lollipop", "막대사탕", "crush-lollipop", G),
  I("brulee", 1, "hard", 0.15, "Creme Brulee", "크렘 브륄레", "crush-creme-brulee", { juice: 0xf6d98a, ...K }),
  I("chocegg", 1, "hard", 0.7, "Giant Choco Egg", "거대 초콜릿 알", "crush-chocolate-egg", { boss: true, ...K }),
  // 2 Glass Fruit: holds, creaks, then bursts into shards and juice
  I("gstrawberry", 2, "hard", 0.5, "Glass Strawberry", "유리 딸기", "crush-glass-fruit", { juice: 0xff2d55, ...G }),
  I("ggrape", 2, "hard", 0.5, "Glass Grapes", "유리 포도", "crush-glass-grapes", { juice: 0x8e44ff, ...G }),
  I("gcherry", 2, "hard", 0.55, "Glass Cherries", "유리 체리", "crush-glass-fruit", { juice: 0xd1102a, ...G }),
  I("gorange", 2, "hard", 0.6, "Glass Orange", "유리 오렌지", "crush-glass-juicy", { juice: 0xff9a1f, ...G }),
  I("gbanana", 2, "hard", 0.6, "Glass Banana", "유리 바나나", "crush-glass-long", { juice: 0xffe14d, ...G }),
  I("gapple", 2, "hard", 0.7, "Glass Apple", "유리 사과", "crush-glass-juicy", { juice: 0xff3b3b, ...G }),
  I("gmango", 2, "hard", 0.7, "Glass Mango", "유리 망고", "crush-glass-juicy", { juice: 0xffb02e, ...G }),
  I("gpineapple", 2, "hard", 0.8, "Glass Pineapple", "유리 파인애플", "crush-glass-long", { juice: 0xffd23f, ...G }),
  I("gmelon", 2, "hard", 1.0, "Glass Watermelon", "유리 수박", "crush-glass-watermelon", { juice: 0xff3b5c, ...G }),
  // the toughest thing in the game: it shrugs off two full presses and only gives up on the third
  I("rupert", 2, "hard", 2.2, "Prince Rupert's Drop", "루퍼트 왕자의 눈물", "crush-rupert-drop", { boss: true, powder: true, hits: 3, ...G }),
  // 3 Keycaps & Toys: plastic creaks, then snaps
  I("keycap", 3, "hard", 0.5, "Keycap", "키캡", "crush-keycap", P),
  I("crayons", 3, "hard", 0.3, "Crayons", "크레파스", "crush-crayons", P),
  I("popper", 3, "soft", 1.2, "Bubble Popper", "뽁뽁이 장난감", "crush-pop-it"),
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
  I("ruby", 4, "hard", 1.2, "Ruby", "루비", "crush-gemstone", G),
  I("emerald", 4, "hard", 1.3, "Emerald", "에메랄드", "crush-gemstone", G),
  I("sapphire", 4, "hard", 1.4, "Sapphire", "사파이어", "crush-gemstone", G),
  I("trophy", 4, "metal", 1.6, "Gold Trophy", "황금 트로피", "crush-trophy"),
  I("safe", 4, "metal", 2.4, "Safe", "금고", "crush-safe"),
  I("diamond", 4, "hard", 2.6, "Diamond", "다이아몬드", "crush-diamond", { boss: true, ...G }),
  // 5 Fruit Stand: real fruit: juicy ones bulge, then burst into a fountain
  I("tomato", 5, "liquid", 0.35, "Tomato", "토마토", "crush-tomato", { juice: 0xe8281e, burst: true, strain: "wet" }),
  I("lemon", 5, "liquid", 0.45, "Lemon", "레몬", "crush-lemon", { juice: 0xffe14d, burst: true, strain: "wet" }),
  I("tangerine", 5, "liquid", 0.4, "Tangerine", "귤", "crush-tangerine", { juice: 0xff9a1f, burst: true, strain: "wet" }),
  I("kiwi", 5, "soft", 1.0, "Kiwi", "키위", "crush-kiwi", { juice: 0x8fd43a }),
  I("peach", 5, "liquid", 0.45, "Peach", "복숭아", "crush-peach", { juice: 0xffb38a, burst: true, strain: "wet" }),
  I("grapes", 5, "liquid", 1.1, "Grapes", "포도", "crush-grapes", { juice: 0x7a3fd1 }),
  I("strawberries", 5, "soft", 0.9, "Strawberries", "딸기", "crush-strawberries", { juice: 0xff2d55 }),
  I("banana", 5, "soft", 1.0, "Bananas", "바나나", "crush-banana", { juice: 0xfff0a8 }),
  I("coconut", 5, "hard", 1.4, "Coconut", "코코넛", "crush-coconut", { juice: 0xffffff, ...K }),
  I("pineapple", 5, "liquid", 0.9, "Pineapple", "파인애플", "crush-pineapple", { juice: 0xffd23f, burst: true, strain: "wet", boss: true }),
  // 6 Bakery: bread and cakes: soft ones sink, crusty ones crumble
  I("donut", 6, "soft", 1.1, "Donut", "도넛", "crush-donut"),
  I("croissant", 6, "hard", 0.8, "Croissant", "크루아상", "crush-croissant", { crumble: true }),
  I("cupcake", 6, "soft", 1.2, "Cupcake", "컵케이크", "crush-cupcake", { juice: 0xff9ac8 }),
  I("creampuff", 6, "liquid", 1.0, "Cream Puff", "슈크림", "crush-creampuff", { juice: 0xfff3d6 }),
  I("rollcake", 6, "soft", 1.2, "Roll Cake", "롤케이크", "crush-rollcake", { juice: 0xfff3d6 }),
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
  I("gumballs", 7, "hard", 0.5, "Gumballs", "풍선껌 볼", "crush-gumballs", K),
  I("jellybeans", 7, "hard", 0.6, "Jelly Bean Jar", "젤리빈 병", "crush-jellybeans", G),
  I("candyapple", 7, "hard", 0.6, "Candy Apple", "사과 사탕", "crush-candyapple", { juice: 0xff3b3b, ...G }),
  I("tanghulu", 7, "hard", 0.45, "Tanghulu", "탕후루", "crush-tanghulu", { juice: 0xff2d55, ...G }),
  I("caramel", 7, "soft", 1.5, "Caramels", "캐러멜", "crush-caramel", { juice: 0xc8791a }),
  I("gumballmachine", 7, "hard", 1.0, "Gumball Machine", "껌볼 기계", "crush-gumballmachine", { boss: true, ...G }),
  // 8 Bath Time: soap, foam and bottles
  I("soap", 8, "soft", 1.3, "Soap Bar", "비누", "crush-soap"),
  I("soapcubes", 8, "hard", 0.7, "Soap Cubes", "비누 큐브", "crush-soapcubes", { crumble: true }),
  I("bathbomb", 8, "hard", 0.7, "Bath Bomb", "입욕제", "crush-bathbomb", { crumble: true }),
  I("sponge", 8, "soft", 1.0, "Sponge", "스펀지", "crush-sponge", { juice: 0xbfe8ff }),
  I("toothpaste", 8, "liquid", 1.2, "Toothpaste", "치약", "crush-toothpaste", { juice: 0x7fe0d8 }),
  I("shampoo", 8, "liquid", 1.3, "Shampoo", "샴푸", "crush-shampoo", { juice: 0xff8fc8 }),
  I("candle", 8, "soft", 1.4, "Candle", "양초", "crush-candle"),
  I("bathsalt", 8, "hard", 0.6, "Bath Salts", "배쓰 솔트", "crush-bathsalt", { juice: 0xffd1e8, ...G }),
  I("loofah", 8, "soft", 1.1, "Shower Puff", "샤워볼", "crush-loofah"),
  I("giantsoap", 8, "soft", 1.9, "Giant Soap", "거대 비누", "crush-giantsoap", { boss: true }),
  // 9 ASMR Lab: the classics of crushing videos: sand, foam, clay, beads
  I("kineticsand", 9, "hard", 1.0, "Sand Castle", "모래성", "crush-kineticsand", { crumble: true }),
  I("floralfoam", 9, "hard", 1.0, "Floral Foam", "플로랄 폼", "crush-floralfoam", { crumble: true }),
  I("claystack", 9, "soft", 1.4, "Rainbow Clay", "무지개 점토", "crush-claystack"),
  I("waterbeads", 9, "liquid", 1.0, "Water Beads", "개구리알", "crush-waterbeads", { juice: 0x45c8ff }),
  I("chalk", 9, "hard", 0.7, "Chalk", "분필", "crush-chalk", { crumble: true }),
  I("playdough", 9, "soft", 1.3, "Play Dough", "플레이도우", "crush-playdough"),
  I("glitterslime", 9, "liquid", 1.3, "Glitter Slime", "반짝이 슬라임", "crush-glitterslime", { juice: 0xc86bff }),
  I("bubblewrap", 9, "soft", 1.5, "Bubble Wrap", "뽁뽁이", "crush-bubblewrap"),
  I("foambricks", 9, "soft", 1.2, "Foam Bricks", "스펀지 블록", "crush-foambricks"),
  I("foamtower", 9, "hard", 1.6, "Foam Tower", "플로랄 폼 탑", "crush-foamtower", { crumble: true, boss: true }),
  // 10 Desk: stationery: paper stacks sink, plastic snaps
  I("pencils", 10, "hard", 0.4, "Pencils", "연필", "crush-pencils", K),
  I("eraser", 10, "soft", 1.2, "Eraser", "지우개", "crush-eraser"),
  I("stickynotes", 10, "soft", 1.3, "Sticky Notes", "포스트잇", "crush-stickynotes"),
  I("tape", 10, "hard", 0.7, "Tape Roll", "테이프", "crush-tape", P),
  I("gluestick", 10, "liquid", 1.1, "Glue Stick", "딱풀", "crush-gluestick", { juice: 0xf4f0e6 }),
  I("carddeck", 10, "soft", 1.4, "Card Deck", "카드 한 벌", "crush-carddeck"),
  I("book", 10, "soft", 1.6, "Book", "책", "crush-book"),
  I("calculator", 10, "hard", 0.8, "Calculator", "계산기", "crush-calculator", P),
  I("stapler", 10, "metal", 1.5, "Stapler", "스테이플러", "crush-stapler"),
  I("schoolbag", 10, "soft", 1.9, "School Bag", "책가방", "crush-schoolbag", { boss: true }),
  // 11 Kitchen: cans fold, crockery shatters
  I("sodacan", 11, "metal", 1.0, "Soda Can", "음료수 캔", "crush-sodacan", { juice: 0xffffff }),
  I("tincan", 11, "metal", 1.4, "Tin Can", "통조림", "crush-tincan", { juice: 0xe8281e }),
  I("eggcarton", 11, "liquid", 0.9, "Egg Carton", "계란 한 판", "crush-eggcarton", { juice: 0xffc21a }),
  I("teacup", 11, "hard", 0.4, "Tea Cup", "찻잔", "crush-teacup", G),
  I("platestack", 11, "hard", 0.6, "Plates", "접시 더미", "crush-platestack", G),
  I("bottle", 11, "hard", 0.7, "Glass Bottle", "유리병", "crush-bottle", G),
  I("pot", 11, "metal", 1.7, "Cooking Pot", "냄비", "crush-pot"),
  I("toaster", 11, "metal", 1.6, "Toaster", "토스터", "crush-toaster"),
  I("kettle", 11, "metal", 1.6, "Kettle", "주전자", "crush-kettle"),
  I("microwave", 11, "metal", 2.2, "Microwave", "전자레인지", "crush-microwave", { boss: true }),
  // 12 Drink Bar: cartons and cups that squirt
  I("juicebox", 12, "liquid", 0.9, "Juice Box", "주스 팩", "crush-juicebox", { juice: 0xff9a1f }),
  I("milkcarton", 12, "liquid", 1.0, "Milk Carton", "우유 팩", "crush-milkcarton", { juice: 0xffffff }),
  I("waterbottle", 12, "liquid", 1.1, "Water Bottle", "생수병", "crush-waterbottle", { juice: 0xbfe8ff }),
  I("bubbletea", 12, "liquid", 1.0, "Bubble Tea", "버블티", "crush-bubbletea", { juice: 0xc89b6a }),
  I("coffeecup", 12, "liquid", 0.9, "Coffee Cup", "커피 컵", "crush-coffeecup", { juice: 0x6b3f1c }),
  I("sodabottle", 12, "liquid", 0.6, "Soda Bottle", "탄산음료", "crush-sodabottle", { juice: 0x5a2f14, burst: true, ...P }),
  I("juiceglass", 12, "hard", 0.3, "Juice Glass", "주스 잔", "crush-juiceglass", { juice: 0xff3b5c, ...G }),
  I("fizzycan", 12, "metal", 1.0, "Fizzy Can", "탄산 캔", "crush-fizzycan", { juice: 0x7cf03a }),
  I("milkshake", 12, "liquid", 1.0, "Milkshake", "밀크셰이크", "crush-milkshake", { juice: 0xffb3d1 }),
  I("waterjug", 12, "liquid", 0.9, "Water Jug", "생수통", "crush-waterjug", { juice: 0x9fdcff, burst: true, boss: true, ...P }),
  // 13 Freezer: ice cracks, ice cream melts flat
  I("icecube", 13, "hard", 0.5, "Ice Cubes", "얼음", "crush-icecube", { juice: 0xdff4ff, ...G }),
  I("popsicle", 13, "hard", 0.5, "Popsicle", "아이스바", "crush-popsicle", { juice: 0xff5a7a, ...K }),
  I("icecream", 13, "soft", 1.0, "Ice Cream Cone", "아이스크림 콘", "crush-icecream", { juice: 0xffd1e0 }),
  I("shavedice", 13, "soft", 0.9, "Shaved Ice", "빙수", "crush-shavedice", { juice: 0x7fd6ff }),
  I("icecreamtub", 13, "liquid", 1.2, "Ice Cream Tub", "아이스크림 통", "crush-icecreamtub", { juice: 0xfff3d6 }),
  I("icesandwich", 13, "soft", 1.1, "Ice Cream Sandwich", "아이스크림 샌드", "crush-icesandwich", { juice: 0xfff3d6 }),
  I("iceblock", 13, "hard", 1.2, "Ice Block", "얼음 덩어리", "crush-iceblock", { juice: 0xdff4ff, ...G }),
  I("icicles", 13, "hard", 0.3, "Icicles", "고드름", "crush-icicles", G),
  I("frozenpeas", 13, "hard", 0.6, "Frozen Peas", "냉동 완두콩", "crush-frozenpeas", K),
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
  I("baseball", 16, "soft", 1.4, "Baseball", "야구공", "crush-baseball"),
  I("basketball", 16, "hard", 0.8, "Basketball", "농구공", "crush-basketball", P),
  I("soccerball", 16, "hard", 0.8, "Soccer Ball", "축구공", "crush-soccerball", P),
  I("bowlingpin", 16, "hard", 0.9, "Bowling Pins", "볼링핀", "crush-bowlingpin", P),
  I("shuttlecock", 16, "soft", 0.8, "Shuttlecocks", "셔틀콕", "crush-shuttlecock"),
  I("puck", 16, "soft", 1.6, "Hockey Puck", "하키 퍽", "crush-puck"),
  I("dumbbell", 16, "metal", 2.0, "Dumbbell", "아령", "crush-dumbbell"),
  I("bowlingball", 16, "hard", 2.0, "Bowling Ball", "볼링공", "crush-bowlingball", { boss: true, hits: 2, ...K }),
  // 17 Veggie Garden: crisp vegetables snap, soft ones squash
  I("carrot", 17, "hard", 0.5, "Carrots", "당근", "crush-carrot", { juice: 0xff8a1f, ...K }),
  I("corn", 17, "soft", 1.1, "Corn", "옥수수", "crush-corn", { juice: 0xffd23f }),
  I("broccoli", 17, "soft", 1.0, "Broccoli", "브로콜리", "crush-broccoli", { juice: 0x3f9b3a }),
  I("onion", 17, "hard", 0.5, "Onion", "양파", "crush-onion", { juice: 0xf4e8ff, ...K }),
  I("potato", 17, "soft", 1.4, "Potato", "감자", "crush-potato", { juice: 0xf2e2a8 }),
  I("pepper", 17, "liquid", 0.4, "Bell Pepper", "피망", "crush-pepper", { juice: 0xe8281e, burst: true, strain: "wet" }),
  I("cucumber", 17, "soft", 1.0, "Cucumber", "오이", "crush-cucumber", { juice: 0xb8f09a }),
  I("eggplant", 17, "soft", 1.2, "Eggplant", "가지", "crush-eggplant", { juice: 0xe8e0c8 }),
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
  I("rainbowcube", 19, "soft", 1.2, "Rainbow Cube", "무지개 큐브", "crush-rainbowcube", { juice: 0xff5fa2 }),
  I("cloudpuff", 19, "soft", 0.9, "Cloud Puff", "구름 솜", "crush-cloudpuff"),
  I("dragonegg", 19, "hard", 2.0, "Dragon Egg", "용의 알", "crush-dragonegg", { juice: 0xff5a10, boss: true, hits: 2, ...K }),
];
export const ZONES = 20;
export const PER_ZONE = 10;

// One special item per day (rotates by date), big payout, only once that day.
export const DAILY: ItemDef[] = [
  I("gummy", -1, "soft", 1.5, "Giant Gummy Bear", "거대 젤리곰", "crush-gummy", { juice: 0xff4d6d }),
  I("cake", -1, "liquid", 1.3, "Birthday Cake", "생일 케이크", "crush-cake", { juice: 0xfff3e0 }),
  I("disco", -1, "hard", 0.6, "Disco Ball", "디스코 볼", "crush-disco-ball", G),
  I("pumpkin", -1, "liquid", 0.6, "Pumpkin", "호박", "crush-pumpkin", { juice: 0xff8a1f, burst: true, strain: "wet" }),
  I("goldduck", -1, "metal", 1.4, "Golden Duck", "황금 오리", "crush-gold"),
  I("rainbow", -1, "soft", 1.3, "Rainbow Squishy", "무지개 말랑이", "crush-rainbow-squishy"),
  I("snowman", -1, "soft", 1.2, "Snowman", "눈사람", "crush-snow", { juice: 0xffffff }),
  I("melon", -1, "liquid", 0.7, "Watermelon", "수박", "crush-watermelon", { juice: 0xe8344a, burst: true, strain: "wet" }),
  I("rockcandy", -1, "hard", 0.5, "Rock Candy", "얼음 사탕", "crush-rockcandy", G),
];
export const CRATE: ItemDef = I("crate", -1, "soft", 1.1, "Delivery Box", "택배 상자", "crush-cardboard");

// ---- gold ----
const STEP = 1.045; // each next item pays 4.5% more (200 items: the last pays about 6000x the first)
const indexOf = (id: string) => ITEMS.findIndex((o) => o.id === id);
const ladder = (i: number, cycle: number) => 3 * Math.pow(STEP, i + ITEMS.length * cycle);
export const itemValue = (def: ItemDef, cycle: number) => Math.round(ladder(Math.max(0, indexOf(def.id)), cycle) * (def.boss ? 4 : 1));

export type Progress = {
  money: number; spd: number; inc: number;
  zone: number; cycle: number;
  found: Set<string>;        // "cycle:id"
  daily: string;             // date key of the last daily item crushed
  crates: number;            // delivery boxes waiting
  lastSeen: number;          // ms timestamp, for delivery boxes
  spawns: number;            // items spawned, to space out the daily item
  bonus: number;             // zone-clear bonus gold not yet claimed (survives a reload)
  counts: Record<string, number>; // "cycle:id" -> how many times it has been crushed (stars come from this)
  cleared: number;           // how many zones have paid their clear bonus (cycle * ZONES + zone + 1 of the latest)
};
export type UpgradeKey = "spd" | "inc";

export const SPD_MAX = 20;
export const SPD_COST_GROWTH = 1.75; // steep, so the last Speed levels are still something to save for in the late zones
export const CRATE_HOURS_MAX = 8;
export const DAILY_EVERY = 6; // the daily item shows up every 6th spawn until crushed

/**
 * How fast the machine works around the crush: travel down, lifting, clearing the mess away, bringing the next
 * item. Each Speed level adds 6%. The crush itself always keeps the natural pace of the item.
 */
export const pace = (p: Progress) => Math.pow(1.06, p.spd - 1);
export const speed = (p: Progress) => 1.5 * pace(p);
/** Seconds the result stays on the plate before it is cleared away (finales stay longer). */
export const clearSeconds = (pc: number, finale: boolean) => Math.max(finale ? 0.8 : 0.55, (finale ? 1.6 : 1.0) / pc);
/** Seconds for the old item to leave and the next to hop in. */
export const swapSeconds = (pc: number) => Math.max(0.28, 0.55 / pc);
/** Rough length of one whole cycle for an item that takes `crush` seconds (for balance checks). */
export const cycleSeconds = (p: Progress, crush: number) => 2 / (speed(p) * 1.3) + crush + clearSeconds(pace(p), false) + swapSeconds(pace(p));
export const incomeMul = (p: Progress) => 1 + 0.15 * (p.inc - 1);
export const cost: Record<UpgradeKey, (p: Progress) => number> = {
  spd: (p) => Math.round(15 * Math.pow(SPD_COST_GROWTH, p.spd - 1)),
  inc: (p) => Math.round(25 * Math.pow(1.45, p.inc - 1)),
};
export const maxLevel: Record<UpgradeKey, number> = { spd: SPD_MAX, inc: Infinity };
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

// ---- zones ----
export const foundKey = (cycle: number, id: string) => `${cycle}:${id}`;
export const isFound = (p: Progress, def: ItemDef) => p.found.has(foundKey(p.cycle, def.id));
export const zoneItems = (z: number) => ITEMS.filter((o) => o.zone === z);
export const zoneFoundCount = (p: Progress, z: number) => zoneItems(z).filter((o) => isFound(p, o)).length;

// ---- stars: an item is worth crushing again ----
/** Crushes of one item needed for its 1st, 2nd and 3rd star. */
export const STAR_AT = [1, 5, 15];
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
/**
 * Stars a zone needs (out of 30) before the next one can be opened. The first zone asks for little so a new
 * player moves on quickly; later zones want most items crushed several times.
 */
export const starsNeeded = (zone: number) => Math.min(STARS_MAX_NEED, STARS_FIRST_NEED + STARS_NEED_STEP * zone);
export const STARS_FIRST_NEED = 12, STARS_NEED_STEP = 2, STARS_MAX_NEED = 24;
export const finaleFound = (p: Progress) => zoneItems(p.zone).some((o) => o.boss && isFound(p, o));
/** The zone is finished once its finale has been crushed and it has enough stars. */
export const zoneCleared = (p: Progress) => finaleFound(p) && zoneStars(p, p.zone) >= starsNeeded(p.zone);
/** Gold needed to open what comes next (the next zone, or the next world after the last zone). */
/** How many crushes of a middle item the gate costs: it grows with every zone, so each zone lasts longer than the last. */
export const GATE_FIRST = 20, GATE_STEP = 30, GATE_CURVE = 5;
export function nextPrice(p: Progress) {
  const typical = ladder(PER_ZONE * p.zone + 4.5, p.cycle); // a middle item of the zone just finished
  return Math.round(typical * (GATE_FIRST + GATE_STEP * p.zone + GATE_CURVE * p.zone * p.zone));
}
export const canOpenNext = (p: Progress) => zoneCleared(p) && p.money >= nextPrice(p);
export function openNext(p: Progress): { zone: number; newCycle: boolean } | null {
  if (!canOpenNext(p)) return null;
  p.money -= nextPrice(p);
  if (p.zone < ZONES - 1) { p.zone++; return { zone: p.zone, newCycle: false }; }
  p.cycle++; p.zone = 0;
  return { zone: 0, newCycle: true };
}

/** A spawn = which item, in which world, and what it pays. */
export type Spawn = { def: ItemDef; cycle: number; value: number; kind: "world" | "daily" | "crate" };

/** Value of a good ordinary item right now (used for daily and delivery-box payouts). */
export const topValue = (p: Progress) => itemValue(zoneItems(p.zone)[PER_ZONE - 2], p.cycle);

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function dailyFor(key: string): ItemDef {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DAILY[h % DAILY.length];
}

export function nextSpawn(p: Progress, prevId?: string, now = new Date(), rnd: () => number = Math.random): Spawn {
  p.spawns++;
  if (p.crates > 0) {
    p.crates--;
    return { def: CRATE, cycle: p.cycle, value: 0, kind: "crate" }; // gold is decided when it opens
  }
  const today = dateKey(now);
  if (p.daily !== today && p.spawns % DAILY_EVERY === 0) {
    return { def: dailyFor(today), cycle: p.cycle, value: topValue(p) * 12, kind: "daily" };
  }
  const zone = zoneItems(p.zone);
  const othersFound = zone.every((o) => o.boss || isFound(p, o));
  const fresh = zone.filter((o) => !isFound(p, o) && (!o.boss || othersFound)); // the finale waits for the other nine
  let def: ItemDef;
  if (fresh.length && (p.found.size === 0 || rnd() < 0.65)) def = fresh[0];
  else {
    const seenHere = zone.filter((o) => isFound(p, o) && o.id !== prevId);
    const unfinished = seenHere.filter((o) => itemStars(p, o) < MAX_STARS); // items that still have a star to earn come first
    const older = ITEMS.filter((o) => o.zone < p.zone && o.id !== prevId);
    const pool = older.length && rnd() < 0.12 ? older : unfinished.length ? unfinished : seenHere.length ? seenHere : fresh.length ? [fresh[0]] : zone;
    def = pool[Math.floor(rnd() * pool.length)];
  }
  return { def, cycle: p.cycle, value: itemValue(def, p.cycle), kind: "world" };
}

export const reward = (p: Progress, s: Spawn) => Math.round(s.value * incomeMul(p));

/** Gold inside a delivery box: a few good items' worth, sometimes a jackpot. */
export function crateGold(p: Progress, rnd: () => number = Math.random) {
  const jackpot = rnd() < 0.15;
  const gold = Math.round(topValue(p) * incomeMul(p) * (3 + rnd() * 3) * (jackpot ? 5 : 1));
  return { gold, jackpot };
}

/** star: the star just earned by this crush (1..3), or 0. */
export type BreakResult = { firstTime: boolean; cleared: boolean; star: number };

/** Record a crushed item. `cleared` is true the moment the current zone's finale is crushed for the first time. */
export function recordBreak(p: Progress, s: Spawn, now = new Date()): BreakResult {
  const res: BreakResult = { firstTime: false, cleared: false, star: 0 };
  if (s.kind === "daily") { p.daily = dateKey(now); return res; }
  if (s.kind !== "world") return res;
  const key = foundKey(s.cycle, s.def.id);
  res.firstTime = !p.found.has(key);
  p.found.add(key);
  const before = p.counts[key] ?? 0;
  p.counts[key] = before + 1;
  if (starsFor(before + 1) > starsFor(before)) res.star = starsFor(before + 1);
  // the moment the current zone is finished (finale crushed and enough stars), once per zone
  const zoneNo = s.cycle * ZONES + s.def.zone + 1;
  if (s.def.zone === p.zone && s.cycle === p.cycle && p.cleared < zoneNo && zoneCleared(p)) { res.cleared = true; p.cleared = zoneNo; }
  return res;
}

/** Delivery boxes earned while away: 1 per full hour, up to 8 waiting. */
export function collectAway(p: Progress, nowMs: number): number {
  if (!p.lastSeen) { p.lastSeen = nowMs; return 0; }
  const hours = Math.floor((nowMs - p.lastSeen) / 3_600_000);
  if (hours <= 0) return 0;
  const add = Math.max(0, Math.min(hours, CRATE_HOURS_MAX - p.crates));
  p.crates += add;
  p.lastSeen = nowMs;
  return add;
}

export const newProgress = (): Progress => ({
  money: 0, spd: 1, inc: 1, zone: 0, cycle: 0, found: new Set(), daily: "", crates: 0, lastSeen: 0, spawns: 0, bonus: 0, counts: {}, cleared: 0,
});

export function serialize(p: Progress): string {
  return JSON.stringify({ ...p, found: [...p.found] });
}
export function deserialize(raw: string | null): Progress {
  const p = newProgress();
  if (!raw) return p;
  try {
    const d = JSON.parse(raw);
    const num = (v: unknown, min: number) => (typeof v === "number" && isFinite(v) && v >= min ? v : min);
    p.money = num(d.money, 0);
    p.spd = Math.min(SPD_MAX, Math.floor(num(d.spd, 1)));
    p.inc = Math.floor(num(d.inc, 1));
    p.zone = Math.min(ZONES - 1, Math.floor(num(d.zone, 0)));
    p.cycle = Math.floor(num(d.cycle, 0));
    p.crates = Math.min(CRATE_HOURS_MAX, Math.floor(num(d.crates, 0)));
    p.lastSeen = num(d.lastSeen, 0);
    p.spawns = Math.floor(num(d.spawns, 0));
    p.bonus = Math.floor(num(d.bonus, 0));
    p.cleared = Math.floor(num(d.cleared, p.cycle * ZONES + p.zone)); // older saves: every zone before this one is done
    p.daily = typeof d.daily === "string" ? d.daily : "";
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
  } catch {
    /* corrupted save: start fresh */
  }
  return p;
}
