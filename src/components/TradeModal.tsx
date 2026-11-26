"use client";

import React, { useState } from "react";
import { TileInfo, BOARD_TILES } from "@/lib/monopoly-constants";
import { PropertyState } from "@/lib/monopoly-rules";
import { X, ArrowRightLeft, HandCoins, Building } from "lucide-react";

interface TradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  player: any;
  allPlayers: any[];
  properties: PropertyState[];
  onTrade: (payload: any) => Promise<void>;
}

export function TradeModal({
  isOpen,
  onClose,
  player,
  allPlayers,
  properties,
  onTrade,
}: TradeModalProps) {
  const otherPlayers = allPlayers.filter(
    (p) => p.id !== player.id && !p.isBankrupt
  );

  const [targetPlayerId, setTargetPlayerId] = useState<string>(
    otherPlayers[0]?.id || ""
  );
  const [offerCash, setOfferCash] = useState<number>(0);
  const [requestCash, setRequestCash] = useState<number>(0);
  const [offerProps, setOfferProps] = useState<number[]>([]);
  const [requestProps, setRequestProps] = useState<number[]>([]);
  const [offerCards, setOfferCards] = useState<number>(0);
  const [requestCards, setRequestCards] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);

  if (!isOpen || !player) return null;

  const targetPlayer = allPlayers.find((p) => p.id === targetPlayerId);

  const myProperties = properties.filter((p) => p.ownerPlayerId === player.id);
  const targetProperties = properties.filter(
    (p) => p.ownerPlayerId === targetPlayerId
  );

  const toggleOfferProp = (idx: number) => {
    setOfferProps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const toggleRequestProp = (idx: number) => {
    setRequestProps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleExecuteTrade = async () => {
    if (!targetPlayerId) return;
    setSubmitting(true);
    try {
      await onTrade({
        targetPlayerId,
        offerCash,
        requestCash,
        offerProps,
        requestProps,
        offerCards,
        requestCards,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl max-h-[92vh] bg-slate-900 border border-slate-700 text-white rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-800/80">
          <h2 className="text-lg font-black flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-amber-400" />
            玩家商業交易 (Trade)
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Player Select */}
        <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex items-center gap-3">
          <span className="text-xs font-bold text-slate-300">選擇交易對象:</span>
          <select
            value={targetPlayerId}
            onChange={(e) => {
              setTargetPlayerId(e.target.value);
              setRequestProps([]);
            }}
            className="bg-slate-800 border border-slate-700 text-white text-xs rounded-xl px-3 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-amber-400"
          >
            {otherPlayers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (現金: ${p.cash})
              </option>
            ))}
          </select>
        </div>

        {/* Trade Columns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 overflow-y-auto flex-1 p-4 gap-4">
          {/* Left Column: What I Give */}
          <div className="space-y-3">
            <div className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center justify-between">
              <span>我方提供 (You Give)</span>
              <span className="text-slate-400 font-normal">餘額: ${player.cash}</span>
            </div>

            {/* Offer Cash */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                提供現金 ($):
              </label>
              <input
                type="number"
                min={0}
                max={player.cash}
                value={offerCash || ""}
                onChange={(e) => setOfferCash(Math.max(0, Math.min(player.cash, Number(e.target.value))))}
                placeholder="0"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>

            {/* Offer Jail Card */}
            {player.outOfJailCards > 0 && (
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  提供監獄通行證 (持有: {player.outOfJailCards} 張):
                </label>
                <select
                  value={offerCards}
                  onChange={(e) => setOfferCards(Number(e.target.value))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                >
                  <option value={0}>不提供</option>
                  {Array.from({ length: player.outOfJailCards }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1} 張通行證
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Offer Properties */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                選擇提供地契:
              </label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {myProperties.length === 0 ? (
                  <div className="text-[11px] text-slate-500 italic py-2">
                    無持有地契
                  </div>
                ) : (
                  myProperties.map((p) => {
                    const tile = BOARD_TILES[p.tileIndex];
                    const selected = offerProps.includes(p.tileIndex);
                    return (
                      <button
                        key={p.tileIndex}
                        type="button"
                        onClick={() => toggleOfferProp(p.tileIndex)}
                        className={`w-full text-left p-2 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                          selected
                            ? "bg-amber-500/20 border-amber-400 text-amber-200"
                            : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: tile.colorHex || "#94A3B8" }}
                          />
                          {tile.name}
                        </span>
                        <span>${tile.price}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Column: What I Want */}
          <div className="space-y-3 pt-4 sm:pt-0">
            <div className="text-xs font-black text-emerald-400 uppercase tracking-wider flex items-center justify-between">
              <span>要求對方提供 (You Want)</span>
              <span className="text-slate-400 font-normal">
                對方餘額: ${targetPlayer?.cash || 0}
              </span>
            </div>

            {/* Request Cash */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                索取現金 ($):
              </label>
              <input
                type="number"
                min={0}
                max={targetPlayer?.cash || 0}
                value={requestCash || ""}
                onChange={(e) =>
                  setRequestCash(
                    Math.max(
                      0,
                      Math.min(targetPlayer?.cash || 0, Number(e.target.value))
                    )
                  )
                }
                placeholder="0"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
              />
            </div>

            {/* Request Jail Card */}
            {(targetPlayer?.outOfJailCards || 0) > 0 && (
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  索取監獄通行證 (對方持有: {targetPlayer.outOfJailCards} 張):
                </label>
                <select
                  value={requestCards}
                  onChange={(e) => setRequestCards(Number(e.target.value))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                >
                  <option value={0}>不索取</option>
                  {Array.from({ length: targetPlayer.outOfJailCards }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1} 張通行證
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Request Properties */}
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                選擇索取地契:
              </label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {targetProperties.length === 0 ? (
                  <div className="text-[11px] text-slate-500 italic py-2">
                    對方無持有地契
                  </div>
                ) : (
                  targetProperties.map((p) => {
                    const tile = BOARD_TILES[p.tileIndex];
                    const selected = requestProps.includes(p.tileIndex);
                    return (
                      <button
                        key={p.tileIndex}
                        type="button"
                        onClick={() => toggleRequestProp(p.tileIndex)}
                        className={`w-full text-left p-2 rounded-xl text-xs font-semibold flex items-center justify-between border transition ${
                          selected
                            ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                            : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: tile.colorHex || "#94A3B8" }}
                          />
                          {tile.name}
                        </span>
                        <span>${tile.price}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400">
            交易要對方按「同意」先生效。通行證單價不可超過 $50。
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition"
            >
              取消
            </button>
            <button
              onClick={handleExecuteTrade}
              disabled={submitting}
              className="px-5 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-black rounded-xl shadow-md transition disabled:opacity-50"
            >
              {submitting ? "提交中..." : "送出提議，等對方同意"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
