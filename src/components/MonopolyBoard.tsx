"use client";

import React from "react";
import { BOARD_TILES, TileInfo, TOKEN_ICONS } from "@/lib/monopoly-constants";
import { PropertyState } from "@/lib/monopoly-rules";
import { HouseIcon } from "./HouseIcon";
import {
  Lock,
  Train,
  Zap,
  Droplets,
  HelpCircle,
  Gift,
  AlertTriangle,
  Scale,
  Car,
  Landmark,
} from "lucide-react";

interface MonopolyBoardProps {
  properties: Record<number, PropertyState>;
  players: any[];
  displayPositions?: Record<string, number>;
  hoppingPlayerId?: string | null;
  currentTurnPlayerId?: string | null;
  is3D?: boolean;
  tiltAngle?: number;
  rotateAngle?: number;
  zoomed?: boolean;
  roadblocks?: Array<{ tileIndex: number; ownerPlayerId: string }>;
  onTileClick: (tile: TileInfo) => void;
  onCenterClick?: () => void;
  centerContent?: React.ReactNode;
}

type Side = "top" | "right" | "bottom" | "left" | "corner";

export function tileGridPos(index: number): { row: number; col: number; side: Side } {
  if (index === 0) return { row: 11, col: 11, side: "corner" };
  if (index === 10) return { row: 11, col: 1, side: "corner" };
  if (index === 20) return { row: 1, col: 1, side: "corner" };
  if (index === 30) return { row: 1, col: 11, side: "corner" };
  if (index > 0 && index < 10) return { row: 11, col: 11 - index, side: "bottom" };
  if (index > 10 && index < 20) return { row: 21 - index, col: 1, side: "left" };
  if (index > 20 && index < 30) return { row: 1, col: index - 19, side: "top" };
  return { row: index - 29, col: 11, side: "right" };
}

function getFacingCenterRotation(index: number, side: Side): string {
  if (side === "top") return "rotate-180";
  if (side === "left") return "rotate-90";
  if (side === "right") return "-rotate-90";
  if (side === "corner") {
    if (index === 0) return "-rotate-45";
    if (index === 10) return "rotate-45";
    if (index === 20) return "rotate-[135deg]";
    if (index === 30) return "-rotate-[135deg]";
  }
  return "";
}

export function MonopolyBoard({
  properties,
  players,
  displayPositions,
  hoppingPlayerId,
  currentTurnPlayerId,
  is3D = false,
  tiltAngle = 44,
  rotateAngle = 0,
  zoomed = false,
  roadblocks = [],
  onTileClick,
  onCenterClick,
  centerContent,
}: MonopolyBoardProps) {
  const playersOnTile: Record<number, any[]> = {};
  for (const p of players) {
    if (p.isBankrupt) continue;
    const pos = displayPositions?.[p.id] ?? p.position ?? 0;
    if (!playersOnTile[pos]) playersOnTile[pos] = [];
    playersOnTile[pos].push(p);
  }

  // 放大（300%）時棋格物理尺寸倍增，因此圖案與文字按比例縮小以適應棋格
  const iconSizeClass = zoomed
    ? "h-3 w-3"
    : "h-2.5 w-2.5 sm:h-3.5 sm:w-3.5 md:h-4 md:w-4";

  const renderIcon = (tile: TileInfo) => {
    if (tile.specialType === "go") {
      return (
        <span
          className={`rounded bg-red-600 font-black tracking-tighter text-white ${
            zoomed
              ? "px-1 py-0.2 text-[8px] sm:text-[10px]"
              : "px-0.5 py-0 text-[6px] sm:px-1 sm:text-[9px]"
          }`}
        >
          GO➔
        </span>
      );
    }
    if (tile.specialType === "jail") {
      return <Scale className={`${iconSizeClass} shrink-0 text-amber-800`} />;
    }
    if (tile.specialType === "parking") {
      return <Car className={`${iconSizeClass} shrink-0 text-rose-600`} />;
    }
    if (tile.specialType === "go_to_jail") {
      return <AlertTriangle className={`${iconSizeClass} shrink-0 text-red-600`} />;
    }
    if (tile.specialType === "chance") {
      return <HelpCircle className={`${iconSizeClass} shrink-0 text-orange-500`} />;
    }
    if (tile.specialType === "community") {
      return <Gift className={`${iconSizeClass} shrink-0 text-blue-600`} />;
    }
    if (tile.specialType === "tax" || tile.specialType === "luxury_tax") {
      return <Landmark className={`${iconSizeClass} shrink-0 text-slate-700`} />;
    }
    if (tile.type === "station") {
      return <Train className={`${iconSizeClass} shrink-0 text-slate-800`} />;
    }
    if (tile.name.includes("電")) {
      return <Zap className={`${iconSizeClass} shrink-0 text-amber-500`} />;
    }
    if (tile.name.includes("水")) {
      return <Droplets className={`${iconSizeClass} shrink-0 text-sky-500`} />;
    }
    return null;
  };

  const renderBuildings = (prop: PropertyState | undefined, side: Side) => {
    if (!prop || prop.isMortgaged) return null;
    if (!prop.hasHotel && prop.houses <= 0) return null;

    const placementClass =
      side === "top"
        ? "bottom-0.5 left-0 right-0 flex-row"
        : side === "bottom"
        ? "top-0.5 left-0 right-0 flex-row"
        : side === "left"
        ? "right-0.5 top-0 bottom-0 flex-col"
        : "left-0.5 top-0 bottom-0 flex-col";

    const buildingRotate =
      side === "top"
        ? "rotate-180"
        : side === "left"
        ? "rotate-90"
        : side === "right"
        ? "-rotate-90"
        : "";

    return (
      <div
        className={`pointer-events-none absolute z-20 flex items-center justify-center gap-0.5 ${placementClass}`}
        style={is3D ? { transformStyle: "preserve-3d" } : undefined}
      >
        {is3D ? (
          prop.hasHotel ? (
            <span className={`mini-hotel-3d ${buildingRotate}`} title="酒店" />
          ) : (
            Array.from({ length: prop.houses }).map((_, idx) => (
              <span key={idx} className={`mini-house-3d ${buildingRotate}`} title={`房屋 ${idx + 1}`} />
            ))
          )
        ) : prop.hasHotel ? (
          <span className={buildingRotate}>
            <HouseIcon variant="hotel" size={zoomed ? 18 : 11} title="酒店" />
          </span>
        ) : (
          Array.from({ length: prop.houses }).map((_, idx) => (
            <span key={idx} className={buildingRotate}>
              <HouseIcon variant="house" size={zoomed ? 15 : 9} title={`房屋 ${idx + 1}`} />
            </span>
          ))
        )}
      </div>
    );
  };

  const stageTransform = is3D
    ? `rotateX(${tiltAngle}deg) rotateZ(${rotateAngle}deg) scale(0.86)`
    : "rotateX(0deg) rotateZ(0deg) scale(1)";

  const nameSizeClass = zoomed
    ? "text-[8px] leading-[1.1]"
    : "text-[6px] leading-[1.05] sm:text-[9px] md:text-[10px]";

  const priceSizeClass = zoomed
    ? "text-[7px] leading-none"
    : "text-[5.5px] leading-none sm:text-[8px] md:text-[9px]";

  return (
    <div
      className={`board-3d-viewport relative mx-auto w-full ${
        // 放大模式＝原大小（820px）的 300%，由外層容器捲動平移，不強行顯示整張棋盤
        zoomed ? "w-[2460px] max-w-none" : "max-w-[820px]"
      } ${is3D ? "py-4 sm:py-6" : "py-0"}`}
    >
      <div
        className={`board-shell board-3d-stage relative mx-auto aspect-square w-full rounded-2xl p-1 sm:rounded-3xl sm:p-3 ${
          is3D ? "board-3d-active" : ""
        }`}
        style={{ transform: stageTransform }}
      >
        {/* 3D Extruded Board Thickness Edges */}
        {is3D && (
          <>
            <div className="board-3d-edge-bottom" />
            <div className="board-3d-edge-right" />
            <div className="board-3d-edge-left" />
            <div className="board-3d-edge-top" />
          </>
        )}

        {/* 11x11 Board Grid */}
        <div
          className={`grid h-full w-full grid-cols-11 grid-rows-11 rounded-xl border-2 border-[#163323] bg-[#dfebd7] shadow-inner sm:rounded-2xl ${
            is3D ? "overflow-visible [transform-style:preserve-3d]" : "overflow-hidden"
          }`}
        >
          {/* 40 Outer Tiles rendered first so center interactive plane stays on top in 3D */}
          {BOARD_TILES.map((tile) => {
            const pos = tileGridPos(tile.index);
            const prop = properties[tile.index];
            const owner = prop?.ownerPlayerId
              ? players.find((p) => p.id === prop.ownerPlayerId)
              : null;
            const tokens = playersOnTile[tile.index] || [];
            const isCurrent = tokens.some((p) => p.id === currentTurnPlayerId);

            const colorBarClass =
              pos.side === "top"
                ? "bottom-0 left-0 right-0 h-1.5 sm:h-2.5 md:h-3 border-t border-black/15"
                : pos.side === "bottom"
                ? "top-0 left-0 right-0 h-1.5 sm:h-2.5 md:h-3 border-b border-black/15"
                : pos.side === "left"
                ? "right-0 top-0 bottom-0 w-1.5 sm:w-2.5 md:w-3 border-l border-black/15"
                : pos.side === "right"
                ? "left-0 top-0 bottom-0 w-1.5 sm:w-2.5 md:w-3 border-r border-black/15"
                : "";

            const contentPadding =
              tile.colorHex && pos.side === "bottom"
                ? "pt-1.5 sm:pt-3"
                : tile.colorHex && pos.side === "top"
                ? "pb-1.5 sm:pb-3"
                : tile.colorHex && pos.side === "left"
                ? "pr-1.5 sm:pr-3"
                : tile.colorHex && pos.side === "right"
                ? "pl-1.5 sm:pl-3"
                : "";

            const cornerBg =
              tile.specialType === "go"
                ? "bg-gradient-to-br from-rose-50 to-amber-100"
                : tile.specialType === "jail"
                ? "bg-gradient-to-br from-amber-50 to-orange-100"
                : tile.specialType === "go_to_jail"
                ? "bg-gradient-to-br from-red-50 to-rose-100"
                : tile.specialType === "parking"
                ? "bg-gradient-to-br from-emerald-50 to-teal-100"
                : "bg-[#fcf8ee]";

            const rotationClass = getFacingCenterRotation(tile.index, pos.side);

            const displayName =
              tile.specialType === "go"
                ? "起點"
                : tile.specialType === "jail"
                ? "監獄"
                : tile.specialType === "parking"
                ? "免費泊車"
                : tile.specialType === "go_to_jail"
                ? "前往入獄"
                : tile.name.replace("火車站", "站").replace("公益福利", "公益");

            return (
              <button
                key={tile.index}
                type="button"
                onClick={() => onTileClick(tile)}
                className={`relative min-h-0 min-w-0 border border-[#b9cbb0] text-left transition hover:z-30 hover:brightness-95 ${cornerBg} ${
                  isCurrent
                    ? "z-20 ring-2 ring-amber-400 ring-inset shadow-[inset_0_0_16px_rgba(251,191,36,0.45)]"
                    : ""
                } ${is3D ? "overflow-visible [transform-style:preserve-3d]" : "overflow-hidden"}`}
                style={{
                  gridColumn: pos.col,
                  gridRow: pos.row,
                  boxShadow: owner
                    ? `inset 0 0 0 2px ${owner.color}`
                    : undefined,
                }}
                title={`${tile.name}${tile.price ? ` · $${tile.price}` : ""}${
                  owner ? ` · 業主: ${owner.name}` : ""
                }`}
              >
                {/* Property Color Band */}
                {tile.colorHex && pos.side !== "corner" && (
                  <span
                    className={`pointer-events-none absolute ${colorBarClass}`}
                    style={{ backgroundColor: tile.colorHex }}
                  />
                )}

                {/* 2D/3D House-Shaped Buildings */}
                {renderBuildings(prop, pos.side)}

                {/* Tile Icon, Name & Price — BOTH icon & text top always face the board center */}
                <div
                  className={`flex h-full w-full items-center justify-center overflow-hidden p-[1px] sm:p-0.5 ${contentPadding}`}
                >
                  <div
                    className={`flex flex-col items-center justify-center gap-[1px] text-center ${rotationClass}`}
                  >
                    {renderIcon(tile)}
                    <div
                      className={`whitespace-nowrap font-black tracking-tighter text-slate-900 ${nameSizeClass}`}
                    >
                      {displayName}
                    </div>
                    {tile.specialType === "go" ? (
                      <div className={`font-black text-emerald-700 ${priceSizeClass}`}>
                        +$200
                      </div>
                    ) : tile.price ? (
                      <div className={`font-bold text-slate-600 ${priceSizeClass}`}>
                        ${tile.price}
                      </div>
                    ) : tile.specialType === "tax" ? (
                      <div className={`font-bold text-rose-600 ${priceSizeClass}`}>
                        -$200
                      </div>
                    ) : tile.specialType === "luxury_tax" ? (
                      <div className={`font-bold text-rose-600 ${priceSizeClass}`}>
                        -$100
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Owner corner dot */}
                {owner && (
                  <span
                    className="pointer-events-none absolute right-0.5 top-0.5 z-10 h-1.5 w-1.5 rounded-full ring-1 ring-white sm:h-2 sm:w-2"
                    style={{ backgroundColor: owner.color }}
                  />
                )}

                {/* Roadblock marker (路障咭) */}
                {roadblocks.some((r) => r.tileIndex === tile.index) && (
                  <span
                    className="pointer-events-none absolute left-0.5 top-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-orange-500 text-[8px] shadow ring-1 ring-white sm:h-4 sm:w-4 sm:text-[10px]"
                    title="路障：其他玩家經過即強制停留"
                  >
                    🚧
                  </span>
                )}

                {/* Mortgaged Stamp */}
                {prop?.isMortgaged && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-red-900/70 backdrop-blur-[1px]">
                    <span className="-rotate-12 inline-flex items-center gap-0.5 rounded border border-red-200/80 bg-red-700/90 px-0.5 py-0 text-[6px] font-black text-white shadow sm:px-1 sm:text-[8px]">
                      <Lock className="h-2 w-2 sm:h-2.5 sm:w-2.5" /> 押
                    </span>
                  </div>
                )}

                {/* Player Tokens (Compact on mobile so names remain legible, upright in 3D mode) */}
                {tokens.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                    style={is3D ? { transformStyle: "preserve-3d" } : undefined}
                  >
                    <div
                      className="flex flex-wrap items-center justify-center gap-0.5"
                      style={is3D ? { transformStyle: "preserve-3d" } : undefined}
                    >
                      {tokens.slice(0, 6).map((p) => {
                        const token = TOKEN_ICONS.find(
                          (t) => t.id === p.tokenIcon
                        );
                        const active = p.id === currentTurnPlayerId;
                        const hopping = p.id === hoppingPlayerId;
                        const standTransform = is3D
                          ? `translateZ(${active ? 18 : 13}px) rotateZ(${-rotateAngle}deg) rotateX(${-Math.min(
                              tiltAngle * 0.85,
                              48
                            )}deg)`
                          : undefined;

                        return (
                          <div
                            key={p.id}
                            className="token-3d-wrap relative flex items-center justify-center"
                            style={
                              standTransform
                                ? { transform: standTransform }
                                : undefined
                            }
                            title={`${p.name} ($${p.cash})`}
                          >
                            <span
                              className={`token-pedestal inline-flex items-center justify-center rounded-full border-2 bg-white leading-none ${
                                zoomed
                                  ? "h-5 w-5 text-[10px]"
                                  : "h-3.5 w-3.5 text-[8px] sm:h-5 sm:w-5 sm:text-[11px] md:h-6 md:w-6 md:text-sm"
                              } ${
                                hopping
                                  ? "animate-token-hop"
                                  : active
                                  ? "scale-110 ring-2 ring-amber-300"
                                  : ""
                              }`}
                              style={{
                                borderColor: p.color,
                                background: `radial-gradient(circle at 35% 30%, #ffffff, ${p.color}30)`,
                              }}
                            >
                              {token?.emoji || "🚗"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </button>
            );
          })}

          {/* Center Surface rendered AFTER outer tiles and elevated in Z so 3D buttons always receive clicks cleanly */}
          <div
            onClick={(e) => {
              if (!onCenterClick) return;
              if ((e.target as HTMLElement).closest("button")) return;
              onCenterClick();
            }}
            title={onCenterClick ? "點擊放大棋盤" : undefined}
            className={`relative z-30 flex min-h-0 min-w-0 flex-col bg-[radial-gradient(circle_at_center,#f7fcf4_0%,#e2efe0_68%,#cfe3cc_100%)] ${
              onCenterClick ? "cursor-zoom-in" : ""
            } ${is3D ? "overflow-visible [transform-style:preserve-3d]" : "overflow-hidden"}`}
            style={{
              gridColumn: "2 / 11",
              gridRow: "2 / 11",
              transform: is3D ? "translateZ(4px)" : undefined,
            }}
          >
            {/* Classic Subtle Watermark */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06]">
              <div className="-rotate-12 border-4 border-emerald-950 px-4 py-1 text-xl font-black tracking-[0.25em] text-emerald-950 sm:text-4xl">
                香港大富翁
              </div>
            </div>

            {/* Counter-rotate & lift interactive center controls in 3D space to prevent Z-fighting/missed clicks */}
            <div
              className="relative z-20 flex h-full w-full flex-col"
              style={
                is3D
                  ? {
                      transform: `translateZ(22px) rotateZ(${-rotateAngle}deg)`,
                      transformStyle: "preserve-3d",
                      transition: "transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
                    }
                  : undefined
              }
            >
              {centerContent}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
