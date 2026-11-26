import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players, properties, gameLogs, tradeOffers, chatMessages } from "@/db/schema";
import { eq, desc, asc } from "drizzle-orm";
import { isRetainableCardAction } from "@/lib/monopoly-constants";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const url = new URL(req.url);
    const playerId = url.searchParams.get("playerId");

    // Fetch room
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return NextResponse.json({ error: "找不到該房間" }, { status: 404 });
    }

    // Update active timestamp if playerId provided
    if (playerId) {
      await db
        .update(players)
        .set({ lastActive: new Date() })
        .where(eq(players.id, playerId));
    }

    // Fetch players ordered by joinOrder
    const playerList = await db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId))
      .orderBy(asc(players.joinOrder));

    // Fetch properties
    const propertyList = await db
      .select()
      .from(properties)
      .where(eq(properties.roomId, roomId));

    // Fetch last 40 game logs
    const logs = await db
      .select()
      .from(gameLogs)
      .where(eq(gameLogs.roomId, roomId))
      .orderBy(desc(gameLogs.createdAt))
      .limit(40);

    const trades = await db
      .select()
      .from(tradeOffers)
      .where(eq(tradeOffers.roomId, roomId))
      .orderBy(desc(tradeOffers.createdAt))
      .limit(20);

    const chats = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.roomId, roomId))
      .orderBy(desc(chatMessages.createdAt))
      .limit(40);

    // 隱私保護：抽到可保留的咭片時，不向其他玩家展示該咭內容
    const hideActiveCard = Boolean(
      room.activeCard &&
        (room.activeCard.isRetainable ||
          isRetainableCardAction(room.activeCard.effect)) &&
        (!playerId || playerId !== room.currentTurnPlayerId)
    );

    const sanitizedRoom = hideActiveCard
      ? { ...room, activeCard: null }
      : room;

    // 隱私保護：其他玩家的收藏咭只公開總張數，隱藏具體咭名（監獄通行證保留張數供保釋交易規則使用）
    const sanitizedPlayers = playerList.map((p) => {
      if (playerId && p.id === playerId) return p;
      const extraCount = Object.values(
        (p.heldCards || {}) as Record<string, number>
      ).reduce((sum, n) => sum + (Number(n) || 0), 0);
      const secretTotal = extraCount + (Number(p.monsterCards) || 0);
      return {
        ...p,
        monsterCards: 0,
        heldCards: secretTotal > 0 ? { _hidden: secretTotal } : {},
      };
    });

    return NextResponse.json({
      room: sanitizedRoom,
      players: sanitizedPlayers,
      properties: propertyList,
      logs: logs.reverse(),
      trades: trades.reverse(),
      chats: chats.reverse(),
    });
  } catch (err: any) {
    console.error("Error fetching room", err);
    return NextResponse.json(
      { error: "獲取遊戲狀態失敗: " + err.message },
      { status: 500 }
    );
  }
}
