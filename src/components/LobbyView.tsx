"use client";

import React, { useState, useEffect } from "react";
import { TOKEN_ICONS, PLAYER_COLORS } from "@/lib/monopoly-constants";
import { sounds } from "@/lib/sound-effects";
import {
  Users,
  Copy,
  Check,
  Bot,
  Play,
  Sparkles,
  Dices,
  Crown,
  HelpCircle,
  QrCode,
  Volume2,
  VolumeX,
  FlaskConical,
} from "lucide-react";

export interface TestModeConfig {
  hostName: string;
  tokenIcon: string;
  color: string;
  startingCash: number;
  botCount: number;
  grantAllCards: boolean;
  cardsPerType: number;
  grantBotCards: boolean;
  skipFirstLapRestriction: boolean;
  preSeedProperties: boolean;
  skipOrderRoll: boolean;
}

interface LobbyViewProps {
  room: any;
  players: any[];
  currentUser: any;
  onJoinRoom: (roomId: string, name: string, token: string, color: string) => Promise<void>;
  onCreateRoom: (name: string, token: string, color: string, cash: number) => Promise<void>;
  onCreateTestRoom: (config: TestModeConfig) => Promise<void>;
  onAddBot: () => Promise<void>;
  onStartGame: () => Promise<void>;
  onRollOrder: () => Promise<void>;
  onOpenRules: () => void;
  onLeave?: () => void;
  onKick?: (playerId: string) => Promise<void>;
}

export function LobbyView({
  room,
  players,
  currentUser,
  onJoinRoom,
  onCreateRoom,
  onCreateTestRoom,
  onAddBot,
  onStartGame,
  onRollOrder,
  onOpenRules,
  onLeave,
  onKick,
}: LobbyViewProps) {
  // Mode: "create" | "join" | "test"
  const [tab, setTab] = useState<"create" | "join" | "test">("create");
  const [name, setName] = useState<string>("");
  const [roomCode, setRoomCode] = useState<string>("");
  const [tokenIcon, setTokenIcon] = useState<string>("car");
  const [color, setColor] = useState<string>("#EF4444");
  const [startingCash, setStartingCash] = useState<number>(1500);
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [showQr, setShowQr] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // 測試模式參數設定
  const [testCash, setTestCash] = useState<number>(5000);
  const [testBots, setTestBots] = useState<number>(2);
  const [testGrantAllCards, setTestGrantAllCards] = useState<boolean>(true);
  const [testCardsPerType, setTestCardsPerType] = useState<number>(2);
  const [testGrantBotCards, setTestGrantBotCards] = useState<boolean>(true);
  const [testSkipFirstLap, setTestSkipFirstLap] = useState<boolean>(true);
  const [testPreSeedProps, setTestPreSeedProps] = useState<boolean>(true);
  const [testSkipOrderRoll, setTestSkipOrderRoll] = useState<boolean>(true);

  useEffect(() => {
    setSoundEnabled(sounds.isEnabled());
  }, []);

  const handleToggleSound = () => {
    const next = sounds.toggleSound();
    setSoundEnabled(next);
  };

  const isHost = room && currentUser && room.hostPlayerId === currentUser.id;
  const isRollingOrder = room?.status === "rolling_order";

  const handleCopyLink = () => {
    if (typeof window === "undefined" || !room) return;
    const url = `${window.location.origin}?room=${room.id}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      await onCreateRoom(name.trim(), tokenIcon, color, startingCash);
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !roomCode.trim()) return;
    setLoading(true);
    try {
      await onJoinRoom(roomCode.trim().toUpperCase(), name.trim(), tokenIcon, color);
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchTestMode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      sounds.playTurnNotify();
      await onCreateTestRoom({
        hostName: name.trim() || "測試大亨",
        tokenIcon,
        color,
        startingCash: testCash,
        botCount: testBots,
        grantAllCards: testGrantAllCards,
        cardsPerType: testCardsPerType,
        grantBotCards: testGrantBotCards,
        skipFirstLapRestriction: testSkipFirstLap,
        preSeedProperties: testPreSeedProps,
        skipOrderRoll: testSkipOrderRoll,
      });
    } finally {
      setLoading(false);
    }
  };

  // Quick solo setup
  const handleQuickSolo = async () => {
    setLoading(true);
    try {
      await onCreateRoom("大富翁霸主", "car", "#EF4444", 1500);
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------------------------
  // SUB-VIEW: In Lobby (Room exists & waiting or rolling order)
  // ----------------------------------------------------
  if (room && !players.some((p) => p.id === currentUser?.id)) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
        <div className="rounded-3xl border border-amber-400/30 bg-slate-900/90 p-6 shadow-2xl">
          <div className="text-xs font-black uppercase tracking-widest text-amber-400">房間邀請</div>
          <h1 className="mt-1 text-2xl font-black">{room.name}</h1>
          <p className="mt-2 text-sm text-slate-300">
            代碼 <span className="font-mono text-amber-300">{room.id}</span> · 已有 {players.length}/6 人
          </p>
          {room.status !== "waiting" ? (
            <p className="mt-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">
              這局已經開始，不能中途加入。請房長開新房間。
            </p>
          ) : (
            <form
              className="mt-4 space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!name.trim()) return;
                setLoading(true);
                try {
                  await onJoinRoom(room.id, name.trim(), tokenIcon, color);
                } finally {
                  setLoading(false);
                }
              }}
            >
              <input
                required
                maxLength={12}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="你的暱稱"
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm"
              />
              <div className="grid grid-cols-4 gap-2">
                {TOKEN_ICONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTokenIcon(t.id)}
                    className={`rounded-xl border p-2 text-center ${tokenIcon === t.id ? "border-amber-400 bg-amber-400/10" : "border-slate-700"}`}
                  >
                    <div className="text-xl">{t.emoji}</div>
                    <div className="text-[10px]">{t.name}</div>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    className={`h-8 w-8 rounded-full ${color === c.hex ? "ring-2 ring-white" : ""}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              <button disabled={loading} className="w-full rounded-2xl bg-amber-400 py-3 text-sm font-black text-slate-950">
                {loading ? "加入中..." : "加入這間房"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (room) {
    const myPlayer = players.find((p) => p.id === currentUser?.id);
    const hasRolledOrder = myPlayer && myPlayer.orderRollTotal !== null;

    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Room Header Card */}
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-3xl p-5 sm:p-6 text-white shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-amber-400 font-bold mb-1">
                多人線上連線房間
              </div>
              <h1 className="text-2xl font-black text-white">{room.name}</h1>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleToggleSound}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 transition"
                title={soundEnabled ? "音效開啟" : "靜音"}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              </button>
              <button
                onClick={() => {
                  sounds.playClick();
                  onOpenRules();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 border border-slate-700 transition"
              >
                <HelpCircle className="w-4 h-4" /> 遊戲規則
              </button>
              {onLeave && (
                <button
                  onClick={onLeave}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 border border-slate-700"
                >
                  離開房間
                </button>
              )}
            </div>
          </div>

          {/* Room Code & Link sharing */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-medium">房間代碼:</span>
              <span className="text-lg font-black tracking-widest text-amber-400 bg-amber-400/10 px-2.5 py-0.5 rounded-lg border border-amber-400/20">
                {room.id}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-xs"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "已複製邀請連結！" : "複製邀請連結"}
              </button>
              <button
                onClick={() => setShowQr(!showQr)}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition"
                title="手機掃碼加入"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* QR Code toggle */}
          {showQr && typeof window !== "undefined" && (
            <div className="mt-3 p-4 bg-white rounded-2xl text-slate-900 text-center animate-in fade-in">
              <div className="text-xs font-bold text-slate-600 mb-2">
                使用手機相機掃描下方 QR 碼即可在手機上加入遊戲：
              </div>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                  `${window.location.origin}?room=${room.id}`
                )}`}
                alt="Room QR Code"
                className="mx-auto rounded-xl border border-slate-200"
              />
              <div className="text-[11px] text-slate-400 mt-1">代碼: {room.id}</div>
            </div>
          )}
        </div>

        {/* ROLLING ORDER PHASE */}
        {isRollingOrder ? (
          <div className="bg-gradient-to-b from-amber-500/15 via-slate-900 to-slate-900 border-2 border-amber-500/50 rounded-3xl p-6 text-white shadow-2xl">
            <div className="text-center mb-5">
              <div className="inline-flex items-center gap-2 bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-full text-xs font-black uppercase mb-2">
                <Dices className="w-4 h-4" /> 決定先後次序階段
              </div>
              <h2 className="text-xl font-black">各玩家擲兩粒骰，總點數最高者先手</h2>
              <p className="text-xs text-slate-400 mt-1">
                最高者決定先手後，其後順加入房間次序進行遊戲
              </p>
            </div>

            {/* Players Order Roll List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
              {players.map((p) => {
                const tokenDef = TOKEN_ICONS.find((t) => t.id === p.tokenIcon);
                const hasRolled = p.orderRollTotal !== null;
                const isMe = p.id === currentUser?.id;

                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between transition ${
                      hasRolled
                        ? "bg-slate-800/90 border-slate-700"
                        : "bg-slate-900/60 border-amber-500/30 animate-pulse"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{tokenDef?.emoji || "🚗"}</span>
                      <div>
                        <div className="text-sm font-bold flex items-center gap-1.5">
                          {p.name}
                          {isMe && (
                            <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.2 rounded border border-blue-500/30">
                              你
                            </span>
                          )}
                          {p.isAi && (
                            <span className="text-[10px] bg-purple-500/20 text-purple-300 px-1.5 py-0.2 rounded border border-purple-500/30">
                              AI
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          第 {p.joinOrder} 位加入
                        </div>
                      </div>
                    </div>

                    <div>
                      {hasRolled ? (
                        <div className="text-right">
                          <span className="text-xl font-black text-amber-400">
                            {p.orderRollTotal} 點
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-amber-300/80 font-semibold">
                          等待擲骰...
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Roll order action button for current user */}
            <div className="text-center">
              {!hasRolledOrder && myPlayer ? (
                <button
                  onClick={() => {
                    sounds.playDiceRoll();
                    onRollOrder();
                  }}
                  disabled={loading}
                  className="px-8 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-2xl text-base shadow-lg shadow-orange-500/30 transition transform active:scale-95 disabled:opacity-50"
                >
                  🎲 擲骰決定順序
                </button>
              ) : (
                <div className="text-xs text-slate-400 bg-slate-800/60 py-3 rounded-2xl border border-slate-700">
                  你已完成擲骰！正在等待所有玩家完成...
                </div>
              )}
            </div>
          </div>
        ) : (
          /* WAITING LOBBY PHASE */
          <div className="bg-slate-900/80 border border-slate-700/80 rounded-3xl p-5 sm:p-6 text-white shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base font-black flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-400" />
                已加入玩家 ({players.length}/6)
              </h2>

              {isHost && players.length < 6 && (
                <button
                  onClick={() => {
                    sounds.playClick();
                    onAddBot();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-500/40 rounded-xl text-xs font-bold transition"
                >
                  <Bot className="w-4 h-4" /> 添加 AI 電腦玩家
                </button>
              )}
            </div>

            {/* Players List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {players.map((p, idx) => {
                const tokenDef = TOKEN_ICONS.find((t) => t.id === p.tokenIcon);
                const isRoomHost = room.hostPlayerId === p.id;
                const isMe = p.id === currentUser?.id;

                return (
                  <div
                    key={p.id}
                    className="p-3 bg-slate-800/80 border border-slate-700 rounded-2xl flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shadow-md border"
                        style={{
                          backgroundColor: `${p.color}20`,
                          borderColor: p.color,
                        }}
                      >
                        {tokenDef?.emoji || "🚗"}
                      </div>
                      <div>
                        <div className="text-sm font-bold flex items-center gap-1.5">
                          {p.name}
                          {isRoomHost && (
                            <span title="房長">
                              <Crown className="w-3.5 h-3.5 text-amber-400" />
                            </span>
                          )}
                          {isMe && (
                            <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.2 rounded border border-blue-500/30">
                              你
                            </span>
                          )}
                          {p.isAi && (
                            <span className="text-[10px] bg-purple-500/20 text-purple-300 px-1.5 py-0.2 rounded border border-purple-500/30">
                              AI
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          {tokenDef?.name} • 加入順位 #{idx + 1}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <div className="text-xs font-bold text-emerald-400">${p.cash}</div>
                      {isHost && !isMe && onKick && (
                        <button
                          type="button"
                          onClick={() => onKick(p.id)}
                          className="rounded-lg bg-rose-600/80 px-2 py-1 text-[10px] font-bold"
                        >
                          移出
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Start Game controls */}
            <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                {players.length < 2
                  ? "⚠️ 還需至少 1 位玩家（可點擊「添加AI電腦玩家」或分享連結）"
                  : isHost
                  ? "✅ 準備就緒！點擊開始遊戲將進入擲骰定先後順序階段。"
                  : "⏳ 等待房長開始遊戲..."}
              </div>

              {isHost && (
                <button
                  onClick={() => {
                    sounds.playTurnNotify();
                    onStartGame();
                  }}
                  disabled={players.length < 2 || loading}
                  className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 disabled:opacity-40 text-white font-black rounded-2xl text-sm shadow-lg shadow-green-600/30 transition transform active:scale-95 flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4 fill-white" /> 開始遊戲
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // SUB-VIEW: NOT IN ROOM (Create or Join)
  // ----------------------------------------------------
  return (
    <div className="max-w-lg mx-auto p-4 sm:p-6 space-y-6">
      {/* Title Banner */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-400/10 border border-amber-400/20 rounded-full text-amber-400 text-xs font-black uppercase tracking-wider">
          <Sparkles className="w-4 h-4" /> 經典多人線上大富翁
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
          香港地產大富翁
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto">
          可多裝置連線、手機平板電腦即時對戰，支援拆樓、抵押、入獄保釋與經典機會卡！
        </p>
      </div>

      {/* Tabs */}
      <div className="bg-slate-900/90 border border-slate-700/80 rounded-3xl p-5 sm:p-6 text-white shadow-2xl">
        <div className="flex border-b border-slate-800 mb-5">
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setTab("create");
            }}
            className={`flex-1 pb-3 text-xs sm:text-sm font-black transition relative ${
              tab === "create" ? "text-amber-400" : "text-slate-400 hover:text-white"
            }`}
          >
            創建房間
            {tab === "create" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400 rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setTab("join");
            }}
            className={`flex-1 pb-3 text-xs sm:text-sm font-black transition relative ${
              tab === "join" ? "text-amber-400" : "text-slate-400 hover:text-white"
            }`}
          >
            加入房間
            {tab === "join" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400 rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              setTab("test");
            }}
            className={`flex-1 pb-3 text-xs sm:text-sm font-black transition relative flex items-center justify-center gap-1 ${
              tab === "test" ? "text-fuchsia-300" : "text-slate-400 hover:text-white"
            }`}
          >
            <FlaskConical className="h-3.5 w-3.5" /> 測試模式
            {tab === "test" && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-fuchsia-400 rounded-full" />
            )}
          </button>
        </div>

        {tab === "create" ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                你的暱稱 / 玩家名稱:
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如: 地產大亨"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-hidden focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {/* Token Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                選擇棋子標誌:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {TOKEN_ICONS.map((t) => {
                  const selected = tokenIcon === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTokenIcon(t.id)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${
                        selected
                          ? "bg-amber-500/20 border-amber-400 text-white shadow-xs"
                          : "bg-slate-800/80 border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                      }`}
                    >
                      <span className="text-2xl">{t.emoji}</span>
                      <span className="text-[10px] font-bold">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                代表顏色:
              </label>
              <div className="flex items-center gap-2.5">
                {PLAYER_COLORS.map((c) => {
                  const selected = color === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.hex)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition border ${
                        selected
                          ? "scale-110 ring-2 ring-white shadow-md"
                          : "opacity-75 hover:opacity-100 border-white/20"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {selected && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-2xl text-sm shadow-lg shadow-orange-500/30 transition transform active:scale-95 disabled:opacity-50"
            >
              {loading ? "建立中..." : "建立房間並進入大廳"}
            </button>
          </form>
        ) : tab === "join" ? (
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                房間號碼 (4 位數字):
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={roomCode}
                onChange={(e) =>
                  setRoomCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))
                }
                placeholder="例如: 1234"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-3 text-center text-xl text-white font-mono tracking-[0.5em] focus:outline-hidden focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                你的暱稱 / 玩家名稱:
              </label>
              <input
                type="text"
                required
                maxLength={12}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如: 旺角投資客"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-hidden focus:ring-2 focus:ring-amber-400"
              />
            </div>

            {/* Token Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                選擇棋子標誌:
              </label>
              <div className="grid grid-cols-4 gap-2">
                {TOKEN_ICONS.map((t) => {
                  const selected = tokenIcon === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTokenIcon(t.id)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${
                        selected
                          ? "bg-amber-500/20 border-amber-400 text-white shadow-xs"
                          : "bg-slate-800/80 border-slate-700 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                      }`}
                    >
                      <span className="text-2xl">{t.emoji}</span>
                      <span className="text-[10px] font-bold">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Picker */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                代表顏色:
              </label>
              <div className="flex items-center gap-2.5">
                {PLAYER_COLORS.map((c) => {
                  const selected = color === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.hex)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition border ${
                        selected
                          ? "scale-110 ring-2 ring-white shadow-md"
                          : "opacity-75 hover:opacity-100 border-white/20"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {selected && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !name.trim() || roomCode.trim().length !== 4}
              className="w-full py-3.5 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 text-white font-black rounded-2xl text-sm shadow-lg shadow-indigo-600/30 transition transform active:scale-95 disabled:opacity-50"
            >
              {loading
                ? "加入中..."
                : roomCode.trim().length !== 4
                ? "請輸入 4 位數字房間號碼"
                : "加入房間"}
            </button>
          </form>
        ) : null}

        {tab === "test" && (
          <form onSubmit={handleLaunchTestMode} className="space-y-4">
            <div className="rounded-2xl border border-fuchsia-500/35 bg-fuchsia-950/30 p-3 text-xs text-fuchsia-100">
              <div className="font-black text-fuchsia-300 mb-0.5">
                🧪 沙盒測試模式
              </div>
              自訂開局資金、對手數目、全套功能咭牌、物業及房屋，並開啟局內測試控制列（指定骰子點數、即時抽任意機會咭、隨時補咭）。
            </div>

            {/* Nickname */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                玩家名稱（留空預設「測試大亨」）:
              </label>
              <input
                type="text"
                maxLength={12}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="測試大亨"
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-hidden focus:ring-2 focus:ring-fuchsia-400"
              />
            </div>

            {/* Starting Cash */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-300">
                  起始資金 ($):
                </label>
                <div className="flex gap-1">
                  {[500, 1500, 5000, 20000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTestCash(preset)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-black transition ${
                        testCash === preset
                          ? "bg-fuchsia-500 text-white"
                          : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                      }`}
                    >
                      ${preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min={100}
                max={200000}
                step={100}
                value={testCash}
                onChange={(e) => setTestCash(Math.max(100, Number(e.target.value) || 100))}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-sm font-bold text-emerald-300 focus:outline-hidden focus:ring-2 focus:ring-fuchsia-400"
              />
            </div>

            {/* AI Bot Count */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-300">
                  電腦 AI 對手人數:
                </label>
                <span className="text-xs font-black text-fuchsia-300">
                  {testBots} 位對手（共 {testBots + 1} 人局）
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTestBots(n)}
                    className={`rounded-xl border py-2 text-xs font-black transition ${
                      testBots === n
                        ? "border-fuchsia-400 bg-fuchsia-500/25 text-white"
                        : "border-slate-700 bg-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {n} AI
                  </button>
                ))}
              </div>
            </div>

            {/* Feature Checkboxes */}
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-bold text-amber-200">
                  🎴 一開始擁有全部 10 種收藏咭牌
                </span>
                <input
                  type="checkbox"
                  checked={testGrantAllCards}
                  onChange={(e) => setTestGrantAllCards(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>

              {testGrantAllCards && (
                <div className="flex items-center justify-between pl-4 text-[11px] text-slate-300">
                  <span>每種咭牌初始張數（怪獸／通行證／均貧／路障／嫁禍／換位／天使／搶奪／陷害／烏龜）：</span>
                  <select
                    value={testCardsPerType}
                    onChange={(e) => setTestCardsPerType(Number(e.target.value))}
                    className="ml-2 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-black text-amber-300"
                  >
                    {[1, 2, 3, 5].map((n) => (
                      <option key={n} value={n}>各 {n} 張</option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800/80">
                <span className="font-bold text-slate-200">
                  🤖 AI 對手開局亦持有全套咭牌（方便測試搶奪咭）
                </span>
                <input
                  type="checkbox"
                  checked={testGrantBotCards}
                  onChange={(e) => setTestGrantBotCards(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800/80">
                <span className="font-bold text-slate-200">
                  🏠 跳過「首圈禁買」限制（開局即容許買地）
                </span>
                <input
                  type="checkbox"
                  checked={testSkipFirstLap}
                  onChange={(e) => setTestSkipFirstLap(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800/80">
                <span className="font-bold text-slate-200">
                  🏘️ 預先配置地契與房屋（方便測試怪獸／天使／天災／拆樓）
                </span>
                <input
                  type="checkbox"
                  checked={testPreSeedProps}
                  onChange={(e) => setTestPreSeedProps(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800/80">
                <span className="font-bold text-slate-200">
                  ⚡ 跳過擲骰定順序，直接由你先手開局
                </span>
                <input
                  type="checkbox"
                  checked={testSkipOrderRoll}
                  onChange={(e) => setTestSkipOrderRoll(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>
            </div>

            {/* Token & Color compact */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                {TOKEN_ICONS.slice(0, 6).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTokenIcon(t.id)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border text-base transition ${
                      tokenIcon === t.id
                        ? "border-fuchsia-400 bg-fuchsia-500/25"
                        : "border-slate-700 bg-slate-800"
                    }`}
                    title={t.name}
                  >
                    {t.emoji}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    className={`h-6 w-6 rounded-full transition ${
                      color === c.hex ? "scale-110 ring-2 ring-white" : "opacity-75"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-gradient-to-r from-fuchsia-500 via-purple-500 to-indigo-500 hover:brightness-110 text-white font-black rounded-2xl text-sm shadow-lg shadow-fuchsia-500/25 transition active:scale-95 disabled:opacity-50"
            >
              {loading ? "建立測試局中..." : "🧪 啟動測試模式並開始遊戲"}
            </button>
          </form>
        )}
      </div>

      {/* Quick solo start, sound & rules button */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={() => {
            sounds.playTurnNotify();
            handleQuickSolo();
          }}
          disabled={loading}
          className="text-xs font-bold text-amber-400 hover:text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/20 px-4 py-2 rounded-xl transition"
        >
          ⚡ 一鍵單人試玩 (自動建立房間)
        </button>
        <button
          type="button"
          onClick={handleToggleSound}
          className="text-xs font-bold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 px-3.5 py-2 rounded-xl transition flex items-center gap-1.5"
        >
          {soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-amber-300" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" />
          )}
          {soundEnabled ? "音效：開" : "音效：關"}
        </button>
        <button
          onClick={() => {
            sounds.playClick();
            onOpenRules();
          }}
          className="text-xs font-bold text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 px-4 py-2 rounded-xl transition flex items-center gap-1"
        >
          <HelpCircle className="w-3.5 h-3.5" /> 完整規則
        </button>
      </div>
    </div>
  );
}
