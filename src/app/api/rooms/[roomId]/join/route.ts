import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players } from "@/db/schema";
import { eq } from "drizzle-orm";
import { addGameLog } from "@/lib/game-engine";
import { TOKEN_ICONS, PLAYER_COLORS } from "@/lib/monopoly-constants";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const body = await req.json();
    const { name, tokenIcon, color, isAi } = body;

    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return NextResponse.json({ error: "找不到該房間" }, { status: 404 });
    }

    if (room.status !== "waiting") {
      return NextResponse.json(
        { error: "遊戲已經開始或已結束，無法加入" },
        { status: 400 }
      );
    }

    const currentPlayers = await db
      .select()
      .from(players)
      .where(eq(players.roomId, roomId));

    if (currentPlayers.length >= 6) {
      return NextResponse.json(
        { error: "房間已滿 (最多6名玩家)" },
        { status: 400 }
      );
    }

    // Default icon and color if not provided or taken
    const usedIcons = new Set(currentPlayers.map((p) => p.tokenIcon));
    const usedColors = new Set(currentPlayers.map((p) => p.color));

    let chosenIcon = tokenIcon;
    if (!chosenIcon || usedIcons.has(chosenIcon)) {
      const available = TOKEN_ICONS.find((t) => !usedIcons.has(t.id));
      chosenIcon = available ? available.id : "car";
    }

    let chosenColor = color;
    if (!chosenColor || usedColors.has(chosenColor)) {
      const availableColor = PLAYER_COLORS.find((c) => !usedColors.has(c.hex));
      chosenColor = availableColor ? availableColor.hex : "#3B82F6";
    }

    const playerId = `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const playerName = name?.trim() || (isAi ? `電腦玩家 ${currentPlayers.length}` : `玩家 ${currentPlayers.length + 1}`);

    const newJoinOrder = currentPlayers.length + 1;

    await db.insert(players).values({
      id: playerId,
      roomId,
      name: playerName,
      tokenIcon: chosenIcon,
      color: chosenColor,
      cash: 1500,
      position: 0,
      inJail: false,
      jailTurns: 0,
      outOfJailCards: 0,
      isBankrupt: false,
      isAi: Boolean(isAi),
      joinOrder: newJoinOrder,
      lastActive: new Date(),
    });

    // Update room turnOrder
    const currentTurnOrder = room.turnOrder || [];
    await db
      .update(rooms)
      .set({
        turnOrder: [...currentTurnOrder, playerId],
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `👋 ${playerName} ${isAi ? "(AI)" : ""} 加入了房間 (第 ${newJoinOrder} 位玩家)`,
      playerId,
      "info"
    );

    return NextResponse.json({
      success: true,
      player: {
        id: playerId,
        name: playerName,
        tokenIcon: chosenIcon,
        color: chosenColor,
        isAi: Boolean(isAi),
        joinOrder: newJoinOrder,
      },
    });
  } catch (err: any) {
    console.error("Error joining room", err);
    return NextResponse.json(
      { error: "加入房間失敗: " + err.message },
      { status: 500 }
    );
  }
}
