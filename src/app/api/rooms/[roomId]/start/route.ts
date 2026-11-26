import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players } from "@/db/schema";
import { eq } from "drizzle-orm";
import { addGameLog, initializeRoomProperties } from "@/lib/game-engine";
import { buildFullCardInventory } from "@/lib/monopoly-constants";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const body = await req.json();
    const { playerId } = body;

    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return NextResponse.json({ error: "找不到該房間" }, { status: 404 });
    }

    if (room.hostPlayerId !== playerId) {
      return NextResponse.json({ error: "只有房長可以開始遊戲" }, { status: 403 });
    }

    const playerList = await db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId));

    if (playerList.length < 2) {
      return NextResponse.json(
        { error: "至少需要 2 名玩家才能開始遊戲（可點擊「添加AI電腦玩家」）" },
        { status: 400 }
      );
    }

    // Initialize 40 properties
    await initializeRoomProperties(roomId);

    // Reset players for game start (respecting Test Mode config if present)
    const cfg = room.isTestMode ? room.testConfig : null;
    const startCash = cfg?.startingCash || 1500;
    const startLaps = cfg?.skipFirstLapRestriction ? 1 : 0;
    const hostCards = cfg?.grantAllCards
      ? buildFullCardInventory(cfg.cardsPerType || 2)
      : { monsterCards: 0, outOfJailCards: 0, heldCards: {} };
    const otherCards = cfg?.grantBotCards
      ? buildFullCardInventory(1)
      : { monsterCards: 0, outOfJailCards: 0, heldCards: {} };

    for (const p of playerList) {
      const cardPack = p.id === room.hostPlayerId ? hostCards : otherCards;
      await db
        .update(players)
        .set({
          orderRollTotal: null,
          position: 0,
          inJail: false,
          jailTurns: 0,
          isBankrupt: false,
          cash: startCash,
          outOfJailCards: cardPack.outOfJailCards,
          monsterCards: cardPack.monsterCards,
          heldCards: cardPack.heldCards,
          lapsCompleted: startLaps,
          turtleTurns: 0,
          pendingDecision: null,
        })
        .where(eq(players.id, p.id));
    }

    // Transition room to rolling_order
    await db
      .update(rooms)
      .set({
        status: "rolling_order",
        turnPhase: "roll_order",
        bankHouses: 32,
        bankHotels: 12,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      "🎲 遊戲準備開始！每位玩家請擲兩粒骰，點數總和最大者先手，其後順加入房間次序進行！",
      undefined,
      "info"
    );

    // If any players are AI, automatically roll order for them!
    const updatedPlayers = await db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId));

    for (const p of updatedPlayers) {
      if (p.isAi) {
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        const total = d1 + d2;
        await db
          .update(players)
          .set({ orderRollTotal: total })
          .where(eq(players.id, p.id));
        await addGameLog(
          roomId,
          `🤖 ${p.name} 擲出了 [${d1}, ${d2}]，總點數 ${total}`,
          p.id,
          "roll"
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("Error starting game", err);
    return NextResponse.json(
      { error: "開始遊戲失敗: " + err.message },
      { status: 500 }
    );
  }
}
