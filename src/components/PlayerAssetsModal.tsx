"use client";

import React, { useMemo, useState, useEffect } from "react";
import { TileInfo, TOKEN_ICONS } from "@/lib/monopoly-constants";
import { PropertyState, calculatePlayerAssets } from "@/lib/monopoly-rules";
import {
  X,
  Trophy,
  Landmark,
  Coins,
  Building2,
  Home,
  Lock,
  Ticket,
  TrendingUp,
  Skull,
} from "lucide-react";

interface PlayerAssetsModalProps {
  isOpen: boolean;
  initialPlayerId?: string | null;
  onClose: () => void;
  players: any[];
  properties: PropertyState[];
  currentTurnPlayerId?: string | null;
  currentUserId?: string;
  onSelectTile: (tile: TileInfo) => void;
}

/** 只回傳咭牌總張數，隱藏咭牌名稱 */
function cardTotal(player: any): number {
  const extra = Object.values((player?.heldCards || {}) as Record<string, number>).reduce(
    (sum, n) => sum + (n || 0),
    0
  );
  return (player?.monsterCards || 0) + (player?.outOfJailCards || 0) + extra;
}

export function PlayerAssetsModal({
  isOpen,
  initialPlayerId,
  onClose,
  players,
  properties,
  currentTurnPlayerId,
  currentUserId,
  onSelectTile,
}: PlayerAssetsModalProps) {
  const [focusedPlayerId, setFocusedPlayerId] = useState<string | null>(
    initialPlayerId || null
  );

  useEffect(() => {
    if (isOpen) {
      setFocusedPlayerId(initialPlayerId || null);
    }
  }, [isOpen, initialPlayerId]);

  const ranked = useMemo(() => {
    return players
      .map((player) => ({
        player,
        assets: calculatePlayerAssets(player, properties),
      }))
      .sort((a, b) => {
        if (a.player.isBankrupt !== b.player.isBankrupt) {
          return a.player.isBankrupt ? 1 : -1;
        }
        return b.assets.netWorth - a.assets.netWorth;
      });
  }, [players, properties]);

  const totalTableWealth = useMemo(
    () =>
      ranked.reduce(
        (sum, item) => sum + Math.max(0, item.assets.netWorth),
        0
      ),
    [ranked]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-amber-400/30 bg-slate-950 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-slate-900 via-emerald-950/50 to-slate-900 px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-lg font-black text-amber-300">
              <TrendingUp className="h-5 w-5" />
              各玩家即時資產總覽
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              總淨資產 ＝ 現金 ＋ 地皮估值（已押按半價淨值） ＋ 房屋／酒店建值
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Wealth Share Stacked Bar */}
        <div className="border-b border-slate-800 bg-slate-900/60 px-5 py-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-300">
            <span>全場資產占比分佈</span>
            <span className="text-amber-300">
              全場總值 ${totalTableWealth.toLocaleString()}
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/10">
            {ranked.map(({ player, assets }) => {
              if (player.isBankrupt || assets.netWorth <= 0 || totalTableWealth <= 0) {
                return null;
              }
              const pct = (assets.netWorth / totalTableWealth) * 100;
              return (
                <div
                  key={player.id}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: player.color,
                  }}
                  title={`${player.name}: $${assets.netWorth} (${pct.toFixed(1)}%)`}
                  className="h-full transition-all duration-500"
                />
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              onClick={() => setFocusedPlayerId(null)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                focusedPlayerId === null
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              全部玩家 ({players.length})
            </button>
            {ranked.map(({ player }) => (
              <button
                key={player.id}
                onClick={() => setFocusedPlayerId(player.id)}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  focusedPlayerId === player.id
                    ? "bg-white text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: player.color }}
                />
                {player.name}
              </button>
            ))}
          </div>
        </div>

        {/* Player Asset Cards */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {ranked
            .filter(
              ({ player }) => !focusedPlayerId || player.id === focusedPlayerId
            )
            .map(({ player, assets }, idx) => {
              const rankNum = ranked.findIndex((r) => r.player.id === player.id) + 1;
              const token = TOKEN_ICONS.find((t) => t.id === player.tokenIcon);
              const isTurn = player.id === currentTurnPlayerId;
              const isMe = player.id === currentUserId;
              const sharePct =
                totalTableWealth > 0 && !player.isBankrupt
                  ? Math.max(0, (assets.netWorth / totalTableWealth) * 100)
                  : 0;

              return (
                <div
                  key={player.id}
                  className={`rounded-2xl border p-4 transition ${
                    player.isBankrupt
                      ? "border-slate-800 bg-slate-900/40 opacity-60"
                      : isTurn
                      ? "border-amber-400/60 bg-slate-900/95 shadow-lg shadow-amber-500/10"
                      : "border-slate-800 bg-slate-900/80"
                  }`}
                >
                  {/* Top row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-3">
                      <div
                        className="relative flex h-11 w-11 items-center justify-center rounded-2xl border-2 text-2xl shadow-md"
                        style={{
                          backgroundColor: `${player.color}22`,
                          borderColor: player.color,
                        }}
                      >
                        {token?.emoji || "🚗"}
                        <span className="absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-slate-950 text-[10px] font-black text-amber-300 ring-1 ring-amber-400/50">
                          {rankNum === 1 && !player.isBankrupt ? (
                            <Trophy className="h-3 w-3 text-amber-400" />
                          ) : (
                            `#${rankNum}`
                          )}
                        </span>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-black">
                          <span>{player.name}</span>
                          {isMe && (
                            <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-300">
                              你
                            </span>
                          )}
                          {player.isAi && (
                            <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-300">
                              AI
                            </span>
                          )}
                          {isTurn && !player.isBankrupt && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                              當前回合
                            </span>
                          )}
                          {player.inJail && !player.isBankrupt && (
                            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                              監獄中
                            </span>
                          )}
                          {player.isBankrupt && (
                            <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                              <Skull className="h-3 w-3" /> 已破產
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          財富占比 {sharePct.toFixed(1)}% · 持有 {assets.propertyCount} 處物業 · 咭牌 {cardTotal(player)} 張
                          {assets.monopolyGroups.length > 0 && (
                            <span className="ml-1.5 text-emerald-400 font-bold">
                              ★ {assets.monopolyGroups.length} 組全套
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        總淨資產
                      </div>
                      <div className="text-xl font-black text-amber-300">
                        ${assets.netWorth.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* 4 Metric Tiles */}
                  <div className="my-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Coins className="h-3 w-3 text-emerald-400" /> 流動現金
                      </div>
                      <div
                        className={`mt-0.5 text-sm font-black ${
                          assets.cash < 0 ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        ${assets.cash.toLocaleString()}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Landmark className="h-3 w-3 text-sky-400" /> 地皮估值
                      </div>
                      <div className="mt-0.5 text-sm font-black text-sky-300">
                        ${assets.landValue.toLocaleString()}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Building2 className="h-3 w-3 text-rose-400" /> 建築估值
                      </div>
                      <div className="mt-0.5 text-sm font-black text-rose-300">
                        ${assets.buildingValue.toLocaleString()}
                        <span className="ml-1 text-[10px] font-medium text-slate-400">
                          ({assets.houseCount}屋/{assets.hotelCount}酒店)
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Ticket className="h-3 w-3 text-amber-400" /> 可變現總額
                      </div>
                      <div className="mt-0.5 text-sm font-black text-amber-200">
                        ${assets.liquidValue.toLocaleString()}
                      </div>
                    </div>

                    {/* 持有咭牌數目（隱藏咭名，只顯示張數） */}
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <Ticket className="h-3 w-3 text-lime-400" /> 收藏咭牌
                      </div>
                      <div className="mt-0.5 text-sm font-black text-lime-300">
                        {cardTotal(player)} 張
                        <span className="ml-1 text-[10px] font-medium text-slate-500">
                          （名稱保密）
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Owned Properties chips */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-400">
                      <span>
                        持有地契 ({assets.propertyCount}
                        {assets.mortgagedCount > 0
                          ? `，其中 ${assets.mortgagedCount} 處抵押中`
                          : ""}
                        )
                      </span>
                      {assets.ownedProperties.length > 0 && (
                        <span className="text-[10px] text-slate-500">
                          點擊地契可查看詳細租金表
                        </span>
                      )}
                    </div>

                    {assets.ownedProperties.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-800 py-2.5 text-center text-[11px] text-slate-500">
                        目前未持有任何物業
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {assets.ownedProperties.map(({ tile, state, currentRent }) => (
                          <button
                            key={tile.index}
                            type="button"
                            onClick={() => {
                              onSelectTile(tile);
                              onClose();
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition hover:scale-[1.02] ${
                              state.isMortgaged
                                ? "border-red-500/40 bg-red-950/30 text-red-200"
                                : "border-slate-700 bg-slate-800/90 text-slate-100 hover:border-amber-400/60"
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30"
                              style={{ backgroundColor: tile.colorHex || "#64748B" }}
                            />
                            <span>{tile.name}</span>
                            {state.isMortgaged ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-red-600/40 px-1 text-[9px] text-red-200">
                                <Lock className="h-2.5 w-2.5" /> 押
                              </span>
                            ) : state.hasHotel ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/25 px-1 text-[9px] text-rose-200">
                                <Building2 className="h-2.5 w-2.5" /> 酒店
                              </span>
                            ) : state.houses > 0 ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 px-1 text-[9px] text-emerald-200">
                                <Home className="h-2.5 w-2.5" /> {state.houses}
                              </span>
                            ) : null}
                            {!state.isMortgaged && (
                              <span className="text-[10px] text-slate-400">
                                租${currentRent}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
