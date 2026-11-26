export interface TileInfo {
  index: number;
  name: string;
  type: "property" | "station" | "utility" | "special";
  group?: "brown" | "lightblue" | "pink" | "orange" | "red" | "yellow" | "green" | "darkblue" | "station" | "utility";
  price?: number;
  rent?: number[]; // [base, 1 house, 2 houses, 3 houses, 4 houses, hotel]
  houseCost?: number;
  mortgage?: number;
  unmortgageCost?: number;
  specialType?: "go" | "community" | "tax" | "chance" | "jail" | "parking" | "go_to_jail" | "luxury_tax";
  description?: string;
  colorHex?: string;
}

export const BOARD_TILES: TileInfo[] = [
  // Bottom Row (Right to Left: 0 to 10)
  {
    index: 0,
    name: "起點 (GO)",
    type: "special",
    specialType: "go",
    description: "經過或停留收取 $200",
  },
  {
    index: 1,
    name: "深水埗",
    type: "property",
    group: "brown",
    price: 60,
    rent: [2, 10, 30, 90, 160, 250],
    houseCost: 50,
    mortgage: 30,
    colorHex: "#8B4513",
  },
  {
    index: 2,
    name: "公益福利",
    type: "special",
    specialType: "community",
    description: "抽一張公益福利卡",
  },
  {
    index: 3,
    name: "旺角",
    type: "property",
    group: "brown",
    price: 60,
    rent: [4, 20, 60, 180, 320, 450],
    houseCost: 50,
    mortgage: 30,
    colorHex: "#8B4513",
  },
  {
    index: 4,
    name: "入息稅",
    type: "special",
    specialType: "tax",
    description: "繳付 $200",
  },
  {
    index: 5,
    name: "九龍火車站",
    type: "station",
    group: "station",
    price: 200,
    rent: [25, 50, 100, 200], // 1, 2, 3, 4 stations
    mortgage: 100,
    colorHex: "#64748B",
  },
  {
    index: 6,
    name: "黃大仙",
    type: "property",
    group: "lightblue",
    price: 100,
    rent: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgage: 50,
    colorHex: "#38BDF8",
  },
  {
    index: 7,
    name: "機會",
    type: "special",
    specialType: "chance",
    description: "抽一張機會卡",
  },
  {
    index: 8,
    name: "沙田",
    type: "property",
    group: "lightblue",
    price: 100,
    rent: [6, 30, 90, 270, 400, 550],
    houseCost: 50,
    mortgage: 50,
    colorHex: "#38BDF8",
  },
  {
    index: 9,
    name: "荃灣",
    type: "property",
    group: "lightblue",
    price: 120,
    rent: [8, 40, 100, 300, 450, 600],
    houseCost: 50,
    mortgage: 60,
    colorHex: "#38BDF8",
  },
  {
    index: 10,
    name: "探訪監獄 / 監獄",
    type: "special",
    specialType: "jail",
    description: "途經探訪無事發生；入獄者受困",
  },

  // Left Column (Bottom to Top: 11 to 19)
  {
    index: 11,
    name: "尖沙咀",
    type: "property",
    group: "pink",
    price: 140,
    rent: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgage: 70,
    colorHex: "#EC4899",
  },
  {
    index: 12,
    name: "電力公司",
    type: "utility",
    group: "utility",
    price: 150,
    mortgage: 75,
    description: "租金為骰子點數之4倍或10倍",
    colorHex: "#EAB308",
  },
  {
    index: 13,
    name: "油麻地",
    type: "property",
    group: "pink",
    price: 140,
    rent: [10, 50, 150, 450, 625, 750],
    houseCost: 100,
    mortgage: 70,
    colorHex: "#EC4899",
  },
  {
    index: 14,
    name: "佐敦",
    type: "property",
    group: "pink",
    price: 160,
    rent: [12, 60, 180, 500, 700, 900],
    houseCost: 100,
    mortgage: 80,
    colorHex: "#EC4899",
  },
  {
    index: 15,
    name: "紅磡火車站",
    type: "station",
    group: "station",
    price: 200,
    rent: [25, 50, 100, 200],
    mortgage: 100,
    colorHex: "#64748B",
  },
  {
    index: 16,
    name: "北角",
    type: "property",
    group: "orange",
    price: 180,
    rent: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgage: 90,
    colorHex: "#F97316",
  },
  {
    index: 17,
    name: "公益福利",
    type: "special",
    specialType: "community",
    description: "抽一張公益福利卡",
  },
  {
    index: 18,
    name: "銅鑼灣",
    type: "property",
    group: "orange",
    price: 180,
    rent: [14, 70, 200, 550, 750, 950],
    houseCost: 100,
    mortgage: 90,
    colorHex: "#F97316",
  },
  {
    index: 19,
    name: "跑馬地",
    type: "property",
    group: "orange",
    price: 200,
    rent: [16, 80, 220, 600, 800, 1000],
    houseCost: 100,
    mortgage: 100,
    colorHex: "#F97316",
  },

  // Top Row (Left to Right: 20 to 30)
  {
    index: 20,
    name: "免費泊車",
    type: "special",
    specialType: "parking",
    description: "休息一回合，無事發生",
  },
  {
    index: 21,
    name: "灣仔",
    type: "property",
    group: "red",
    price: 220,
    rent: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgage: 110,
    colorHex: "#EF4444",
  },
  {
    index: 22,
    name: "機會",
    type: "special",
    specialType: "chance",
    description: "抽一張機會卡",
  },
  {
    index: 23,
    name: "金鐘",
    type: "property",
    group: "red",
    price: 220,
    rent: [18, 90, 250, 700, 875, 1050],
    houseCost: 150,
    mortgage: 110,
    colorHex: "#EF4444",
  },
  {
    index: 24,
    name: "中環",
    type: "property",
    group: "red",
    price: 240,
    rent: [20, 100, 300, 750, 925, 1100],
    houseCost: 150,
    mortgage: 120,
    colorHex: "#EF4444",
  },
  {
    index: 25,
    name: "中環火車站",
    type: "station",
    group: "station",
    price: 200,
    rent: [25, 50, 100, 200],
    mortgage: 100,
    colorHex: "#64748B",
  },
  {
    index: 26,
    name: "薄扶林",
    type: "property",
    group: "yellow",
    price: 260,
    rent: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgage: 130,
    colorHex: "#EAB308",
  },
  {
    index: 27,
    name: "淺水灣",
    type: "property",
    group: "yellow",
    price: 260,
    rent: [22, 110, 330, 800, 975, 1150],
    houseCost: 150,
    mortgage: 130,
    colorHex: "#EAB308",
  },
  {
    index: 28,
    name: "自來水廠",
    type: "utility",
    group: "utility",
    price: 150,
    mortgage: 75,
    description: "租金為骰子點數之4倍或10倍",
    colorHex: "#0EA5E9",
  },
  {
    index: 29,
    name: "赤柱",
    type: "property",
    group: "yellow",
    price: 280,
    rent: [24, 120, 360, 850, 1025, 1200],
    houseCost: 150,
    mortgage: 140,
    colorHex: "#EAB308",
  },
  {
    index: 30,
    name: "前往入獄",
    type: "special",
    specialType: "go_to_jail",
    description: "立即進入監獄，不得經過起點",
  },

  // Right Column (Top to Bottom: 31 to 39)
  {
    index: 31,
    name: "石澳",
    type: "property",
    group: "green",
    price: 300,
    rent: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgage: 150,
    colorHex: "#22C55E",
  },
  {
    index: 32,
    name: "深水灣",
    type: "property",
    group: "green",
    price: 300,
    rent: [26, 130, 390, 900, 1100, 1275],
    houseCost: 200,
    mortgage: 150,
    colorHex: "#22C55E",
  },
  {
    index: 33,
    name: "公益福利",
    type: "special",
    specialType: "community",
    description: "抽一張公益福利卡",
  },
  {
    index: 34,
    name: "半山區",
    type: "property",
    group: "green",
    price: 320,
    rent: [28, 150, 450, 1000, 1200, 1400],
    houseCost: 200,
    mortgage: 160,
    colorHex: "#22C55E",
  },
  {
    index: 35,
    name: "香港火車站",
    type: "station",
    group: "station",
    price: 200,
    rent: [25, 50, 100, 200],
    mortgage: 100,
    colorHex: "#64748B",
  },
  {
    index: 36,
    name: "機會",
    type: "special",
    specialType: "chance",
    description: "抽一張機會卡",
  },
  {
    index: 37,
    name: "渣甸山",
    type: "property",
    group: "darkblue",
    price: 350,
    rent: [35, 175, 500, 1100, 1300, 1500],
    houseCost: 200,
    mortgage: 175,
    colorHex: "#1E40AF",
  },
  {
    index: 38,
    name: "薪俸稅",
    type: "special",
    specialType: "luxury_tax",
    description: "繳納稅款 $100",
  },
  {
    index: 39,
    name: "太平山頂",
    type: "property",
    group: "darkblue",
    price: 400,
    rent: [50, 200, 600, 1400, 1700, 2000],
    houseCost: 200,
    mortgage: 200,
    colorHex: "#1E40AF",
  },
];

/** 可收藏並主動使用的功能咭 */
export type HeldCardKey =
  | "monster"
  | "jail_pass"
  | "level_poverty"
  | "roadblock"
  | "scapegoat"
  | "swap"
  | "angel"
  | "steal"
  | "frame"
  | "turtle";

export interface HeldCardInfo {
  key: HeldCardKey;
  name: string;
  emoji: string;
  description: string;
  /** 使用時需要的目標類型 */
  target: "none" | "player" | "tile" | "group";
}

export const HELD_CARDS: Record<HeldCardKey, HeldCardInfo> = {
  monster: {
    key: "monster",
    name: "怪獸咭",
    emoji: "🦖",
    description: "拆掉地圖上任何一間屋，業主不獲賠償。",
    target: "tile",
  },
  jail_pass: {
    key: "jail_pass",
    name: "監獄通行證",
    emoji: "🎫",
    description: "擲骰前使用可即時出獄，亦可以不超過 $50 出售。",
    target: "none",
  },
  level_poverty: {
    key: "level_poverty",
    name: "均貧咭",
    emoji: "🪙",
    description: "揀任何一位玩家，將其所有現金平均分給所有玩家。",
    target: "player",
  },
  roadblock: {
    key: "roadblock",
    name: "路障咭",
    emoji: "🚧",
    description: "放到棋盤任何一格，其他玩家經過即強制停留並完整結算。",
    target: "tile",
  },
  scapegoat: {
    key: "scapegoat",
    name: "嫁禍咭",
    emoji: "🎭",
    description: "被罰入獄／付地租／繳費／被均貧咭指定時，可改由任何一位玩家代罰。",
    target: "none",
  },
  swap: {
    key: "swap",
    name: "轉移換位咭",
    emoji: "🔄",
    description: "與任何一位玩家即時交換所在位置。",
    target: "player",
  },
  angel: {
    key: "angel",
    name: "天使咭",
    emoji: "👼",
    description: "指定一整條同色路段，該路段所有房屋免費加蓋一級。",
    target: "group",
  },
  steal: {
    key: "steal",
    name: "搶奪咭",
    emoji: "🥷",
    description: "直接搶走任何玩家隨機一張收藏咭。",
    target: "player",
  },
  frame: {
    key: "frame",
    name: "陷害咭",
    emoji: "🕵️",
    description: "使指定對手直接入獄；其坐牢期間不能收租。",
    target: "player",
  },
  turtle: {
    key: "turtle",
    name: "烏龜咭",
    emoji: "🐢",
    description: "使指定玩家連續 3 回合只能走 1 步。",
    target: "player",
  },
};

export const RETAINABLE_CARD_ACTIONS = new Set<string>([
  "get_out_of_jail",
  "get_monster_card",
  "hold_level_poverty",
  "hold_roadblock",
  "hold_scapegoat",
  "hold_swap",
  "hold_angel",
  "hold_steal",
  "hold_frame",
  "hold_turtle",
]);

export function isRetainableCardAction(action?: string | null): boolean {
  return Boolean(action && RETAINABLE_CARD_ACTIONS.has(action));
}

export function buildFullCardInventory(countPerType: number = 1): {
  monsterCards: number;
  outOfJailCards: number;
  heldCards: Record<string, number>;
} {
  const n = Math.max(1, Math.min(10, Math.floor(countPerType)));
  const heldCards: Record<string, number> = {};
  (Object.keys(HELD_CARDS) as HeldCardKey[]).forEach((k) => {
    if (k !== "monster" && k !== "jail_pass") {
      heldCards[k] = n;
    }
  });
  return {
    monsterCards: n,
    outOfJailCards: n,
    heldCards,
  };
}

export interface CardData {
  id: number;
  type: "chance" | "community";
  title: string;
  description: string;
  action:
    | "advance_go"
    | "advance_tile"
    | "nearest_station"
    | "nearest_utility"
    | "collect"
    | "pay"
    | "get_out_of_jail"
    | "go_to_jail"
    | "repairs"
    | "pay_each_player"
    | "collect_from_each_player"
    | "go_back"
    | "get_monster_card"
    | "disaster"
    | "equalize_wealth"
    | "hold_level_poverty"
    | "hold_roadblock"
    | "hold_scapegoat"
    | "hold_swap"
    | "hold_angel"
    | "hold_steal"
    | "hold_frame"
    | "hold_turtle";
  /** 可收藏咭的內部鍵值（存於 players.heldCards） */
  holdKey?: HeldCardKey;
  targetIndex?: number;
  amount?: number;
  perHouse?: number;
  perHotel?: number;
  steps?: number;
}

// 16 Chance Cards (機會卡)
export const CHANCE_CARDS: CardData[] = [
  {
    id: 0,
    type: "chance",
    title: "前進到起點",
    description: "前進至起點，立即領取 $200！",
    action: "advance_go",
    targetIndex: 0,
    amount: 200,
  },
  {
    id: 1,
    type: "chance",
    title: "直達太平山頂",
    description: "前進至太平山頂。若途經起點，收取 $200。",
    action: "advance_tile",
    targetIndex: 39,
  },
  {
    id: 2,
    type: "chance",
    title: "前往中環",
    description: "前進至中環。若途經起點，收取 $200。",
    action: "advance_tile",
    targetIndex: 24,
  },
  {
    id: 3,
    type: "chance",
    title: "前往尖沙咀",
    description: "前進至尖沙咀。若途經起點，收取 $200。",
    action: "advance_tile",
    targetIndex: 11,
  },
  {
    id: 4,
    type: "chance",
    title: "前往最近火車站",
    description: "前進至最近火車站。若未被購買可購買；若已售出，按雙倍租金付費。",
    action: "nearest_station",
  },
  {
    id: 5,
    type: "chance",
    title: "前往最近公用事業",
    description: "前進至電力公司或自來水廠。若已售出，擲骰子並付10倍點數租金。",
    action: "nearest_utility",
  },
  {
    id: 6,
    type: "chance",
    title: "銀行派息",
    description: "投資盈利，銀行向你派發股息 $50。",
    action: "collect",
    amount: 50,
  },
  {
    id: 7,
    type: "chance",
    title: "出獄許可證",
    description: "這張卡可保留直到需要時使用，或以不超過 $50 出售給其他玩家。",
    action: "get_out_of_jail",
  },
  {
    id: 8,
    type: "chance",
    title: "後退三步",
    description: "請即刻後退三格。",
    action: "go_back",
    steps: 3,
  },
  {
    id: 9,
    type: "chance",
    title: "即時入獄",
    description: "立即進入監獄！不得經過起點，不得領取 $200。",
    action: "go_to_jail",
  },
  {
    id: 10,
    type: "chance",
    title: "房屋修繕",
    description: "為名下物業進行全面維修：每棟房屋繳付 $25，每間酒店繳付 $100。",
    action: "repairs",
    perHouse: 25,
    perHotel: 100,
  },
  {
    id: 11,
    type: "chance",
    title: "超速罰款",
    description: "在彌敦道超速行駛，繳付罰款 $15。",
    action: "pay",
    amount: 15,
  },
  {
    id: 12,
    type: "chance",
    title: "紅磡車站觀光",
    description: "前進至紅磡火車站。若途經起點，收取 $200。",
    action: "advance_tile",
    targetIndex: 15,
  },
  {
    id: 13,
    type: "chance",
    title: "當選主席",
    description: "恭喜當選董事會主席，向每位玩家派發禮遇 $50。",
    action: "pay_each_player",
    amount: 50,
  },
  {
    id: 14,
    type: "chance",
    title: "建築貸款到期",
    description: "商業投資貸款到期回收，獲得 $150。",
    action: "collect",
    amount: 150,
  },
  {
    id: 15,
    type: "chance",
    title: "渡假基金成熟",
    description: "個人理財基金收益，收取 $100。",
    action: "collect",
    amount: 100,
  },
  {
    id: 16,
    type: "chance",
    title: "怪獸咭（可暫時收藏）",
    description:
      "怪獸現身！此卡可暫時收藏，直到你的回合開始時使用，即可拆掉地圖上任何一間屋（酒店視為 4 間屋，逐間計算），業主不獲任何賠償。",
    action: "get_monster_card",
    holdKey: "monster",
  },
  {
    id: 17,
    type: "chance",
    title: "天災咭",
    description:
      "天災降臨！隨機選中一種顏色的街道，該整條路段上的所有房屋與酒店即時被清除（歸還銀行，業主不獲賠償）。",
    action: "disaster",
  },
  {
    id: 18,
    type: "chance",
    title: "均富咭",
    description: "財富重組！強制將所有玩家的現金集中後平均分配給每位玩家。",
    action: "equalize_wealth",
  },
  {
    id: 19,
    type: "chance",
    title: "均貧咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：揀任何一位玩家，將其所有現金平均分給所有玩家。",
    action: "hold_level_poverty",
    holdKey: "level_poverty",
  },
  {
    id: 20,
    type: "chance",
    title: "路障咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：放到棋盤上任何一格，其他玩家只要經過即強制停留，並照擲骰前行一樣抽咭／付款／起屋／買地／入獄處理。",
    action: "hold_roadblock",
    holdKey: "roadblock",
  },
  {
    id: 21,
    type: "chance",
    title: "路障咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：放到棋盤上任何一格，其他玩家只要經過即強制停留，並照擲骰前行一樣抽咭／付款／起屋／買地／入獄處理。",
    action: "hold_roadblock",
    holdKey: "roadblock",
  },
  {
    id: 22,
    type: "chance",
    title: "路障咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：放到棋盤上任何一格，其他玩家只要經過即強制停留，並照擲骰前行一樣抽咭／付款／起屋／買地／入獄處理。",
    action: "hold_roadblock",
    holdKey: "roadblock",
  },
  {
    id: 23,
    type: "chance",
    title: "路障咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：放到棋盤上任何一格，其他玩家只要經過即強制停留，並照擲骰前行一樣抽咭／付款／起屋／買地／入獄處理。",
    action: "hold_roadblock",
    holdKey: "roadblock",
  },
  {
    id: 24,
    type: "chance",
    title: "嫁禍咭（可暫時收藏）",
    description:
      "可保留：當被罰入獄、付地租、繳費或被均貧咭指定時，可選任何一位玩家代替受罰。",
    action: "hold_scapegoat",
    holdKey: "scapegoat",
  },
  {
    id: 25,
    type: "chance",
    title: "嫁禍咭（可暫時收藏）",
    description:
      "可保留：當被罰入獄、付地租、繳費或被均貧咭指定時，可選任何一位玩家代替受罰。",
    action: "hold_scapegoat",
    holdKey: "scapegoat",
  },
  {
    id: 26,
    type: "chance",
    title: "轉移換位咭（可暫時收藏）",
    description: "可保留至自己回合擲骰前使用：與任何一位玩家即時交換所在位置。",
    action: "hold_swap",
    holdKey: "swap",
  },
  {
    id: 27,
    type: "chance",
    title: "轉移換位咭（可暫時收藏）",
    description: "可保留至自己回合擲骰前使用：與任何一位玩家即時交換所在位置。",
    action: "hold_swap",
    holdKey: "swap",
  },
  {
    id: 28,
    type: "chance",
    title: "天使咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：指定一整條同色路段，使該路段上所有房屋免費加蓋一級（4 屋升級為酒店）。",
    action: "hold_angel",
    holdKey: "angel",
  },
  {
    id: 29,
    type: "chance",
    title: "搶奪咭（可暫時收藏）",
    description: "可保留至自己回合擲骰前使用：直接搶走任何玩家隨機一張收藏咭。",
    action: "hold_steal",
    holdKey: "steal",
  },
  {
    id: 30,
    type: "chance",
    title: "陷害咭（可暫時收藏）",
    description:
      "可保留至自己回合擲骰前使用：使指定對手直接坐牢，其坐牢期間不能收取任何租金。",
    action: "hold_frame",
    holdKey: "frame",
  },
  {
    id: 31,
    type: "chance",
    title: "烏龜咭（可暫時收藏）",
    description: "可保留至自己回合擲骰前使用：使指定玩家連續 3 回合只能走 1 步。",
    action: "hold_turtle",
    holdKey: "turtle",
  },
];

// 16 Community Chest Cards (公益福利卡)
export const COMMUNITY_CARDS: CardData[] = [
  {
    id: 0,
    type: "community",
    title: "前進到起點",
    description: "前進至起點，立即領取 $200！",
    action: "advance_go",
    targetIndex: 0,
    amount: 200,
  },
  {
    id: 1,
    type: "community",
    title: "銀行會計出錯",
    description: "銀行結算失誤，恭喜獲得賠償 $200。",
    action: "collect",
    amount: 200,
  },
  {
    id: 2,
    type: "community",
    title: "醫生診金",
    description: "身體檢查與健康醫療費用，繳付 $50。",
    action: "pay",
    amount: 50,
  },
  {
    id: 3,
    type: "community",
    title: "出售股票",
    description: "出售持有優質藍籌股獲利，收取 $50。",
    action: "collect",
    amount: 50,
  },
  {
    id: 4,
    type: "community",
    title: "出獄許可證",
    description: "這張卡可保留直到需要時使用，或以不超過 $50 出售給其他玩家。",
    action: "get_out_of_jail",
  },
  {
    id: 5,
    type: "community",
    title: "即時入獄",
    description: "立即進入監獄！不得經過起點，不得領取 $200。",
    action: "go_to_jail",
  },
  {
    id: 6,
    type: "community",
    title: "慈善音樂會",
    description: "舉辦慈善交響晚會，向每位玩家收取贊助費 $10。",
    action: "collect_from_each_player",
    amount: 10,
  },
  {
    id: 7,
    type: "community",
    title: "假日節慶基金",
    description: "年終假期節慶基金成熟，領取 $100。",
    action: "collect",
    amount: 100,
  },
  {
    id: 8,
    type: "community",
    title: "退稅款項",
    description: "收到稅務局退回之薪俸稅款 $20。",
    action: "collect",
    amount: 20,
  },
  {
    id: 9,
    type: "community",
    title: "生日快樂！",
    description: "今天是你的生日，向每位玩家收取賀禮 $10。",
    action: "collect_from_each_player",
    amount: 10,
  },
  {
    id: 10,
    type: "community",
    title: "人壽保險紅利",
    description: "長期人壽保險紅利到期發放，領取 $100。",
    action: "collect",
    amount: 100,
  },
  {
    id: 11,
    type: "community",
    title: "醫院開支",
    description: "支付家庭醫療與住院費用 $100。",
    action: "pay",
    amount: 100,
  },
  {
    id: 12,
    type: "community",
    title: "子女學費",
    description: "繳納大學新學期學雜費 $50。",
    action: "pay",
    amount: 50,
  },
  {
    id: 13,
    type: "community",
    title: "諮詢服務費",
    description: "提供專業物業顧問諮詢服務，獲得酬勞 $25。",
    action: "collect",
    amount: 25,
  },
  {
    id: 14,
    type: "community",
    title: "街道評估維修費",
    description: "政府社區街道評估維修：每棟房屋繳付 $40，每間酒店繳付 $115。",
    action: "repairs",
    perHouse: 40,
    perHotel: 115,
  },
  {
    id: 15,
    type: "community",
    title: "選美比賽亞軍",
    description: "參加全港親善大使選拔賽榮獲亞軍，獎金 $10。",
    action: "collect",
    amount: 10,
  },
];

/** Chance deck: 17 cards (16 classics + 1 monster card 怪獸咭) */
export const CHANCE_DECK_SIZE = CHANCE_CARDS.length;
/** Community Chest deck: 16 cards */
export const COMMUNITY_DECK_SIZE = COMMUNITY_CARDS.length;

export const TOKEN_ICONS = [
  { id: "car", name: "跑車", emoji: "🏎️" },
  { id: "hat", name: "紳士帽", emoji: "🎩" },
  { id: "dog", name: "蘇格蘭犬", emoji: "🐕" },
  { id: "boat", name: "郵輪", emoji: "🚢" },
  { id: "boot", name: "皮靴", emoji: "👢" },
  { id: "cat", name: "招財貓", emoji: "🐈" },
  { id: "plane", name: "飛機", emoji: "✈️" },
  { id: "train", name: "蒸汽火車", emoji: "🚂" },
];

export const PLAYER_COLORS = [
  { id: "red", hex: "#EF4444", name: "熱情紅" },
  { id: "blue", hex: "#3B82F6", name: "蔚藍海" },
  { id: "green", hex: "#10B981", name: "翡翠綠" },
  { id: "yellow", hex: "#F59E0B", name: "金黃鑽" },
  { id: "purple", hex: "#8B5CF6", name: "紫晶石" },
  { id: "pink", hex: "#EC4899", name: "櫻花粉" },
];

export const COLOR_GROUPS = {
  brown: [1, 3],
  lightblue: [6, 8, 9],
  pink: [11, 13, 14],
  orange: [16, 18, 19],
  red: [21, 23, 24],
  yellow: [26, 27, 29],
  green: [31, 32, 34],
  darkblue: [37, 39],
  station: [5, 15, 25, 35],
  utility: [12, 28],
};
