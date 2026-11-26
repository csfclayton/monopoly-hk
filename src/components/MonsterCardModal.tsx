"use client";

import React, { useMemo, useState } from "react";
import { BOARD_TILES } from "@/lib/monopoly-constants";
import { PropertyState } from "@/lib/monopoly-rules";
import { X, Home, Building2, Bomb } from "lucide-react";

interface MonsterCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  monsterCards: number;
  properties: PropertyState[];
  players: any[];
  actorName?: string;
  loading?: boolean;
  onUse: (tileIndex: number) => Promise<void>;
}

export function MonsterCardModal({
  isOpen,
  onClose,
  monsterCards,
  properties,
  players,
  actorName,
  loading = false,
  onUse,
}: MonsterCardModalProps) {
  const [selected, setSelected] = useState<number | null>(null);

  const targets = useMemo(() => {
    return properties
      .filter((p) => p.houses > 0 || p.hasHotel)
      .map((p) => {
        const tile = BOARD_TILES[p.tileIndex];
        const owner = players.find((pl) => pl.id === p.ownerPlayerId);
        return {
          prop: p,
          tile,
          ownerName: owner?.name || "無人",
          ownerColor: owner?.color || "#94A3B8",
          units: p.hasHotel ? 5 : p.houses,
        };
      })
      .sort((a, b) => b.units - a.units);
  }, [properties, players]);

  if (!isOpen) return null;

  const chosen = targets.find((t) => t.prop.tileIndex === selected);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-lime-400/50 bg-slate-950 text-white shadow-[0_24px_80px_rgba(163,230,53,0.18)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-lime-400/25 bg-gradient-to-r from-lime-950/80 via-slate-900 to-emerald-950/70 px-4 py-3">
          <div>
            <div className="flex items-center gap-2 text-base font-black text-lime-300">
              <span className="text-xl">🦖</span> 使用怪獸咭
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              回合開始時（擲骰前）使用：可拆掉地圖上<strong className="text-lime-300">任何一間屋</strong>，
              業主不獲任何賠償。酒店視為 4 間屋，逐間計算。
            </p>
            <div className="mt-1 text-[11px] font-bold text-amber-300">
              {actorName} 持有怪獸咭：{monsterCards} 張
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-300 transition hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Target list */}
        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {targets.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              地圖上目前沒有任何房屋可拆。怪獸咭可繼續收藏，日後再用。
            </div>
          ) : (
            targets.map(({ prop, tile, ownerName, ownerColor, units }) => {
              const isSel = selected === prop.tileIndex;
              return (
                <button
                  key={prop.tileIndex}
                  type="button"
                  onClick={() => setSelected(prop.tileIndex)}
                  className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left transition ${
                    isSel
                      ? "border-lime-400 bg-lime-400/15 shadow-md"
                      : "border-slate-800 bg-slate-900/80 hover:border-lime-400/50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/40"
                      style={{ backgroundColor: tile.colorHex || "#64748B" }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-black">{tile.name}</div>
                      <div className="truncate text-[10px] text-slate-400">
                        業主：
                        <span style={{ color: ownerColor }} className="font-bold">
                          {ownerName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {prop.hasHotel ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-300">
                        <Building2 className="h-3 w-3" /> 酒店（=4屋）
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                        <Home className="h-3 w-3" /> {prop.houses} 屋
                      </span>
                    )}
                    {isSel && <Bomb className="h-4 w-4 text-lime-300" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-800 bg-slate-900/80 p-3">
          {chosen && (
            <div className="mb-2 rounded-xl bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
              目標：<strong className="text-lime-300">{chosen.tile.name}</strong>（{chosen.ownerName}）
              — 怪獸將摧毀其中一間屋，
              {chosen.prop.hasHotel
                ? "酒店會降級為 4 間屋（酒店歸還銀行）。"
                : `剩餘 ${Math.max(0, chosen.prop.houses - 1)} 間屋，拆走的屋歸還銀行。`}
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl bg-slate-800 py-2.5 text-xs font-black text-slate-200 transition hover:bg-slate-700"
            >
              繼續收藏（本回合不用）
            </button>
            <button
              type="button"
              disabled={!selected || loading || targets.length === 0}
              onClick={async () => {
                if (selected === null) return;
                await onUse(selected);
                setSelected(null);
              }}
              className="flex-1 rounded-2xl bg-gradient-to-r from-lime-500 to-emerald-500 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:brightness-110 disabled:opacity-40"
            >
              {loading ? "怪獸出擊中..." : "🦖 派怪獸拆屋"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
