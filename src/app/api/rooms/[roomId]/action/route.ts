import { NextResponse } from "next/server";
import { db } from "@/db";
import { rooms, players, properties, gameLogs, tradeOffers, chatMessages } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import {
  BOARD_TILES,
  CHANCE_CARDS,
  COMMUNITY_CARDS,
  CHANCE_DECK_SIZE,
  COMMUNITY_DECK_SIZE,
  HELD_CARDS,
  CardData,
  HeldCardKey,
  isRetainableCardAction,
  buildFullCardInventory,
} from "@/lib/monopoly-constants";
import {
  calculateRent,
  didPassGo,
  getTile,
  getUnmortgageCost,
  getTransferFee,
} from "@/lib/monopoly-rules";
import {
  addGameLog,
  addHeldCard,
  advanceToNextTurn,
  aiShouldAcceptTrade,
  applyRoadblockStop,
  buildOneUnitForPlayer,
  checkForWinner,
  consumeHeldCard,
  executeAngel,
  executeDisaster,
  executeEqualizeWealth,
  executeLevelPoverty,
  executeSteal,
  executeSwap,
  executeTradeOffer,
  findRoadblockStop,
  getPropertiesMap,
  heldCount,
  monsterDemolishBuilding,
  ownerCanCollectRent,
  payJailVisitFee,
  placeRoadblock,
  removeRoadblock,
  resolveScapegoat,
  resolveTileCrowding,
  shuffleArray,
  trySettleDebt,
  applyPenalty,
} from "@/lib/game-engine";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    const { roomId } = await params;
    const body = await req.json();
    const { action, playerId, ...payload } = body;

    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return NextResponse.json({ error: "找不到房間" }, { status: 404 });
    }

    if (room.status === "ended") {
      return NextResponse.json({ error: "遊戲已結束" }, { status: 400 });
    }

    const [player] = await db
      .select()
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.roomId, roomId)));

    if (!player) {
      return NextResponse.json({ error: "找不到玩家" }, { status: 404 });
    }

    const propMap = await getPropertiesMap(roomId);

    // ----------------------------------------------------
    // ACTION: ROLL DICE
    // ----------------------------------------------------
    if (action === "roll_dice") {
      if (room.currentTurnPlayerId !== playerId) {
        return NextResponse.json({ error: "還沒輪到你的回合" }, { status: 400 });
      }

      if (room.turnPhase !== "roll") {
        return NextResponse.json(
          { error: "當前回合階段不允許擲骰" },
          { status: 400 }
        );
      }

      await db
        .update(rooms)
        .set({ buildsThisLanding: 0, boughtThisLandingTile: null })
        .where(eq(rooms.id, roomId));

      const d1 = payload.d1 || Math.floor(Math.random() * 6) + 1;
      const d2 = payload.d2 || Math.floor(Math.random() * 6) + 1;
      const isDoubles = d1 === d2;
      const diceSum = d1 + d2;

      // Check if player is in jail
      if (player.inJail) {
        if (isDoubles) {
          // Escaped jail by rolling doubles!
          await db
            .update(players)
            .set({ inJail: false, jailTurns: 0 })
            .where(eq(players.id, playerId));

          await addGameLog(
            roomId,
            `🎉 ${player.name} 擲出了孖骰 [${d1}, ${d2}]！成功出獄！並前進 ${diceSum} 格！`,
            playerId,
            "jail"
          );

          // Move player
          const newPos = (player.position + diceSum) % 40;
          await handlePlayerMovement(roomId, player, newPos, [d1, d2], false, propMap);
          return NextResponse.json({ success: true, dice: [d1, d2], escaped: true });
        } else {
          // Did not roll doubles
          const newJailTurns = player.jailTurns + 1;
          if (newJailTurns >= 3) {
            // Third attempt failed: "如在第三次擲骰後都無法離開監獄，則必須付銀行50元並即時出獄並依所擲骰子點數移動"
            const payAmount = 50;
            const newCash = player.cash - payAmount;
            await db
              .update(players)
              .set({
                inJail: false,
                jailTurns: 0,
                cash: newCash,
              })
              .where(eq(players.id, playerId));

            await addGameLog(
              roomId,
              `⚠️ ${player.name} 連續 3 回合未擲出孖骰，依規則繳付銀行 $50 強制出獄，並前進 ${diceSum} 格！`,
              playerId,
              "jail"
            );

            const newPos = (player.position + diceSum) % 40;
            await handlePlayerMovement(roomId, player, newPos, [d1, d2], false, propMap);
            return NextResponse.json({
              success: true,
              dice: [d1, d2],
              forcedExit: true,
            });
          } else {
            // Stay in jail
            await db
              .update(players)
              .set({ jailTurns: newJailTurns })
              .where(eq(players.id, playerId));

            await db
              .update(rooms)
              .set({
                dice: [d1, d2],
                turnPhase: "action_completed",
                version: sql`${rooms.version} + 1`,
                updatedAt: new Date(),
              })
              .where(eq(rooms.id, roomId));

            await addGameLog(
              roomId,
              `🔒 ${player.name} 在監獄中擲出 [${d1}, ${d2}]，未能擲出孖骰，繼續在獄中反省 (已嘗試 ${newJailTurns}/3 次)。`,
              playerId,
              "jail"
            );

            return NextResponse.json({
              success: true,
              dice: [d1, d2],
              escaped: false,
            });
          }
        }
      }

      // Normal rolling (not in jail)
      const currentDoubles = room.doublesCount;
      if (isDoubles) {
        const nextDoubles = currentDoubles + 1;
        if (nextDoubles === 3) {
          // "擲三次孖骰，必須把棋放進監獄"
          await db
            .update(players)
            .set({
              inJail: true,
              position: 10,
              jailTurns: 0,
            })
            .where(eq(players.id, playerId));

          await db
            .update(rooms)
            .set({
              dice: [d1, d2],
              doublesCount: 0,
              turnPhase: "action_completed",
              version: sql`${rooms.version} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(rooms.id, roomId));

          await addGameLog(
            roomId,
            `🚨 ${player.name} 連續擲出 3 次孖骰！超速違規被立即關入監獄！不得領取起點獎金。`,
            playerId,
            "jail"
          );

          return NextResponse.json({
            success: true,
            dice: [d1, d2],
            sentToJail: true,
          });
        } else {
          // Doubles 1 or 2
          await db
            .update(rooms)
            .set({ doublesCount: nextDoubles })
            .where(eq(rooms.id, roomId));
        }
      } else {
        // Not doubles, reset doublesCount
        await db
          .update(rooms)
          .set({ doublesCount: 0 })
          .where(eq(rooms.id, roomId));
      }

      // 烏龜咭：連續 3 回合只能走 1 步
      let effectiveSum = diceSum;
      const turtleLeft = player.turtleTurns || 0;
      if (turtleLeft > 0 && !player.inJail) {
        effectiveSum = 1;
        await db
          .update(players)
          .set({ turtleTurns: turtleLeft - 1 })
          .where(eq(players.id, playerId));
        await addGameLog(
          roomId,
          `🐢 ${player.name} 受烏龜咭影響，本回合只能走 1 步（剩餘 ${turtleLeft - 1} 回合）。`,
          playerId,
          "card"
        );
      }

      // Move player forward
      const oldPos = player.position;
      const newPos = (oldPos + effectiveSum) % 40;

      // 路障咭：經過即強制停留並完整結算
      const roadblockTile = findRoadblockStop(room.roadblocks, playerId, oldPos, newPos);
      if (roadblockTile !== null) {
        if (roadblockTile < oldPos || roadblockTile === 0) {
          const laps = (player.lapsCompleted || 0) + 1;
          await db
            .update(players)
            .set({ cash: sql`${players.cash} + 200`, lapsCompleted: laps })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `💰 ${player.name} 途經起點（因路障停下），領取 $200！`,
            playerId,
            "info"
          );
        }
        await applyRoadblockStop(roomId, playerId, roadblockTile);
        return NextResponse.json({
          success: true,
          dice: [d1, d2],
          newPos: roadblockTile,
          roadblocked: true,
        });
      }

      // Check passed GO — also counts a completed lap (第一個圈不能買地)
      if (newPos < oldPos || newPos === 0) {
        const newLaps = (player.lapsCompleted || 0) + 1;
        await db
          .update(players)
          .set({ cash: player.cash + 200, lapsCompleted: newLaps })
          .where(eq(players.id, playerId));
        player.cash = player.cash + 200;
        player.lapsCompleted = newLaps;

        await addGameLog(
          roomId,
          `💰 ${player.name} 經過或停留起點，銀行支付 $200！（已完成 ${newLaps} 圈${
            newLaps === 1 ? "，現在起可以買地" : ""
          }）`,
          playerId,
          "info"
        );
      }

      await handlePlayerMovement(
        roomId,
        player,
        newPos,
        [d1, d2],
        isDoubles,
        propMap
      );
      return NextResponse.json({ success: true, dice: [d1, d2], newPos });
    }

    // ----------------------------------------------------
    // ACTION: JAIL ESCAPE (PAY $50 OR USE CARD)
    // ----------------------------------------------------
    if (action === "pay_jail_fee") {
      if (!player.inJail) {
        return NextResponse.json({ error: "你並不在監獄中" }, { status: 400 });
      }
      if (player.cash < 50) {
        return NextResponse.json({ error: "現金不足 $50" }, { status: 400 });
      }

      await db
        .update(players)
        .set({
          cash: player.cash - 50,
          inJail: false,
          jailTurns: 0,
        })
        .where(eq(players.id, playerId));

      await addGameLog(
        roomId,
        `⚖️ ${player.name} 在擲骰前向銀行支付保釋金 $50，恢復自由之身！`,
        playerId,
        "jail"
      );

      return NextResponse.json({ success: true });
    }

    if (action === "use_jail_card") {
      if (!player.inJail) {
        return NextResponse.json({ error: "你並不在監獄中" }, { status: 400 });
      }
      if (player.outOfJailCards <= 0) {
        return NextResponse.json({ error: "你沒有監獄通行證" }, { status: 400 });
      }

      await db
        .update(players)
        .set({
          outOfJailCards: player.outOfJailCards - 1,
          inJail: false,
          jailTurns: 0,
        })
        .where(eq(players.id, playerId));

      await addGameLog(
        roomId,
        `🎫 ${player.name} 使用了一張監獄通行證，順利出獄！`,
        playerId,
        "jail"
      );

      return NextResponse.json({ success: true });
    }

    if (action === "buy_jail_card_from_player") {
      const { sellerId, price } = payload;
      const negotiatedPrice = Number(price);

      // Rule: "可以向其他玩家購買，但是交易價格不能超越50元"
      if (negotiatedPrice > 50 || negotiatedPrice < 1) {
        return NextResponse.json(
          { error: "監獄通行證交易價格不能超過 $50" },
          { status: 400 }
        );
      }
      if (player.cash < negotiatedPrice) {
        return NextResponse.json({ error: "現金不足" }, { status: 400 });
      }

      const [seller] = await db
        .select()
        .from(players)
        .where(eq(players.id, sellerId));

      if (!seller || seller.outOfJailCards <= 0) {
        return NextResponse.json(
          { error: "賣方沒有監獄通行證" },
          { status: 400 }
        );
      }

      const offerId = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await db.insert(tradeOffers).values({
        id: offerId,
        roomId,
        fromPlayerId: playerId,
        toPlayerId: sellerId,
        offerCash: negotiatedPrice,
        requestCash: 0,
        offerProps: [],
        requestProps: [],
        offerCards: 0,
        requestCards: 1,
        status: "pending",
        note: "購買監獄通行證",
      });

      await addGameLog(
        roomId,
        `📨 ${player.name} 以 $${negotiatedPrice} 向 ${seller.name} 提出購買監獄通行證（上限 $50），等待對方同意。`,
        playerId,
        "jail"
      );

      if (seller.isAi) {
        const accept = aiShouldAcceptTrade(
          {
            offerCash: negotiatedPrice,
            requestCash: 0,
            offerProps: [],
            requestProps: [],
            offerCards: 0,
            requestCards: 1,
          },
          seller.cash,
          seller.outOfJailCards
        );
        if (accept) {
          await executeTradeOffer(offerId);
        } else {
          await db
            .update(tradeOffers)
            .set({ status: "rejected" })
            .where(eq(tradeOffers.id, offerId));
          await addGameLog(
            roomId,
            `🤖 ${seller.name} 拒絕出售監獄通行證。`,
            seller.id,
            "info"
          );
        }
      }

      return NextResponse.json({ success: true, proposed: true });
    }

    // ----------------------------------------------------
    // ACTION: BUY PROPERTY
    // ----------------------------------------------------
    if (action === "buy_property") {
      const tileIndex = player.position;
      const tile = getTile(tileIndex);

      if (!tile.price) {
        return NextResponse.json({ error: "此地不可購買" }, { status: 400 });
      }

      // 規則：第一個圈（未完成一圈）不能買地
      if ((player.lapsCompleted || 0) < 1) {
        return NextResponse.json(
          { error: "第一個圈不能買地！須先經過起點完成一圈" },
          { status: 400 }
        );
      }

      const prop = propMap[tileIndex];
      if (prop && prop.ownerPlayerId) {
        return NextResponse.json({ error: "該土地已被其他玩家購買" }, { status: 400 });
      }

      if (player.cash < tile.price) {
        return NextResponse.json({ error: "資金不足以購買此物業" }, { status: 400 });
      }

      // Deduct cash and set owner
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

      // 規則：第一次買地（即本次踏中買入）當回合不能起屋，
      // 只可在日後再次踏中自己已買的地方時起一層樓。
      await db
        .update(rooms)
        .set({
          turnPhase: "action_completed",
          pendingAction: null,
          buildsThisLanding: 1,
          boughtThisLandingTile: tileIndex,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🏬 ${player.name} 以 $${tile.price} 購買了【${tile.name}】！（首次購入，本回合不可起屋，日後再踏中方可起樓）`,
        playerId,
        "buy"
      );

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: USE MONSTER CARD (怪獸咭)
    // 抽到時可暫時收藏，到自己回合開始時使用，
    // 可拆掉地圖上任何一間屋（業主不獲賠償）
    // ----------------------------------------------------
    if (action === "use_monster_card") {
      const tileIndex = Number(payload.tileIndex);
      if (Number.isNaN(tileIndex)) {
        return NextResponse.json({ error: "請選擇要拆的目標格" }, { status: 400 });
      }
      if (room.currentTurnPlayerId !== playerId) {
        return NextResponse.json({ error: "還沒輪到你的回合" }, { status: 400 });
      }
      if (room.turnPhase !== "roll") {
        return NextResponse.json(
          { error: "怪獸咭只可在你回合開始時（擲骰之前）使用" },
          { status: 400 }
        );
      }

      const result = await monsterDemolishBuilding(roomId, playerId, tileIndex);
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      await db
        .update(rooms)
        .set({
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: USE CARD (統一使用收藏咭)
    // 規則：只可於自己回合擲骰之前使用
    // ----------------------------------------------------
    if (action === "use_card") {
      const key = String(payload.key || "") as HeldCardKey;
      if (!(key in HELD_CARDS)) {
        return NextResponse.json({ error: "無效的咭牌" }, { status: 400 });
      }
      if (room.currentTurnPlayerId !== playerId) {
        return NextResponse.json({ error: "還沒輪到你的回合" }, { status: 400 });
      }
      if (room.turnPhase !== "roll") {
        return NextResponse.json(
          { error: "只可於自己回合擲骰之前使用咭牌" },
          { status: 400 }
        );
      }
      if (heldCount(player, key) <= 0) {
        return NextResponse.json({ error: `你沒有${HELD_CARDS[key].name}` }, { status: 400 });
      }

      const targetPlayerId = payload.targetPlayerId as string | undefined;
      const targetTileIndex =
        payload.targetTileIndex !== undefined ? Number(payload.targetTileIndex) : NaN;
      const targetGroup = payload.targetGroup as string | undefined;

      // 監獄通行證：只在坐牢時可用
      if (key === "jail_pass") {
        if (!player.inJail) {
          return NextResponse.json({ error: "你並不在監獄中" }, { status: 400 });
        }
        await consumeHeldCard(playerId, key);
        await db
          .update(players)
          .set({ inJail: false, jailTurns: 0 })
          .where(eq(players.id, playerId));
        await addGameLog(
          roomId,
          `🎫 ${player.name} 使用監獄通行證，順利出獄！`,
          playerId,
          "jail"
        );
        await db
          .update(rooms)
          .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
          .where(eq(rooms.id, roomId));
        return NextResponse.json({ success: true });
      }

      // 怪獸咭
      if (key === "monster") {
        if (Number.isNaN(targetTileIndex)) {
          return NextResponse.json({ error: "請選擇要拆的目標格" }, { status: 400 });
        }

        // 怪獸咭可拆除路障
        const rbOnTile = (room.roadblocks || []).find((r) => r.tileIndex === targetTileIndex);
        if (payload.targetRoadblock || (rbOnTile && !propMap[targetTileIndex]?.houses && !propMap[targetTileIndex]?.hasHotel)) {
          if (!rbOnTile) {
            return NextResponse.json({ error: "該格沒有路障" }, { status: 400 });
          }
          await consumeHeldCard(playerId, "monster");
          await removeRoadblock(roomId, targetTileIndex);
          const placer = rbOnTile.ownerPlayerId
            ? (await db.select().from(players).where(eq(players.id, rbOnTile.ownerPlayerId)))[0]
            : null;
          await addGameLog(
            roomId,
            `🦖 ${player.name} 使用【怪獸咭】！怪獸踩爛了 ${placer?.name || "玩家"} 放在【${BOARD_TILES[targetTileIndex].name}】的路障！`,
            playerId,
            "card"
          );
          return NextResponse.json({ success: true });
        }

        const res = await monsterDemolishBuilding(roomId, playerId, targetTileIndex);
        if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
        return NextResponse.json({ success: true });
      }

      // 搶奪咭：先檢查目標是否有咭，再原子轉移（同時扣搶奪咭＋加入搶到的咭）
      if (key === "steal") {
        const [target] = await db
          .select()
          .from(players)
          .where(eq(players.id, targetPlayerId || ""));
        if (!target || target.isBankrupt || target.id === playerId) {
          return NextResponse.json({ error: "請選擇一位有效的其他玩家" }, { status: 400 });
        }

        const stealRes = await executeSteal(roomId, playerId, target.id);
        if (!stealRes.ok) {
          return NextResponse.json({ error: stealRes.error }, { status: 400 });
        }

        await db
          .update(rooms)
          .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
          .where(eq(rooms.id, roomId));
        return NextResponse.json({
          success: true,
          stolenCard: stealRes.stolenCard,
          targetName: target.name,
        });
      }

      // 其他需要指定玩家的咭
      const needsPlayer: HeldCardKey[] = ["level_poverty", "swap", "frame", "turtle"];
      if (needsPlayer.includes(key)) {
        const [target] = await db
          .select()
          .from(players)
          .where(eq(players.id, targetPlayerId || ""));
        if (!target || target.isBankrupt || target.id === playerId) {
          return NextResponse.json({ error: "請選擇一位有效的其他玩家" }, { status: 400 });
        }

        await consumeHeldCard(playerId, key);

        if (key === "level_poverty") {
          await addGameLog(
            roomId,
            `🪙 ${player.name} 使用【均貧咭】指定 ${target.name}！`,
            playerId,
            "card"
          );
          // 被指定者可用嫁禍咭代罰
          await applyPenalty(
            roomId,
            target.id,
            { kind: "level_poverty", actorId: playerId, label: `被均貧咭指定，全部現金平均分給所有玩家` },
            true
          );
        } else if (key === "swap") {
          await executeSwap(roomId, playerId, target.id);
        } else if (key === "frame") {
          await addGameLog(
            roomId,
            `🕵️ ${player.name} 使用【陷害咭】對付 ${target.name}！`,
            playerId,
            "card"
          );
          await applyPenalty(
            roomId,
            target.id,
            { kind: "jail", label: `被 ${player.name} 的陷害咭所陷害` },
            true
          );
        } else if (key === "turtle") {
          await db
            .update(players)
            .set({ turtleTurns: 3 })
            .where(eq(players.id, target.id));
          await addGameLog(
            roomId,
            `🐢 ${player.name} 使用【烏龜咭】！${target.name} 連續 3 回合只能走 1 步。`,
            playerId,
            "card"
          );
        }

        await db
          .update(rooms)
          .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
          .where(eq(rooms.id, roomId));
        return NextResponse.json({ success: true });
      }

      // 路障咭：需指定格位
      if (key === "roadblock") {
        if (Number.isNaN(targetTileIndex)) {
          return NextResponse.json({ error: "請選擇放置路障的格位" }, { status: 400 });
        }
        const placed = await placeRoadblock(roomId, playerId, targetTileIndex);
        if (!placed.ok) return NextResponse.json({ error: placed.error }, { status: 400 });
        await consumeHeldCard(playerId, key);
        return NextResponse.json({ success: true });
      }

      // 天使咭：需指定同色路段
      if (key === "angel") {
        if (!targetGroup) {
          return NextResponse.json({ error: "請選擇要祝福的路段" }, { status: 400 });
        }
        const res = await executeAngel(roomId, playerId, targetGroup);
        if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
        await consumeHeldCard(playerId, key);
        return NextResponse.json({ success: true });
      }

      // 嫁禍咭：被動咭，不能主動使用
      if (key === "scapegoat") {
        return NextResponse.json(
          { error: "嫁禍咭為被動咭：被罰入獄／付租／繳費／被均貧指定時會自動詢問是否轉嫁" },
          { status: 400 }
        );
      }

      return NextResponse.json({ error: "此咭牌暫不可使用" }, { status: 400 });
    }

    // ----------------------------------------------------
    // ACTION: RESOLVE SCAPEGOAT (嫁禍咭決定)
    // ----------------------------------------------------
    if (action === "resolve_scapegoat") {
      const res = await resolveScapegoat(
        roomId,
        playerId,
        Boolean(payload.accept),
        payload.targetPlayerId as string | undefined
      );
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      await db
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
        .where(eq(rooms.id, roomId));
      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: RESOLVE PUSH DECISION
    // 被推前一格後，玩家須決定是否購入該無主地／是否起一層樓。
    // 此決定屬於該玩家本人，不會阻塞當前回合玩家。
    // ----------------------------------------------------
    if (action === "resolve_push_decision") {
      const decision = player.pendingDecision;
      if (!decision) {
        return NextResponse.json({ error: "你沒有待處理的決定" }, { status: 400 });
      }

      const accept = Boolean(payload.accept);
      const tileIndex = decision.tileIndex ?? player.position;
      const tile = getTile(tileIndex);
      const decisionAmount = decision.amount ?? 0;

      if (decision.type === "buy") {
        if (!accept) {
          await db
            .update(players)
            .set({ pendingDecision: null })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `⏩ ${player.name} 決定不購買【${tile.name}】。`,
            playerId,
            "buy"
          );
          return NextResponse.json({ success: true });
        }

        if ((player.lapsCompleted || 0) < 1) {
          return NextResponse.json(
            { error: "第一個圈不能買地！須先經過起點完成一圈" },
            { status: 400 }
          );
        }
        if (!tile.price) {
          return NextResponse.json({ error: "此地不可購買" }, { status: 400 });
        }
        if (player.cash < tile.price) {
          return NextResponse.json(
            { error: `資金不足，購入【${tile.name}】需要 $${tile.price}` },
            { status: 400 }
          );
        }
        const existing = propMap[tileIndex];
        if (existing?.ownerPlayerId) {
          await db
            .update(players)
            .set({ pendingDecision: null })
            .where(eq(players.id, playerId));
          return NextResponse.json(
            { error: "該土地已被其他玩家購入" },
            { status: 400 }
          );
        }

        await db
          .update(players)
          .set({ cash: player.cash - tile.price, pendingDecision: null })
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

        await db
          .update(rooms)
          .set({
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `🏬 ${player.name} 被推前一格後，以 $${tile.price} 購入【${tile.name}】！（首次購入，本回合不可起屋）`,
          playerId,
          "buy"
        );
        return NextResponse.json({ success: true });
      }

      // decision.type === "build"
      if (!accept) {
        await db
          .update(players)
          .set({ pendingDecision: null })
          .where(eq(players.id, playerId));
        await addGameLog(
          roomId,
          `⏩ ${player.name} 暫不在【${tile.name}】起樓。`,
          playerId,
          "build"
        );
        return NextResponse.json({ success: true });
      }

      const built = await buildOneUnitForPlayer(roomId, playerId, tileIndex);
      if (!built.ok) {
        return NextResponse.json({ error: built.error }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: PASS PROPERTY
    // ----------------------------------------------------
    if (action === "pass_property") {
      const tile = getTile(player.position);
      await db
        .update(rooms)
        .set({
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `⏩ ${player.name} 選擇不購買【${tile.name}】`,
        playerId,
        "info"
      );

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: BUILD HOUSE / HOTEL
    // "踏中自己已買地方可起一層樓"
    // "遊戲只得32間樓和12間酒店"
    // ----------------------------------------------------
    if (action === "build_house") {
      const { tileIndex } = payload;
      const tile = getTile(tileIndex);

      if (room.currentTurnPlayerId !== playerId || room.turnPhase !== "action_completed") {
        return NextResponse.json({ error: "只可在自己的行動階段起樓" }, { status: 400 });
      }
      if (player.position !== Number(tileIndex)) {
        return NextResponse.json(
          { error: "規則：踏中自己已買地方先可起一層樓" },
          { status: 400 }
        );
      }
      if ((room.buildsThisLanding || 0) >= 1) {
        const justBought = room.boughtThisLandingTile === Number(tileIndex);
        return NextResponse.json(
          {
            error: justBought
              ? "第一次買地不能起屋！須日後再次踏中自己已買的地方才可起樓"
              : "今次踏中已起過一層樓，只可起一層",
          },
          { status: 400 }
        );
      }

      if (tile.type !== "property" || !tile.houseCost) {
        return NextResponse.json({ error: "該土地不可起樓" }, { status: 400 });
      }

      const prop = propMap[tileIndex];
      if (!prop || prop.ownerPlayerId !== playerId) {
        return NextResponse.json({ error: "你不是該物業的業主" }, { status: 400 });
      }

      if (prop.isMortgaged) {
        return NextResponse.json({ error: "該物業已抵押，無法起樓" }, { status: 400 });
      }

      if (prop.hasHotel) {
        return NextResponse.json({ error: "該物業已達到最高等級（酒店）" }, { status: 400 });
      }

      if (player.cash < tile.houseCost) {
        return NextResponse.json({ error: "資金不足支付建樓費用" }, { status: 400 });
      }

      // 規則：已取消可建房屋及酒店上限，銀行物資無限供應
      if (prop.houses < 4) {
        // Building a house (1 to 4)
        await db
          .update(properties)
          .set({ houses: prop.houses + 1 })
          .where(eq(properties.id, `${roomId}_${tileIndex}`));

        await db
          .update(players)
          .set({ cash: player.cash - tile.houseCost })
          .where(eq(players.id, playerId));

        await db
          .update(rooms)
          .set({
            bankHouses: room.bankHouses - 1,
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `🏗️ ${player.name} 在【${tile.name}】興建了第 ${prop.houses + 1} 間房屋 (花費 $${tile.houseCost})`,
          playerId,
          "build"
        );
      } else if (prop.houses === 4) {
        // Upgrading to Hotel!（已取消 12 間酒店上限）
        // Return 4 houses to bank, take 1 hotel
        await db
          .update(properties)
          .set({ houses: 0, hasHotel: true })
          .where(eq(properties.id, `${roomId}_${tileIndex}`));

        await db
          .update(players)
          .set({ cash: player.cash - tile.houseCost })
          .where(eq(players.id, playerId));

        await db
          .update(rooms)
          .set({
            bankHouses: room.bankHouses + 4,
            bankHotels: room.bankHotels - 1,
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `🏨 ${player.name} 在【${tile.name}】成功升級為【酒店】！(歸還4間房屋至銀行，花費 $${tile.houseCost})`,
          playerId,
          "build"
        );
      }

      await db
        .update(rooms)
        .set({
          buildsThisLanding: (room.buildsThisLanding || 0) + 1,
          version: sql`${rooms.version} + 1`,
        })
        .where(eq(rooms.id, roomId));

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: DEMOLISH HOUSE (拆樓)
    // "玩家可以在有需要資金的時候拆屋，拆屋所收回的金錢是房價的一半。"
    // ----------------------------------------------------
    if (action === "demolish_house") {
      const { tileIndex } = payload;
      const tile = getTile(tileIndex);
      const prop = propMap[tileIndex];

      if (!prop || prop.ownerPlayerId !== playerId) {
        return NextResponse.json({ error: "你不是該物業業主" }, { status: 400 });
      }

      if (!tile.houseCost) {
        return NextResponse.json({ error: "該土地無房屋" }, { status: 400 });
      }

      const refund = Math.floor(tile.houseCost / 2);

      if (prop.hasHotel) {
        // Demolish hotel -> turns back into 4 houses (or as many as bank allows)
        const housesGiven = Math.min(4, room.bankHouses);
        await db
          .update(properties)
          .set({ hasHotel: false, houses: housesGiven })
          .where(eq(properties.id, `${roomId}_${tileIndex}`));

        await db
          .update(players)
          .set({ cash: player.cash + refund })
          .where(eq(players.id, playerId));

        await db
          .update(rooms)
          .set({
            bankHotels: room.bankHotels + 1,
            bankHouses: room.bankHouses - housesGiven,
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `🏚️ ${player.name} 拆除【${tile.name}】的酒店，回收一半建費 $${refund}！`,
          playerId,
          "build"
        );
      } else if (prop.houses > 0) {
        // Demolish 1 house
        await db
          .update(properties)
          .set({ houses: prop.houses - 1 })
          .where(eq(properties.id, `${roomId}_${tileIndex}`));

        await db
          .update(players)
          .set({ cash: player.cash + refund })
          .where(eq(players.id, playerId));

        await db
          .update(rooms)
          .set({
            bankHouses: room.bankHouses + 1,
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `🏚️ ${player.name} 拆除【${tile.name}】的一間房屋，回收一半建費 $${refund}！(剩餘房屋: ${prop.houses - 1})`,
          playerId,
          "build"
        );
      } else {
        return NextResponse.json({ error: "該物業沒有房屋可拆" }, { status: 400 });
      }

      await trySettleDebt(roomId, playerId);
      return NextResponse.json({ success: true, refund });
    }

    // ----------------------------------------------------
    // ACTION: MORTGAGE PROPERTY (抵押)
    // "抵押一張地契，該地建築物強制清拆及回收房價的一半金錢。抵押需將地契底面反轉，
    //  再向銀行拿抵押的值，只要該地一直在抵押狀態，該地就不能收租。"
    // ----------------------------------------------------
    if (action === "mortgage_property") {
      const { tileIndex } = payload;
      const tile = getTile(tileIndex);
      const prop = propMap[tileIndex];

      if (!prop || prop.ownerPlayerId !== playerId) {
        return NextResponse.json({ error: "你不是該物業業主" }, { status: 400 });
      }

      if (prop.isMortgaged) {
        return NextResponse.json({ error: "該物業已經處於抵押狀態" }, { status: 400 });
      }

      const mortgageValue = tile.mortgage || Math.floor((tile.price || 0) / 2);
      let demolishRefund = 0;
      let returnedHouses = 0;
      let returnedHotels = 0;

      // Forced demolish of any houses / hotels on it!
      if (prop.hasHotel && tile.houseCost) {
        demolishRefund += Math.floor(tile.houseCost / 2) * 5;
        returnedHotels += 1;
      } else if (prop.houses > 0 && tile.houseCost) {
        demolishRefund += Math.floor(tile.houseCost / 2) * prop.houses;
        returnedHouses += prop.houses;
      }

      const totalReceived = mortgageValue + demolishRefund;

      await db
        .update(properties)
        .set({
          isMortgaged: true,
          houses: 0,
          hasHotel: false,
        })
        .where(eq(properties.id, `${roomId}_${tileIndex}`));

      await db
        .update(players)
        .set({ cash: player.cash + totalReceived })
        .where(eq(players.id, playerId));

      await db
        .update(rooms)
        .set({
          bankHouses: room.bankHouses + returnedHouses,
          bankHotels: room.bankHotels + returnedHotels,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `📑 ${player.name} 抵押了【${tile.name}】獲得 $${mortgageValue}${
          demolishRefund > 0 ? ` (建物強制清拆回收 $${demolishRefund})` : ""
        }，共入帳 $${totalReceived}。該地在抵押期間無法收取租金！`,
        playerId,
        "buy"
      );

      await trySettleDebt(roomId, playerId);
      return NextResponse.json({ success: true, totalReceived });
    }

    // ----------------------------------------------------
    // ACTION: UNMORTGAGE PROPERTY (解押)
    // "解押時需繳付的費用為：抵押時所獲取得款項，額外加上10%利息，如尾不足1元，亦作1元計。"
    // ----------------------------------------------------
    if (action === "unmortgage_property") {
      const { tileIndex } = payload;
      const tile = getTile(tileIndex);
      const prop = propMap[tileIndex];

      if (!prop || prop.ownerPlayerId !== playerId) {
        return NextResponse.json({ error: "你不是該物業業主" }, { status: 400 });
      }

      if (!prop.isMortgaged) {
        return NextResponse.json({ error: "該物業未被抵押" }, { status: 400 });
      }

      const mortgageValue = tile.mortgage || Math.floor((tile.price || 0) / 2);
      const unmortgageCost = getUnmortgageCost(mortgageValue);

      if (player.cash < unmortgageCost) {
        return NextResponse.json(
          { error: `資金不足！解押需要 $${unmortgageCost} (抵押金 $${mortgageValue} + 10%利息)` },
          { status: 400 }
        );
      }

      await db
        .update(properties)
        .set({ isMortgaged: false })
        .where(eq(properties.id, `${roomId}_${tileIndex}`));

      await db
        .update(players)
        .set({ cash: player.cash - unmortgageCost })
        .where(eq(players.id, playerId));

      await db
        .update(rooms)
        .set({
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🔓 ${player.name} 支付 $${unmortgageCost} (本金 $${mortgageValue} + 10%利息) 贖回【${tile.name}】，恢復正常收租！`,
        playerId,
        "buy"
      );

      return NextResponse.json({ success: true, unmortgageCost });
    }

    // ----------------------------------------------------
    // ACTION: RESOLVE TAX
    // "如到入息稅，可以選擇付200元"
    // ----------------------------------------------------
    if (action === "pay_tax") {
      const taxAmount = room.pendingAction?.amount || payload.amount || 200;
      if (player.cash < taxAmount) {
        await db
          .update(rooms)
          .set({
            turnPhase: "in_debt",
            pendingAction: {
              type: "pay_tax",
              amount: taxAmount,
            },
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));
        return NextResponse.json(
          { error: `現金不足 $${taxAmount}，請先拆樓或抵押` },
          { status: 400 }
        );
      }
      await db
        .update(players)
        .set({ cash: player.cash - taxAmount })
        .where(eq(players.id, playerId));

      await db
        .update(rooms)
        .set({
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🏛️ ${player.name} 繳付政府稅款 $${taxAmount}。`,
        playerId,
        "info"
      );

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: RESOLVE CARD (機會卡 / 公益福利卡)
    // ----------------------------------------------------
    if (action === "resolve_card") {
      const activeCard = room.activeCard;
      if (!activeCard) {
        return NextResponse.json({ error: "無待執行的卡片" }, { status: 400 });
      }

      const cardPool =
        activeCard.type === "chance" ? CHANCE_CARDS : COMMUNITY_CARDS;
      const card = cardPool.find((c) => c.id === activeCard.cardIndex);

      if (!card) {
        await db.update(rooms).set({ activeCard: null, turnPhase: "action_completed" }).where(eq(rooms.id, roomId));
        return NextResponse.json({ success: true });
      }

      // Execute card logic
      switch (card.action) {
        case "advance_go": {
          const goLaps = (player.lapsCompleted || 0) + 1;
          await db
            .update(players)
            .set({ position: 0, cash: player.cash + 200, lapsCompleted: goLaps })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `🎯 ${player.name} 前進至起點，領取 $200！（已完成 ${goLaps} 圈${goLaps === 1 ? "，現在起可以買地" : ""}）`,
            playerId,
            "card"
          );
          await resolveTileCrowding(roomId, 0, playerId);
          break;
        }

        case "advance_tile": {
          const target = card.targetIndex ?? 0;
          const oldPos = player.position;
          let newCash = player.cash;
          let newLaps = player.lapsCompleted || 0;

          if (target < oldPos) {
            // Passed GO
            newCash += 200;
            newLaps += 1;
            await addGameLog(
              roomId,
              `💰 ${player.name} 途經起點，領取 $200！（已完成 ${newLaps} 圈${newLaps === 1 ? "，現在起可以買地" : ""}）`,
              playerId,
              "info"
            );
          }

          await db
            .update(players)
            .set({ position: target, cash: newCash, lapsCompleted: newLaps })
            .where(eq(players.id, playerId));
          await resolveTileCrowding(roomId, target, playerId);

          // Check target tile
          const targetTile = getTile(target);
          if (targetTile.type === "property" || targetTile.type === "station") {
            const prop = propMap[target];
            if (!prop || !prop.ownerPlayerId) {
              await db
                .update(rooms)
                .set({
                  activeCard: null,
                  turnPhase: "buying",
                  pendingAction: { type: "buying", propertyId: target },
                  version: sql`${rooms.version} + 1`,
                })
                .where(eq(rooms.id, roomId));
              return NextResponse.json({ success: true });
            } else if (prop.ownerPlayerId !== playerId && !prop.isMortgaged) {
              // Pay rent
              const { rent } = calculateRent(target, propMap);
              await db
                .update(players)
                .set({ cash: newCash - rent })
                .where(eq(players.id, playerId));
              await db
                .update(players)
                .set({ cash: sql`${players.cash} + ${rent}` })
                .where(eq(players.id, prop.ownerPlayerId));
              await addGameLog(roomId, `💸 ${player.name} 前往【${targetTile.name}】，繳納租金 $${rent}！`, playerId, "rent");
            }
          }
          break;
        }

        case "nearest_station": {
          const stations = [5, 15, 25, 35];
          const curr = player.position;
          let target = stations.find((s) => s > curr);
          if (target === undefined) target = 5;

          const oldPos = player.position;
          let newCash = player.cash;
          let newLaps = player.lapsCompleted || 0;
          if (target < oldPos) {
            newCash += 200;
            newLaps += 1;
            await addGameLog(
              roomId,
              `💰 ${player.name} 途經起點，領取 $200！（已完成 ${newLaps} 圈${newLaps === 1 ? "，現在起可以買地" : ""}）`,
              playerId,
              "info"
            );
          }

          await db
            .update(players)
            .set({ position: target, cash: newCash, lapsCompleted: newLaps })
            .where(eq(players.id, playerId));
          await resolveTileCrowding(roomId, target, playerId);

          const prop = propMap[target];
          const stTile = getTile(target);
          if (!prop || !prop.ownerPlayerId) {
            await db
              .update(rooms)
              .set({
                activeCard: null,
                turnPhase: "buying",
                pendingAction: { type: "buying", propertyId: target },
                version: sql`${rooms.version} + 1`,
              })
              .where(eq(rooms.id, roomId));
            return NextResponse.json({ success: true });
          } else if (prop.ownerPlayerId !== playerId && !prop.isMortgaged) {
            const { rent } = calculateRent(target, propMap, 7, 2); // 2x rent
            await db
              .update(players)
              .set({ cash: newCash - rent })
              .where(eq(players.id, playerId));
            await db
              .update(players)
              .set({ cash: sql`${players.cash} + ${rent}` })
              .where(eq(players.id, prop.ownerPlayerId));
            await addGameLog(roomId, `🚂 ${player.name} 到達【${stTile.name}】，按卡片指示付雙倍租金 $${rent}！`, playerId, "rent");
          }
          break;
        }

        case "nearest_utility": {
          const utils = [12, 28];
          const curr = player.position;
          let target = utils.find((u) => u > curr);
          if (target === undefined) target = 12;

          const oldPos = player.position;
          let newCash = player.cash;
          let newLaps = player.lapsCompleted || 0;
          if (target < oldPos) {
            newCash += 200;
            newLaps += 1;
            await addGameLog(
              roomId,
              `💰 ${player.name} 途經起點，領取 $200！（已完成 ${newLaps} 圈${newLaps === 1 ? "，現在起可以買地" : ""}）`,
              playerId,
              "info"
            );
          }

          await db
            .update(players)
            .set({ position: target, cash: newCash, lapsCompleted: newLaps })
            .where(eq(players.id, playerId));
          await resolveTileCrowding(roomId, target, playerId);

          const prop = propMap[target];
          const utTile = getTile(target);
          if (!prop || !prop.ownerPlayerId) {
            await db
              .update(rooms)
              .set({
                activeCard: null,
                turnPhase: "buying",
                pendingAction: { type: "buying", propertyId: target },
                version: sql`${rooms.version} + 1`,
              })
              .where(eq(rooms.id, roomId));
            return NextResponse.json({ success: true });
          } else if (prop.ownerPlayerId !== playerId && !prop.isMortgaged) {
            const d1 = Math.floor(Math.random() * 6) + 1;
            const d2 = Math.floor(Math.random() * 6) + 1;
            const rent = (d1 + d2) * 10;
            await db
              .update(players)
              .set({ cash: newCash - rent })
              .where(eq(players.id, playerId));
            await db
              .update(players)
              .set({ cash: sql`${players.cash} + ${rent}` })
              .where(eq(players.id, prop.ownerPlayerId));
            await addGameLog(roomId, `💡 ${player.name} 前往【${utTile.name}】，擲出 ${d1}+${d2}=${d1+d2} 點，支付10倍租金 $${rent}！`, playerId, "rent");
          }
          break;
        }

        case "collect": {
          const amt = card.amount || 50;
          await db
            .update(players)
            .set({ cash: player.cash + amt })
            .where(eq(players.id, playerId));
          await addGameLog(roomId, `💵 ${player.name} 獲得 $${amt}`, playerId, "card");
          break;
        }

        case "pay": {
          const amt = card.amount || 50;
          await db
            .update(players)
            .set({ cash: player.cash - amt })
            .where(eq(players.id, playerId));
          await addGameLog(roomId, `💸 ${player.name} 繳付 $${amt}`, playerId, "card");
          break;
        }

        case "get_out_of_jail": {
          await db
            .update(players)
            .set({ outOfJailCards: player.outOfJailCards + 1 })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `🎴 ${player.name} 將一張可保留的神秘功能咭悄悄收入咭庫！`,
            playerId,
            "card"
          );
          break;
        }

        case "get_monster_card": {
          await db
            .update(players)
            .set({ monsterCards: (player.monsterCards || 0) + 1 })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `🎴 ${player.name} 將一張可保留的神秘功能咭悄悄收入咭庫！`,
            playerId,
            "card"
          );
          break;
        }

        case "disaster": {
          await executeDisaster(roomId, playerId);
          break;
        }

        case "equalize_wealth": {
          await executeEqualizeWealth(roomId, playerId);
          break;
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
            await addHeldCard(roomId, playerId, card.holdKey);
          }
          break;
        }

        case "go_to_jail": {
          await db
            .update(players)
            .set({
              inJail: true,
              position: 10,
              jailTurns: 0,
            })
            .where(eq(players.id, playerId));
          await addGameLog(
            roomId,
            `🚨 ${player.name} 抽中「即時入獄」咭！必須把棋放進監獄，不得領取起點獎金！`,
            playerId,
            "jail"
          );
          break;
        }

        case "repairs": {
          const perHouse = card.perHouse || 25;
          const perHotel = card.perHotel || 100;

          // Count all houses & hotels owned by this player
          let totalHouses = 0;
          let totalHotels = 0;
          Object.values(propMap).forEach((p) => {
            if (p.ownerPlayerId === playerId) {
              if (p.hasHotel) totalHotels++;
              else totalHouses += p.houses;
            }
          });

          const repairCost = totalHouses * perHouse + totalHotels * perHotel;
          await db
            .update(players)
            .set({ cash: player.cash - repairCost })
            .where(eq(players.id, playerId));

          await addGameLog(
            roomId,
            `🔨 ${player.name} 房屋修繕費：${totalHouses} 間房 x $${perHouse} + ${totalHotels} 間酒店 x $${perHotel} = 總計 $${repairCost}`,
            playerId,
            "card"
          );
          break;
        }

        case "pay_each_player": {
          const amt = card.amount || 50;
          const otherPlayers = await db
            .select()
            .from(players)
            .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));

          const recipients = otherPlayers.filter((p) => p.id !== playerId);
          const totalPaid = amt * recipients.length;

          await db
            .update(players)
            .set({ cash: player.cash - totalPaid })
            .where(eq(players.id, playerId));

          for (const recipient of recipients) {
            await db
              .update(players)
              .set({ cash: recipient.cash + amt })
              .where(eq(players.id, recipient.id));
          }

          await addGameLog(
            roomId,
            `🎁 ${player.name} 向每位玩家支付 $${amt} (共 $${totalPaid})`,
            playerId,
            "card"
          );
          break;
        }

        case "collect_from_each_player": {
          const amt = card.amount || 10;
          const otherPlayers = await db
            .select()
            .from(players)
            .where(and(eq(players.roomId, roomId), eq(players.isBankrupt, false)));

          const payers = otherPlayers.filter((p) => p.id !== playerId);
          let totalCollected = 0;

          for (const payer of payers) {
            const take = Math.min(amt, payer.cash);
            await db
              .update(players)
              .set({ cash: payer.cash - take })
              .where(eq(players.id, payer.id));
            totalCollected += take;
          }

          await db
            .update(players)
            .set({ cash: player.cash + totalCollected })
            .where(eq(players.id, playerId));

          await addGameLog(
            roomId,
            `🎉 ${player.name} 向每位玩家收取 $${amt} (共獲得 $${totalCollected})`,
            playerId,
            "card"
          );
          break;
        }

        case "go_back": {
          const newPos = (player.position - 3 + 40) % 40;
          await addGameLog(
            roomId,
            `🔙 ${player.name} 後退三步至【${BOARD_TILES[newPos].name}】，並按該格規則處理。`,
            playerId,
            "card"
          );
          await db
            .update(rooms)
            .set({ activeCard: null, updatedAt: new Date() })
            .where(eq(rooms.id, roomId));
          const freshMap = await getPropertiesMap(roomId);
          await handlePlayerMovement(
            roomId,
            { ...player, cash: player.cash },
            newPos,
            room.dice || [1, 1],
            false,
            freshMap
          );
          return NextResponse.json({ success: true, moved: true });
        }
      }

      const [afterCard] = await db.select().from(players).where(eq(players.id, playerId));
      if (afterCard && afterCard.cash < 0) {
        await db
          .update(rooms)
          .set({
            activeCard: null,
            turnPhase: "in_debt",
            pendingAction: { type: "cover_deficit", amount: -afterCard.cash },
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));
        await addGameLog(
          roomId,
          `⚠️ ${player.name} 執行卡片後現金為 -$${Math.abs(afterCard.cash)}，需拆樓或抵押籌資。`,
          playerId,
          "card"
        );
        return NextResponse.json({ success: true, inDebt: true });
      }

      await db
        .update(rooms)
        .set({
          activeCard: null,
          turnPhase: "action_completed",
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      return NextResponse.json({ success: true });
    }

    // ----------------------------------------------------
    // ACTION: END TURN
    // ----------------------------------------------------
    if (action === "end_turn") {
      if (room.currentTurnPlayerId !== playerId) {
        return NextResponse.json({ error: "還沒輪到你的回合" }, { status: 400 });
      }
      if (player.cash < 0) {
        await db
          .update(rooms)
          .set({
            turnPhase: "in_debt",
            pendingAction: { type: "cover_deficit", amount: -player.cash },
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));
        return NextResponse.json(
          { error: "現金為負數，請先拆樓或抵押" },
          { status: 400 }
        );
      }
      if (room.turnPhase === "in_debt") {
        return NextResponse.json(
          { error: "仍有未清債務，不能結束回合" },
          { status: 400 }
        );
      }
      if (room.turnPhase === "buying" || room.turnPhase === "tax" || room.turnPhase === "card_drawn") {
        return NextResponse.json({ error: "請先完成當前行動" }, { status: 400 });
      }

      // If rolled doubles (and not in jail), get another turn!
      const canRollAgain = Boolean(
        room.doublesCount > 0 &&
        room.doublesCount < 3 &&
        !player.inJail &&
        room.dice &&
        room.dice[0] === room.dice[1]
      );

      await advanceToNextTurn(roomId, canRollAgain);
      return NextResponse.json({ success: true, canRollAgain });
    }

    // ----------------------------------------------------
    // ACTION: BANKRUPTCY (破產)
    // "當玩家拆樓、押地後都沒有錢繳付時，即告破產。
    //  如破產予某一個對手，則該對手接管他的全部資產。此時對手對抵押的地須繳付10%利息作轉手費，
    //  並可即時付押價解押。如果不解押，以後解押時則需另付10%利息。
    //  如破產予銀行，資產全歸銀行"
    // ----------------------------------------------------
    if (action === "declare_bankruptcy") {
      const { creditorId } = payload;
      if (room.turnPhase !== "in_debt" && player.cash >= 0) {
        return NextResponse.json(
          { error: "只有無力償還時才可宣布破產" },
          { status: 400 }
        );
      }

      const ownedNow = await db
        .select()
        .from(properties)
        .where(and(eq(properties.roomId, roomId), eq(properties.ownerPlayerId, playerId)));
      const canStillRaise = ownedNow.some(
        (p) => !p.isMortgaged || p.houses > 0 || p.hasHotel
      );
      if (canStillRaise) {
        return NextResponse.json(
          { error: "請先拆樓，並抵押全部物業。仍不足才可破產。" },
          { status: 400 }
        );
      }

      // Mark player bankrupt
      await db
        .update(players)
        .set({
          isBankrupt: true,
          cash: 0,
          bankruptToPlayerId: creditorId || null,
        })
        .where(eq(players.id, playerId));

      if (creditorId) {
        // Bankrupt to opponent
        const [creditor] = await db
          .select()
          .from(players)
          .where(eq(players.id, creditorId));

        if (creditor) {
          // Transfer remaining cash
          if (player.cash > 0) {
            await db
              .update(players)
              .set({ cash: creditor.cash + player.cash })
              .where(eq(players.id, creditorId));
          }

          // Transfer Out of Jail cards + 所有收藏功能咭 + 怪獸咭
          const creditorHeld = (creditor.heldCards || {}) as Record<string, number>;
          const payerHeld = (player.heldCards || {}) as Record<string, number>;
          const mergedHeld: Record<string, number> = { ...creditorHeld };
          for (const [k, v] of Object.entries(payerHeld)) {
            mergedHeld[k] = (mergedHeld[k] || 0) + (v || 0);
          }

          await db
            .update(players)
            .set({
              outOfJailCards: creditor.outOfJailCards + player.outOfJailCards,
              monsterCards: (creditor.monsterCards || 0) + (player.monsterCards || 0),
              heldCards: mergedHeld,
            })
            .where(eq(players.id, creditorId));

          await db
            .update(players)
            .set({ heldCards: {}, monsterCards: 0, outOfJailCards: 0 })
            .where(eq(players.id, playerId));

          // Transfer all properties
          const playerProps = await db
            .select()
            .from(properties)
            .where(
              and(
                eq(properties.roomId, roomId),
                eq(properties.ownerPlayerId, playerId)
              )
            );

          let totalTransferFee = 0;
          for (const p of playerProps) {
            const tile = getTile(p.tileIndex);
            const mVal = tile.mortgage || Math.floor((tile.price || 0) / 2);

            if (p.isMortgaged) {
              // Opponent must pay 10% transfer fee to bank immediately!
              const fee = getTransferFee(mVal);
              totalTransferFee += fee;
            }

            await db
              .update(properties)
              .set({ ownerPlayerId: creditorId })
              .where(eq(properties.id, p.id));
          }

          // Deduct transfer fees from creditor if any mortgaged lands transferred
          if (totalTransferFee > 0) {
            await db
              .update(players)
              .set({ cash: sql`${players.cash} - ${totalTransferFee}` })
              .where(eq(players.id, creditorId));
          }

          await addGameLog(
            roomId,
            `☠️ ${player.name} 無力償還債務，宣布破產！全部資產（${playerProps.length} 處物業及現金）由 ${creditor.name} 全數接管！${
              totalTransferFee > 0
                ? `(其中抵押物業依規則繳付銀行 10% 轉手手續費 $${totalTransferFee})`
                : ""
            }`,
            playerId,
            "bankruptcy"
          );
        }
      } else {
        // Bankrupt to Bank
        // Unmortgage all properties, demolish all houses, return to unowned bank pool
        const playerProps = await db
          .select()
          .from(properties)
          .where(
            and(
              eq(properties.roomId, roomId),
              eq(properties.ownerPlayerId, playerId)
            )
          );

        let recoveredHouses = 0;
        let recoveredHotels = 0;

        for (const p of playerProps) {
          if (p.hasHotel) recoveredHotels++;
          else recoveredHouses += p.houses;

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
            bankHouses: room.bankHouses + recoveredHouses,
            bankHotels: room.bankHotels + recoveredHotels,
            version: sql`${rooms.version} + 1`,
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `☠️ ${player.name} 向銀行宣布破產！所擁有的 ${playerProps.length} 處地契全數歸還銀行，重置為無主狀態！`,
          playerId,
          "bankruptcy"
        );
      }

      // Check if winner exists
      const winnerId = await checkForWinner(roomId);
      if (!winnerId) {
        await advanceToNextTurn(roomId, false);
      }

      return NextResponse.json({ success: true, bankrupt: true });
    }

    if (action === "trade") {
      const { targetPlayerId, offerCash, requestCash, offerProps, requestProps, offerCards, requestCards } = payload;
      const [targetPlayer] = await db
        .select()
        .from(players)
        .where(eq(players.id, targetPlayerId));
      if (!targetPlayer || targetPlayer.isBankrupt) {
        return NextResponse.json({ error: "找不到交易對象" }, { status: 400 });
      }

      const offCash = Math.max(0, Number(offerCash) || 0);
      const reqCash = Math.max(0, Number(requestCash) || 0);
      const offProps = Array.isArray(offerProps) ? offerProps.map(Number) : [];
      const reqProps = Array.isArray(requestProps) ? requestProps.map(Number) : [];
      const offCards = Math.max(0, Number(offerCards) || 0);
      const reqCards = Math.max(0, Number(requestCards) || 0);

      if (offCash === 0 && reqCash === 0 && offProps.length === 0 && reqProps.length === 0 && offCards === 0 && reqCards === 0) {
        return NextResponse.json({ error: "請至少放入一項交易內容" }, { status: 400 });
      }
      if (player.cash < offCash) {
        return NextResponse.json({ error: "你提供的現金不足" }, { status: 400 });
      }
      if ((offCards > 0 && offCash > 50 && reqProps.length === 0 && reqCash === 0) || (reqCards > 0 && offCash > 50 && offProps.length === 0 && reqCash === 0)) {
        return NextResponse.json({ error: "監獄通行證交易價格不能超過 $50" }, { status: 400 });
      }

      const offerId = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const offerRow = {
        offerCash: offCash,
        requestCash: reqCash,
        offerProps: offProps,
        requestProps: reqProps,
        offerCards: offCards,
        requestCards: reqCards,
      };
      await db.insert(tradeOffers).values({
        id: offerId,
        roomId,
        fromPlayerId: playerId,
        toPlayerId: targetPlayerId,
        ...offerRow,
        status: "pending",
      });

      await addGameLog(
        roomId,
        `📨 ${player.name} 向 ${targetPlayer.name} 送出交易提議，等待對方確認。`,
        playerId,
        "info"
      );

      if (targetPlayer.isAi) {
        const accept = aiShouldAcceptTrade(offerRow, targetPlayer.cash, targetPlayer.outOfJailCards);
        if (accept) {
          await executeTradeOffer(offerId);
        } else {
          await db.update(tradeOffers).set({ status: "rejected" }).where(eq(tradeOffers.id, offerId));
          await addGameLog(roomId, `🤖 ${targetPlayer.name} 拒絕了交易提議。`, targetPlayer.id, "info");
        }
      }

      return NextResponse.json({ success: true, proposed: true });
    }

    if (action === "respond_trade") {
      const { offerId, accept } = payload;
      const [offer] = await db.select().from(tradeOffers).where(eq(tradeOffers.id, offerId));
      if (!offer || offer.roomId !== roomId || offer.status !== "pending") {
        return NextResponse.json({ error: "找不到待處理交易" }, { status: 404 });
      }
      if (offer.toPlayerId !== playerId && offer.fromPlayerId !== playerId) {
        return NextResponse.json({ error: "你不是這宗交易的當事人" }, { status: 403 });
      }
      if (!accept) {
        if (offer.toPlayerId !== playerId && offer.fromPlayerId !== playerId) {
          return NextResponse.json({ error: "無法處理" }, { status: 403 });
        }
        const nextStatus = offer.fromPlayerId === playerId ? "cancelled" : "rejected";
        await db.update(tradeOffers).set({ status: nextStatus }).where(eq(tradeOffers.id, offerId));
        await addGameLog(
          roomId,
          nextStatus === "cancelled"
            ? `🚫 ${player.name} 取消了交易提議。`
            : `🚫 ${player.name} 拒絕了交易提議。`,
          playerId,
          "info"
        );
        return NextResponse.json({ success: true });
      }
      if (offer.toPlayerId !== playerId) {
        return NextResponse.json({ error: "只有收到提議的一方可以同意" }, { status: 403 });
      }
      await executeTradeOffer(offerId);
      return NextResponse.json({ success: true });
    }

    if (action === "settle_debt") {
      const ok = await trySettleDebt(roomId, playerId);
      if (!ok) {
        return NextResponse.json({ error: "資金仍不足，未能結清債務" }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === "chat") {
      const message = String(payload.message || "").trim().slice(0, 180);
      if (!message) {
        return NextResponse.json({ error: "訊息不能為空" }, { status: 400 });
      }
      await db.insert(chatMessages).values({
        id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        roomId,
        playerId,
        playerName: player.name,
        message,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "kick_player") {
      if (room.hostPlayerId !== playerId) {
        return NextResponse.json({ error: "只有房長可以踢人" }, { status: 403 });
      }
      if (room.status !== "waiting") {
        return NextResponse.json({ error: "遊戲開始後不能踢人" }, { status: 400 });
      }
      const targetId = payload.targetPlayerId as string;
      if (!targetId || targetId === playerId) {
        return NextResponse.json({ error: "不能踢走自己" }, { status: 400 });
      }
      const [target] = await db.select().from(players).where(eq(players.id, targetId));
      if (!target || target.roomId !== roomId) {
        return NextResponse.json({ error: "找不到玩家" }, { status: 404 });
      }
      await db.delete(players).where(eq(players.id, targetId));
      await db
        .update(rooms)
        .set({
          turnOrder: (room.turnOrder || []).filter((id) => id !== targetId),
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));
      await addGameLog(roomId, `🚪 房長把 ${target.name} 移出房間。`, playerId, "info");
      return NextResponse.json({ success: true });
    }

    if (action === "leave_room") {
      if (room.status === "waiting" || room.status === "rolling_order") {
        await db.delete(players).where(eq(players.id, playerId));
        const remaining = (room.turnOrder || []).filter((id) => id !== playerId);
        const nextHost = room.hostPlayerId === playerId ? remaining[0] || playerId : room.hostPlayerId;
        await db
          .update(rooms)
          .set({
            turnOrder: remaining,
            hostPlayerId: nextHost,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));
        await addGameLog(roomId, `👋 ${player.name} 離開了房間。`, playerId, "info");
        return NextResponse.json({ success: true, left: true });
      }

      if (!player.isBankrupt && room.status === "playing") {
        await db
          .update(players)
          .set({ isBankrupt: true, cash: 0, bankruptToPlayerId: null })
          .where(eq(players.id, playerId));
        const owned = await db
          .select()
          .from(properties)
          .where(and(eq(properties.roomId, roomId), eq(properties.ownerPlayerId, playerId)));
        let recoveredHouses = 0;
        let recoveredHotels = 0;
        for (const p of owned) {
          if (p.hasHotel) recoveredHotels += 1;
          else recoveredHouses += p.houses;
          await db
            .update(properties)
            .set({ ownerPlayerId: null, houses: 0, hasHotel: false, isMortgaged: false })
            .where(eq(properties.id, p.id));
        }
        await db
          .update(rooms)
          .set({
            bankHouses: room.bankHouses + recoveredHouses,
            bankHotels: room.bankHotels + recoveredHotels,
          })
          .where(eq(rooms.id, roomId));
        await addGameLog(
          roomId,
          `🚪 ${player.name} 中途離開，視作向銀行破產，資產歸還銀行。`,
          playerId,
          "bankruptcy"
        );
        const winnerId = await checkForWinner(roomId);
        if (!winnerId && room.currentTurnPlayerId === playerId) {
          await advanceToNextTurn(roomId, false);
        }
      }
      return NextResponse.json({ success: true, left: true });
    }

    // ----------------------------------------------------
    // TEST MODE ACTIONS (僅在測試模式房間開放)
    // ----------------------------------------------------
    if (action === "test_grant_all_cards") {
      if (!room.isTestMode) {
        return NextResponse.json({ error: "僅測試模式可用" }, { status: 403 });
      }
      const count = Math.max(1, Math.min(5, Number(payload.count) || 1));
      const full = buildFullCardInventory(count);
      const targetAll = Boolean(payload.targetAll);

      if (targetAll) {
        const all = await db.select().from(players).where(eq(players.roomId, roomId));
        for (const p of all) {
          const merged: Record<string, number> = {
            ...((p.heldCards || {}) as Record<string, number>),
          };
          for (const [k, v] of Object.entries(full.heldCards)) {
            merged[k] = Number(merged[k] || 0) + v;
          }
          await db
            .update(players)
            .set({
              monsterCards: (p.monsterCards || 0) + full.monsterCards,
              outOfJailCards: (p.outOfJailCards || 0) + full.outOfJailCards,
              heldCards: merged,
            })
            .where(eq(players.id, p.id));
        }
        await addGameLog(
          roomId,
          `🧪 測試模式：為全場所有玩家各補充全套咭牌 ×${count}！`,
          playerId,
          "info"
        );
      } else {
        const merged: Record<string, number> = {
          ...((player.heldCards || {}) as Record<string, number>),
        };
        for (const [k, v] of Object.entries(full.heldCards)) {
          merged[k] = Number(merged[k] || 0) + v;
        }
        await db
          .update(players)
          .set({
            monsterCards: (player.monsterCards || 0) + full.monsterCards,
            outOfJailCards: (player.outOfJailCards || 0) + full.outOfJailCards,
            heldCards: merged,
          })
          .where(eq(players.id, playerId));
        await addGameLog(
          roomId,
          `🧪 測試模式：為 ${player.name} 補充全套咭牌 ×${count}！`,
          playerId,
          "info"
        );
      }

      await db
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
        .where(eq(rooms.id, roomId));
      return NextResponse.json({ success: true });
    }

    if (action === "test_add_cash") {
      if (!room.isTestMode) {
        return NextResponse.json({ error: "僅測試模式可用" }, { status: 403 });
      }
      const delta = Number(payload.amount) || 2000;
      await db
        .update(players)
        .set({ cash: player.cash + delta })
        .where(eq(players.id, playerId));
      await db
        .update(rooms)
        .set({ version: sql`${rooms.version} + 1`, updatedAt: new Date() })
        .where(eq(rooms.id, roomId));
      await addGameLog(
        roomId,
        `🧪 測試模式：${player.name} 資金調整 ${delta >= 0 ? `+$${delta}` : `-$${Math.abs(delta)}`}`,
        playerId,
        "info"
      );
      return NextResponse.json({ success: true });
    }

    if (action === "test_draw_card") {
      if (!room.isTestMode) {
        return NextResponse.json({ error: "僅測試模式可用" }, { status: 403 });
      }
      if (room.currentTurnPlayerId !== playerId) {
        return NextResponse.json({ error: "請在你的回合使用" }, { status: 400 });
      }
      const cardId = Number(payload.cardIndex);
      const cardDef = CHANCE_CARDS.find((c) => c.id === cardId);
      if (!cardDef) {
        return NextResponse.json({ error: "找不到該機會咭" }, { status: 400 });
      }
      const retainable = isRetainableCardAction(cardDef.action);
      await db
        .update(rooms)
        .set({
          activeCard: {
            type: "chance",
            cardIndex: cardDef.id,
            title: cardDef.title,
            description: cardDef.description,
            effect: cardDef.action,
            value: cardDef.amount,
            isRetainable: retainable,
          },
          turnPhase: "card_drawn",
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));
      await addGameLog(
        roomId,
        retainable
          ? `🧪 測試模式：${player.name} 抽中了一張可保留的神秘功能咭！`
          : `🧪 測試模式：${player.name} 觸發機會咭【${cardDef.title}】！`,
        playerId,
        "card"
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "無效的操作類型" }, { status: 400 });
  } catch (err: any) {
    console.error("Action handler error", err);
    return NextResponse.json(
      { error: "操作處理失敗: " + err.message },
      { status: 500 }
    );
  }
}

/**
 * Handles landing on a tile after player moves
 */
async function handlePlayerMovement(
  roomId: string,
  player: any,
  newPos: number,
  dice: [number, number],
  isDoubles: boolean,
  propMap: Record<number, any>
) {
  const tile = getTile(newPos);
  const diceSum = dice[0] + dice[1];

  // Update position in db
  await db
    .update(players)
    .set({ position: newPos })
    .where(eq(players.id, player.id));

  // 同格不可共存：原本停留在該格的棋子會被推前一格（照價交租）
  await resolveTileCrowding(roomId, newPos, player.id);

  // 1. GO TO JAIL (tile 30)
  if (tile.specialType === "go_to_jail") {
    await db
      .update(players)
      .set({
        position: 10,
        inJail: true,
        jailTurns: 0,
      })
      .where(eq(players.id, player.id));

    await db
      .update(rooms)
      .set({
        dice,
        doublesCount: 0,
        turnPhase: "action_completed",
        pendingAction: null,
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `🚨 ${player.name} 踏入【前往入獄】，直接被押解進監獄！不得領取起點獎金。`,
      player.id,
      "jail"
    );
    return;
  }

  // 2. FREE PARKING (tile 20) or JUST VISITING (tile 10)
  if (tile.specialType === "parking" || tile.specialType === "jail") {
    await db
      .update(rooms)
      .set({
        dice,
        turnPhase: "action_completed",
        pendingAction: null,
        buildsThisLanding: 0,
        boughtThisLandingTile: null,
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    // 規則：踏中「探監」要付 $50 給坐監的玩家
    if (tile.specialType === "jail") {
      await payJailVisitFee(roomId, player.id);
    } else {
      await addGameLog(
        roomId,
        `🌿 ${player.name} 抵達【${tile.name}】，免費泊車，無事發生。`,
        player.id,
        "info"
      );
    }
    return;
  }

  // 3. TAX (tile 4 入息稅)
  // "如到入息稅，可以選擇付200元"
  if (tile.specialType === "tax") {
    await db
      .update(rooms)
      .set({
        dice,
        turnPhase: "tax",
        pendingAction: { type: "pay_tax", amount: 200 },
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `🏛️ ${player.name} 抵達【入息稅】，請繳納稅款 $200。`,
      player.id,
      "info"
    );
    return;
  }

  // 4. LUXURY TAX (tile 38 薪俸稅/奢侈稅)
  if (tile.specialType === "luxury_tax") {
    if (player.cash < 100) {
      await db
        .update(rooms)
        .set({
          dice,
          turnPhase: "in_debt",
          pendingAction: { type: "pay_tax", amount: 100 },
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));
      await addGameLog(
        roomId,
        `⚠️ ${player.name} 抵達【薪俸稅】但現金不足 $100，需先融資。`,
        player.id,
        "info"
      );
      return;
    }
    await db
      .update(players)
      .set({ cash: player.cash - 100 })
      .where(eq(players.id, player.id));

    await db
      .update(rooms)
      .set({
        dice,
        turnPhase: "action_completed",
        pendingAction: null,
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    await addGameLog(
      roomId,
      `🏛️ ${player.name} 抵達【薪俸稅】，繳納稅款 $100。`,
      player.id,
      "info"
    );
    return;
  }

  // 5. CHANCE (7, 22, 36) or COMMUNITY CHEST (2, 17, 33)
  if (tile.specialType === "chance" || tile.specialType === "community") {
    const isChance = tile.specialType === "chance";
    const [currentRoom] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, roomId));

    const deck = isChance
      ? currentRoom.chanceDeck || []
      : currentRoom.communityDeck || [];

    let currentDeck = [...deck];
    if (currentDeck.length === 0) {
      // 機會牌 17 張（含怪獸咭）／公益福利牌 16 張
      const size = isChance ? CHANCE_DECK_SIZE : COMMUNITY_DECK_SIZE;
      currentDeck = shuffleArray(Array.from({ length: size }, (_, i) => i));
    }

    const cardIndex = currentDeck.shift()!;
    currentDeck.push(cardIndex); // Put back to bottom

    const cardDef = (isChance ? CHANCE_CARDS : COMMUNITY_CARDS).find(
      (c) => c.id === cardIndex
    )!;

    const retainable = isRetainableCardAction(cardDef.action);

    await db
      .update(rooms)
      .set({
        dice,
        [isChance ? "chanceDeck" : "communityDeck"]: currentDeck,
        activeCard: {
          type: isChance ? "chance" : "community",
          cardIndex,
          title: cardDef.title,
          description: cardDef.description,
          effect: cardDef.action,
          value: cardDef.amount,
          isRetainable: retainable,
        },
        turnPhase: "card_drawn",
        version: sql`${rooms.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, roomId));

    if (retainable) {
      await addGameLog(
        roomId,
        `🎴 ${player.name} 抵達【${tile.name}】，抽中了一張可保留的神秘功能咭！`,
        player.id,
        "card"
      );
    } else {
      await addGameLog(
        roomId,
        `🎴 ${player.name} 抵達【${tile.name}】，抽取了一張【${
          isChance ? "機會卡" : "公益福利卡"
        }】：${cardDef.title} - ${cardDef.description}`,
        player.id,
        "card"
      );
    }
    return;
  }

  // 6. PROPERTY / STATION / UTILITY
  if (tile.type === "property" || tile.type === "station" || tile.type === "utility") {
    const prop = propMap[newPos];

    // Case A: Unowned property
    if (!prop || !prop.ownerPlayerId) {
      await db
        .update(rooms)
        .set({
          dice,
          turnPhase: "buying",
          pendingAction: {
            type: "buy_property",
            propertyId: newPos,
            amount: tile.price,
          },
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `📍 ${player.name} 抵達未被購買的土地【${tile.name}】(售價 $${tile.price})，可選擇購買或放棄。`,
        player.id,
        "buy"
      );
      return;
    }

    // Case B: Land on own property
    // "交易：踏中自己已買地方可起一層樓"
    if (prop.ownerPlayerId === player.id) {
      await db
        .update(rooms)
        .set({
          dice,
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🏡 ${player.name} 踏中自己名下的【${tile.name}】${
          tile.houseCost ? `，可選擇起樓擴建物業 (建費 $${tile.houseCost})。` : ""
        }`,
        player.id,
        "info"
      );
      return;
    }

    // Case C: Land on other player's property -> PAY RENT!
    // "如到已有人購買且沒有被抵押的土地，玩家按價交租"
    // "只要該地一直在抵押狀態，該地就不能收租。"
    if (prop.isMortgaged) {
      await db
        .update(rooms)
        .set({
          dice,
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `💤 ${player.name} 抵達【${tile.name}】，但該地已抵押，因此無需交租！`,
        player.id,
        "rent"
      );
      return;
    }

    // Calculate rent
    const rentDetails = calculateRent(newPos, propMap, diceSum);
    const rent = rentDetails.rent;
    const ownerId = prop.ownerPlayerId;

    const [owner] = await db
      .select()
      .from(players)
      .where(eq(players.id, ownerId));

    // 陷害咭規則：業主坐牢期間不能收租
    if (rent > 0 && owner && owner.inJail) {
      await db
        .update(rooms)
        .set({
          dice,
          turnPhase: "action_completed",
          pendingAction: null,
          version: sql`${rooms.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, roomId));

      await addGameLog(
        roomId,
        `🚫 業主 ${owner.name} 正在坐牢，不能收租！${player.name} 踏中【${tile.name}】無需付款。`,
        player.id,
        "rent"
      );
      return;
    }

    if (rent > 0 && owner) {
      // Check if player has enough cash
      if (player.cash >= rent) {
        await db
          .update(players)
          .set({ cash: player.cash - rent })
          .where(eq(players.id, player.id));

        await db
          .update(players)
          .set({ cash: owner.cash + rent })
          .where(eq(players.id, ownerId));

        await db
          .update(rooms)
          .set({
            dice,
            turnPhase: "action_completed",
            pendingAction: null,
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `💸 ${player.name} 抵達 ${owner.name} 的【${tile.name}】，繳付租金 $${rent} (${rentDetails.reason})。`,
          player.id,
          "rent"
        );
      } else {
        // Player doesn't have enough cash -> in debt!
        await db
          .update(rooms)
          .set({
            dice,
            turnPhase: "in_debt",
            pendingAction: {
              type: "pay_rent",
              targetPlayerId: ownerId,
              amount: rent,
              propertyId: newPos,
            },
            version: sql`${rooms.version} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(rooms.id, roomId));

        await addGameLog(
          roomId,
          `⚠️ ${player.name} 抵達 ${owner.name} 的【${tile.name}】需繳付租金 $${rent}，但現金僅剩 $${player.cash}！需拆屋抵押或宣布破產！`,
          player.id,
          "rent"
        );
      }
      return;
    }
  }

  // Fallback default
  await db
    .update(rooms)
    .set({
      dice,
      turnPhase: "action_completed",
      pendingAction: null,
      version: sql`${rooms.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(rooms.id, roomId));
}
