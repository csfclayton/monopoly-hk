"use client";

import React from "react";

interface DiceViewProps {
  dice: [number, number];
  rolling?: boolean;
  is3D?: boolean;
  canRoll?: boolean;
  onRoll?: () => void;
}

const FACE_ROTATIONS: Record<number, string> = {
  1: "rotateX(0deg) rotateY(0deg)",
  2: "rotateX(0deg) rotateY(-90deg)",
  3: "rotateX(-90deg) rotateY(0deg)",
  4: "rotateX(90deg) rotateY(0deg)",
  5: "rotateX(0deg) rotateY(90deg)",
  6: "rotateX(0deg) rotateY(180deg)",
};

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

/** 精緻凹刻骰點：1 點大紅、4 點紅、其餘曜石黑，帶凹坑高光質感 */
function LuxuryPip({ red = false, big = false }: { red?: boolean; big?: boolean }) {
  return (
    <span
      className={`block rounded-full ${
        big ? "h-[36%] w-[36%]" : "h-[24%] w-[24%]"
      }`}
      style={{
        background: red
          ? "radial-gradient(circle at 38% 35%, #ff6b6b 0%, #dc2626 42%, #881337 100%)"
          : "radial-gradient(circle at 38% 35%, #475569 0%, #1e293b 45%, #020617 100%)",
        boxShadow: red
          ? "inset 0 1.5px 2px rgba(69,10,10,0.65), 0 0.75px 0 rgba(255,255,255,0.85)"
          : "inset 0 1.5px 2px rgba(0,0,0,0.85), 0 0.75px 0 rgba(255,255,255,0.85)",
      }}
    />
  );
}

function PipGrid({ value }: { value: number }) {
  const red = value === 1 || value === 4;
  const cells = PIP_LAYOUTS[value] || PIP_LAYOUTS[1];

  return (
    <div className="relative h-full w-full p-[13%]">
      {/* 骰面微凹圓盤 */}
      <span
        className="pointer-events-none absolute inset-[10%] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 50% 55%, rgba(148,163,184,0.14) 0%, rgba(255,255,255,0.55) 75%, transparent 100%)",
        }}
      />
      {value === 1 ? (
        <div className="relative flex h-full w-full items-center justify-center">
          <LuxuryPip red big />
        </div>
      ) : (
        <div className="relative grid h-full w-full grid-cols-3 grid-rows-3 place-items-center">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="flex h-full w-full items-center justify-center">
              {cells.includes(i + 1) ? <LuxuryPip red={red} /> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 2D 精雕象牙骰子：雙重導角＋頂部柔光＋立體厚度底影 */
function IvoryDie2D({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`relative h-9 w-9 overflow-hidden rounded-[24%] border border-[#d6cfc2] sm:h-12 sm:w-12 ${
          rolling ? "dice-2d-rolling" : "transition-transform duration-300"
        }`}
        style={{
          background:
            "linear-gradient(145deg, #fffefb 0%, #faf6ee 45%, #ece4d5 82%, #dcd2c0 100%)",
          boxShadow:
            "0 3.5px 0 #b8ad99, 0 5px 0 #978c78, 0 9px 14px rgba(15,23,42,0.34), inset 0 2px 2px rgba(255,255,255,0.95), inset 0 -2px 4px rgba(120,104,78,0.22)",
        }}
      >
        {/* 頂部柔和反光弧 */}
        <span className="pointer-events-none absolute inset-x-[12%] top-[5%] h-[24%] rounded-full bg-white/80 blur-[1.5px]" />
        <PipGrid value={value} />
      </div>
      {/* 桌面接觸影 */}
      <span
        className={`mt-1 h-1.5 w-7 rounded-full bg-emerald-950/30 blur-[2px] transition-transform sm:w-10 ${
          rolling ? "scale-75 opacity-60" : "scale-100"
        }`}
      />
    </div>
  );
}

/** 真實六面 3D 象牙立方骰：輕微等軸傾角展現三面立體感，翻滾時多軸滾動 */
function CubeDie3D({
  value,
  rolling,
  restTilt,
}: {
  value: number;
  rolling: boolean;
  restTilt: string;
}) {
  return (
    <div className="relative flex flex-col items-center">
      <div className="dice-scene">
        <div
          className="dice-rest-rig"
          style={{ transform: rolling ? "rotateX(0deg) rotateY(0deg)" : restTilt }}
        >
          <div
            className={`dice-cube ${rolling ? "dice-cube-rolling" : ""}`}
            style={
              !rolling
                ? { transform: FACE_ROTATIONS[value] || FACE_ROTATIONS[1] }
                : undefined
            }
          >
            {[1, 2, 3, 4, 5, 6].map((face) => (
              <div key={face} className={`dice-face dice-face-${face}`}>
                <span className="pointer-events-none absolute inset-x-[12%] top-[6%] h-[22%] rounded-full bg-white/65 blur-[1.5px]" />
                <PipGrid value={face} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <span
        className={`mt-1.5 h-2 w-9 rounded-full bg-emerald-950/35 blur-[3px] transition-all ${
          rolling ? "scale-75 opacity-55" : "scale-100"
        }`}
      />
    </div>
  );
}

export function DiceView({
  dice,
  rolling = false,
  is3D = false,
  canRoll = false,
  onRoll,
}: DiceViewProps) {
  const [d1, d2] = dice;
  const isDoubles = d1 === d2;

  const diceRow = is3D ? (
    <div className="flex origin-center scale-[0.82] items-center gap-4 py-0.5 sm:scale-100 sm:gap-5 sm:py-1">
      <CubeDie3D
        value={d1}
        rolling={rolling}
        restTilt="rotateX(-16deg) rotateY(18deg)"
      />
      <CubeDie3D
        value={d2}
        rolling={rolling}
        restTilt="rotateX(-14deg) rotateY(-18deg)"
      />
    </div>
  ) : (
    <div className="flex items-center gap-2 sm:gap-3">
      <IvoryDie2D value={d1} rolling={rolling} />
      <IvoryDie2D value={d2} rolling={rolling} />
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-0.5 sm:gap-1">
      {canRoll ? (
        <button
          type="button"
          disabled={rolling}
          onClick={(e) => {
            e.stopPropagation();
            onRoll?.();
          }}
          className="dice-roll-btn group relative cursor-pointer rounded-2xl px-2 py-1 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-wait"
          title="點擊骰子擲骰！"
        >
          {diceRow}
          <span className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-0.5 text-[8px] font-black text-slate-950 shadow-md transition group-hover:scale-105 sm:text-[10px]">
            🎲 按骰擲骰
          </span>
        </button>
      ) : (
        <div className="px-2 py-0.5">{diceRow}</div>
      )}
      <div className="inline-flex items-center gap-1 rounded-full border border-amber-700/25 bg-white/95 px-2.5 py-0.5 text-[9px] font-black text-slate-800 shadow-sm sm:gap-1.5 sm:px-3 sm:text-[11px]">
        <span>點數 {d1 + d2}</span>
        {isDoubles && (
          <span className="rounded-full bg-gradient-to-r from-red-600 to-rose-500 px-1.5 py-0 text-[8px] font-black text-white shadow-xs sm:text-[10px]">
            ★ 孖骰
          </span>
        )}
      </div>
    </div>
  );
}
