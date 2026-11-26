"use client";

import React from "react";
import { HelpCircle, Gift, EyeOff } from "lucide-react";
import { isRetainableCardAction } from "@/lib/monopoly-constants";

interface CardModalProps {
  card: {
    type: "chance" | "community";
    cardIndex: number;
    title: string;
    description: string;
    effect: string;
    value?: number;
    isRetainable?: boolean;
  } | null;
  isCurrentPlayer: boolean;
  onConfirm: () => void;
  loading?: boolean;
}

export function CardModal({
  card,
  isCurrentPlayer,
  onConfirm,
  loading = false,
}: CardModalProps) {
  if (!card) return null;

  const retainable = Boolean(
    card.isRetainable || isRetainableCardAction(card.effect)
  );

  // 抽到可保留的咭片時，完全不向其他玩家展示
  if (retainable && !isCurrentPlayer) {
    return null;
  }

  const isChance = card.type === "chance";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs animate-in fade-in">
      <div
        className={`relative w-full max-w-sm rounded-3xl border-4 p-6 text-center text-slate-900 shadow-2xl animate-in zoom-in-95 duration-200 ${
          isChance
            ? "border-orange-500 bg-gradient-to-b from-amber-100 via-orange-50 to-amber-200 shadow-orange-500/20"
            : "border-sky-500 bg-gradient-to-b from-sky-100 via-blue-50 to-indigo-100 shadow-sky-500/20"
        }`}
      >
        <div className="mb-3 flex justify-center">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl shadow-inner ${
              isChance
                ? "bg-gradient-to-tr from-amber-500 to-orange-400 text-white"
                : "bg-gradient-to-tr from-sky-500 to-blue-600 text-white"
            }`}
          >
            {isChance ? (
              <HelpCircle className="h-10 w-10" />
            ) : (
              <Gift className="h-10 w-10" />
            )}
          </div>
        </div>

        <div className="mb-1 text-xs font-black uppercase tracking-widest text-slate-500">
          {isChance ? "★ 機會卡 CHANCE ★" : "★ 公益福利卡 COMMUNITY CHEST ★"}
        </div>

        <h3 className="mb-2 text-xl font-black text-slate-900">{card.title}</h3>

        {retainable && (
          <div className="mb-3 inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-100 px-3 py-1 text-[11px] font-black text-emerald-800">
            <EyeOff className="h-3.5 w-3.5" /> 私人保留咭 · 其他玩家看不到內容
          </div>
        )}

        <div className="mb-5 rounded-2xl border border-amber-200/60 bg-white/85 p-4 shadow-inner">
          <p className="text-sm font-semibold leading-relaxed text-slate-700">
            {card.description}
          </p>
        </div>

        {isCurrentPlayer ? (
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`w-full rounded-xl py-3.5 text-sm font-black text-white shadow-md transition active:scale-95 disabled:opacity-50 ${
              isChance
                ? "bg-orange-600 shadow-orange-600/30 hover:bg-orange-500"
                : "bg-sky-600 shadow-sky-600/30 hover:bg-sky-500"
            }`}
          >
            {loading
              ? "處理中..."
              : retainable
              ? "悄悄收入咭庫"
              : "照做並確認"}
          </button>
        ) : (
          <div className="rounded-xl bg-black/5 py-2.5 text-xs font-semibold text-slate-500">
            等待該玩家確認卡片...
          </div>
        )}
      </div>
    </div>
  );
}
