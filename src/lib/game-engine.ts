import { db } from "@/db";
import { rooms, players, properties, gameLogs, tradeOffers } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import {
  BOARD_TILES,
  CHANCE_CARDS,
  COMMUNITY_CARDS,
  CHANCE_DECK_SIZE,
  COMMUNITY_DECK_SIZE,
  CardData,
  TileInfo,
  COLOR_GROUPS,
  HELD_CARDS,
  HeldCardKey,
  isRetainableCardAction,
} from "./monopoly-constants";
import {
  calculateRent,
  didPassGo,
  getTile,
  getUnmortgageCost,
  getTransferFee,
  PropertyState,
  playerOwnsFullGroup,
} from "./monopoly-rules";

// Shuffles an array
export function shuffleArray(array: number[]): number[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Log game message
export async function addGameLog(
  roomId: string,
  message: string,
  playerId?: string,
  type: string = "info"
) {
  try {
    await db.insert(gameLogs).values({
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      roomId,
      message,
      playerId,
      type,
    });
  } catch (err) {
    console.error("Failed to add game log", err);
  }
}

// Get full property map for a room
export async function getPropertiesMap(
  roomId: string
): Promise<Record<number, PropertyState>> {
  const propList = await db
    .select()
    .from(properties)
    .where(eq(properties.roomId, roomId));

  const map: Record<number, PropertyState> = {};
  for (const p of propList) {
    map[p.tileIndex] = {
      tileIndex: p.tileIndex,
      ownerPlayerId: p.ownerPlayerId,
      houses: p.houses,
      hasHotel: p.hasHotel,
      isMortgaged: p.isMortgaged,
    };
  }
  return map;
}

// Initialize all 40 properties for a new room
export async function initializeRoomProperties(roomId: string) {
  const existing = await db
    .select()
    .from(properties)
    .where(eq(properties.roomId, roomId));
  if (existing.length >= 40) return;

  const records = BOARD_TILES.map((t) => ({
    id: `${roomId}_${t.index}`,
    roomId,
    tileIndex: t.index,
    ownerPlayerId: null,
    houses: 0,
    hasHotel: false,
    isMortgaged: false,
  }));

  await db.insert(properties).values(records).onConflictDoNothing();
}

// Check for winner
export async function checkForWinner(roomId: string): Promise<string | null> {
  const activePlayers = await db
    .select()
    .from(players)
    .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));

  if (activePlayers.length === 1) {
    const winner = activePlayers[0];
    await db
      .update(rooms)
      .set({
        status: "ended",
        winnerPlayerId: winner.id,
        turnPhase: "game_over",
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `🏆 恭喜 ${winner.name} 贏得遊戲！所有其他對手均已破產！`,
      winner.id,
      "bankruptcy"
    );
    return winner.id;
  }
  return null;
}

// Next active player in turn order
export async function advanceToNextTurn(
  roomId: string,
  allowDoubleRoll: boolean = false
) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room || room.status === "ended") return;

  const roomPlayers = await db
    .select()
    .from(players)
    .where(eq(players.roomId, roomId));

  const turnOrder = room.turnOrder || [];
  if (turnOrder.length === 0) return;

  // Filter out bankrupt players
  const activePlayerIds = roomPlayers
    .filter((p) => !p.isBankrupt)
    .map((p) => p.id);

  if (activePlayerIds.length <= 1) {
    await checkForWinner(roomId);
    return;
  }

  // If player rolled doubles and not sent to jail, they get another roll!
  if (allowDoubleRoll && room.doublesCount > 0 && room.doublesCount < 3) {
    await db
      .update(rooms)
      .set({
        turnPhase: "roll",
        pendingAction: null,
        activeCard: null,
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    const currPlayer = roomPlayers.find((p) => p.id === room.currentTurnPlayerId);
    if (currPlayer) {
      await addGameLog(
        roomId,
        `🎲 ${currPlayer.name} 擲得孖骰！可再次擲骰前進！(第 ${room.doublesCount} 次孖骰)`,
        currPlayer.id,
        "roll"
      );
    }
    return;
  }

  // Find next player in sequence
  let nextIdx = (room.turnIndex + 1) % turnOrder.length;
  let attempts = 0;
  while (attempts < turnOrder.length) {
    const nextPlayerId = turnOrder[nextIdx];
    const player = roomPlayers.find((p) => p.id === nextPlayerId);
    if (player && !player.isBankrupt) {
      await db
        .update(rooms)
        .set({
          currentTurnPlayerId: nextPlayerId,
          turnIndex: nextIdx,
          turnPhase: "roll",
          doublesCount: 0,
          pendingAction: null,
          activeCard: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `➡️ 輪到 ${player.name} 的回合 (位置: ${BOARD_TILES[player.position].name}，資金: $${player.cash})`,
        player.id,
        "info"
      );
      return;
    }
    nextIdx = (nextIdx + 1) % turnOrder.length;
    attempts++;
  }

  await checkForWinner(roomId);
}

export async function trySettleDebt(roomId: string, playerId: string): Promise<boolean> {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return false;
  if (room.turnPhase !== "in_debt" && room.turnPhase !== "tax") return false;
  if (room.currentTurnPlayerId && room.currentTurnPlayerId !== playerId) return false;

  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player || player.isBankrupt) return false;

  const pending = room.pendingAction;
  if (!pending || pending.type === "cover_deficit") {
    if (player.cash >= 0) {
      await db
        .update(rooms)
        .set({
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));
      await addGameLog(roomId, `✅ ${player.name} 已籌足資金，結清赤字。`, playerId, "info");
      return true;
    }
    return false;
  }

  const amount = pending.amount || 0;
  if (amount <= 0 || player.cash < amount) return false;

  await db
    .update(players)
    .set({ cash: player.cash - amount })
    .where(eq(players.id, playerId));

  if (pending.targetPlayerId) {
    await db
      .update(players)
      .set({ cash: sql`${players.cash} + ${amount}` })
      .where(eq(players.id, pending.targetPlayerId));
  }

  await db
    .update(rooms)
    .set({
      turnPhase: "action_completed",
      pendingAction: null,
      version: sql`${rooms.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(rooms.id, roomId));

  const label = pending.type === "pay_rent" ? "租金" : "款項";
  await addGameLog(
    roomId,
    `✅ ${player.name} 籌足資金並繳清${label} $${amount}。`,
    playerId,
    "rent"
  );
  return true;
}

function propertyValue(indices: number[] | null | undefined): number {
  if (!indices) return 0;
  return indices.reduce((sum, idx) => sum + (BOARD_TILES[idx]?.price || 0), 0);
}

export function aiShouldAcceptTrade(offer: {
  offerCash: number;
  requestCash: number;
  offerProps: number[] | null;
  requestProps: number[] | null;
  offerCards: number;
  requestCards: number;
}, aiCash: number, aiCards: number): boolean {
  if (aiCash < offer.requestCash) return false;
  if (aiCards < offer.requestCards) return false;
  const received =
    offer.offerCash +
    propertyValue(offer.offerProps) * 0.7 +
    offer.offerCards * 40;
  const given =
    offer.requestCash +
    propertyValue(offer.requestProps) * 0.85 +
    offer.requestCards * 10;
  if (offer.requestCards > 0 && offer.offerCash > 50) return false;
  return received + 20 >= given;
}

export async function executeTradeOffer(offerId: string) {
  const [offer] = await db.select().from(tradeOffers).where(eq(tradeOffers.id, offerId));
  if (!offer || offer.status !== "pending") {
    throw new Error("交易提議已失效");
  }

  const [fromPlayer] = await db.select().from(players).where(eq(players.id, offer.fromPlayerId));
  const [toPlayer] = await db.select().from(players).where(eq(players.id, offer.toPlayerId));
  if (!fromPlayer || !toPlayer || fromPlayer.isBankrupt || toPlayer.isBankrupt) {
    throw new Error("交易雙方狀態無效");
  }

  const offerProps = offer.offerProps || [];
  const requestProps = offer.requestProps || [];
  const offerCards = offer.offerCards || 0;
  const requestCards = offer.requestCards || 0;

  if (fromPlayer.cash < offer.offerCash) throw new Error("提議方現金不足");
  if (toPlayer.cash < offer.requestCash) throw new Error("對方現金不足");
  if (fromPlayer.outOfJailCards < offerCards) throw new Error("提議方通行證不足");
  if (toPlayer.outOfJailCards < requestCards) throw new Error("對方通行證不足");
  if (offerCards > 0 && offer.offerCash > 50 && requestProps.length === 0 && offer.requestCash === 0) {
    throw new Error("監獄通行證交易價格不能超過 $50");
  }
  if (requestCards > 0 && offer.offerCash > 50 && offerProps.length === 0 && offer.requestCash === 0) {
    throw new Error("監獄通行證交易價格不能超過 $50");
  }

  const owned = await db
    .select()
    .from(properties)
    .where(eq(properties.roomId, offer.roomId));

  for (const idx of offerProps) {
    const prop = owned.find((p) => p.tileIndex === idx);
    if (!prop || prop.ownerPlayerId !== fromPlayer.id) {
      throw new Error("提議方不再擁有部分地契");
    }
  }
  for (const idx of requestProps) {
    const prop = owned.find((p) => p.tileIndex === idx);
    if (!prop || prop.ownerPlayerId !== toPlayer.id) {
      throw new Error("對方不再擁有部分地契");
    }
  }

  await db
    .update(players)
    .set({
      cash: fromPlayer.cash - offer.offerCash + offer.requestCash,
      outOfJailCards: fromPlayer.outOfJailCards - offerCards + requestCards,
    })
    .where(eq(players.id, fromPlayer.id));

  await db
    .update(players)
    .set({
      cash: toPlayer.cash - offer.requestCash + offer.offerCash,
      outOfJailCards: toPlayer.outOfJailCards - requestCards + offerCards,
    })
    .where(eq(players.id, toPlayer.id));

  for (const idx of offerProps) {
    await db
      .update(properties)
      .set({ ownerPlayerId: toPlayer.id })
      .where(eq(properties.id, `${offer.roomId}_${idx}`));
  }
  for (const idx of requestProps) {
    await db
      .update(properties)
      .set({ ownerPlayerId: fromPlayer.id })
      .where(eq(properties.id, `${offer.roomId}_${idx}`));
  }

  await db
    .update(tradeOffers)
    .set({ status: "accepted" })
    .where(eq(tradeOffers.id, offer.id));

  await addGameLog(
    offer.roomId,
    `🤝 ${fromPlayer.name} 與 ${toPlayer.name} 達成交易${offer.note ? `（${offer.note}）` : ""}。`,
    fromPlayer.id,
    "info"
  );

  await trySettleDebt(offer.roomId, fromPlayer.id);
  await trySettleDebt(offer.roomId, toPlayer.id);
}

/* ==========================================================
 * 破產結算（強制）：資產轉予債權人並收取抵押地 10% 轉手費，
 * 或全數歸還銀行。
 * ========================================================== */
export async function declareBankruptcy(
  roomId: string,
  playerId: string,
  creditorId: string | null,
  reason?: string
) {
  const [payer] = await db.select().from(players).where(eq(players.id, playerId));
  if (!payer || payer.isBankrupt) return;

  await db
    .update(players)
    .set({
      isBankrupt: true,
      cash: 0,
      bankruptToPlayerId: creditorId || null,
    })
    .where(eq(players.id, playerId));

  const owned = await db
    .select()
    .from(properties)
    .where(
      and(eq(properties.roomId, roomId), eq(properties.ownerPlayerId, playerId))
    );

  const reasonText = reason ? `因${reason}` : "";

  if (creditorId) {
    const [creditor] = await db
      .select()
      .from(players)
      .where(eq(players.id, creditorId));

    let fee = 0;
    for (const p of owned) {
      const tile = getTile(p.tileIndex);
      const mv = tile.mortgage || Math.floor((tile.price || 0) / 2);
      if (p.isMortgaged) fee += getTransferFee(mv);
      await db
        .update(properties)
        .set({ ownerPlayerId: creditorId })
        .where(eq(properties.id, p.id));
    }

    if (creditor) {
      const cashGain = Math.max(0, payer.cash);
      await db
        .update(players)
        .set({
          cash: sql`${players.cash} + ${cashGain} - ${fee}`,
          outOfJailCards: sql`${players.outOfJailCards} + ${payer.outOfJailCards}`,
          monsterCards: sql`${players.monsterCards} + ${payer.monsterCards}`,
        })
        .where(eq(players.id, creditorId));
    }

    await addGameLog(
      roomId,
      `☠️ ${payer.name} ${reasonText}無力償還，宣布破產！${owned.length} 處資產由 ${
        creditor?.name || "對手"
      } 接管${fee > 0 ? `（抵押地須繳 10% 轉手費 $${fee}）` : ""}。`,
      playerId,
      "bankruptcy"
    );
  } else {
    let houseDelta = 0;
    let hotelDelta = 0;
    for (const p of owned) {
      houseDelta += p.houses;
      hotelDelta += p.hasHotel ? 1 : 0;
      await db
        .update(properties)
        .set({
          ownerPlayerId: null,
          houses: 0,
          hasHotel: false,
          isMortgaged: false,
        })
        .where(eq(properties.id, p.id));
    }
    await db
      .update(rooms)
      .set({
        bankHouses: sql`${rooms.bankHouses} + ${houseDelta}`,
        bankHotels: sql`${rooms.bankHotels} + ${hotelDelta}`,
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `☠️ ${payer.name} ${reasonText}無力償還，向銀行宣布破產！${owned.length} 處地契全數歸還銀行。`,
      playerId,
      "bankruptcy"
    );
  }

  await checkForWinner(roomId);
}

/* ==========================================================
 * 強制清償：拆樓（回收半價）→ 抵押地契 → 仍不足即破產。
 * 用於「被推前一格須照價交租」等必須即時結算的情況。
 * ========================================================== */
export async function forceSettlePayment(
  roomId: string,
  payerId: string,
  creditorId: string | null,
  amount: number,
  reason: string
): Promise<boolean> {
  if (amount <= 0) return true;

  const [payer] = await db.select().from(players).where(eq(players.id, payerId));
  if (!payer || payer.isBankrupt) return false;

  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  let cash = payer.cash;

  // 現金足夠：直接付款
  if (cash >= amount) {
    await db
      .update(players)
      .set({ cash: cash - amount })
      .where(eq(players.id, payerId));
    if (creditorId) {
      await db
        .update(players)
        .set({ cash: sql`${players.cash} + ${amount}` })
        .where(eq(players.id, creditorId));
    }
    return true;
  }

  let houseDelta = 0;
  let hotelDelta = 0;

  // 1) 拆樓，回收房價一半
  const owned = await db
    .select()
    .from(properties)
    .where(
      and(eq(properties.roomId, roomId), eq(properties.ownerPlayerId, payerId))
    );

  for (const p of owned) {
    const tile = getTile(p.tileIndex);
    const refund = Math.floor((tile.houseCost || 0) / 2);
    if (refund <= 0) continue;

    let houses = p.houses;
    let hasHotel = p.hasHotel;
    let touched = false;

    while (cash < amount && (hasHotel || houses > 0)) {
      if (hasHotel) {
        hasHotel = false;
        const give = Math.min(4, Math.max(0, (room?.bankHouses ?? 0) + houseDelta));
        houses = give;
        houseDelta -= give;
        hotelDelta += 1;
      } else {
        houses -= 1;
        houseDelta += 1;
      }
      cash += refund;
      touched = true;
    }

    if (touched) {
      await db
        .update(properties)
        .set({ houses, hasHotel })
        .where(eq(properties.id, p.id));
      await addGameLog(
        roomId,
        `🏚️ ${payer.name} 為籌措${reason}，被強制拆走【${tile.name}】的建物，回收半價建費 $${refund}／間。`,
        payerId,
        "build"
      );
    }
    if (cash >= amount) break;
  }

  // 2) 抵押地契
  if (cash < amount) {
    const owned2 = await db
      .select()
      .from(properties)
      .where(
        and(eq(properties.roomId, roomId), eq(properties.ownerPlayerId, payerId))
      );

    for (const p of owned2) {
      if (p.isMortgaged) continue;
      const tile = getTile(p.tileIndex);
      const mv = tile.mortgage || Math.floor((tile.price || 0) / 2);

      houseDelta += p.houses;
      hotelDelta += p.hasHotel ? 1 : 0;

      await db
        .update(properties)
        .set({ isMortgaged: true, houses: 0, hasHotel: false })
        .where(eq(properties.id, p.id));

      cash += mv;
      await addGameLog(
        roomId,
        `📑 ${payer.name} 為籌措${reason}，被強制抵押【${tile.name}】取得 $${mv}。`,
        payerId,
        "buy"
      );
      if (cash >= amount) break;
    }
  }

  if (houseDelta !== 0 || hotelDelta !== 0) {
    await db
      .update(rooms)
      .set({
        bankHouses: sql`${rooms.bankHouses} + ${houseDelta}`,
        bankHotels: sql`${rooms.bankHotels} + ${hotelDelta}`,
      })
      .where(eq(rooms.id, roomId));
  }

  // 3) 籌足即付清
  if (cash >= amount) {
    await db
      .update(players)
      .set({ cash: cash - amount })
      .where(eq(players.id, payerId));
    if (creditorId) {
      await db
        .update(players)
        .set({ cash: sql`${players.cash} + ${amount}` })
        .where(eq(players.id, creditorId));
    }
    await addGameLog(
      roomId,
      `✅ ${payer.name} 已籌足並繳清${reason} $${amount}。`,
      payerId,
      "rent"
    );
    return true;
  }

  // 4) 拆樓押地後仍不足 → 破產
  await declareBankruptcy(roomId, payerId, creditorId, reason);
  return false;
}

/* ==========================================================
 * 同格不可共存：原本停留該格的棋子被推前一格；
 * 若被推到的格已被買下（且未抵押），該玩家須照價交租。
 * 監獄格（10）豁免，並限制連鎖深度避免無限遞迴。
 * ========================================================== */
export async function resolveTileCrowding(
  roomId: string,
  tileIndex: number,
  arrivingPlayerId: string,
  depth = 0
) {
  if (tileIndex === 10 || depth > 8) return;

  const occupants = await db
    .select()
    .from(players)
    .where(
      and(
        eq(players.roomId, roomId),
        eq(players.position, tileIndex),
        eq(players.isBankrupt, false)
      )
    );

  const others = occupants.filter((p) => p.id !== arrivingPlayerId);
  if (others.length === 0) return;

  const [arriver] = await db
    .select()
    .from(players)
    .where(eq(players.id, arrivingPlayerId));
  const arriverName = arriver?.name || "對手";

  for (const occ of others) {
    const from = tileIndex;
    const next = (from + 1) % 40;
    const wrapped = next < from;

    let cash = occ.cash;
    let laps = occ.lapsCompleted;
    if (wrapped) {
      cash += 200;
      laps += 1;
    }

    await db
      .update(players)
      .set({ position: next, cash, lapsCompleted: laps })
      .where(eq(players.id, occ.id));

    await addGameLog(
      roomId,
      `🚶 同格不可共存！${occ.name} 原本停留於【${getTile(from).name}】，被 ${arriverName} 推前一格至【${
        getTile(next).name
      }】${wrapped ? "（途經起點，領取 $200）" : ""}`,
      occ.id,
      "info"
    );

    // 連鎖：被推到的格若同樣有人，繼續推前
    await resolveTileCrowding(roomId, next, occ.id, depth + 1);

    // 被推前一格後，照擲骰前行一樣完整處理該格：
    // 抽咭／付款／買地／起屋／入獄／交租等
    await resolvePushLanding(roomId, occ.id, next, depth);
  }
}

/* ==========================================================
 * 抽卡（供被推前的玩家使用，與主流程共用同一牌疊）
 * ========================================================== */
export async function drawCardFromDeck(
  roomId: string,
  type: "chance" | "community"
): Promise<CardData | null> {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return null;

  const deck = (type === "chance" ? room.chanceDeck : room.communityDeck) || [];
  let currentDeck = [...deck];
  const size = type === "chance" ? CHANCE_DECK_SIZE : COMMUNITY_DECK_SIZE;
  if (currentDeck.length === 0) {
    currentDeck = shuffleArray(Array.from({ length: size }, (_, i) => i));
  }

  const cardIndex = currentDeck.shift();
  if (cardIndex === undefined) return null;
  currentDeck.push(cardIndex);

  await db
    .update(rooms)
    .set(
      type === "chance"
        ? { chanceDeck: currentDeck }
        : { communityDeck: currentDeck }
    )
    .where(eq(rooms.id, roomId));

  const pool = type === "chance" ? CHANCE_CARDS : COMMUNITY_CARDS;
  return pool.find((c) => c.id === cardIndex) || null;
}

/* ==========================================================
 * 被推前一格：完整結算所踏到的格位
 * （抽咭、繳稅、交租、買地、起屋、入獄、免費泊車等）
 * AI 即時自動決定；人類玩家買地／起屋決定存入 pendingDecision，
 * 不會阻塞當前回合玩家的行動。
 * ========================================================== */
export async function resolvePushLanding(
  roomId: string,
  playerId: string,
  tileIndex: number,
  depth = 0
) {
  if (depth > 6) return;

  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player || player.isBankrupt) return;

  const tile = getTile(tileIndex);
  const propMap = await getPropertiesMap(roomId);
  const prop = propMap[tileIndex];

  // 每次新的落格，先清掉舊的待決事項
  await db
    .update(players)
    .set({ pendingDecision: null })
    .where(eq(players.id, playerId));

  const pushPrefix = `🚶 被推前的 ${player.name}`;

  // ---- 特殊格 ----
  if (tile.specialType === "go") return; // 途經起點已在推移時發放 $200

  if (tile.specialType === "jail") {
    // 規則：踏中「探監」要付 $50 給坐監的玩家
    await payJailVisitFee(roomId, playerId);
    return;
  }

  if (tile.specialType === "parking") {
    await addGameLog(
      roomId,
      `${pushPrefix} 到達【${tile.name}】，免費泊車，無事發生。`,
      playerId,
      "info"
    );
    return;
  }

  if (tile.specialType === "go_to_jail") {
    await db
      .update(players)
      .set({ position: 10, inJail: true, jailTurns: 0, pendingDecision: null })
      .where(eq(players.id, playerId));
    await addGameLog(
      roomId,
      `${pushPrefix} 被推到【前往入獄】，即時入獄！不得經過起點，不得領取 $200。`,
      playerId,
      "jail"
    );
    return;
  }

  if (tile.specialType === "tax" || tile.specialType === "luxury_tax") {
    const amount = tile.specialType === "tax" ? 200 : 100;
    await addGameLog(
      roomId,
      `${pushPrefix} 被推到【${tile.name}】，須繳付稅款 $${amount}。`,
      playerId,
      "info"
    );
    await forceSettlePayment(
      roomId,
      playerId,
      null,
      amount,
      `被推前踏入【${tile.name}】須繳付的稅款`
    );
    return;
  }

  // ---- 機會卡 / 公益福利卡 ----
  if (tile.specialType === "chance" || tile.specialType === "community") {
    const type = tile.specialType === "chance" ? "chance" : "community";
    const card = await drawCardFromDeck(roomId, type);
    if (!card) return;

    if (isRetainableCardAction(card.action)) {
      await addGameLog(
        roomId,
        `🎴 ${pushPrefix} 被推到【${tile.name}】，抽中了一張可保留的神秘功能咭並悄悄收藏！`,
        playerId,
        "card"
      );
    } else {
      await addGameLog(
        roomId,
        `🎴 ${pushPrefix} 被推到【${tile.name}】，須抽一張${
          type === "chance" ? "機會卡" : "公益福利卡"
        }並照做：${card.title} — ${card.description}`,
        playerId,
        "card"
      );
    }

    await applyCardToPushedPlayer(roomId, playerId, card, depth);
    return;
  }

  // ---- 地產 / 車站 / 公用事業 ----
  if (tile.type === "property" || tile.type === "station" || tile.type === "utility") {
    // (A) 未被購買 → 可決定是否購入
    if (!prop || !prop.ownerPlayerId) {
      if (!tile.price) return;

      // 首圈不能買地
      if ((player.lapsCompleted || 0) < 1) {
        await addGameLog(
          roomId,
          `${pushPrefix} 被推到無主地【${tile.name}】，但第一個圈不能買地，只能跳過。`,
          playerId,
          "buy"
        );
        return;
      }

      if (player.isAi) {
        if (player.cash >= tile.price + 100) {
          await db
            .update(players)
            .set({ cash: player.cash - tile.price })
            .where(eq(players.id, playerId));
          await db
            .insert(properties)
            .values({
              id: `${roomId}_${tileIndex}`,
              roomId,
              tileIndex,
              ownerPlayerId: playerId,
              houses: 0,
              hasHotel: false,
              isMortgaged: false,
            })
            .onConflictDoUpdate({
              target: properties.id,
              set: { ownerPlayerId: playerId },
            });
          await addGameLog(
            roomId,
            `🤖 ${pushPrefix} 被推到【${tile.name}】，即以 $${tile.price} 購入！`,
            playerId,
            "buy"
          );
        } else {
          await addGameLog(
            roomId,
            `🤖 ${pushPrefix} 被推到【${tile.name}】，資金不足而放棄購買。`,
            playerId,
            "buy"
          );
        }
        return;
      }

      // 人類玩家：存入待決事項，隨時可自行決定，不阻塞別人回合
      await db
        .update(players)
        .set({
          pendingDecision: {
            type: "buy",
            tileIndex,
            amount: tile.price,
            reason: `被推前一格後踏入無主地【${tile.name}】，可決定是否購入`,
          },
        })
        .where(eq(players.id, playerId));

      await addGameLog(
        roomId,
        `🏬 ${pushPrefix} 被推到無主地【${tile.name}】（售價 $${tile.price}），請於操作列決定購入或放棄。`,
        playerId,
        "buy"
      );
      return;
    }

    // (B) 踏中自己已買的地方 → 可起一層樓
    if (prop.ownerPlayerId === playerId) {
      const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
      const buildable =
        tile.type === "property" &&
        !!tile.houseCost &&
        !prop.isMortgaged &&
        !prop.hasHotel &&
        player.cash >= (tile.houseCost || 0) &&
        ((prop.houses < 4 && (room?.bankHouses ?? 0) > 0) ||
          (prop.houses === 4 && (room?.bankHotels ?? 0) > 0));

      if (!buildable) {
        await addGameLog(
          roomId,
          `${pushPrefix} 被推到自己名下的【${tile.name}】。`,
          playerId,
          "info"
        );
        return;
      }

      if (player.isAi) {
        if (player.cash >= (tile.houseCost || 0) + 200) {
          await buildOneUnitForPlayer(roomId, playerId, tileIndex);
        }
        return;
      }

      await db
        .update(players)
        .set({
          pendingDecision: {
            type: "build",
            tileIndex,
            amount: tile.houseCost || 0,
            reason: `被推前一格後踏中自己名下的【${tile.name}】，可起一層樓`,
          },
        })
        .where(eq(players.id, playerId));

      await addGameLog(
        roomId,
        `🏗️ ${pushPrefix} 被推到自己名下的【${tile.name}】，可選擇起一層樓（建費 $${tile.houseCost}）。`,
        playerId,
        "build"
      );
      return;
    }

    // (C) 他人物業 → 照價交租（抵押中則不收租）
    if (prop.isMortgaged) {
      await addGameLog(
        roomId,
        `${pushPrefix} 被推到【${tile.name}】，該地已抵押，無需交租。`,
        playerId,
        "rent"
      );
      return;
    }

    const { rent } = calculateRent(tileIndex, propMap, 7);
    if (rent <= 0) return;

    const [owner] = await db
      .select()
      .from(players)
      .where(eq(players.id, prop.ownerPlayerId));

    // 陷害咭規則：業主坐牢期間不能收租
    if (owner?.inJail) {
      await addGameLog(
        roomId,
        `🚫 業主 ${owner.name} 正在坐牢，不能收租！${pushPrefix} 踏中【${tile.name}】無需付款。`,
        playerId,
        "rent"
      );
      return;
    }

    await addGameLog(
      roomId,
      `💸 ${pushPrefix} 被推到 ${owner?.name || "對手"} 的【${tile.name}】，須照價交租 $${rent}！`,
      playerId,
      "rent"
    );

    // 被罰付租可用嫁禍咭轉嫁
    await applyPenalty(
      roomId,
      playerId,
      {
        kind: "cash",
        amount: rent,
        creditorId: prop.ownerPlayerId,
        label: `踏中【${tile.name}】須繳付的租金 $${rent}`,
      },
      true
    );
  }
}

/* 起一層樓／升級酒店（供被推前的玩家與待決事項使用） */
export async function buildOneUnitForPlayer(
  roomId: string,
  playerId: string,
  tileIndex: number
): Promise<{ ok: boolean; error?: string }> {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!player || !room) return { ok: false, error: "找不到玩家或房間" };

  const tile = getTile(tileIndex);
  if (tile.type !== "property" || !tile.houseCost) {
    return { ok: false, error: "該土地不可起樓" };
  }

  const propRows = await db
    .select()
    .from(properties)
    .where(and(eq(properties.roomId, roomId), eq(properties.tileIndex, tileIndex)));
  const prop = propRows[0];
  if (!prop || prop.ownerPlayerId !== playerId) {
    return { ok: false, error: "你不是該物業的業主" };
  }
  if (prop.isMortgaged) return { ok: false, error: "該物業已抵押，無法起樓" };
  if (prop.hasHotel) return { ok: false, error: "該物業已是酒店（最高等級）" };
  if (player.cash < tile.houseCost) return { ok: false, error: "資金不足支付建樓費用" };

  const upgrading = prop.houses >= 4;
  // 規則：已取消可建房屋及酒店上限，銀行物資無限供應

  await db
    .update(players)
    .set({ cash: player.cash - tile.houseCost, pendingDecision: null })
    .where(eq(players.id, playerId));

  if (upgrading) {
    await db
      .update(properties)
      .set({ houses: 0, hasHotel: true })
      .where(eq(properties.id, prop.id));
    await db
      .update(rooms)
      .set({
        bankHouses: room.bankHouses + 4,
        bankHotels: room.bankHotels - 1,
        version: sql`${rooms.version} + 1`,
      })
      .where(eq(rooms.id, roomId));
    await addGameLog(
      roomId,
      `🏨 ${player.name} 在【${tile.name}】升級為酒店（花费 $${tile.houseCost}，歸還 4 間房屋至銀行）。`,
      playerId,
      "build"
    );
  } else {
    await db
      .update(properties)
      .set({ houses: prop.houses + 1 })
      .where(eq(properties.id, prop.id));
    await db
      .update(rooms)
      .set({
        bankHouses: room.bankHouses - 1,
        version: sql`${rooms.version} + 1`,
      })
      .where(eq(rooms.id, roomId));
    await addGameLog(
      roomId,
      `🏗️ ${player.name} 在【${tile.name}】起了一層樓（第 ${prop.houses + 1} 間，花费 $${tile.houseCost}）。`,
      playerId,
      "build"
    );
  }

  return { ok: true };
}

/* 被推前的玩家抽到卡片時，照卡片指示即時執行 */
async function applyCardToPushedPlayer(
  roomId: string,
  playerId: string,
  card: CardData,
  depth: number
) {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player || player.isBankrupt) return;

  const moveTo = async (target: number, label: string) => {
    const oldPos = player.position;
    let cash = player.cash;
    let laps = player.lapsCompleted || 0;
    if (target < oldPos) {
      cash += 200;
      laps += 1;
      await addGameLog(
        roomId,
        `💰 ${player.name} ${label} 途經起點，領取 $200！（已完成 ${laps} 圈${laps === 1 ? "，現在起可以買地" : ""}）`,
        playerId,
        "info"
      );
    }
    await db
      .update(players)
      .set({ position: target, cash, lapsCompleted: laps })
      .where(eq(players.id, playerId));
    await addGameLog(
      roomId,
      `🎴 ${player.name} ${label} 被卡片送到【${getTile(target).name}】。`,
      playerId,
      "card"
    );
    await resolveTileCrowding(roomId, target, playerId, depth + 1);
    await resolvePushLanding(roomId, playerId, target, depth + 1);
  };

  switch (card.action) {
    case "advance_go": {
      const laps = (player.lapsCompleted || 0) + 1;
      await db
        .update(players)
        .set({ position: 0, cash: player.cash + 200, lapsCompleted: laps })
        .where(eq(players.id, playerId));
      await addGameLog(
        roomId,
        `🎯 ${player.name} 依卡前進至起點，領取 $200！（已完成 ${laps} 圈）`,
        playerId,
        "card"
      );
      return;
    }

    case "advance_tile": {
      await moveTo(card.targetIndex ?? 0, "依機會卡");
      return;
    }

    case "nearest_station": {
      const stations = COLOR_GROUPS.station;
      const curr = player.position;
      const target = stations.find((s) => s > curr) ?? stations[0];
      await moveTo(target, "依機會卡（最近火車站）");
      return;
    }

    case "nearest_utility": {
      const utils = COLOR_GROUPS.utility;
      const curr = player.position;
      const target = utils.find((u) => u > curr) ?? utils[0];
      await moveTo(target, "依機會卡（最近公用事業）");
      return;
    }

    case "go_back": {
      const target = (player.position - (card.steps || 3) + 40) % 40;
      await db
        .update(players)
        .set({ position: target })
        .where(eq(players.id, playerId));
      await addGameLog(
        roomId,
        `🔙 ${player.name} 依卡後退 ${card.steps || 3} 步至【${getTile(target).name}】。`,
        playerId,
        "card"
      );
      await resolveTileCrowding(roomId, target, playerId, depth + 1);
      await resolvePushLanding(roomId, playerId, target, depth + 1);
      return;
    }

    case "collect": {
      const amt = card.amount || 0;
      await db
        .update(players)
        .set({ cash: sql`${players.cash} + ${amt}` })
        .where(eq(players.id, playerId));
      await addGameLog(roomId, `💵 ${player.name} 依卡獲得 $${amt}。`, playerId, "card");
      return;
    }

    case "pay": {
      const amt = card.amount || 0;
      await forceSettlePayment(roomId, playerId, null, amt, "依卡片須繳付的款項");
      return;
    }

    case "get_out_of_jail": {
      await db
        .update(players)
        .set({ outOfJailCards: sql`${players.outOfJailCards} + 1` })
        .where(eq(players.id, playerId));
      return;
    }

    case "get_monster_card": {
      await db
        .update(players)
        .set({ monsterCards: sql`${players.monsterCards} + 1` })
        .where(eq(players.id, playerId));
      return;
    }

    case "go_to_jail": {
      await db
        .update(players)
        .set({ position: 10, inJail: true, jailTurns: 0, pendingDecision: null })
        .where(eq(players.id, playerId));
      await addGameLog(
        roomId,
        `🚨 ${player.name} 依卡【即時入獄】，不得經過起點，不得領取 $200！`,
        playerId,
        "jail"
      );
      return;
    }

    case "repairs": {
      const propMap = await getPropertiesMap(roomId);
      let houses = 0;
      let hotels = 0;
      for (const p of Object.values(propMap)) {
        if (p.ownerPlayerId !== playerId) continue;
        if (p.hasHotel) hotels += 1;
        else houses += p.houses;
      }
      const cost = houses * (card.perHouse || 0) + hotels * (card.perHotel || 0);
      if (cost <= 0) {
        await addGameLog(
          roomId,
          `🔧 ${player.name} 名下無建物，維修費 $0。`,
          playerId,
          "card"
        );
        return;
      }
      await addGameLog(
        roomId,
        `🔨 ${player.name} 依卡須付維修費：${houses} 屋 x $${card.perHouse} + ${hotels} 酒店 x $${card.perHotel} = $${cost}`,
        playerId,
        "card"
      );
      await forceSettlePayment(roomId, playerId, null, cost, "依卡片須繳付的維修費");
      return;
    }

    case "pay_each_player": {
      const amt = card.amount || 0;
      const others = await db
        .select()
        .from(players)
        .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));
      const recipients = others.filter((p) => p.id !== playerId);
      const total = amt * recipients.length;
      if (total <= 0) return;
      await forceSettlePayment(roomId, playerId, null, total, "依卡片須派給每位玩家的禮遇");
      for (const r of recipients) {
        await db
          .update(players)
          .set({ cash: sql`${players.cash} + ${amt}` })
          .where(eq(players.id, r.id));
      }
      await addGameLog(
        roomId,
        `🎁 ${player.name} 依卡向每位玩家派發 $${amt}（共 $${total}）。`,
        playerId,
        "card"
      );
      return;
    }

    case "collect_from_each_player": {
      const amt = card.amount || 0;
      const others = await db
        .select()
        .from(players)
        .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));
      const payers = others.filter((p) => p.id !== playerId);
      let total = 0;
      for (const payer of payers) {
        const take = Math.min(amt, Math.max(0, payer.cash));
        if (take <= 0) continue;
        await db
          .update(players)
          .set({ cash: payer.cash - take })
          .where(eq(players.id, payer.id));
        total += take;
      }
      await db
        .update(players)
        .set({ cash: sql`${players.cash} + ${total}` })
        .where(eq(players.id, playerId));
      await addGameLog(
        roomId,
        `🎉 ${player.name} 依卡向每位玩家收取 $${amt}（實收 $${total}）。`,
        playerId,
        "card"
      );
      return;
    }

    case "disaster": {
      await executeDisaster(roomId, playerId);
      return;
    }

    case "equalize_wealth": {
      await executeEqualizeWealth(roomId, playerId);
      return;
    }

    case "hold_level_poverty":
    case "hold_roadblock":
    case "hold_scapegoat":
    case "hold_swap":
    case "hold_angel":
    case "hold_steal":
    case "hold_frame":
    case "hold_turtle": {
      if (card.holdKey) {
        await addHeldCard(roomId, playerId, card.holdKey, true);
      }
      return;
    }
  }
}

/* ==========================================================
 * 收藏咭管理（怪獸／通行證沿用專用欄位，其餘存入 heldCards）
 * ========================================================== */
export function heldCount(player: any, key: HeldCardKey): number {
  if (!player) return 0;
  if (key === "monster") return player.monsterCards || 0;
  if (key === "jail_pass") return player.outOfJailCards || 0;
  return (player.heldCards || {})[key] || 0;
}

export function totalHeldCards(player: any): number {
  if (!player) return 0;
  const extra = Object.values((player.heldCards || {}) as Record<string, number>).reduce(
    (sum, n) => sum + (n || 0),
    0
  );
  return (player.monsterCards || 0) + (player.outOfJailCards || 0) + extra;
}

function heldUpdate(player: any, key: HeldCardKey, delta: number) {
  if (key === "monster") {
    return { monsterCards: Math.max(0, (player.monsterCards || 0) + delta) };
  }
  if (key === "jail_pass") {
    return { outOfJailCards: Math.max(0, (player.outOfJailCards || 0) + delta) };
  }
  const held: Record<string, number> = { ...((player.heldCards || {}) as Record<string, number>) };
  held[key] = Math.max(0, (held[key] || 0) + delta);
  if (held[key] === 0) delete held[key];
  return { heldCards: held };
}

export async function addHeldCard(
  roomId: string,
  playerId: string,
  key: HeldCardKey,
  silentLog = false
) {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player) return;
  await db.update(players).set(heldUpdate(player, key, 1)).where(eq(players.id, playerId));
  if (!silentLog) {
    // 不向其他玩家公開可保留咭牌名稱
    await addGameLog(
      roomId,
      `🎴 ${player.name} 將一張神秘功能咭收入咭庫！`,
      playerId,
      "card"
    );
  }
}

export async function consumeHeldCard(playerId: string, key: HeldCardKey) {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player) return false;
  if (heldCount(player, key) <= 0) return false;
  await db.update(players).set(heldUpdate(player, key, -1)).where(eq(players.id, playerId));
  return true;
}

/* ==========================================================
 * 處罰結算（支援嫁禍咭攔截）
 * ========================================================== */
export type Penalty =
  | { kind: "cash"; amount: number; creditorId: string | null; label: string }
  | { kind: "jail"; label: string }
  | { kind: "level_poverty"; actorId: string; label: string };

export async function applyPenalty(
  roomId: string,
  victimId: string,
  penalty: Penalty,
  allowScapegoat = true
) {
  const [victim] = await db.select().from(players).where(eq(players.id, victimId));
  if (!victim || victim.isBankrupt) return;

  // 嫁禍咭：被罰時可改由其他玩家代罰
  if (allowScapegoat && heldCount(victim, "scapegoat") > 0) {
    const others = await db
      .select()
      .from(players)
      .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));
    const candidates = others.filter((p) => p.id !== victimId);
    if (candidates.length > 0) {
      if (victim.isAi) {
        const severe =
          penalty.kind === "jail" ||
          (penalty.kind === "cash" && penalty.amount > victim.cash * 0.4) ||
          penalty.kind === "level_poverty";
        if (severe) {
          const target = candidates[Math.floor(Math.random() * candidates.length)];
          await consumeHeldCard(victimId, "scapegoat");
          await addGameLog(
            roomId,
            `🎭 ${victim.name} 使用【嫁禍咭】！把「${penalty.label}」轉嫁給 ${target.name} 代罰！`,
            victimId,
            "card"
          );
          await applyPenalty(roomId, target.id, penalty, false);
          return;
        }
      } else {
        await db
          .update(players)
          .set({
            pendingDecision: {
              type: "scapegoat",
              reason: `你被要求「${penalty.label}」，可使用嫁禍咭改由其他玩家代罰`,
              penalty,
            },
          })
          .where(eq(players.id, victimId));
        await addGameLog(
          roomId,
          `🎭 ${victim.name} 持有【嫁禍咭】，可決定是否把「${penalty.label}」轉嫁他人。`,
          victimId,
          "card"
        );
        return;
      }
    }
  }

  await executePenalty(roomId, victimId, penalty);
}

async function executePenalty(roomId: string, victimId: string, penalty: Penalty) {
  const [victim] = await db.select().from(players).where(eq(players.id, victimId));
  if (!victim || victim.isBankrupt) return;

  if (penalty.kind === "cash") {
    await forceSettlePayment(
      roomId,
      victimId,
      penalty.creditorId,
      penalty.amount,
      penalty.label
    );
    return;
  }

  if (penalty.kind === "jail") {
    await db
      .update(players)
      .set({ position: 10, inJail: true, jailTurns: 0, pendingDecision: null })
      .where(eq(players.id, victimId));
    await addGameLog(
      roomId,
      `🚨 ${victim.name} ${penalty.label}，即時入獄！不得經過起點，不得領取 $200。`,
      victimId,
      "jail"
    );
    return;
  }

  if (penalty.kind === "level_poverty") {
    await executeLevelPoverty(roomId, penalty.actorId, victimId);
  }
}

export async function resolveScapegoat(
  roomId: string,
  playerId: string,
  accept: boolean,
  targetPlayerId?: string
) {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player) return { ok: false, error: "找不到玩家" };
  const decision = player.pendingDecision as any;
  if (!decision || decision.type !== "scapegoat" || !decision.penalty) {
    return { ok: false, error: "沒有待處理的嫁禍決定" };
  }
  const penalty = decision.penalty as Penalty;

  await db
    .update(players)
    .set({ pendingDecision: null })
    .where(eq(players.id, playerId));

  if (!accept) {
    await addGameLog(roomId, `🙂 ${player.name} 選擇自行承擔「${penalty.label}」。`, playerId, "info");
    await executePenalty(roomId, playerId, penalty);
    return { ok: true };
  }

  if (heldCount(player, "scapegoat") <= 0) {
    return { ok: false, error: "你已沒有嫁禍咭" };
  }
  const [target] = await db.select().from(players).where(eq(players.id, targetPlayerId || ""));
  if (!target || target.isBankrupt || target.id === playerId) {
    return { ok: false, error: "請選擇有效的代罰玩家" };
  }

  await consumeHeldCard(playerId, "scapegoat");
  await addGameLog(
    roomId,
    `🎭 ${player.name} 使用【嫁禍咭】！把「${penalty.label}」轉嫁給 ${target.name} 代罰！`,
    playerId,
    "card"
  );
  await applyPenalty(roomId, target.id, penalty, false);
  return { ok: true };
}

/* ==========================================================
 * 各功能咭效果
 * ========================================================== */

/** 天災咭：隨機一種顏色街道，全部房屋清除 */
export async function executeDisaster(roomId: string, actorId: string) {
  const streetGroups = Object.keys(COLOR_GROUPS).filter(
    (g) => g !== "station" && g !== "utility"
  ) as Array<keyof typeof COLOR_GROUPS>;

  const propMap = await getPropertiesMap(roomId);
  const withBuildings = streetGroups.filter((g) =>
    (COLOR_GROUPS[g] as number[]).some((idx) => {
      const p = propMap[idx];
      return p && (p.houses > 0 || p.hasHotel);
    })
  );

  if (withBuildings.length === 0) {
    await addGameLog(roomId, "🌪️ 天災咭：目前地圖上沒有任何房屋，天災無損建物。", actorId, "card");
    return;
  }

  const group = withBuildings[Math.floor(Math.random() * withBuildings.length)];
  const groupTiles = COLOR_GROUPS[group] as number[];
  const [actor] = await db.select().from(players).where(eq(players.id, actorId));

  let cleared = 0;
  let houseDelta = 0;
  let hotelDelta = 0;

  for (const idx of groupTiles) {
    const p = propMap[idx];
    if (!p || (!p.hasHotel && p.houses <= 0)) continue;
    if (p.hasHotel) hotelDelta += 1;
    houseDelta += p.houses;
    cleared += p.hasHotel ? 5 : p.houses;
    await db
      .update(properties)
      .set({ houses: 0, hasHotel: false })
      .where(eq(properties.id, `${roomId}_${idx}`));
  }

  await db
    .update(rooms)
    .set({
      bankHouses: sql`${rooms.bankHouses} + ${houseDelta}`,
      bankHotels: sql`${rooms.bankHotels} + ${hotelDelta}`,
      version: sql`${rooms.version} + 1`,
    })
    .where(eq(rooms.id, roomId));

  const groupName = groupTiles.map((i) => BOARD_TILES[i].name).join("、");
  await addGameLog(
    roomId,
    `🌪️ 天災咭！隨機選中【${groupName}】整條路段，共 ${cleared} 級建物被徹底清除（歸還銀行，業主不獲賠償）！`,
    actorId,
    "card"
  );
}

/** 均富咭：所有玩家現金集中後平均分配 */
export async function executeEqualizeWealth(roomId: string, actorId: string) {
  const all = await db
    .select()
    .from(players)
    .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));
  if (all.length === 0) return;

  const pool = all.reduce((sum, p) => sum + Math.max(0, p.cash), 0);
  const share = Math.floor(pool / all.length);
  const remainder = pool - share * all.length;
  const [actor] = await db.select().from(players).where(eq(players.id, actorId));

  for (const p of all) {
    const extra = p.id === actorId ? remainder : 0;
    await db
      .update(players)
      .set({ cash: share + extra })
      .where(eq(players.id, p.id));
  }

  await addGameLog(
    roomId,
    `⚖️ 均富咭！所有玩家現金（共 $${pool}）已平均分配，每人 $${share}${
      remainder > 0 ? `（餘 $${remainder} 歸抽中者 ${actor?.name || ""}）` : ""
    }。`,
    actorId,
    "card"
  );
}

/** 均貧咭：指定玩家所有現金平均分給所有玩家 */
export async function executeLevelPoverty(roomId: string, actorId: string, victimId: string) {
  const [victim] = await db.select().from(players).where(eq(players.id, victimId));
  if (!victim || victim.isBankrupt) return;

  const all = await db
    .select()
    .from(players)
    .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));
  const pool = Math.max(0, victim.cash);
  const n = all.length || 1;
  const share = Math.floor(pool / n);
  const remainder = pool - share * n;

  await db.update(players).set({ cash: 0 }).where(eq(players.id, victimId));

  for (const p of all) {
    const extra = p.id === actorId ? remainder : 0;
    await db
      .update(players)
      .set({ cash: sql`${players.cash} + ${share + extra}` })
      .where(eq(players.id, p.id));
  }

  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  await addGameLog(
    roomId,
    `🪙 均貧咭！${actor?.name || "玩家"} 指定 ${victim.name}，其所有現金 $${pool} 已平均分給 ${n} 位玩家（每人 $${share}${
      remainder > 0 ? `，餘 $${remainder} 歸使用者` : ""
    }）。`,
    actorId,
    "card"
  );
}

/** 天使咭：指定同色路段所有房屋免費加蓋一級 */
export async function executeAngel(roomId: string, actorId: string, group: string) {
  const groupTiles = (COLOR_GROUPS as any)[group] as number[] | undefined;
  if (!groupTiles) return { ok: false, error: "無效的路段" };

  const propMap = await getPropertiesMap(roomId);
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  let upgraded = 0;
  let houseDelta = 0;
  let hotelDelta = 0;

  for (const idx of groupTiles) {
    const p = propMap[idx];
    if (!p || p.isMortgaged || !p.ownerPlayerId) continue;
    const tile = BOARD_TILES[idx];
    if (tile.type !== "property") continue;

    if (p.hasHotel) continue; // 已是最高級
    if (p.houses >= 4) {
      await db
        .update(properties)
        .set({ houses: 0, hasHotel: true })
        .where(eq(properties.id, `${roomId}_${idx}`));
      houseDelta += 4;
      hotelDelta -= 1;
      upgraded += 1;
    } else if (p.houses > 0) {
      await db
        .update(properties)
        .set({ houses: p.houses + 1 })
        .where(eq(properties.id, `${roomId}_${idx}`));
      houseDelta -= 1;
      upgraded += 1;
    }
  }

  await db
    .update(rooms)
    .set({
      bankHouses: sql`${rooms.bankHouses} + ${houseDelta}`,
      bankHotels: sql`${rooms.bankHotels} + ${hotelDelta}`,
      version: sql`${rooms.version} + 1`,
    })
    .where(eq(rooms.id, roomId));

  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  const names = groupTiles.map((i) => BOARD_TILES[i].name).join("、");
  await addGameLog(
    roomId,
    `👼 天使咭！${actor?.name || "玩家"} 祝福【${names}】整條路段，${upgraded} 處物業免費加蓋一級！`,
    actorId,
    "card"
  );
  return { ok: true, upgraded };
}

/** 搶奪咭：原子消耗搶奪咭、從目標移除隨機一張收藏咭並加入使用者咭庫 */
export async function executeSteal(roomId: string, actorId: string, targetId: string) {
  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  const [target] = await db.select().from(players).where(eq(players.id, targetId));
  if (!actor || !target || target.isBankrupt) {
    return { ok: false as const, error: "無效目標" };
  }

  if (heldCount(actor, "steal") <= 0) {
    return { ok: false as const, error: "你沒有搶奪咭" };
  }

  const pool: HeldCardKey[] = [];
  (Object.keys(HELD_CARDS) as HeldCardKey[]).forEach((k) => {
    const c = Math.max(0, Number(heldCount(target, k)) || 0);
    for (let i = 0; i < c; i++) pool.push(k);
  });

  if (pool.length === 0) {
    return {
      ok: false as const,
      error: `${target.name} 目前沒有任何收藏咭，無法搶奪（未消耗搶奪咭）`,
    };
  }

  const stolen = pool[Math.floor(Math.random() * pool.length)];

  // 1) 從目標移除該張咭
  await db
    .update(players)
    .set(heldUpdate(target, stolen, -1))
    .where(eq(players.id, targetId));

  // 2) 單一原子更新：同時扣除使用者的搶奪咭並把搶到的咭加入使用者咭庫
  const nextActorHeld: Record<string, number> = {
    ...((actor.heldCards || {}) as Record<string, number>),
  };
  const prevStealCount = Number(nextActorHeld.steal || 0);
  if (prevStealCount > 1) nextActorHeld.steal = prevStealCount - 1;
  else delete nextActorHeld.steal;

  let nextActorMonster = Number(actor.monsterCards || 0);
  let nextActorJailPass = Number(actor.outOfJailCards || 0);

  if (stolen === "monster") {
    nextActorMonster += 1;
  } else if (stolen === "jail_pass") {
    nextActorJailPass += 1;
  } else {
    nextActorHeld[stolen] = Number(nextActorHeld[stolen] || 0) + 1;
  }

  await db
    .update(players)
    .set({
      monsterCards: nextActorMonster,
      outOfJailCards: nextActorJailPass,
      heldCards: nextActorHeld,
    })
    .where(eq(players.id, actorId));

  // 公開動態隱藏搶到的具體咭名，保護雙方隱私
  await addGameLog(
    roomId,
    `🥷 搶奪咭！${actor.name} 從 ${target.name} 手中搶走了一張神秘收藏咭並收入咭庫！`,
    actorId,
    "card"
  );

  const info = HELD_CARDS[stolen];
  return {
    ok: true as const,
    stolen,
    stolenCard: {
      key: stolen,
      name: info.name,
      emoji: info.emoji,
      description: info.description,
    },
  };
}

/** 轉移換位咭：與目標玩家交換位置 */
export async function executeSwap(roomId: string, actorId: string, targetId: string) {
  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  const [target] = await db.select().from(players).where(eq(players.id, targetId));
  if (!actor || !target || target.isBankrupt) return { ok: false, error: "無效目標" };

  const actorPos = actor.position;
  const targetPos = target.position;

  await db.update(players).set({ position: targetPos }).where(eq(players.id, actorId));
  await db.update(players).set({ position: actorPos }).where(eq(players.id, targetId));

  await addGameLog(
    roomId,
    `🔄 轉移換位咭！${actor.name}（${BOARD_TILES[actorPos].name}）與 ${target.name}（${BOARD_TILES[targetPos].name}）即時交換位置！`,
    actorId,
    "card"
  );

  await resolveTileCrowding(roomId, targetPos, actorId);
  await resolvePushLanding(roomId, actorId, targetPos);
  await resolveTileCrowding(roomId, actorPos, targetId);
  await resolvePushLanding(roomId, targetId, actorPos);
  return { ok: true };
}

/** 路障咭：放置到任何一格 */
export async function placeRoadblock(roomId: string, actorId: string, tileIndex: number) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return { ok: false, error: "找不到房間" };
  const list = room.roadblocks || [];
  if (list.some((r) => r.tileIndex === tileIndex)) {
    return { ok: false, error: "該格已有路障" };
  }
  const id = `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await db
    .update(rooms)
    .set({
      roadblocks: [...list, { id, tileIndex, ownerPlayerId: actorId }],
      version: sql`${rooms.version} + 1`,
    })
    .where(eq(rooms.id, roomId));

  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  await addGameLog(
    roomId,
    `🚧 ${actor?.name || "玩家"} 在【${BOARD_TILES[tileIndex].name}】放置了路障！其他玩家經過即強制停留並完整結算。`,
    actorId,
    "card"
  );
  return { ok: true };
}

/** 行進途中是否撞上路障；回傳第一個被觸發的路障格 */
export function findRoadblockStop(
  roadblocks: Array<{ tileIndex: number; ownerPlayerId: string }> | null | undefined,
  playerId: string,
  fromPos: number,
  toPos: number
): number | null {
  if (!roadblocks || roadblocks.length === 0) return null;
  const steps: number[] = [];
  let cur = fromPos;
  while (cur !== toPos) {
    cur = (cur + 1) % 40;
    steps.push(cur);
    if (steps.length > 40) break;
  }
  for (const s of steps) {
    const rb = roadblocks.find((r) => r.tileIndex === s);
    // 放置者本人不受自己路障影響
    if (rb && rb.ownerPlayerId !== playerId) return s;
  }
  return null;
}

export async function removeRoadblock(roomId: string, tileIndex: number) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return;
  const list = (room.roadblocks || []).filter((r) => r.tileIndex !== tileIndex);
  await db
    .update(rooms)
    .set({ roadblocks: list, version: sql`${rooms.version} + 1` })
    .where(eq(rooms.id, roomId));
}

/** 撞上路障：強制停留並照擲骰前行一樣完整結算 */
export async function applyRoadblockStop(roomId: string, playerId: string, tileIndex: number) {
  const [player] = await db.select().from(players).where(eq(players.id, playerId));
  if (!player) return;

  await removeRoadblock(roomId, tileIndex);
  await db.update(players).set({ position: tileIndex }).where(eq(players.id, playerId));
  await db
    .update(rooms)
    .set({
      turnPhase: "action_completed",
      pendingAction: null,
      activeCard: null,
      doublesCount: 0,
      buildsThisLanding: 0,
      boughtThisLandingTile: null,
      version: sql`${rooms.version} + 1`,
    })
    .where(eq(rooms.id, roomId));

  await addGameLog(
    roomId,
    `🚧 ${player.name} 撞上路障！強制停留於【${BOARD_TILES[tileIndex].name}】，並照擲骰前行一樣結算。`,
    playerId,
    "card"
  );

  await resolveTileCrowding(roomId, tileIndex, playerId);
  await resolvePushLanding(roomId, playerId, tileIndex);
}

/** 踏中「探監」：付 $50 給每位坐監玩家 */
export async function payJailVisitFee(roomId: string, visitorId: string) {
  const [visitor] = await db.select().from(players).where(eq(players.id, visitorId));
  if (!visitor || visitor.isBankrupt) return;

  const jailed = await db
    .select()
    .from(players)
    .where(and(eq(players.roomId, roomId), eq(players.inJail, true), eq(players.isBankrupt, false)));
  const recipients = jailed.filter((p) => p.id !== visitorId);
  if (recipients.length === 0) {
    await addGameLog(
      roomId,
      `🌿 ${visitor.name} 抵達【探訪監獄】，目前無人坐監，無需付款。`,
      visitorId,
      "info"
    );
    return;
  }

  const total = 50 * recipients.length;
  await forceSettlePayment(
    roomId,
    visitorId,
    null,
    total,
    `踏中探監須付給 ${recipients.length} 位坐監玩家的探監費`
  );
  for (const r of recipients) {
    await db
      .update(players)
      .set({ cash: sql`${players.cash} + 50` })
      .where(eq(players.id, r.id));
  }
  await addGameLog(
    roomId,
    `🔒 ${visitor.name} 踏中【探訪監獄】，須付 $50 給每位坐監玩家（${recipients
      .map((r) => r.name)
      .join("、")}），共 $${total}。`,
    visitorId,
    "info"
  );
}

/** 陷害咭效果：業主坐牢期間不能收租 */
export async function ownerCanCollectRent(roomId: string, ownerId: string): Promise<boolean> {
  const [owner] = await db.select().from(players).where(eq(players.id, ownerId));
  return Boolean(owner && !owner.isBankrupt && !owner.inJail);
}

/* ==========================================================
 * 怪獸咭：拆掉地圖上任何一間屋（酒店視為 4 間屋，逐間計算），
 * 業主不獲任何賠償。只可於自己回合開始時（擲骰前）使用。
 * ========================================================== */
export async function monsterDemolishBuilding(
  roomId: string,
  actorId: string,
  tileIndex: number
): Promise<{ ok: boolean; error?: string }> {
  const [actor] = await db.select().from(players).where(eq(players.id, actorId));
  if (!actor) return { ok: false, error: "找不到玩家" };
  if ((actor.monsterCards || 0) <= 0) {
    return { ok: false, error: "你沒有怪獸咭" };
  }

  const propRows = await db
    .select()
    .from(properties)
    .where(
      and(eq(properties.roomId, roomId), eq(properties.tileIndex, tileIndex))
    );
  const prop = propRows[0];
  if (!prop) return { ok: false, error: "該格沒有物業" };
  if (!prop.hasHotel && prop.houses <= 0) {
    return { ok: false, error: "該格沒有房屋可拆" };
  }

  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  const tile = getTile(tileIndex);

  let houses = prop.houses;
  let hasHotel = prop.hasHotel;
  let houseDelta = 0;
  let hotelDelta = 0;
  const destroyedHotel = hasHotel;

  if (hasHotel) {
    hasHotel = false;
    const give = Math.min(4, room?.bankHouses ?? 0);
    houses = give;
    houseDelta -= give;
    hotelDelta += 1;
  } else {
    houses -= 1;
    houseDelta += 1;
  }

  await db
    .update(properties)
    .set({ houses, hasHotel })
    .where(eq(properties.id, prop.id));

  await db
    .update(players)
    .set({ monsterCards: (actor.monsterCards || 0) - 1 })
    .where(eq(players.id, actorId));

  await db
    .update(rooms)
    .set({
      bankHouses: sql`${rooms.bankHouses} + ${houseDelta}`,
      bankHotels: sql`${rooms.bankHotels} + ${hotelDelta}`,
    })
    .where(eq(rooms.id, roomId));

  const owner = prop.ownerPlayerId
    ? (
        await db
          .select()
          .from(players)
          .where(eq(players.id, prop.ownerPlayerId))
      )[0]
    : null;

  await addGameLog(
    roomId,
    `🦖 ${actor.name} 使用【怪獸咭】！怪獸摧毀了 ${owner?.name || ""} 名下【${
      tile.name
    }】的${destroyedHotel ? "一間酒店" : "一間房屋"}，業主不獲任何賠償！`,
    actorId,
    "build"
  );

  return { ok: true };
}
