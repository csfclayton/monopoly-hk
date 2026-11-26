import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { shuffleArray, addGameLog } from "@/lib/game-engine";
import { CHANCE_DECK_SIZE, COMMUNITY_DECK_SIZE } from "@/lib/monopoly-constants";

/** 房間號碼：4 位數字（1000 - 9999） */
function generateRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { hostName, tokenIcon, color, startingCash } = body;

    if (!hostName) {
      return NextResponse.json({ error: "請輸入玩家名稱" }, { status: 400 });
    }

    // 4 位數字房間號碼，避免與現有房間重複
    let roomId = generateRoomCode();
    for (let attempt = 0; attempt < 12; attempt++) {
      const [existing] = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.id, roomId));
      if (!existing) break;
      roomId = generateRoomCode();
    }

    const hostPlayerId = `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    // Generate initial shuffled decks (Chance: 17 cards incl. monster card, Community: 16)
    const chanceDeck = shuffleArray(
      Array.from({ length: CHANCE_DECK_SIZE }, (_, i) => i)
    );
    const communityDeck = shuffleArray(
      Array.from({ length: COMMUNITY_DECK_SIZE }, (_, i) => i)
    );

    const initialCash = Number(startingCash) || 1500;

    await db.insert(rooms).values({
      id: roomId,
      name: `${hostName} 的大富翁房間`,
      status: "waiting",
      hostPlayerId,
      currentTurnPlayerId: hostPlayerId,
      turnOrder: [hostPlayerId],
      turnIndex: 0,
      turnPhase: "roll",
      bankHouses: 32,
      bankHotels: 12,
      chanceDeck,
      communityDeck,
      version: 1,
    });

    await db.insert(players).values({
      id: hostPlayerId,
      roomId,
      name: hostName.trim(),
      tokenIcon: tokenIcon || "car",
      color: color || "#EF4444",
      cash: initialCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      outOfJailCards: 0,
      isBankrupt: false,
      isAi: false,
      joinOrder: 1,
      lastActive: new Date(),
    });

    await addGameLog(
      roomId,
      `🏠 房間 ${roomId} 創建成功！房長 ${hostName} 已就緒，起始資金 $${initialCash}。`,
      hostPlayerId,
      "info"
    );

    return NextResponse.json({
      success: true,
      roomId,
      player: {
        id: hostPlayerId,
        name: hostName,
        tokenIcon,
        color,
        isHost: true,
      },
    });
  } catch (err: any) {
    console.error("Error creating room", err);
    return NextResponse.json(
      { error: "創建房間失敗: " + err.message },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const recentRooms = await db
      .select({
        id: rooms.id,
        name: rooms.name,
        status: rooms.status,
        createdAt: rooms.createdAt,
      })
      .from(rooms)
      .orderBy(desc(rooms.createdAt))
      .limit(10);

    return NextResponse.json({ rooms: recentRooms });
  } catch (err: any) {
    return NextResponse.json(
      { error: "獲取房間失敗: " + err.message },
      { status: 500 }
    );
  }
}
