"use client";

import React from "react";
import { TileInfo } from "@/lib/monopoly-constants";
import { getUnmortgageCost } from "@/lib/monopoly-rules";
import {
  X,
  Home,
  Building2,
  Coins,
  CheckCircle2,
  XCircle,
  Train,
  Zap,
  Sparkles,
} from "lucide-react";

interface BuyPropertyModalProps {
  isOpen: boolean;
  tile: TileInfo | null;
  playerCash: number;
  loading?: boolean;
  canBuyNow?: boolean;
  blockReason?: string;
  onBuy: () => void;
  onPass: () => void;
  onDismiss: () => void;
}

export function BuyPropertyModal({
  isOpen,
  tile,
  playerCash,
  loading = false,
  canBuyNow = true,
  blockReason,
  onBuy,
  onPass,
  onDismiss,
}: BuyPropertyModalProps) {
  if (!isOpen || !tile || !tile.price) return null;

  const canAfford = playerCash >= tile.price;
  const remainingCash = playerCash - tile.price;
  const mortgageVal = tile.mortgage || Math.floor(tile.price / 2);
  const unmortgageCost = getUnmortgageCost(mortgageVal);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm animate-in fade-in sm:p-4">
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl border-4 border-slate-900 bg-amber-50 text-slate-900 shadow-[0_24px_70px_rgba(0,0,0,0.65)] animate-in zoom-in-95 duration-150">
        {/* Minimize/close to peek at board */}
        <button
          type="button"
          onClick={onDismiss}
          title="暫時收起以查看棋盤"
          className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/75 text-white transition hover:bg-slate-950"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Deed Color Banner */}
        <div
          className="border-b-2 border-slate-900 px-5 py-4 text-center text-white shadow-sm"
          style={{ backgroundColor: tile.colorHex || "#334155" }}
        >
          <div className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest">
            <Sparkles className="h-3 w-3" /> 無主空地 · 是否購入？
          </div>
          <h3 className="mt-1.5 text-2xl font-black drop-shadow-xs">
            {tile.name}
          </h3>
          <div className="mt-1 text-sm font-extrabold text-amber-100">
            地價 ${tile.price.toLocaleString()}
          </div>
        </div>

        {/* Body */}
        <div className="space-y-3 p-4 text-xs">
          {/* Cash calculation */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-amber-200 bg-white p-2.5">
            <div>
              <div className="text-[10px] font-bold text-slate-500">
                目前現金
              </div>
              <div className="flex items-center gap-1 text-sm font-black text-emerald-700">
                <Coins className="h-3.5 w-3.5" />${playerCash.toLocaleString()}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold text-slate-500">
                購入後餘額
              </div>
              <div
                className={`text-sm font-black ${
                  canAfford ? "text-slate-900" : "text-rose-600"
                }`}
              >
                {canAfford
                  ? `$${remainingCash.toLocaleString()}`
                  : `欠 $${Math.abs(remainingCash).toLocaleString()}`}
              </div>
            </div>
          </div>

          {/* Rent Schedule */}
          {tile.type === "property" && tile.rent && (
            <div className="space-y-1 rounded-2xl border border-amber-200 bg-white/90 p-3">
              <div className="flex justify-between border-b border-amber-100 pb-1 font-bold">
                <span>空地租金（集齊同色 x2）</span>
                <span>
                  ${tile.rent[0]} / ${tile.rent[0] * 2}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 pt-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Home className="h-3 w-3" /> 1 屋
                  </span>
                  <span className="font-bold">${tile.rent[1]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Home className="h-3 w-3" /> 2 屋
                  </span>
                  <span className="font-bold">${tile.rent[2]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Home className="h-3 w-3" /> 3 屋
                  </span>
                  <span className="font-bold">${tile.rent[3]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Home className="h-3 w-3" /> 4 屋
                  </span>
                  <span className="font-bold">${tile.rent[4]}</span>
                </div>
              </div>
              <div className="mt-1 flex justify-between rounded-lg bg-rose-50 px-2 py-1 font-black text-rose-800">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" /> 酒店租金
                </span>
                <span>${tile.rent[5]}</span>
              </div>
            </div>
          )}

          {tile.type === "station" && (
            <div className="space-y-1 rounded-2xl border border-amber-200 bg-white/90 p-3 text-[11px]">
              <div className="flex items-center gap-1 font-black text-slate-800">
                <Train className="h-3.5 w-3.5" /> 火車站租金標準
              </div>
              <div className="grid grid-cols-2 gap-1 text-slate-700">
                <div>1 個站：$25</div>
                <div>2 個站：$50</div>
                <div>3 個站：$100</div>
                <div className="font-bold text-blue-700">4 個站：$200</div>
              </div>
            </div>
          )}

          {tile.type === "utility" && (
            <div className="space-y-1 rounded-2xl border border-amber-200 bg-white/90 p-3 text-[11px] text-slate-700">
              <div className="flex items-center gap-1 font-black text-slate-800">
                <Zap className="h-3.5 w-3.5 text-amber-500" /> 公用事業租金標準
              </div>
              <p>擁有 1 間：骰子點數 × 4；同時擁有 2 間：骰子點數 × 10。</p>
            </div>
          )}

          {/* Extra Meta */}
          <div className="flex flex-wrap items-center justify-between gap-1 rounded-xl bg-amber-100/80 px-3 py-2 text-[10px] font-bold text-slate-700">
            {tile.houseCost && <span>建樓費 ${tile.houseCost}</span>}
            <span>抵押值 ${mortgageVal}</span>
            <span>解押費 ${unmortgageCost}</span>
          </div>

          {!canBuyNow && (
            <div className="rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 text-center text-[11px] font-bold text-amber-800">
              🚫 {blockReason || "第一個圈不能買地！須先經過起點完成一圈。"}
            </div>
          )}

          {canBuyNow && !canAfford && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-center text-[11px] font-bold text-rose-700">
              現金不足！你可先收起此視窗進行拆樓／抵押籌資，或選擇放棄購買。
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-amber-200 bg-amber-100/70 p-3.5">
          <button
            type="button"
            disabled={loading || !canAfford || !canBuyNow}
            onClick={onBuy}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 py-3 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            {loading
              ? "處理中..."
              : canBuyNow
              ? `購入 (-$${tile.price})`
              : "首圈禁買"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onPass}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-800 py-3 text-xs font-black text-slate-100 shadow-md transition hover:bg-slate-700 active:scale-95 disabled:opacity-40"
          >
            <XCircle className="h-4 w-4" /> 放棄購買
          </button>
        </div>
      </div>
    </div>
  );
}
