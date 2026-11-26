"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LobbyView, TestModeConfig } from "@/components/LobbyView";
import { GameView } from "@/components/GameView";
import { RulesModal } from "@/components/RulesModal";

function MonopolyMainApp() {
  const searchParams = useSearchParams();
  const roomParam = searchParams.get("room");

  const [roomId, setRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [chats, setChats] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [showRules, setShowRules] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fetchSeqRef = useRef<number>(0);

  // Load user session from localStorage or query params
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("monopoly_user");
      if (savedUser) {
        setCurrentUser(JSON.parse(savedUser));
      }

      if (roomParam) {
        setRoomId(roomParam.toUpperCase());
      } else {
        const savedRoomId = localStorage.getItem("monopoly_room_id");
        if (savedRoomId) {
          setRoomId(savedRoomId);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [roomParam]);

  // Fetch room data (with sequence guard so stale polls never overwrite fresher post-action refreshes)
  const fetchRoomData = useCallback(async () => {
    if (!roomId) return;
    const seq = ++fetchSeqRef.current;
    try {
      const playerIdQuery = currentUser?.id ? `?playerId=${currentUser.id}` : "";
      const res = await fetch(`/api/rooms/${roomId}${playerIdQuery}`, {
        cache: "no-store",
      });
      if (seq < fetchSeqRef.current) return;
      if (!res.ok) {
        if (res.status === 404) {
          setRoom(null);
          setRoomId(null);
          localStorage.removeItem("monopoly_room_id");
        }
        return;
      }
      const data = await res.json();
      if (seq < fetchSeqRef.current) return;
      setRoom(data.room);
      setPlayers(data.players || []);
      setProperties(data.properties || []);
      setLogs(data.logs || []);
      setChats(data.chats || []);
      setTrades(data.trades || []);
    } catch (err) {
      console.error("Failed to fetch room state", err);
    }
  }, [roomId, currentUser?.id]);

  // Polling loop (every 1.5s for real-time multiplayer across all devices!)
  useEffect(() => {
    if (!roomId) return;
    fetchRoomData();
    const interval = setInterval(fetchRoomData, 1500);
    return () => clearInterval(interval);
  }, [roomId, fetchRoomData]);

  // Create room
  const handleCreateRoom = async (
    name: string,
    tokenIcon: string,
    color: string,
    startingCash: number
  ) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostName: name, tokenIcon, color, startingCash }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "創建房間失敗");

      setCurrentUser(data.player);
      setRoomId(data.roomId);
      localStorage.setItem("monopoly_user", JSON.stringify(data.player));
      localStorage.setItem("monopoly_room_id", data.roomId);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Create Test Mode room
  const handleCreateTestRoom = async (config: TestModeConfig) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/rooms/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "建立測試房間失敗");

      setCurrentUser(data.player);
      setRoomId(data.roomId);
      localStorage.setItem("monopoly_user", JSON.stringify(data.player));
      localStorage.setItem("monopoly_room_id", data.roomId);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Join room
  const handleJoinRoom = async (
    targetRoomId: string,
    name: string,
    tokenIcon: string,
    color: string
  ) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/rooms/${targetRoomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tokenIcon, color }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "加入房間失敗");

      setCurrentUser(data.player);
      setRoomId(targetRoomId);
      localStorage.setItem("monopoly_user", JSON.stringify(data.player));
      localStorage.setItem("monopoly_room_id", targetRoomId);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Add bot player
  const handleAddBot = async () => {
    if (!roomId) return;
    try {
      const botNames = ["投資王阿強", "巴菲特分身", "地產狂魔", "幸運星小美", "財神哥"];
      const currentCount = players.length;
      const botName = botNames[currentCount % botNames.length] || `電腦玩家 ${currentCount}`;

      await fetch(`/api/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: botName,
          isAi: true,
        }),
      });
      await fetchRoomData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Start game
  const handleStartGame = async () => {
    if (!roomId || !currentUser) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: currentUser.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "無法開始遊戲");
      await fetchRoomData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Roll order dice
  const handleRollOrder = async () => {
    if (!roomId || !currentUser) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}/roll-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: currentUser.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "擲骰失敗");
      await fetchRoomData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Send in-game action
  const handleAction = async (action: string, payload: any = {}) => {
    if (!roomId || !currentUser) return;
    try {
      const res = await fetch(`/api/rooms/${roomId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          playerId: currentUser.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "操作執行失敗");
      return data;
    } catch (err: any) {
      setErrorMsg(err.message);
      throw err;
    }
  };

  const isMember = Boolean(currentUser && players.some((p) => p.id === currentUser.id));
  const showGame = Boolean(room && (room.status === "playing" || room.status === "ended"));

  const handleLeave = async () => {
    try {
      if (roomId && currentUser?.id && isMember) {
        await fetch(`/api/rooms/${roomId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "leave_room", playerId: currentUser.id }),
        });
      }
    } catch {
      // still leave locally
    }
    localStorage.removeItem("monopoly_room_id");
    localStorage.removeItem("monopoly_user");
    setRoom(null);
    setRoomId(null);
    setCurrentUser(null);
    setPlayers([]);
    window.history.pushState({}, "", "/");
  };

  const handleKick = async (targetPlayerId: string) => {
    if (!roomId || !currentUser) return;
    await handleAction("kick_player", { targetPlayerId });
    await fetchRoomData();
  };

  return (
    <main className="relative min-h-screen overflow-x-clip bg-slate-950 font-sans text-white selection:bg-amber-500 selection:text-slate-950">
      <img src="/images/hk-night.jpg" alt="" className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-30" />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/82 to-slate-950" />
      <div className="relative">
      {/* Global Error Banner */}
      {errorMsg && (
        <div className="bg-red-600/90 text-white p-3 text-center text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-50 animate-in fade-in">
          <span>⚠️ {errorMsg}</span>
          <button
            onClick={() => setErrorMsg(null)}
            className="ml-2 underline text-white/80 hover:text-white"
          >
            關閉
          </button>
        </div>
      )}

      {/* View routing: Lobby or Main Game */}
      {showGame ? (
        <GameView
          room={room}
          players={players}
          properties={properties}
          logs={logs}
          chats={chats}
          trades={trades}
          currentUser={currentUser}
          isSpectator={!isMember}
          onRefresh={fetchRoomData}
          onAction={handleAction}
          onOpenRules={() => setShowRules(true)}
          onLeave={handleLeave}
        />
      ) : (
        <div className="py-6 sm:py-10">
          <LobbyView
            room={isMember || !room ? room : room}
            players={players}
            currentUser={currentUser}
            onJoinRoom={handleJoinRoom}
            onCreateRoom={handleCreateRoom}
            onCreateTestRoom={handleCreateTestRoom}
            onAddBot={handleAddBot}
            onStartGame={handleStartGame}
            onRollOrder={handleRollOrder}
            onOpenRules={() => setShowRules(true)}
            onLeave={isMember ? handleLeave : undefined}
            onKick={handleKick}
          />
        </div>
      )}

      {/* Rules Modal */}
      <RulesModal isOpen={showRules} onClose={() => setShowRules(false)} />
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">載入大富翁中...</div>}>
      <MonopolyMainApp />
    </Suspense>
  );
}
