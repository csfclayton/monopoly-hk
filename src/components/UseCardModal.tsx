"use client";

import React, { useMemo, useState } from "react";
import { BOARD_TILES, COLOR_GROUPS, HELD_CARDS, HeldCardKey } from "@/lib/monopoly-constants";
import { PropertyState } from "@/lib/monopoly-rules";
import { X, Zap, Users, MapPin, Palette } from "lucide-react";
import { HouseIcon } from "./HouseIcon";

interface UseCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: any;
  players: any[];
  properties: PropertyState[];
  roadblocks?: Array<{ tileIndex: number; ownerPlayerId: string }>;
  canUseNow: boolean;
  loading?: boolean;
  onUse: (payload: {
    key: HeldCardKey;
    targetPlayerId?: string;
    targetTileIndex?: number;
    targetGroup?: string;
    targetRoadblock?: boolean;
  }) => Promise<void>;
}

const GROUP_LABELS: Record<string, string> = {
  brown: "啡色路段",
  lightblue: "淺藍路段",
  pink: "粉紅路段",
  orange: "橙色路段",
  red: "紅色路段",
  yellow: "黃色路段",
  green: "綠色路段",
  darkblue: "深藍路段",
};

export function UseCardModal({
  isOpen,
  onClose,
  player,
  players,
  properties,
  roadblocks = [],
  canUseNow,
  loading = false,
  onUse,
}: UseCardModalProps) {
  const [selectedKey, setSelectedKey] = useState<HeldCardKey | null>(null);
  const [targetPlayerId, setTargetPlayerId] = useState<string>("");
  const [targetTileIndex, setTargetTileIndex] = useState<number | "">("");
  const [targetGroup, setTargetGroup] = useState<string>("");
  const [monsterTargetKind, setMonsterTargetKind] = useState<"building" | "roadblock">("building");

  const held = useMemo(() => {
    if (!player) return [] as Array<{ key: HeldCardKey; count: number }>;
    const list: Array<{ key: HeldCardKey; count: number }> = [];
    (Object.keys(HELD_CARDS) as HeldCardKey[]).forEach((key) => {
      const count =
        key === "monster"
          ? player.monsterCards || 0
          : key === "jail_pass"
          ? player.outOfJailCards || 0
          : (player.heldCards || {})[key] || 0;
      if (count > 0) list.push({ key, count });
    });
    return list;
  }, [player]);

  if (!isOpen) return null;

  const info = selectedKey ? HELD_CARDS[selectedKey] : null;
  const others = players.filter((p) => p.id !== player?.id && !p.isBankrupt);

  const buildingTiles = properties
    .filter((p) => p.houses > 0 || p.hasHotel)
    .map((p) => ({ prop: p, tile: BOARD_TILES[p.tileIndex] }))
    .sort((a, b) => a.tile.index - b.tile.index);

  const needTarget = info?.target && info.target !== "none";
  const targetFilled =
    info?.target === "player"
      ? Boolean(targetPlayerId)
      : info?.target === "tile"
      ? targetTileIndex !== ""
      : info?.target === "group"
      ? Boolean(targetGroup)
      : true;

  const reset = () => {
    setSelectedKey(null);
    setTargetPlayerId("");
    setTargetTileIndex("");
    setTargetGroup("");
  };

  const submit = async () => {
    if (!selectedKey || !canUseNow) return;
    if (needTarget && !targetFilled) return;
    await onUse({
      key: selectedKey,
      targetPlayerId: info?.target === "player" ? targetPlayerId : undefined,
      targetTileIndex:
        info?.target === "tile" && targetTileIndex !== ""
          ? Number(targetTileIndex)
          : undefined,
      targetGroup: info?.target === "group" ? targetGroup : undefined,
      targetRoadblock: selectedKey === "monster" && monsterTargetKind === "roadblock",
    });
    reset();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-amber-400/40 bg-slate-950 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-amber-950/60 via-slate-900 to-slate-900 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-amber-300">
              <Zap className="h-4 w-4" /> 使用收藏咭
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {canUseNow
                ? "只可於自己回合擲骰之前使用。"
                : "⚠️ 現在不是你的擲骰前階段，只可查看收藏。"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {held.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              你目前沒有任何收藏咭。抽中機會卡的收藏咭後會存放於此。
            </div>
          ) : (
            <>
              {/* Card list */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {held.map(({ key, count }) => {
                  const cardInfo = HELD_CARDS[key];
                  const active = selectedKey === key;
                  const disabled = key === "scapegoat" || (key === "jail_pass" && !player?.inJail);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedKey(key);
                        setTargetPlayerId("");
                        setTargetTileIndex("");
                        setTargetGroup("");
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-amber-400 bg-amber-400/15 shadow-md"
                          : "border-slate-800 bg-slate-900/80 hover:border-amber-400/40"
                      } ${disabled ? "opacity-45" : ""}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black">
                          {cardInfo.emoji} {cardInfo.name}
                        </span>
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-black text-amber-300">
                          x{count}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {cardInfo.description}
                      </p>
                      {disabled && (
                        <p className="mt-1 text-[10px] font-bold text-rose-300">
                          {key === "scapegoat"
                            ? "被動咭：被罰時自動詢問是否轉嫁"
                            : "只可在坐牢時使用"}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Target pickers */}
              {info && info.target === "player" && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-slate-300">
                    <Users className="h-3.5 w-3.5 text-sky-400" />
                    {selectedKey === "steal"
                      ? "選擇要搶奪的目標玩家（須持有至少 1 張咭）"
                      : "選擇目標玩家"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {others.map((p) => {
                      const oppCards =
                        (Number(p.monsterCards) || 0) +
                        (Number(p.outOfJailCards) || 0) +
                        Object.values((p.heldCards || {}) as Record<string, number>).reduce(
                          (sum, n) => sum + (Number(n) || 0),
                          0
                        );
                      const noCardsForSteal =
                        selectedKey === "steal" && oppCards <= 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={noCardsForSteal}
                          onClick={() => setTargetPlayerId(p.id)}
                          className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition ${
                            targetPlayerId === p.id
                              ? "border-amber-400 bg-amber-400/15 text-amber-200"
                              : "border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500"
                          } ${noCardsForSteal ? "cursor-not-allowed opacity-40" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate">
                              <span
                                className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                                style={{ backgroundColor: p.color }}
                              />
                              {p.name}
                            </span>
                            <span className="shrink-0 text-[10px] text-lime-300">
                              🎴{oppCards}張
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[10px] text-sky-300">
                            <MapPin className="h-3 w-3" />
                            位置：#{p.position ?? 0} {BOARD_TILES[p.position ?? 0]?.name}
                            {p.inJail ? "（坐牢中）" : ""}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            現金 ${p.cash}
                            {(p.turtleTurns || 0) > 0 ? ` · 🐢${p.turtleTurns}回合` : ""}
                            {noCardsForSteal ? " · 無咭可搶" : ""}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {info && info.target === "tile" && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    {selectedKey === "monster"
                      ? "選擇要拆的房屋或路障（顯示擁有人）"
                      : "選擇放置路障的格位"}
                  </div>

                  {selectedKey === "monster" ? (
                    buildingTiles.length === 0 && roadblocks.length === 0 ? (
                      <div className="py-3 text-center text-[11px] text-slate-500">
                        地圖上目前沒有任何房屋或路障可拆。
                      </div>
                    ) : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {buildingTiles.length > 0 && (
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {buildingTiles.map(({ prop, tile }) => {
                              const owner = players.find((p) => p.id === prop.ownerPlayerId);
                              const isMine = owner?.id === player?.id;
                              return (
                                <button
                                  key={tile.index}
                                  type="button"
                                  onClick={() => {
                                    setTargetTileIndex(tile.index);
                                    setMonsterTargetKind("building");
                                  }}
                                  className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                                    targetTileIndex === tile.index && monsterTargetKind === "building"
                                      ? "border-lime-400 bg-lime-400/15 text-lime-200"
                                      : "border-slate-700 bg-slate-800/70 text-slate-300"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="flex items-center gap-1 truncate">
                                      <span
                                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                        style={{ backgroundColor: tile.colorHex || "#64748B" }}
                                      />
                                      {tile.name}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-0.5">
                                      {prop.hasHotel ? (
                                        <HouseIcon variant="hotel" size={12} />
                                      ) : (
                                        Array.from({ length: prop.houses }).map((_, i) => (
                                          <HouseIcon key={i} variant="house" size={10} />
                                        ))
                                      )}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1 text-[10px]">
                                    <span className="text-slate-500">擁有人：</span>
                                    <span
                                      className="inline-block h-2 w-2 rounded-full"
                                      style={{ backgroundColor: owner?.color || "#94A3B8" }}
                                    />
                                    <span style={{ color: owner?.color || "#cbd5e1" }} className="font-black">
                                      {owner?.name || "無人"}
                                    </span>
                                    {isMine && <span className="text-rose-300">（你自己）</span>}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {roadblocks.length > 0 && (
                          <div>
                            <div className="mb-1 text-[10px] font-black text-orange-300">🚧 可拆除的路障</div>
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {roadblocks.map((rb) => {
                                const placer = players.find((p) => p.id === rb.ownerPlayerId);
                                const t = BOARD_TILES[rb.tileIndex];
                                return (
                                  <button
                                    key={`rb-${rb.tileIndex}`}
                                    type="button"
                                    onClick={() => {
                                      setTargetTileIndex(rb.tileIndex);
                                      setMonsterTargetKind("roadblock");
                                    }}
                                    className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                                      targetTileIndex === rb.tileIndex && monsterTargetKind === "roadblock"
                                        ? "border-orange-400 bg-orange-400/15 text-orange-200"
                                        : "border-slate-700 bg-slate-800/70 text-slate-300"
                                    }`}
                                  >
                                    🚧 {t.name}
                                    <div className="mt-0.5 text-[10px]">
                                      <span className="text-slate-500">放置者：</span>
                                      <span style={{ color: placer?.color || "#cbd5e1" }} className="font-black">
                                        {placer?.name || "玩家"}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="space-y-2">
                      <select
                        value={targetTileIndex}
                        onChange={(e) =>
                          setTargetTileIndex(
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs"
                      >
                        <option value="">請選擇格位（1 - 39）</option>
                        {BOARD_TILES.map((t) => {
                          const blocked = roadblocks.some(
                            (r) => r.tileIndex === t.index
                          );
                          return (
                            <option key={t.index} value={t.index} disabled={blocked}>
                              {t.index} · {t.name}
                              {blocked ? "（已有路障）" : ""}
                            </option>
                          );
                        })}
                      </select>
                      <p className="text-[10px] text-slate-400">
                        路障觸發後即消耗；放置者本人不受自己路障影響。
                      </p>
                    </div>
                  )}
                </div>
              )}

              {info && info.target === "group" && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-black text-slate-300">
                    <Palette className="h-3.5 w-3.5 text-rose-400" /> 選擇要祝福的路段
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.keys(GROUP_LABELS).map((g) => {
                      const tiles = (COLOR_GROUPS as any)[g] as number[];
                      const builtCount = tiles.filter((i) => {
                        const p = properties.find((pp) => pp.tileIndex === i);
                        return p && !p.isMortgaged && !p.hasHotel && p.houses > 0;
                      }).length;
                      const swatch = BOARD_TILES[tiles[0]]?.colorHex || "#64748B";
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setTargetGroup(g)}
                          className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-bold transition ${
                            targetGroup === g
                              ? "border-amber-400 bg-amber-400/15 text-amber-200"
                              : "border-slate-700 bg-slate-800/70 text-slate-300"
                          }`}
                        >
                          <span
                            className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                            style={{ backgroundColor: swatch }}
                          />
                          {GROUP_LABELS[g]}
                          <span className="ml-1 text-slate-500">
                            ({builtCount} 處可加蓋)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 border-t border-slate-800 bg-slate-900/80 p-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl bg-slate-800 py-2.5 text-xs font-black text-slate-200 hover:bg-slate-700"
          >
            關閉
          </button>
          <button
            type="button"
            disabled={!selectedKey || !canUseNow || loading || (needTarget && !targetFilled)}
            onClick={submit}
            className="flex-1 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-40"
          >
            {loading ? "執行中..." : "確認使用"}
          </button>
        </div>
      </div>
    </div>
  );
}
