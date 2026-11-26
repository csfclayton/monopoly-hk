import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { addGameLog } from "@/lib/game-engine";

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

    if (room.status !== "rolling_order") {
      return NextResponse.json(
        { error: "目前不在定先後擲骰階段" },
        { status: 400 }
      );
    }

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId));

    if (!player) {
      return NextResponse.json({ error: "找不到該玩家" }, { status: 404 });
    }

    if (player.orderRollTotal !== null) {
      return NextResponse.json(
        { error: "你已經擲過決定先後的骰子了" },
        { status: 400 }
      );
    }

    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;

    await db
      .update(players)
      .set({ orderRollTotal: total })
      .where(eq(players.id, playerId));

    await addGameLog(
      roomId,
      `🎲 ${player.name} 擲出了 [${d1}, ${d2}]，總點數 ${total}`,
      player.id,
      "roll"
    );

    // Check if all players have rolled
    const allPlayers = await db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId))
      .orderBy(asc(players.joinOrder));

    const allRolled = allPlayers.every((p) => p.orderRollTotal !== null);

    if (allRolled) {
      // Find player with highest roll
      let highestRoll = -1;
      let winnerIndex = 0;

      for (let i = 0; i < allPlayers.length; i++) {
        const score = allPlayers[i].orderRollTotal ?? 0;
        if (score > highestRoll) {
          highestRoll = score;
          winnerIndex = i;
        }
      }

      // Reorder starting from winnerIndex, wrapping around in joining order
      const newTurnOrder: string[] = [];
      for (let i = 0; i < allPlayers.length; i++) {
        const p = allPlayers[(winnerIndex + i) % allPlayers.length];
        newTurnOrder.push(p.id);
      }

      const startingPlayer = allPlayers[winnerIndex];

      await db
        .update(rooms)
        .set({
          status: "playing",
          currentTurnPlayerId: startingPlayer.id,
          turnOrder: newTurnOrder,
          turnIndex: 0,
          turnPhase: "roll",
          doublesCount: 0,
          dice: [d1, d2],
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🎉 ${startingPlayer.name} 擲出最高點數 ${highestRoll}！由 ${startingPlayer.name} 先手開始遊戲！後續順加入次序輪流！`,
        startingPlayer.id,
        "info"
      );
    }

    return NextResponse.json({
      success: true,
      dice: [d1, d2],
      total,
      allRolled,
    });
  } catch (err: any) {
    console.error("Error rolling order dice", err);
    return NextResponse.json(
      { error: "擲骰失敗: " + err.message },
      { status: 500 }
    );
  }
}
