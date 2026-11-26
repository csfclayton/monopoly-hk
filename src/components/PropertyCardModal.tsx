"use client";

import React from "react";
import { TileInfo } from "@/lib/monopoly-constants";
import { PropertyState, getUnmortgageCost } from "@/lib/monopoly-rules";
import { X, Landmark, ShieldAlert } from "lucide-react";
import { HouseIcon } from "./HouseIcon";

interface PropertyCardModalProps {
  tile: TileInfo | null;
  propertyState?: PropertyState;
  ownerName?: string;
  ownerInJail?: boolean;
  currentRent?: number;
  rentReason?: string;
  ownsFullSet?: boolean;
  onClose: () => void;
}

export function PropertyCardModal({
  tile,
  propertyState,
  ownerName,
  ownerInJail = false,
  currentRent,
  rentReason,
  ownsFullSet = false,
  onClose,
}: PropertyCardModalProps) {
  if (!tile) return null;

  const houses = propertyState?.houses || 0;
  const hasHotel = Boolean(propertyState?.hasHotel);
  const owned = Boolean(ownerName);
  // 0=空地, 1..4=房屋數, 5=酒店
  const level = hasHotel ? 5 : houses;
  const rentRowClass = (rowLevel: number) =>
    owned && !propertyState?.isMortgaged && level === rowLevel
      ? "bg-amber-300 text-slate-950 ring-2 ring-amber-500 px-1.5 rounded-lg font-black scale-[1.02]"
      : "";
  const effectiveRent =
    !owned || propertyState?.isMortgaged || ownerInJail ? 0 : currentRent ?? 0;

  const isStreet = tile.type === "property";
  const isStation = tile.type === "station";
  const isUtility = tile.type === "utility";

  const mortgageVal = tile.mortgage || Math.floor((tile.price || 0) / 2);
  const unmortgageCost = getUnmortgageCost(mortgageVal);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-sm bg-amber-50 rounded-2xl shadow-2xl border-4 border-slate-800 overflow-hidden text-slate-800 animate-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-slate-900 transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Color Header */}
        {tile.colorHex && (
          <div
            className="p-4 text-center text-white border-b-2 border-slate-800 shadow-sm"
            style={{ backgroundColor: tile.colorHex }}
          >
            <div className="text-[11px] font-black tracking-widest uppercase opacity-90">
              地契 TITLE DEED
            </div>
            <div className="text-xl font-black drop-shadow-xs">{tile.name}</div>
            {tile.price && (
              <div className="text-xs font-semibold mt-0.5">售價: ${tile.price}</div>
            )}
          </div>
        )}

        {/* Non-colored special header */}
        {!tile.colorHex && (
          <div className="p-4 text-center bg-slate-800 text-white border-b-2 border-slate-700">
            <div className="text-xl font-black">{tile.name}</div>
            {tile.price && (
              <div className="text-xs font-semibold text-amber-300 mt-0.5">
                售價: ${tile.price}
              </div>
            )}
          </div>
        )}

        <div className="p-4 space-y-3 text-xs">
          {/* Owner Status */}
          <div className="bg-white/80 p-2.5 rounded-lg border border-amber-200 flex items-center justify-between font-semibold">
            <span>當前狀態:</span>
            {ownerName ? (
              <span className="flex items-center gap-1 text-blue-700">
                <Landmark className="w-3.5 h-3.5" /> 擁有者: {ownerName}
              </span>
            ) : (
              <span className="text-emerald-600 font-bold">尚未售出 (可購買)</span>
            )}
          </div>

          {propertyState?.isMortgaged && (
            <div className="bg-red-500 text-white font-bold text-center py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 shadow-sm">
              <ShieldAlert className="w-4 h-4" /> 此物業已被抵押 (目前不收租金)
            </div>
          )}

          {/* ★ 突出：目前建築與應付租金 */}
          {owned && (tile.type === "property" || tile.type === "station" || tile.type === "utility") && (
            <div className="rounded-2xl border-2 border-amber-500 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 p-3 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">目前建築</div>
                  <div className="mt-1 flex items-center gap-1">
                    {isStreet ? (
                      hasHotel ? (
                        <>
                          <HouseIcon variant="hotel" size={22} />
                          <span className="text-base font-black text-rose-700">酒店 ×1</span>
                        </>
                      ) : houses > 0 ? (
                        <>
                          {Array.from({ length: houses }).map((_, i) => (
                            <HouseIcon key={i} variant="house" size={18} />
                          ))}
                          <span className="ml-1 text-base font-black text-emerald-700">{houses} 間房屋</span>
                        </>
                      ) : (
                        <span className="text-base font-black text-slate-600">
                          空地{ownsFullSet ? "（全套 ×2）" : ""}
                        </span>
                      )
                    ) : (
                      <span className="text-sm font-black text-slate-700">{tile.type === "station" ? "火車站" : "公用事業"}</span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">踏中應付租金</div>
                  <div className={`text-3xl font-black leading-none ${effectiveRent > 0 ? "text-rose-600" : "text-slate-400"}`}>
                    ${effectiveRent.toLocaleString()}
                  </div>
                </div>
              </div>
              <div className="mt-1.5 text-[11px] font-bold text-amber-900">
                {propertyState?.isMortgaged
                  ? "已抵押，不收租"
                  : ownerInJail
                  ? `業主 ${ownerName} 坐牢中，暫不收租`
                  : tile.type === "utility"
                  ? `${rentReason || ""}（以骰點 7 估算，實際按擲出點數）`
                  : rentReason}
              </div>
            </div>
          )}

          {/* Street Property Rents（目前等級高亮） */}
          {isStreet && tile.rent && (
            <div className="space-y-1.5 bg-white/90 p-3 rounded-xl border border-amber-200">
              <div className={`flex justify-between py-0.5 border-b border-amber-100 font-bold transition ${rentRowClass(0)}`}>
                <span>空地租金 (未建屋){owned && level === 0 && " ◀ 目前"}</span>
                <span>${tile.rent[0]}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600 text-[11px]">
                <span>擁有同色系所有土地 (基礎租金 x 2)</span>
                <span className="font-bold text-slate-800">${tile.rent[0] * 2}</span>
              </div>
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className={`flex justify-between py-0.5 transition ${rentRowClass(n)}`}>
                  <span className="flex items-center gap-1 text-emerald-700">
                    <HouseIcon variant="house" size={13} /> {n} 間房屋
                    {owned && level === n && <span className="text-slate-950"> ◀ 目前</span>}
                  </span>
                  <span className="font-bold">${tile.rent![n]}</span>
                </div>
              ))}
              <div className={`flex justify-between py-0.5 bg-rose-50 px-1 rounded font-bold text-rose-800 transition ${rentRowClass(5)}`}>
                <span className="flex items-center gap-1">
                  <HouseIcon variant="hotel" size={14} /> 酒店 (Hotel)
                  {owned && level === 5 && <span className="text-slate-950"> ◀ 目前</span>}
                </span>
                <span>${tile.rent[5]}</span>
              </div>
            </div>
          )}

          {/* Station Rents */}
          {isStation && (
            <div className="space-y-1.5 bg-white/90 p-3 rounded-xl border border-amber-200">
              <div className="font-bold text-slate-700 mb-1">火車站租金標準:</div>
              <div className="flex justify-between py-0.5">
                <span>擁有 1 個火車站</span>
                <span className="font-bold">$25</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span>擁有 2 個火車站</span>
                <span className="font-bold">$50</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span>擁有 3 個火車站</span>
                <span className="font-bold">$100</span>
              </div>
              <div className="flex justify-between py-0.5 font-bold text-blue-700">
                <span>擁有 4 個火車站</span>
                <span>$200</span>
              </div>
            </div>
          )}

          {/* Utility Rents */}
          {isUtility && (
            <div className="space-y-1.5 bg-white/90 p-3 rounded-xl border border-amber-200">
              <div className="font-bold text-slate-700 mb-1">公用事業租金標準:</div>
              <p className="text-slate-600 leading-relaxed">
                若擁有其中一間公用事業，租金為當前擲出骰子點數之 <strong>4 倍</strong>。
              </p>
              <p className="text-slate-600 leading-relaxed">
                若同時擁有兩間公用事業，租金為當前擲出骰子點數之 <strong>10 倍</strong>。
              </p>
            </div>
          )}

          {/* Building Cost & Mortgage Information */}
          <div className="bg-amber-100/70 p-2.5 rounded-xl border border-amber-300/80 space-y-1 text-[11px]">
            {tile.houseCost && (
              <div className="flex justify-between">
                <span>每間房屋 / 酒店建造費用:</span>
                <span className="font-bold text-slate-800">${tile.houseCost}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>抵押價值 (銀行給付):</span>
              <span className="font-bold text-slate-800">${mortgageVal}</span>
            </div>
            <div className="flex justify-between">
              <span>贖回解押費用 (本金+10%利息):</span>
              <span className="font-bold text-slate-800">${unmortgageCost}</span>
            </div>
            {tile.houseCost && (
              <div className="flex justify-between text-slate-600">
                <span>拆樓回收金 (半價):</span>
                <span>${Math.floor(tile.houseCost / 2)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="p-3 bg-amber-200/50 border-t border-amber-200 text-center">
          <button
            onClick={onClose}
            className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition shadow-xs text-xs"
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
}
