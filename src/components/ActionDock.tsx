"use client";

import React, { useState } from "react";
import {
  Building2,
  ArrowRightLeft,
  Home,
  Dices,
  MapPin,
  TrendingUp,
  BellRing,
  Coins,
  Skull,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";


interface ActionDockProps {
  room: any;
  myPlayer: any;
  myNetWorth?: number;
  isMyTurn: boolean;
  isSpectator?: boolean;
  currentTurnName?: string;
  landedName?: string;
  landedColor?: string;
  landedPrice?: number;
  houseCost?: number;
  canBuild: boolean;
  actionLoading: boolean;
  debtAmount: number;
  canSettleDebt: boolean;
  canDeclareBankruptcy: boolean;
  incomingTradeCount?: number;
  monsterCards?: number;
  canUseMonster?: boolean;
  canBuyNow?: boolean;
  pendingDecision?: {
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
  } | null;
  allPlayers?: any[];
  onAction: (action: string, payload?: any) => Promise<any>;
  onManage: () => void;
  onTrade: () => void;
  onBuyCard: () => void;
  onUseMonster?: () => void;
  onOpenAssets?: () => void;
  totalCards?: number;
  canUseCard?: boolean;
  onUseCard?: () => void;
}

export function ActionDock({
  room,
  myPlayer,
  myNetWorth,
  isMyTurn,
  isSpectator,
  currentTurnName,
  landedName,
  landedColor,
  landedPrice,
  houseCost,
  canBuild,
  actionLoading,
  debtAmount,
  canSettleDebt,
  canDeclareBankruptcy,
  incomingTradeCount = 0,
  monsterCards = 0,
  canUseMonster = false,
  canBuyNow = true,
  pendingDecision,
  allPlayers = [],
  onAction,
  onManage,
  onTrade,
  onBuyCard,
  onUseMonster,
  onOpenAssets,
  totalCards = 0,
  canUseCard = false,
  onUseCard,
}: ActionDockProps) {
  // Hooks 必須在任何 early return 之前
  const [scapegoatTarget, setScapegoatTarget] = useState<string>("");

  if (isSpectator) {
    return (
      <div className="rounded-2xl border border-slate-700 bg-slate-900/90 p-3 text-center text-xs text-slate-300">
        你正在觀戰。遊戲已開始，無法加入此局。
      </div>
    );
  }

  const doublesAgain = Boolean(
    room?.doublesCount > 0 &&
      room?.doublesCount < 3 &&
      !myPlayer?.inJail &&
      room?.dice &&
      room.dice[0] === room.dice[1]
  );

  const scapegoatCandidates = allPlayers.filter(
    (p: any) => p.id !== myPlayer?.id && !p.isBankrupt
  );

  const phaseLabel =
    room?.turnPhase === "roll"
      ? "擲骰階段"
      : room?.turnPhase === "buying"
      ? "購地決定"
      : room?.turnPhase === "tax"
      ? "繳納稅款"
      : room?.turnPhase === "card_drawn"
      ? "執行卡片"
      : room?.turnPhase === "in_debt"
      ? "籌資還債"
      : "回合行動";

  return (
    <div className="sticky bottom-2 z-30 rounded-3xl border border-amber-400/35 bg-slate-950/92 p-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-lg">
      {/* 嫁禍咭：被罰時可選擇轉嫁他人 */}
      {pendingDecision?.type === "scapegoat" && (
        <div className="mb-2.5 rounded-2xl border-2 border-fuchsia-400/60 bg-fuchsia-500/12 p-2.5">
          <div className="mb-2 flex items-start gap-2">
            <span className="text-base">🎭</span>
            <div className="text-[11px] font-bold leading-relaxed text-fuchsia-100">
              {pendingDecision.reason}
              {pendingDecision.penalty?.kind === "cash" && (
                <span className="ml-1 text-amber-300">
                  金額 ${(pendingDecision.penalty.amount || 0).toLocaleString()}
                </span>
              )}
            </div>
          </div>
          <select
            value={scapegoatTarget}
            onChange={(e) => setScapegoatTarget(e.target.value)}
            className="mb-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white"
          >
            <option value="">選擇代罰玩家（使用嫁禍咭）</option>
            {scapegoatCandidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}（${p.cash}）
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={actionLoading || !scapegoatTarget}
              onClick={() =>
                onAction("resolve_scapegoat", {
                  accept: true,
                  targetPlayerId: scapegoatTarget,
                })
              }
              className="rounded-xl bg-fuchsia-600 py-2 text-[11px] font-black text-white transition hover:bg-fuchsia-500 disabled:opacity-40"
            >
              🎭 嫁禍給他人
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => onAction("resolve_scapegoat", { accept: false })}
              className="rounded-xl bg-slate-700 py-2 text-[11px] font-black text-slate-200 transition hover:bg-slate-600"
            >
              自行承擔
            </button>
          </div>
        </div>
      )}

      {/* 被推前一格後的待決事項：買地 / 起屋（屬於你本人，不阻塞其他玩家） */}
      {pendingDecision && pendingDecision.type !== "scapegoat" && (
        <div className="mb-2.5 rounded-2xl border-2 border-lime-400/60 bg-lime-500/12 p-2.5">
          <div className="mb-2 flex items-start gap-2">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0 animate-bounce text-lime-300" />
            <div className="text-[11px] font-bold leading-relaxed text-lime-100">
              🚶 你被推前一格！{pendingDecision.reason}
              {pendingDecision.type === "buy" ? (
                <span className="ml-1 text-amber-300">
                  售價 ${pendingDecision.amount}（你的現金 ${(myPlayer?.cash ?? 0).toLocaleString()}）
                </span>
              ) : (
                <span className="ml-1 text-amber-300">
                  建費 ${pendingDecision.amount}
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={
                actionLoading ||
                (myPlayer?.cash ?? 0) < (pendingDecision.amount ?? 0) ||
                (pendingDecision.type === "buy" && !canBuyNow)
              }
              onClick={() => onAction("resolve_push_decision", { accept: true })}
              className="rounded-xl bg-emerald-600 py-2 text-[11px] font-black text-white transition hover:bg-emerald-500 disabled:opacity-40"
            >
              {pendingDecision.type === "buy"
                ? canBuyNow
                  ? `購入 (-$${pendingDecision.amount})`
                  : "首圈禁買"
                : `起一層樓 (-$${pendingDecision.amount})`}
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => onAction("resolve_push_decision", { accept: false })}
              className="rounded-xl bg-slate-700 py-2 text-[11px] font-black text-slate-200 transition hover:bg-slate-600"
            >
              {pendingDecision.type === "buy" ? "放棄購買" : "暫不起樓"}
            </button>
          </div>
        </div>
      )}

      {/* Incoming trade alert */}
      {incomingTradeCount > 0 && (
        <div className="mb-2.5 flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200">
          <span className="flex items-center gap-1.5">
            <BellRing className="h-3.5 w-3.5 animate-bounce text-amber-400" />
            你收到 {incomingTradeCount} 宗待回應交易提議，請到右方「交易」分頁查看！
          </span>
        </div>
      )}

      {/* Top Status Strip */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs sm:text-sm font-black shadow-sm ${
              isMyTurn
                ? "bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950"
                : "bg-slate-800 text-slate-200 ring-1 ring-slate-700"
            }`}
          >
            {isMyTurn ? "🔥 輪到你！" : `輪到 ${currentTurnName || "對手"} 回合`}
          </span>
          <span className="text-[11px] font-bold text-slate-400">
            {phaseLabel}
          </span>
          {landedName && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-slate-200">
              {landedColor ? (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: landedColor }}
                />
              ) : (
                <MapPin className="h-3 w-3 text-amber-400" />
              )}
              {landedName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 font-black text-emerald-400">
            <Coins className="h-3.5 w-3.5" />${(myPlayer?.cash ?? 0).toLocaleString()}
          </span>
          {myNetWorth !== undefined && (
            <button
              type="button"
              onClick={onOpenAssets}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400/10 px-2 py-0.5 text-[11px] font-black text-amber-300 transition hover:bg-amber-400/20"
              title="查看全場即時資產"
            >
              <TrendingUp className="h-3 w-3" /> 淨值 ${myNetWorth.toLocaleString()}
            </button>
          )}
        </div>
      </div>

      {/* 使用咭片 — 輪到你擲骰前可使用任何收藏咭 */}
      {room?.turnPhase === "roll" && isMyTurn && onUseCard && (
        <button
          type="button"
          onClick={onUseCard}
          disabled={!canUseCard || totalCards <= 0}
          className="relative mb-2.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-orange-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40"
        >
          ⚡ 使用咭片
          <span className="rounded-full bg-slate-950/85 px-2 py-0.5 text-[11px] text-amber-300">
            收藏 {totalCards} 張
          </span>
          {totalCards <= 0 && <span className="text-[11px] font-bold">（未有咭牌）</span>}
        </button>
      )}

      {/* Jail Roll Phase */}
      {room?.turnPhase === "roll" && isMyTurn && myPlayer?.inJail && (
        <div className="mb-2.5 grid grid-cols-2 gap-2">
          <div className="col-span-2 rounded-xl border border-rose-500/30 bg-rose-950/35 px-3 py-1.5 text-[11px] font-bold text-rose-200">
            🔒 獄中第 {myPlayer.jailTurns}/3 回合。第三次仍非孖骰將強制付 $50 出獄並前進。
          </div>
          <button
            disabled={actionLoading}
            onClick={() => onAction("roll_dice")}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
          >
            <Dices className="h-4 w-4" /> 擲骰求出獄
          </button>
          <button
            disabled={actionLoading || myPlayer.cash < 50}
            onClick={() => onAction("pay_jail_fee")}
            className="rounded-xl bg-amber-600 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-amber-500 disabled:opacity-40"
          >
            付 $50 保釋出獄
          </button>
          {myPlayer.outOfJailCards > 0 && (
            <button
              disabled={actionLoading}
              onClick={() => onAction("use_jail_card")}
              className="col-span-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-emerald-500"
            >
              🎫 使用監獄通行證（剩餘 {myPlayer.outOfJailCards} 張）
            </button>
          )}
          <button
            onClick={onBuyCard}
            className="col-span-2 rounded-xl border border-amber-400/40 bg-amber-400/10 py-2 text-[11px] font-bold text-amber-200 transition hover:bg-amber-400/20"
          >
            向其他玩家買通行證（上限 $50，需對方同意）
          </button>
        </div>
      )}

      {/* Normal Roll Phase */}
      {room?.turnPhase === "roll" && isMyTurn && !myPlayer?.inJail && (
        <button
          disabled={actionLoading}
          onClick={() => onAction("roll_dice")}
          className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
        >
          <Dices className="h-5 w-5" />
          {actionLoading ? "擲骰中..." : "擲兩粒骰前進"}
        </button>
      )}

      {/* Buying Phase */}
      {room?.turnPhase === "buying" && isMyTurn && (
        <div className="mb-2.5 grid grid-cols-2 gap-2">
          <div className="col-span-2 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/35 px-3 py-2 text-xs font-bold text-emerald-100">
            <span>無主土地：【{landedName}】</span>
            <span className="font-black text-amber-300">售價 ${landedPrice}</span>
          </div>
          {!canBuyNow && (
            <div className="col-span-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200">
              🚫 第一個圈不能買地，須先經過起點完成一圈。
            </div>
          )}
          <button
            disabled={
              actionLoading ||
              !canBuyNow ||
              (landedPrice !== undefined && myPlayer?.cash < landedPrice)
            }
            onClick={() => onAction("buy_property")}
            className="rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-40"
          >
            {canBuyNow ? `確認購買 (-$${landedPrice})` : "首圈禁買"}
          </button>
          <button
            disabled={actionLoading}
            onClick={() => onAction("pass_property")}
            className="rounded-xl bg-slate-700 py-2.5 text-xs font-black text-slate-200 transition hover:bg-slate-600"
          >
            {canBuyNow ? "放棄不買" : "跳過（首圈）"}
          </button>
        </div>
      )}

      {/* Tax Phase */}
      {room?.turnPhase === "tax" && isMyTurn && (
        <button
          disabled={actionLoading}
          onClick={() =>
            onAction("pay_tax", { amount: room.pendingAction?.amount || 200 })
          }
          className="mb-2.5 w-full rounded-xl bg-gradient-to-r from-rose-600 to-red-600 py-3 text-xs font-black text-white shadow-md transition hover:brightness-110"
        >
          🏛️ 繳納稅款 ${room.pendingAction?.amount || 200}
        </button>
      )}

      {/* In Debt Phase */}
      {room?.turnPhase === "in_debt" && isMyTurn && (
        <div className="mb-2.5 space-y-2">
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/45 px-3 py-2 text-xs font-bold text-rose-200">
            ⚠️ 待清債務 ${debtAmount || room.pendingAction?.amount || 0}。請先拆樓、抵押，籌足後立即繳清。
          </div>
          {canSettleDebt && (
            <button
              disabled={actionLoading}
              onClick={() => onAction("settle_debt")}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:bg-emerald-400"
            >
              <CheckCircle2 className="h-4 w-4" /> 立即繳清債務
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onManage}
              className="rounded-xl bg-amber-600 py-2.5 text-xs font-black text-white transition hover:bg-amber-500"
            >
              拆樓 / 抵押融資
            </button>
            <button
              disabled={!canDeclareBankruptcy}
              onClick={() =>
                onAction("declare_bankruptcy", {
                  creditorId: room.pendingAction?.targetPlayerId,
                })
              }
              className="flex items-center justify-center gap-1 rounded-xl bg-red-700 py-2.5 text-xs font-black text-white transition hover:bg-red-600 disabled:opacity-40"
            >
              <Skull className="h-3.5 w-3.5" />
              {canDeclareBankruptcy ? "宣布破產" : "仍有物業可押"}
            </button>
          </div>
        </div>
      )}

      {/* Negative Cash Warning */}
      {room?.turnPhase === "action_completed" &&
        isMyTurn &&
        (myPlayer?.cash ?? 0) < 0 && (
          <div className="mb-2.5 rounded-xl border border-rose-500/40 bg-rose-500/15 p-2.5 text-xs font-bold text-rose-200">
            現金已是負數，請先拆樓或抵押，系統會在籌夠後讓你結清。
          </div>
        )}

      {/* Action Completed Phase */}
      {room?.turnPhase === "action_completed" &&
        isMyTurn &&
        (myPlayer?.cash ?? 0) >= 0 &&
        room?.boughtThisLandingTile === myPlayer?.position &&
        !canBuild && (
          <div className="mb-2.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-[11px] font-bold text-amber-200">
            🏬 第一次買地不能起屋：日後再次踏中【{landedName}】才可起一層樓。
          </div>
        )}

      {room?.turnPhase === "action_completed" &&
        isMyTurn &&
        (myPlayer?.cash ?? 0) >= 0 && (
          <div className="mb-2.5 space-y-2">
            {canBuild && (
              <button
                disabled={actionLoading}
                onClick={() =>
                  onAction("build_house", { tileIndex: myPlayer.position })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 py-2.5 text-xs font-black text-white shadow-md transition hover:brightness-110"
              >
                <Home className="h-4 w-4" /> 踏中自己物業：起一層樓 (-${houseCost})
              </button>
            )}
            <button
              disabled={actionLoading}
              onClick={() => onAction("end_turn")}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:bg-amber-100"
            >
              {doublesAgain ? (
                <>
                  <Dices className="h-4 w-4 text-red-600" /> 孖骰獎勵：再擲一次
                </>
              ) : (
                <>
                  結束回合 <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        )}

      {!isMyTurn && room?.turnPhase !== "in_debt" && (
        <div className="mb-2.5 rounded-xl border border-slate-800 bg-slate-900/80 py-2 text-center text-xs font-medium text-slate-300">
          ⏳ {currentTurnName} 行動中，各裝置即時同步中...
        </div>
      )}

      {/* Secondary Utility Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={onManage}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 py-2 text-[11px] font-bold text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-800"
        >
          <Building2 className="h-3.5 w-3.5 text-amber-400" /> 物業融資
        </button>
        <button
          onClick={onTrade}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 py-2 text-[11px] font-bold text-slate-100 transition hover:border-sky-400/50 hover:bg-slate-800"
        >
          <ArrowRightLeft className="h-3.5 w-3.5 text-sky-400" /> 商業交易
        </button>
        <button
          onClick={onOpenAssets}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 py-2 text-[11px] font-bold text-slate-100 transition hover:border-emerald-400/50 hover:bg-slate-800"
        >
          <TrendingUp className="h-3.5 w-3.5 text-emerald-400" /> 資產排行
        </button>
      </div>
    </div>
  );
}
