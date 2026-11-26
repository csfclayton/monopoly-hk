"use client";

import React, { useState } from "react";
import { TileInfo, BOARD_TILES } from "@/lib/monopoly-constants";
import { PropertyState, getUnmortgageCost } from "@/lib/monopoly-rules";
import {
  X,
  Home,
  Building2,
  Coins,
  ShieldAlert,
  ArrowUpCircle,
  ArrowDownCircle,
  Lock,
  Unlock,
} from "lucide-react";

interface ManagePropertiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: any;
  properties: PropertyState[];
  bankHouses: number;
  bankHotels: number;
  buildableTileIndex?: number | null;
  onAction: (action: string, payload: any) => Promise<void>;
}

export function ManagePropertiesModal({
  isOpen,
  onClose,
  player,
  properties,
  bankHouses,
  bankHotels,
  buildableTileIndex = null,
  onAction,
}: ManagePropertiesModalProps) {
  const [loadingTile, setLoadingTile] = useState<number | null>(null);

  if (!isOpen || !player) return null;

  // Filter properties owned by player
  const myProperties = properties.filter((p) => p.ownerPlayerId === player.id);

  const handleBuild = async (tileIndex: number) => {
    setLoadingTile(tileIndex);
    try {
      await onAction("build_house", { tileIndex });
    } finally {
      setLoadingTile(null);
    }
  };

  const handleDemolish = async (tileIndex: number) => {
    setLoadingTile(tileIndex);
    try {
      await onAction("demolish_house", { tileIndex });
    } finally {
      setLoadingTile(null);
    }
  };

  const handleMortgage = async (tileIndex: number) => {
    setLoadingTile(tileIndex);
    try {
      await onAction("mortgage_property", { tileIndex });
    } finally {
      setLoadingTile(null);
    }
  };

  const handleUnmortgage = async (tileIndex: number) => {
    setLoadingTile(tileIndex);
    try {
      await onAction("unmortgage_property", { tileIndex });
    } finally {
      setLoadingTile(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-xl max-h-[90vh] bg-slate-900 border border-slate-700 text-white rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-800/60">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-400" />
              物業管理與融資 (起樓 / 拆樓 / 抵押)
            </h2>
            <div className="text-xs text-slate-400 flex items-center gap-3 mt-1">
              <span>你的現金: <strong className="text-emerald-400">${player.cash}</strong></span>
              <span>銀行房屋／酒店: <strong className="text-blue-400">無限供應</strong></span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Property list */}
        <div className="p-4 overflow-y-auto space-y-3 flex-1">
          {myProperties.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <Home className="w-12 h-12 mx-auto mb-2 opacity-30" />
              <p>你名下目前尚未持有任何物業。</p>
              <p className="text-xs text-slate-500 mt-1">當踏中未出售的土地時可出資購買！</p>
            </div>
          ) : (
            myProperties.map((p) => {
              const tile = BOARD_TILES[p.tileIndex];
              const isStreet = tile.type === "property";
              const houseCost = tile.houseCost || 50;
              const demolishRefund = Math.floor(houseCost / 2);
              const mortgageVal = tile.mortgage || Math.floor((tile.price || 0) / 2);
              const unmortgageCost = getUnmortgageCost(mortgageVal);
              const isLoading = loadingTile === p.tileIndex;

              return (
                <div
                  key={p.tileIndex}
                  className={`p-3.5 rounded-2xl border transition ${
                    p.isMortgaged
                      ? "bg-slate-800/40 border-red-500/40 opacity-75"
                      : "bg-slate-800/90 border-slate-700"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                        style={{ backgroundColor: tile.colorHex || "#64748B" }}
                      />
                      <span className="font-black text-sm text-white">
                        {tile.name}
                      </span>
                      {p.isMortgaged && (
                        <span className="bg-red-500/20 text-red-400 text-[10px] font-bold px-2 py-0.5 rounded border border-red-500/30">
                          已抵押 (免租)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      {isStreet && (
                        <>
                          {p.hasHotel ? (
                            <span className="flex items-center gap-1 bg-rose-500/20 text-rose-300 font-bold px-2 py-0.5 rounded border border-rose-500/30">
                              <Building2 className="w-3.5 h-3.5" /> 酒店
                            </span>
                          ) : p.houses > 0 ? (
                            <span className="flex items-center gap-1 bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded border border-emerald-500/30">
                              <Home className="w-3.5 h-3.5" /> {p.houses} 間房屋
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">空地</span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-700/60">
                    {/* BUILD HOUSE / HOTEL */}
                    {isStreet && !p.isMortgaged && !p.hasHotel && p.tileIndex === buildableTileIndex && (
                      <button
                        onClick={() => handleBuild(p.tileIndex)}
                        disabled={isLoading || player.cash < houseCost}
                        className="flex-1 min-w-[120px] py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        {p.houses === 4 ? `建酒店 (-$${houseCost})` : `起一層樓 (-$${houseCost})`}
                      </button>
                    )}

                    {/* DEMOLISH HOUSE / HOTEL */}
                    {isStreet && !p.isMortgaged && (p.houses > 0 || p.hasHotel) && (
                      <button
                        onClick={() => handleDemolish(p.tileIndex)}
                        disabled={isLoading}
                        className="flex-1 min-w-[120px] py-1.5 px-2.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <ArrowDownCircle className="w-3.5 h-3.5" />
                        拆樓半價 (+$${demolishRefund})
                      </button>
                    )}

                    {/* MORTGAGE */}
                    {!p.isMortgaged && (
                      <button
                        onClick={() => handleMortgage(p.tileIndex)}
                        disabled={isLoading}
                        className="flex-1 min-w-[120px] py-1.5 px-2.5 bg-rose-700 hover:bg-rose-600 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        抵押 (+$${mortgageVal})
                      </button>
                    )}

                    {/* UNMORTGAGE */}
                    {p.isMortgaged && (
                      <button
                        onClick={() => handleUnmortgage(p.tileIndex)}
                        disabled={isLoading || player.cash < unmortgageCost}
                        className="flex-1 min-w-[120px] py-1.5 px-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        贖回解押 (-$${unmortgageCost})
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 bg-slate-950/70 border-t border-slate-800 text-[11px] text-slate-400 text-center">
          💡 規則提示：抵押物業將清拆建物並回收半價，抵押期間不收租金；解押需繳付本金外加 10% 利息。
        </div>
      </div>
    </div>
  );
}
