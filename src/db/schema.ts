import { pgTable, text, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  id: text("id").primaryKey(), // room code e.g. "HK8888"
  name: text("name").notNull(),
  status: text("status").notNull().default("waiting"), // "waiting", "rolling_order", "playing", "ended"
  hostPlayerId: text("host_player_id").notNull(),
  currentTurnPlayerId: text("current_turn_player_id"),
  turnOrder: jsonb("turn_order").$type<string[]>().default([]), // array of player ids in order
  turnIndex: integer("turn_index").notNull().default(0),
  turnPhase: text("turn_phase").notNull().default("roll"), 
  // phases: "roll_order", "roll", "action", "buying", "tax", "jail_decision", "card_drawn", "game_over"
  dice: jsonb("dice").$type<[number, number]>().default([1, 1]),
  doublesCount: integer("doubles_count").notNull().default(0),
  bankHouses: integer("bank_houses").notNull().default(32),
  bankHotels: integer("bank_hotels").notNull().default(12),
  chanceDeck: jsonb("chance_deck").$type<number[]>().default([]),
  communityDeck: jsonb("community_deck").$type<number[]>().default([]),
  activeCard: jsonb("active_card").$type<{
    type: "chance" | "community";
    cardIndex: number;
    title: string;
    description: string;
    effect: string;
    value?: number;
    isRetainable?: boolean;
  } | null>(),
  pendingAction: jsonb("pending_action").$type<{
    type: string;
    targetPlayerId?: string;
    amount?: number;
    propertyId?: number;
    extra?: Record<string, any>;
  } | null>(),
  winnerPlayerId: text("winner_player_id"),
  buildsThisLanding: integer("builds_this_landing").notNull().default(0),
  boughtThisLandingTile: integer("bought_this_landing_tile"),
  // 路障咭放置位置（觸發後即消耗）
  roadblocks: jsonb("roadblocks")
    .$type<Array<{ id: string; tileIndex: number; ownerPlayerId: string }>>()
    .default([]),
  botBusyUntil: timestamp("bot_busy_until"),
  isTestMode: boolean("is_test_mode").notNull().default(false),
  testConfig: jsonb("test_config").$type<{
    startingCash?: number;
    botCount?: number;
    grantAllCards?: boolean;
    cardsPerType?: number;
    grantBotCards?: boolean;
    skipFirstLapRestriction?: boolean;
    preSeedProperties?: boolean;
    skipOrderRoll?: boolean;
  } | null>(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const players = pgTable("players", {
  id: text("id").primaryKey(), // uuid or token
  roomId: text("room_id").notNull(),
  name: text("name").notNull(),
  tokenIcon: text("token_icon").notNull(), // "car", "hat", "dog", "boat", "boot", "cat", "plane", "train"
  color: text("color").notNull(), // hex color or preset name
  cash: integer("cash").notNull().default(1500),
  position: integer("position").notNull().default(0), // 0 to 39
  inJail: boolean("in_jail").notNull().default(false),
  jailTurns: integer("jail_turns").notNull().default(0),
  outOfJailCards: integer("out_of_jail_cards").notNull().default(0),
  monsterCards: integer("monster_cards").notNull().default(0),
  lapsCompleted: integer("laps_completed").notNull().default(0),
  // 收藏中的功能咭（均貧／路障／嫁禍／換位／天使／搶奪／陷害／烏龜）
  heldCards: jsonb("held_cards").$type<Record<string, number>>().default({}),
  // 烏龜咭：剩餘只能走 1 步的回合數
  turtleTurns: integer("turtle_turns").notNull().default(0),
  // 被推前一格後需要本人決定的事項（買地／起屋），不阻塞其他玩家回合
  pendingDecision: jsonb("pending_decision").$type<{
    type: "buy" | "build" | "scapegoat";
    tileIndex?: number;
    amount?: number;
    reason: string;
    penalty?: {
      kind: "cash" | "jail" | "level_poverty";
      amount?: number;
      creditorId?: string | null;
      actorId?: string;
      label?: string;
    };
  } | null>(),
  isBankrupt: boolean("is_bankrupt").notNull().default(false),
  bankruptToPlayerId: text("bankrupt_to_player_id"),
  orderRollTotal: integer("order_roll_total"),
  isAi: boolean("is_ai").notNull().default(false),
  joinOrder: integer("join_order").notNull().default(0),
  lastActive: timestamp("last_active").notNull().defaultNow(),
});

export const properties = pgTable("properties", {
  id: text("id").primaryKey(), // `${roomId}_${tileIndex}`
  roomId: text("room_id").notNull(),
  tileIndex: integer("tile_index").notNull(),
  ownerPlayerId: text("owner_player_id"),
  houses: integer("houses").notNull().default(0), // 0-4 houses
  hasHotel: boolean("has_hotel").notNull().default(false), // true if 1 hotel (level 5)
  isMortgaged: boolean("is_mortgaged").notNull().default(false),
});

export const tradeOffers = pgTable("trade_offers", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull(),
  fromPlayerId: text("from_player_id").notNull(),
  toPlayerId: text("to_player_id").notNull(),
  offerCash: integer("offer_cash").notNull().default(0),
  requestCash: integer("request_cash").notNull().default(0),
  offerProps: jsonb("offer_props").$type<number[]>().default([]),
  requestProps: jsonb("request_props").$type<number[]>().default([]),
  offerCards: integer("offer_cards").notNull().default(0),
  requestCards: integer("request_cards").notNull().default(0),
  status: text("status").notNull().default("pending"),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull(),
  playerId: text("player_id"),
  playerName: text("player_name"),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const gameLogs = pgTable("game_logs", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull(),
  message: text("message").notNull(),
  playerId: text("player_id"),
  type: text("type").notNull().default("info"), // "info", "roll", "buy", "rent", "jail", "card", "bankruptcy", "build"
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
