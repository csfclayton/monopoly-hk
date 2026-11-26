import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players, properties, tradeOffers } from "@/db/schema";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { getTile } from "@/lib/monopoly-rules";
import { COLOR_GROUPS } from "@/lib/monopoly-constants";
import { aiShouldAcceptTrade, executeTradeOffer, trySettleDebt } from "@/lib/game-engine";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room || room.status === "ended") {
      return NextResponse.json({ message: "遊戲不在進行中" });
    }

    const locked = await db
      .update(rooms)
      .set({ botBusyUntil: new Date(Date.now() + 2800) })
      .where(
        and(
          eq(rooms.id, roomId),
          or(isNull(rooms.botBusyUntil), lt(rooms.botBusyUntil, new Date()))
        )
      )
      .returning({ id: rooms.id });
    if (locked.length === 0) {
      return NextResponse.json({ message: "bot busy" });
    }

    const incoming = await db
      .select()
      .from(tradeOffers)
      .where(and(eq(tradeOffers.roomId, roomId), eq(tradeOffers.status, "pending")));
    for (const offer of incoming) {
      const [target] = await db.select().from(players).where(eq(players.id, offer.toPlayerId));
      if (!target?.isAi) continue;
      const accept = aiShouldAcceptTrade(
        {
          offerCash: offer.offerCash,
          requestCash: offer.requestCash,
          offerProps: offer.offerProps || [],
          requestProps: offer.requestProps || [],
          offerCards: offer.offerCards,
          requestCards: offer.requestCards,
        },
        target.cash,
        target.outOfJailCards
      );
      if (accept) {
        try {
          await executeTradeOffer(offer.id);
        } catch {
          await db.update(tradeOffers).set({ status: "rejected" }).where(eq(tradeOffers.id, offer.id));
        }
      } else {
        await db.update(tradeOffers).set({ status: "rejected" }).where(eq(tradeOffers.id, offer.id));
      }
    }

    // Check current turn player
    if (!room.currentTurnPlayerId) {
      return NextResponse.json({ message: "無當前回合玩家" });
    }

    const [currPlayer] = await db
      .select()
      .from(players)
      .where(eq(players.id, room.currentTurnPlayerId));

    if (!currPlayer || !currPlayer.isAi || currPlayer.isBankrupt) {
      return NextResponse.json({ message: "當前非 AI 玩家回合" });
    }

    // Call the action endpoint internally
    const baseUrl = req.url.split("/api/rooms/")[0];
    const actionUrl = `${baseUrl}/api/rooms/${roomId}/action`;

    const sendAction = async (action: string, payload: any = {}) => {
      const res = await fetch(actionUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          playerId: currPlayer.id,
          ...payload,
        }),
      });
      return await res.json();
    };

    // Bot decision tree
    if (room.turnPhase === "roll") {
      if (currPlayer.inJail) {
        if (currPlayer.outOfJailCards > 0) {
          await sendAction("use_jail_card");
        } else if (currPlayer.cash >= 300) {
          await sendAction("pay_jail_fee");
        }
      }

      // AI 使用收藏咭（擲骰前）
      const allPlayersNow = await db
        .select()
        .from(players)
        .where(eq(players.roomId, roomId));
      const opponents = allPlayersNow.filter(
        (p) => p.id !== currPlayer.id && !p.isBankrupt
      );
      const richest = [...opponents].sort((a, b) => b.cash - a.cash)[0];
      const held = (currPlayer.heldCards || {}) as Record<string, number>;

      const tryUseCard = async (
        key: string,
        extra: Record<string, unknown> = {}
      ): Promise<boolean> => {
        if ((held[key] || 0) <= 0) return false;
        const res = await sendAction("use_card", { key, ...extra });
        return Boolean(res?.success);
      };

      // 陷害咭：令最有錢對手坐牢（坐牢期間不能收租）
      if (richest && (await tryUseCard("frame", { targetPlayerId: richest.id }))) {
        return NextResponse.json({ success: true, step: "used_frame" });
      }
      // 均貧咭：抽乾最有錢對手現金
      if (richest && richest.cash > 400 && (await tryUseCard("level_poverty", { targetPlayerId: richest.id }))) {
        return NextResponse.json({ success: true, step: "used_level_poverty" });
      }
      // 烏龜咭：拖慢最有錢對手
      if (richest && (await tryUseCard("turtle", { targetPlayerId: richest.id }))) {
        return NextResponse.json({ success: true, step: "used_turtle" });
      }
      // 搶奪咭：挑選持有至少 1 張收藏咭的對手
      const cardHolder = opponents.find((opp) => {
        const oppHeld = Object.values((opp.heldCards || {}) as Record<string, number>).reduce(
          (sum, n) => sum + (Number(n) || 0),
          0
        );
        return (opp.monsterCards || 0) + (opp.outOfJailCards || 0) + oppHeld > 0;
      });
      if (cardHolder && (await tryUseCard("steal", { targetPlayerId: cardHolder.id }))) {
        return NextResponse.json({ success: true, step: "used_steal" });
      }
      // 天使咭：為自己擁有最多房屋的路段免費加蓋
      const allPropsNow = await db
        .select()
        .from(properties)
        .where(eq(properties.roomId, roomId));
      const myGroupCounts: Record<string, number> = {};
      for (const p of allPropsNow) {
        if (p.ownerPlayerId !== currPlayer.id || p.isMortgaged) continue;
        for (const [group, tiles] of Object.entries(COLOR_GROUPS)) {
          if ((tiles as number[]).includes(p.tileIndex)) {
            myGroupCounts[group] = (myGroupCounts[group] || 0) + (p.hasHotel ? 5 : p.houses);
          }
        }
      }
      const bestGroup = Object.entries(myGroupCounts).sort((a, b) => b[1] - a[1])[0];
      if (bestGroup && bestGroup[1] > 0 && (held["angel"] || 0) > 0) {
        const res = await sendAction("use_card", { key: "angel", targetGroup: bestGroup[0] });
        if (res?.success) {
          return NextResponse.json({ success: true, step: "used_angel" });
        }
      }
      // 路障咭：放在最有錢對手前方 7 格
      if (richest && (held["roadblock"] || 0) > 0) {
        const targetTile = (richest.position + 7) % 40;
        const res = await sendAction("use_card", {
          key: "roadblock",
          targetTileIndex: targetTile,
        });
        if (res?.success) {
          return NextResponse.json({ success: true, step: "used_roadblock" });
        }
      }

      // 怪獸咭：回合開始時（擲骰前）可拆掉地圖上任何一間屋
      if ((currPlayer.monsterCards || 0) > 0) {
        const allProps = await db
          .select()
          .from(properties)
          .where(eq(properties.roomId, roomId));
        const targets = allProps
          .filter((p) => p.houses > 0 || p.hasHotel)
          // 優先拆對手、租金最高的目標
          .sort((a, b) => {
            const aMine = a.ownerPlayerId === currPlayer.id ? 1 : 0;
            const bMine = b.ownerPlayerId === currPlayer.id ? 1 : 0;
            if (aMine !== bMine) return aMine - bMine;
            const aVal = (a.hasHotel ? 5 : a.houses) || 0;
            const bVal = (b.hasHotel ? 5 : b.houses) || 0;
            return bVal - aVal;
          });
        if (targets.length > 0) {
          await sendAction("use_monster_card", { tileIndex: targets[0].tileIndex });
          return NextResponse.json({ success: true, step: "used_monster_card" });
        }
      }

      const res = await sendAction("roll_dice");
      return NextResponse.json({ success: true, step: "rolled", res });
    }

    if (room.turnPhase === "buying") {
      const tile = getTile(currPlayer.position);
      // 規則：第一個圈不能買地
      const firstLap = (currPlayer.lapsCompleted || 0) < 1;
      if (!firstLap && tile.price && currPlayer.cash >= tile.price + 100) {
        await sendAction("buy_property");
        return NextResponse.json({ success: true, step: "bought_property" });
      } else {
        await sendAction("pass_property");
        return NextResponse.json({
          success: true,
          step: firstLap ? "passed_first_lap" : "passed_property",
        });
      }
    }

    if (room.turnPhase === "tax") {
      const settled = await trySettleDebt(roomId, currPlayer.id);
      if (!settled) await sendAction("pay_tax", { amount: room.pendingAction?.amount || 200 });
      return NextResponse.json({ success: true, step: "paid_tax" });
    }

    if (room.turnPhase === "card_drawn") {
      await sendAction("resolve_card");
      return NextResponse.json({ success: true, step: "resolved_card" });
    }

    if (room.turnPhase === "in_debt") {
      const settled = await trySettleDebt(roomId, currPlayer.id);
      if (settled) {
        return NextResponse.json({ success: true, step: "settled_debt" });
      }
      // Find properties to mortgage or demolish
      const ownedProps = await db
        .select()
        .from(properties)
        .where(
          and(
            eq(properties.roomId, roomId),
            eq(properties.ownerPlayerId, currPlayer.id)
          )
        );

      const propWithHouses = ownedProps.find(
        (p) => p.houses > 0 || p.hasHotel
      );
      if (propWithHouses) {
        await sendAction("demolish_house", {
          tileIndex: propWithHouses.tileIndex,
        });
        return NextResponse.json({ success: true, step: "bot_demolished" });
      }

      const unmortgagedProp = ownedProps.find((p) => !p.isMortgaged);
      if (unmortgagedProp) {
        await sendAction("mortgage_property", {
          tileIndex: unmortgagedProp.tileIndex,
        });
        return NextResponse.json({ success: true, step: "bot_mortgaged" });
      }

      // If debt cannot be paid, declare bankruptcy to creditor!
      const creditorId = room.pendingAction?.targetPlayerId;
      await sendAction("declare_bankruptcy", { creditorId });
      return NextResponse.json({ success: true, step: "bot_bankrupt" });
    }

    if (room.turnPhase === "action_completed") {
      // Check if can build on current landed property or own properties
      const tile = getTile(currPlayer.position);
      if (
        tile.type === "property" &&
        tile.houseCost &&
        currPlayer.cash >= tile.houseCost + 200
      ) {
        const [prop] = await db
          .select()
          .from(properties)
          .where(
            and(
              eq(properties.roomId, roomId),
              eq(properties.tileIndex, currPlayer.position)
            )
          );
        if (
          prop &&
          prop.ownerPlayerId === currPlayer.id &&
          !prop.isMortgaged &&
          !prop.hasHotel &&
          room.bankHouses > 0
        ) {
          await sendAction("build_house", { tileIndex: currPlayer.position });
        }
      }

      // End turn
      await sendAction("end_turn");
      return NextResponse.json({ success: true, step: "ended_turn" });
    }

    return NextResponse.json({ message: "未執行的相位: " + room.turnPhase });
  } catch (err: any) {
    console.error("Bot turn error", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
