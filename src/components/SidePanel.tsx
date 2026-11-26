"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { BOARD_TILES, TOKEN_ICONS, TileInfo } from "@/lib/monopoly-constants";
import { PropertyState, calculatePlayerAssets } from "@/lib/monopoly-rules";
import { sounds } from "@/lib/sound-effects";
import {
  ScrollText,
  MessageCircle,
  ArrowRightLeft,
  Landmark,
  Trophy,
  ChevronDown,
  ChevronUp,
  Home,
  Building2,
  Lock,
  Send,
} from "lucide-react";

interface SidePanelProps {
  logs: any[];
  chats: any[];
  trades: any[];
  players: any[];
  properties: PropertyState[];
  currentUserId?: string;
  currentTurnPlayerId?: string | null;
  onSendChat: (message: string) => Promise<void>;
  onRespondTrade: (offerId: string, accept: boolean) => Promise<void>;
  onSelectTile?: (tile: TileInfo) => void;
  onOpenFullAssets?: (playerId?: string) => void;
}

/** 只回傳咭牌總張數，隱藏咭牌名稱 */
function cardTotal(player: any): number {
  const extra = Object.values((player?.heldCards || {}) as Record<string, number>).reduce(
    (sum, n) => sum + (n || 0),
    0
  );
  return (player?.monsterCards || 0) + (player?.outOfJailCards || 0) + extra;
}

export function SidePanel({
  logs,
  chats,
  trades,
  players,
  properties,
  currentUserId,
  currentTurnPlayerId,
  onSendChat,
  onRespondTrade,
  onSelectTile,
  onOpenFullAssets,
}: SidePanelProps) {
  const [tab, setTab] = useState<"assets" | "log" | "chat" | "trade">("assets");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(
    currentUserId || null
  );
  const logEndRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tab === "log") {
      logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, tab]);

  useEffect(() => {
    if (tab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chats, tab]);

  const nameOf = (id?: string) =>
    players.find((p) => p.id === id)?.name || "玩家";

  const pendingTrades = trades.filter((t) => t.status === "pending");
  const incomingCount = pendingTrades.filter(
    (t) => t.toPlayerId === currentUserId
  ).length;

  const rankedAssets = useMemo(() => {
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

  const totalWealth = useMemo(
    () =>
      rankedAssets.reduce(
        (sum, item) => sum + Math.max(0, item.assets.netWorth),
        0
      ),
    [rankedAssets]
  );

  const send = async () => {
    if (!draft.trim()) return;
    setSending(true);
    try {
      await onSendChat(draft.trim());
      setDraft("");
    } finally {
      setSending(false);
    }
  };

  const switchTab = (next: "assets" | "log" | "chat" | "trade") => {
    sounds.playClick();
    setTab(next);
  };

  const logStyle = (type: string) => {
    switch (type) {
      case "bankruptcy":
        return "border-rose-500/40 bg-rose-950/45 text-rose-100";
      case "jail":
        return "border-orange-500/40 bg-orange-950/35 text-orange-100";
      case "card":
        return "border-amber-500/40 bg-amber-950/35 text-amber-100";
      case "buy":
        return "border-emerald-500/35 bg-emerald-950/35 text-emerald-100";
      case "build":
        return "border-teal-500/35 bg-teal-950/35 text-teal-100";
      case "rent":
        return "border-sky-500/35 bg-sky-950/35 text-sky-100";
      default:
        return "border-slate-800 bg-slate-800/55 text-slate-200";
    }
  };

  return (
    <div className="flex h-[450px] flex-col overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900/90 shadow-2xl backdrop-blur-md lg:h-[780px]">
      {/* Tab Bar */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/70 p-1 text-[11px] font-black">
        {(
          [
            ["assets", "資產", Landmark, 0],
            ["log", "動態", ScrollText, 0],
            ["trade", "交易", ArrowRightLeft, incomingCount || pendingTrades.length],
            ["chat", "聊天", MessageCircle, 0],
          ] as const
        ).map(([id, label, Icon, badge]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              className={`relative flex items-center justify-center gap-1 rounded-2xl py-2.5 transition ${
                active
                  ? "bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {badge > 0 && (
                <span
                  className={`ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-black ${
                    incomingCount > 0
                      ? "bg-rose-500 text-white animate-pulse"
                      : active
                      ? "bg-slate-950 text-amber-300"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {/* ALL PLAYERS REAL-TIME ASSETS */}
        {tab === "assets" && (
          <div className="space-y-2.5">
            {/* Global Wealth Bar */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-300">全場即時財富占比</span>
                {onOpenFullAssets && (
                  <button
                    type="button"
                    onClick={() => onOpenFullAssets()}
                    className="font-bold text-amber-400 hover:text-amber-300"
                  >
                    放大總覽 ↗
                  </button>
                )}
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                {rankedAssets.map(({ player, assets }) => {
                  if (player.isBankrupt || assets.netWorth <= 0 || totalWealth <= 0)
                    return null;
                  const pct = (assets.netWorth / totalWealth) * 100;
                  return (
                    <div
                      key={player.id}
                      style={{ width: `${pct}%`, backgroundColor: player.color }}
                      className="h-full transition-all duration-500"
                      title={`${player.name}: $${assets.netWorth}`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Each Player Live Card */}
            {rankedAssets.map(({ player, assets }, idx) => {
              const token = TOKEN_ICONS.find((t) => t.id === player.tokenIcon);
              const isExpanded = expandedPlayerId === player.id;
              const isTurn = player.id === currentTurnPlayerId;
              const isMe = player.id === currentUserId;

              return (
                <div
                  key={player.id}
                  className={`overflow-hidden rounded-2xl border transition ${
                    player.isBankrupt
                      ? "border-slate-800 bg-slate-900/40 opacity-55"
                      : isTurn
                      ? "border-amber-400/60 bg-slate-800/80 shadow-md shadow-amber-500/10"
                      : "border-slate-800 bg-slate-800/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setExpandedPlayerId(isExpanded ? null : player.id);
                    }}
                    className="flex w-full items-center justify-between gap-2 p-2.5 text-left"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[10px] font-black text-amber-300">
                        {idx === 0 && !player.isBankrupt ? (
                          <Trophy className="h-3 w-3 text-amber-400" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border text-base"
                        style={{
                          borderColor: player.color,
                          backgroundColor: `${player.color}22`,
                        }}
                      >
                        {token?.emoji || "🚗"}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 truncate text-xs font-black text-white">
                          <span className="truncate">{player.name}</span>
                          {isMe && (
                            <span className="rounded bg-blue-500/20 px-1 text-[9px] text-blue-300">
                              你
                            </span>
                          )}
                          {player.isBankrupt && (
                            <span className="rounded bg-slate-700 px-1 text-[9px] text-slate-400">
                              破產
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          現金{" "}
                          <span
                            className={
                              assets.cash < 0
                                ? "font-bold text-rose-400"
                                : "font-bold text-emerald-400"
                            }
                          >
                            ${assets.cash}
                          </span>
                          {" · "}
                          {assets.propertyCount}地
                          {assets.houseCount > 0 ? ` · ${assets.houseCount}屋` : ""}
                          {assets.hotelCount > 0 ? ` · ${assets.hotelCount}酒店` : ""}
                          {" · 咭"}
                          <span className="font-bold text-lime-300">
                            {cardTotal(player)}
                          </span>
                          張
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 text-right">
                      <div>
                        <div className="text-[9px] text-slate-400">總資產</div>
                        <div className="text-xs font-black text-amber-300">
                          ${assets.netWorth.toLocaleString()}
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {/* Color Pips Preview Strip */}
                  {assets.ownedProperties.length > 0 && !isExpanded && (
                    <div className="flex flex-wrap gap-1 px-3 pb-2.5">
                      {assets.ownedProperties.map(({ tile, state }) => (
                        <span
                          key={tile.index}
                          title={`${tile.name}${state.isMortgaged ? " (已押)" : ""}`}
                          className={`h-2 w-4 rounded-xs ${
                            state.isMortgaged ? "opacity-35 ring-1 ring-red-400" : ""
                          }`}
                          style={{ backgroundColor: tile.colorHex || "#94A3B8" }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Expanded Breakdown */}
                  {isExpanded && (
                    <div className="space-y-2 border-t border-slate-700/70 bg-slate-950/60 p-2.5">
                      <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                        <div className="rounded-lg bg-slate-900 p-1.5">
                          <div className="text-slate-400">地皮淨值</div>
                          <div className="font-black text-sky-300">
                            ${assets.landValue}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-1.5">
                          <div className="text-slate-400">建築估值</div>
                          <div className="font-black text-rose-300">
                            ${assets.buildingValue}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-900 p-1.5">
                          <div className="text-slate-400">可變現</div>
                          <div className="font-black text-amber-200">
                            ${assets.liquidValue}
                          </div>
                        </div>
                      </div>

                      {assets.ownedProperties.length === 0 ? (
                        <div className="py-1.5 text-center text-[11px] text-slate-500">
                          尚未持有物業
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {assets.ownedProperties.map(
                            ({ tile, state, currentRent }) => (
                              <button
                                key={tile.index}
                                type="button"
                                onClick={() => onSelectTile?.(tile)}
                                className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] transition hover:border-amber-400/50"
                              >
                                <span className="flex items-center gap-1.5 truncate font-bold text-slate-200">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor: tile.colorHex || "#64748B",
                                    }}
                                  />
                                  <span className="truncate">{tile.name}</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1 text-[10px]">
                                  {state.isMortgaged ? (
                                    <span className="inline-flex items-center gap-0.5 text-rose-400 font-bold">
                                      <Lock className="h-2.5 w-2.5" /> 已押
                                    </span>
                                  ) : state.hasHotel ? (
                                    <span className="inline-flex items-center gap-0.5 text-rose-300 font-bold">
                                      <Building2 className="h-2.5 w-2.5" /> 酒店
                                    </span>
                                  ) : state.houses > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 text-emerald-300 font-bold">
                                      <Home className="h-2.5 w-2.5" /> {state.houses}屋
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">空地</span>
                                  )}
                                  {!state.isMortgaged && (
                                    <span className="text-slate-400">
                                      ${currentRent}
                                    </span>
                                  )}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* GAME LOGS */}
        {tab === "log" && (
          <div className="space-y-1.5">
            {logs.map((log) => (
              <div
                key={log.id}
                className={`rounded-xl border px-2.5 py-2 leading-relaxed ${logStyle(
                  log.type
                )}`}
              >
                {log.message}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        )}

        {/* CHAT */}
        {tab === "chat" && (
          <div className="space-y-2">
            {chats.length === 0 ? (
              <div className="py-10 text-center text-slate-500">
                還沒有聊天，可在此跟同房玩家傾交易。
              </div>
            ) : (
              chats.map((c) => {
                const isMine = c.playerId === currentUserId;
                return (
                  <div
                    key={c.id}
                    className={`rounded-2xl px-3 py-2 ${
                      isMine
                        ? "ml-6 bg-amber-500/20 text-amber-100 border border-amber-400/30"
                        : "mr-6 bg-slate-800 text-slate-200 border border-slate-700"
                    }`}
                  >
                    <div className="mb-0.5 text-[10px] font-black text-slate-400">
                      {c.playerName}
                    </div>
                    <div className="leading-relaxed">{c.message}</div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        {/* TRADES */}
        {tab === "trade" &&
          (trades.length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              未有交易提議。交易需對方同意後才生效。
            </div>
          ) : (
            trades
              .slice()
              .reverse()
              .map((t) => {
                const incoming =
                  t.toPlayerId === currentUserId && t.status === "pending";
                const outgoing =
                  t.fromPlayerId === currentUserId && t.status === "pending";
                const statusLabel =
                  t.status === "pending"
                    ? "待回應"
                    : t.status === "accepted"
                    ? "已成交"
                    : t.status === "rejected"
                    ? "已拒絕"
                    : "已取消";
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-3 ${
                      incoming
                        ? "border-amber-400/60 bg-amber-500/10"
                        : "border-slate-700 bg-slate-800/70"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between font-black">
                      <span>
                        {nameOf(t.fromPlayerId)} → {nameOf(t.toPlayerId)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          t.status === "pending"
                            ? "bg-amber-400/20 text-amber-300"
                            : t.status === "accepted"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700 text-slate-400"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      給出：${t.offerCash}
                      {(t.offerProps || []).map(
                        (i: number) => `、${BOARD_TILES[i]?.name}`
                      )}
                      {t.offerCards ? `、通行證 x${t.offerCards}` : ""}
                    </div>
                    <div className="text-slate-300">
                      索取：${t.requestCash}
                      {(t.requestProps || []).map(
                        (i: number) => `、${BOARD_TILES[i]?.name}`
                      )}
                      {t.requestCards ? `、通行證 x${t.requestCards}` : ""}
                    </div>
                    {t.note && (
                      <div className="mt-1 text-[11px] font-bold text-amber-300">
                        備註：{t.note}
                      </div>
                    )}
                    {incoming && (
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onRespondTrade(t.id, true)}
                          className="rounded-xl bg-emerald-600 py-1.5 font-black text-white transition hover:bg-emerald-500"
                        >
                          同意交易
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondTrade(t.id, false)}
                          className="rounded-xl bg-slate-700 py-1.5 font-black text-slate-200 transition hover:bg-slate-600"
                        >
                          拒絕
                        </button>
                      </div>
                    )}
                    {outgoing && (
                      <button
                        type="button"
                        onClick={() => onRespondTrade(t.id, false)}
                        className="mt-2.5 w-full rounded-xl bg-slate-700 py-1.5 font-bold text-slate-200 transition hover:bg-slate-600"
                      >
                        取消提議
                      </button>
                    )}
                  </div>
                );
              })
          ))}
      </div>

      {/* Chat input */}
      {tab === "chat" && (
        <form
          className="flex gap-2 border-t border-slate-800 bg-slate-950/70 p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={180}
            placeholder="跟同房玩家對話..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
          />
          <button
            disabled={sending || !draft.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
