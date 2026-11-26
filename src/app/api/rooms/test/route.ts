import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players, properties } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  shuffleArray,
  addGameLog,
  initializeRoomProperties,
} from "@/lib/game-engine";
import {
  CHANCE_DECK_SIZE,
  COMMUNITY_DECK_SIZE,
  TOKEN_ICONS,
  PLAYER_COLORS,
  buildFullCardInventory,
} from "@/lib/monopoly-constants";

function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      hostName = "測試大亨",
      tokenIcon = "car",
      color = "#EF4444",
      startingCash = 5000,
      botCount = 2,
      grantAllCards = true,
      cardsPerType = 2,
      grantBotCards = true,
      skipFirstLapRestriction = true,
      preSeedProperties = true,
      skipOrderRoll = true,
    } = body;

    const cleanName = String(hostName || "測試大亨").trim().slice(0, 12) || "測試大亨";
    const cash = Math.max(100, Math.min(200000, Number(startingCash) || 5000));
    const numBots = Math.max(1, Math.min(5, Number(botCount) || 2));
    const qty = Math.max(1, Math.min(5, Number(cardsPerType) || 2));
    const initialLaps = skipFirstLapRestriction ? 1 : 0;

    // 4 位數字房間號碼（避免重複）
    let roomId = generateRoomCode();
    for (let attempt = 0; attempt < 15; attempt++) {
      const [existing] = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId));
      if (!existing) break;
      roomId = generateRoomCode();
    }

    const hostPlayerId = `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const chanceDeck = shuffleArray(
      Array.from({ length: CHANCE_DECK_SIZE }, (_, i) => i)
    );
    const communityDeck = shuffleArray(
      Array.from({ length: COMMUNITY_DECK_SIZE }, (_, i) => i)
    );

    const botNames = ["測試AI阿強", "測試AI小美", "測試AI巴菲特", "測試AI財神", "測試AI地王"];
    const usedIcons = new Set<string>([tokenIcon]);
    const usedColors = new Set<string>([color]);

    const botIds: string[] = [];
    const botRecords: Array<typeof players.$inferInsert> = [];

    const hostCards = grantAllCards
      ? buildFullCardInventory(qty)
      : { monsterCards: 0, outOfJailCards: 0, heldCards: {} };

    const botCards = grantBotCards
      ? buildFullCardInventory(1)
      : { monsterCards: 0, outOfJailCards: 0, heldCards: {} };

    for (let i = 0; i < numBots; i++) {
      const botId = `p_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 5)}`;
      botIds.push(botId);

      const iconDef = TOKEN_ICONS.find((t) => !usedIcons.has(t.id)) || TOKEN_ICONS[(i + 1) % TOKEN_ICONS.length];
      usedIcons.add(iconDef.id);

      const colorDef = PLAYER_COLORS.find((c) => !usedColors.has(c.hex)) || PLAYER_COLORS[(i + 1) % PLAYER_COLORS.length];
      usedColors.add(colorDef.hex);

      botRecords.push({
        id: botId,
        roomId,
        name: botNames[i % botNames.length],
        tokenIcon: iconDef.id,
        color: colorDef.hex,
        cash,
        position: 0,
        inJail: false,
        jailTurns: 0,
        outOfJailCards: botCards.outOfJailCards,
        monsterCards: botCards.monsterCards,
        heldCards: botCards.heldCards,
        lapsCompleted: initialLaps,
        turtleTurns: 0,
        isBankrupt: false,
        isAi: true,
        joinOrder: i + 2,
        orderRollTotal: skipOrderRoll ? 6 : null,
        lastActive: new Date(),
      });
    }

    const turnOrder = [hostPlayerId, ...botIds];

    await db.insert(rooms).values({
      id: roomId,
      name: `🧪 ${cleanName} 的測試房`,
      status: skipOrderRoll ? "playing" : "waiting",
      hostPlayerId,
      currentTurnPlayerId: hostPlayerId,
      turnOrder,
      turnIndex: 0,
      turnPhase: "roll",
      bankHouses: 32,
      bankHotels: 12,
      chanceDeck,
      communityDeck,
      isTestMode: true,
      testConfig: {
        startingCash: cash,
        botCount: numBots,
        grantAllCards: Boolean(grantAllCards),
        cardsPerType: qty,
        grantBotCards: Boolean(grantBotCards),
        skipFirstLapRestriction: Boolean(skipFirstLapRestriction),
        preSeedProperties: Boolean(preSeedProperties),
        skipOrderRoll: Boolean(skipOrderRoll),
      },
      version: 1,
    });

    await db.insert(players).values([
      {
        id: hostPlayerId,
        roomId,
        name: cleanName,
        tokenIcon,
        color,
        cash,
        position: 0,
        inJail: false,
        jailTurns: 0,
        outOfJailCards: hostCards.outOfJailCards,
        monsterCards: hostCards.monsterCards,
        heldCards: hostCards.heldCards,
        lapsCompleted: initialLaps,
        turtleTurns: 0,
        isBankrupt: false,
        isAi: false,
        joinOrder: 1,
        orderRollTotal: skipOrderRoll ? 12 : null,
        lastActive: new Date(),
      },
      ...botRecords,
    ]);

    await initializeRoomProperties(roomId);

    // Optionally pre-seed properties with houses so monster/angel/disaster/rent can be tested immediately
    if (preSeedProperties) {
      const allPlayerIds = [hostPlayerId, ...botIds];
      const seedBundles: Array<Array<{ tile: number; houses: number }>> = [
        [
          { tile: 6, houses: 2 },
          { tile: 8, houses: 1 },
          { tile: 9, houses: 3 },
        ],
        [
          { tile: 11, houses: 2 },
          { tile: 13, houses: 1 },
          { tile: 14, houses: 2 },
        ],
        [
          { tile: 16, houses: 2 },
          { tile: 18, houses: 3 },
        ],
        [
          { tile: 21, houses: 2 },
          { tile: 23, houses: 1 },
        ],
        [
          { tile: 26, houses: 2 },
          { tile: 27, houses: 1 },
        ],
        [
          { tile: 31, houses: 2 },
          { tile: 32, houses: 1 },
        ],
      ];

      for (let pIdx = 0; pIdx < allPlayerIds.length; pIdx++) {
        const ownerId = allPlayerIds[pIdx];
        const bundle = seedBundles[pIdx] || [];
        for (const item of bundle) {
          await db
            .update(properties)
            .set({
              ownerPlayerId: ownerId,
              houses: item.houses,
              hasHotel: false,
              isMortgaged: false,
            })
            .where(eq(properties.id, `${roomId}_${item.tile}`));
        }
      }
    }

    await addGameLog(
      roomId,
      `🧪 測試模式房間 #${roomId} 已建立！起始資金 $${cash}、${numBots} 位 AI 對手${
        grantAllCards ? `、開局全套咭牌 ×${qty}` : ""
      }${skipFirstLapRestriction ? "、首圈可直接買地" : ""}${
        preSeedProperties ? "、已預先配置物業與房屋" : ""
      }。`,
      hostPlayerId,
      "info"
    );

    return NextResponse.json({
      success: true,
      roomId,
      player: {
        id: hostPlayerId,
        name: cleanName,
        tokenIcon,
        color,
        isHost: true,
      },
    });
  } catch (err: any) {
    console.error("Error creating test room", err);
    return NextResponse.json(
      { error: "建立測試房間失敗: " + err.message },
      { status: 500 }
    );
  }
}
