"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import confetti from "canvas-confetti";
import { TileInfo, BOARD_TILES, TOKEN_ICONS, CHANCE_CARDS } from "@/lib/monopoly-constants";
import {
  PropertyState,
  calculatePlayerAssets,
  calculateRent,
  playerOwnsFullGroup,
} from "@/lib/monopoly-rules";
import { sounds } from "@/lib/sound-effects";
import { MonopolyBoard, tileGridPos } from "./MonopolyBoard";
import { DiceView } from "./DiceView";
import { PropertyCardModal } from "./PropertyCardModal";
import { CardModal } from "./CardModal";
import { ManagePropertiesModal } from "./ManagePropertiesModal";
import { TradeModal } from "./TradeModal";
import { RulesModal } from "./RulesModal";
import { ActionDock } from "./ActionDock";
import { SidePanel } from "./SidePanel";
import { PlayerAssetsModal } from "./PlayerAssetsModal";
import { BuyPropertyModal } from "./BuyPropertyModal";
import { MonsterCardModal } from "./MonsterCardModal";
import { UseCardModal } from "./UseCardModal";
import {
  Volume2,
  VolumeX,
  HelpCircle,
  Building2,
  Trophy,
  RotateCcw,
  RotateCw,
  Home,
  Box,
  Layers,
  TrendingUp,
  Copy,
  Check,
  LogOut,
  Crown,
  Maximize2,
  Minimize2,
  X,
  ArrowRight,
  Dices,
  Crosshair,
  BellRing,
  Zap,
  FlaskConical,
} from "lucide-react";

interface GameViewProps {
  room: any;
  players: any[];
  properties: PropertyState[];
  logs: any[];
  chats?: any[];
  trades?: any[];
  currentUser: any;
  isSpectator?: boolean;
  onRefresh: () => Promise<void>;
  onAction: (action: string, payload?: any) => Promise<any>;
  onOpenRules: () => void;
  onLeave?: () => void;
}

const STORAGE_3D_KEY = "monopoly_board_3d";

/** 只回傳咭牌總張數，隱藏咭牌名稱 */
function cardCountOf(player: any): number {
  const extra = Object.values((player?.heldCards || {}) as Record<string, number>).reduce(
    (sum, n) => sum + (n || 0),
    0
  );
  return (player?.monsterCards || 0) + (player?.outOfJailCards || 0) + extra;
}

export function GameView({
  room,
  players,
  properties,
  logs,
  chats = [],
  trades = [],
  currentUser,
  isSpectator = false,
  onRefresh,
  onAction,
  onOpenRules,
  onLeave,
}: GameViewProps) {
  // Modal states
  const [selectedTile, setSelectedTile] = useState<TileInfo | null>(null);
  const [showManageModal, setShowManageModal] = useState<boolean>(false);
  const [showTradeModal, setShowTradeModal] = useState<boolean>(false);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [showAssetsModal, setShowAssetsModal] = useState<boolean>(false);
  const [focusedAssetPlayerId, setFocusedAssetPlayerId] = useState<string | null>(
    null
  );

  // Sound state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [soundVolume, setSoundVolume] = useState<number>(0.75);
  const [showVolumePopover, setShowVolumePopover] = useState<boolean>(false);

  // 3D Board state
  const [is3D, setIs3D] = useState<boolean>(false);
  const [tiltAngle, setTiltAngle] = useState<number>(42);
  const [rotateAngle, setRotateAngle] = useState<number>(0);
  const [boardZoomed, setBoardZoomed] = useState<boolean>(false);

  // Action & UI states
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  // 只有按擲骰時先會轉動骰子（按結束回合或其他動作絕對唔會轉骰）
  const [isRollingDice, setIsRollingDice] = useState<boolean>(false);
  const [privateNotice, setPrivateNotice] = useState<string | null>(null);
  const [buyPriceOffer, setBuyPriceOffer] = useState<number>(50);
  const [sellerPlayerId, setSellerPlayerId] = useState<string>("");
  const [showBuyCardDialog, setShowBuyCardDialog] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [buyModalDismissed, setBuyModalDismissed] = useState<boolean>(false);
  const [showMonsterModal, setShowMonsterModal] = useState<boolean>(false);
  const [showUseCardModal, setShowUseCardModal] = useState<boolean>(false);

  // 測試模式控制列狀態
  const [showTestPanel, setShowTestPanel] = useState<boolean>(true);
  const [testDie1, setTestDie1] = useState<number>(3);
  const [testDie2, setTestDie2] = useState<number>(4);
  const [testChanceCardId, setTestChanceCardId] = useState<number>(17);

  // 放大模式：以玩家棋子為中心，可拖曳平移
  const zoomScrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  // Step-by-step token hopping state
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>(
    {}
  );
  const [hoppingPlayerId, setHoppingPlayerId] = useState<string | null>(null);
  const prevPositionsRef = useRef<Record<string, number>>({});
  const hopTimersRef = useRef<number[]>([]);

  // Audio event tracking refs
  const prevTurnPlayerRef = useRef<string | null>(null);
  const lastLogIdRef = useRef<string | null>(null);
  const lastChatIdRef = useRef<string | null>(null);
  const seenTradeIdsRef = useRef<Set<string>>(new Set());
  const audioBootstrappedRef = useRef<boolean>(false);

  // Hydrate sound & 3D preferences from localStorage
  useEffect(() => {
    setSoundEnabled(sounds.isEnabled());
    setSoundVolume(sounds.getVolume());
    try {
      const saved3D = localStorage.getItem(STORAGE_3D_KEY);
      if (saved3D === "true") setIs3D(true);
    } catch {
      // ignore
    }
  }, []);

  // Property map
  const propMap = useMemo(() => {
    const map: Record<number, PropertyState> = {};
    for (const p of properties) {
      map[p.tileIndex] = p;
    }
    return map;
  }, [properties]);

  // Real-time player asset summaries & net worth ranking
  const { assetMap, richestPlayerId } = useMemo(() => {
    const map: Record<string, ReturnType<typeof calculatePlayerAssets>> = {};
    let bestId: string | null = null;
    let bestWorth = -Infinity;

    for (const p of players) {
      const summary = calculatePlayerAssets(p, properties);
      map[p.id] = summary;
      if (!p.isBankrupt && summary.netWorth > bestWorth) {
        bestWorth = summary.netWorth;
        bestId = p.id;
      }
    }
    return { assetMap: map, richestPlayerId: bestId };
  }, [players, properties]);

  // Current turn & user
  const currentTurnPlayer = players.find(
    (p) => p.id === room?.currentTurnPlayerId
  );
  const isMyTurn = currentTurnPlayer?.id === currentUser?.id;
  const myPlayer = players.find((p) => p.id === currentUser?.id);

  // Incoming pending trade count for current user
  const incomingTradeCount = useMemo(
    () =>
      trades.filter(
        (t) => t.status === "pending" && t.toPlayerId === currentUser?.id
      ).length,
    [trades, currentUser?.id]
  );

  // Step-by-step pawn hopping effect
  useEffect(() => {
    if (players.length === 0) return;

    const prev = prevPositionsRef.current;
    const isInitial = Object.keys(prev).length === 0;

    if (isInitial) {
      const initial: Record<string, number> = {};
      for (const p of players) {
        initial[p.id] = p.position ?? 0;
      }
      prevPositionsRef.current = initial;
      setDisplayPositions(initial);
      return;
    }

    for (const p of players) {
      const oldPos = prev[p.id];
      const targetPos = p.position ?? 0;
      if (oldPos === undefined || oldPos === targetPos) {
        prev[p.id] = targetPos;
        continue;
      }

      prev[p.id] = targetPos;

      // Jump directly when going to jail or large teleport
      const forwardSteps = (targetPos - oldPos + 40) % 40;
      if (p.inJail || forwardSteps === 0 || forwardSteps > 12) {
        setDisplayPositions((curr) => ({ ...curr, [p.id]: targetPos }));
        continue;
      }

      // Animate step by step
      setHoppingPlayerId(p.id);
      for (let step = 1; step <= forwardSteps; step++) {
        const nextTile = (oldPos + step) % 40;
        const timerId = window.setTimeout(() => {
          setDisplayPositions((curr) => ({ ...curr, [p.id]: nextTile }));
          sounds.playTokenStep(step);
          if (step === forwardSteps) {
            setHoppingPlayerId((curr) => (curr === p.id ? null : curr));
          }
        }, step * 110);
        hopTimersRef.current.push(timerId);
      }
    }
  }, [players]);

  useEffect(() => {
    return () => {
      hopTimersRef.current.forEach((id) => clearTimeout(id));
      hopTimersRef.current = [];
    };
  }, []);

  // Winner celebration
  useEffect(() => {
    if (room?.status === "ended" && room?.winnerPlayerId) {
      sounds.playFanfare();
      confetti({
        particleCount: 130,
        spread: 85,
        origin: { y: 0.6 },
      });
    }
  }, [room?.status, room?.winnerPlayerId]);

  // AI turn execution loop
  useEffect(() => {
    if (!room || room.status !== "playing") return;
    if (!currentTurnPlayer?.isAi || currentTurnPlayer?.isBankrupt) return;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      try {
        await fetch(`/api/rooms/${room.id}/bot-turn`, { method: "POST" });
        onRefresh();
      } catch (err) {
        console.error("Failed to run bot turn", err);
      }
    };
    const timer = setInterval(tick, 1800);
    tick();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [
    room?.id,
    room?.status,
    room?.currentTurnPlayerId,
    room?.turnPhase,
    currentTurnPlayer?.isAi,
    currentTurnPlayer?.isBankrupt,
    onRefresh,
  ]);

  // Play gentle turn notification chime when it becomes MY turn
  useEffect(() => {
    if (!room?.currentTurnPlayerId) return;
    if (prevTurnPlayerRef.current === null) {
      prevTurnPlayerRef.current = room.currentTurnPlayerId;
      return;
    }
    if (room.currentTurnPlayerId !== prevTurnPlayerRef.current) {
      prevTurnPlayerRef.current = room.currentTurnPlayerId;
      if (isMyTurn) {
        sounds.playTurnNotify();
      }
    }
  }, [room?.currentTurnPlayerId, isMyTurn]);

  // Automatic multiplayer audio cues for incoming logs, chats, and trades
  useEffect(() => {
    if (!audioBootstrappedRef.current) {
      lastLogIdRef.current = logs[logs.length - 1]?.id ?? null;
      lastChatIdRef.current = chats[chats.length - 1]?.id ?? null;
      trades.forEach((t) => seenTradeIdsRef.current.add(t.id));
      audioBootstrappedRef.current = true;
      return;
    }

    // New game log sound (for remote / AI actions or passive outcomes like rent/GO)
    const latestLog = logs[logs.length - 1];
    if (latestLog && latestLog.id !== lastLogIdRef.current) {
      lastLogIdRef.current = latestLog.id;
      const isRemote = latestLog.playerId !== currentUser?.id;

      if (latestLog.type === "rent") {
        // Always play rent sound (paying or receiving!)
        if (isRemote && latestLog.message.includes(myPlayer?.name || "__")) {
          sounds.playCashSound();
        } else {
          sounds.playRentPay();
        }
      } else if (latestLog.message.includes("經過或停留起點")) {
        sounds.playCashSound();
      } else if (isRemote) {
        if (latestLog.type === "buy") sounds.playCashSound();
        else if (latestLog.type === "build") {
          if (latestLog.message.includes("拆")) sounds.playDemolishSound();
          else sounds.playBuildSound();
        } else if (latestLog.type === "jail") sounds.playJailSound();
        else if (latestLog.type === "card") sounds.playCardSound();
        else if (latestLog.type === "bankruptcy") sounds.playBankruptSound();
        else if (latestLog.type === "roll") sounds.playDiceRoll();
      }
    }

    // New chat message sound
    const latestChat = chats[chats.length - 1];
    if (latestChat && latestChat.id !== lastChatIdRef.current) {
      lastChatIdRef.current = latestChat.id;
      if (latestChat.playerId !== currentUser?.id) {
        sounds.playChatPop();
      }
    }

    // New incoming trade offer sound
    for (const t of trades) {
      if (!seenTradeIdsRef.current.has(t.id)) {
        seenTradeIdsRef.current.add(t.id);
        if (t.status === "pending" && t.toPlayerId === currentUser?.id) {
          sounds.playTradePing();
        }
      }
    }
  }, [logs, chats, trades, currentUser?.id, myPlayer?.name]);

  const showPrivateToast = (msg: string) => {
    setPrivateNotice(msg);
    window.setTimeout(() => {
      setPrivateNotice((curr) => (curr === msg ? null : curr));
    }, 5500);
  };

  // Action wrapper with tactile sound effects
  const handleAction = async (action: string, payload: any = {}) => {
    const rolling = action === "roll_dice";
    setActionLoading(true);
    if (rolling) setIsRollingDice(true);
    const startTs = Date.now();
    try {
      switch (action) {
        case "roll_dice":
          sounds.playDiceRoll();
          break;
        case "buy_property":
        case "unmortgage_property":
          sounds.playCashSound();
          break;
        case "pay_tax":
        case "settle_debt":
          sounds.playRentPay();
          break;
        case "build_house":
          sounds.playBuildSound();
          break;
        case "demolish_house":
        case "mortgage_property":
          sounds.playDemolishSound();
          break;
        case "pay_jail_fee":
        case "use_jail_card":
          sounds.playJailSound();
          break;
        case "resolve_card":
        case "use_card":
          sounds.playCardSound();
          break;
        case "trade":
        case "respond_trade":
        case "buy_jail_card_from_player":
          sounds.playTradePing();
          break;
        case "declare_bankruptcy":
          sounds.playBankruptSound();
          break;
        case "chat":
          sounds.playChatPop();
          break;
        default:
          sounds.playClick();
      }

      const result = await onAction(action, payload);

      // 搶奪咭成功時，私下提示使用者搶到邊張咭並已加入咭庫
      if (action === "use_card" && result?.stolenCard) {
        showPrivateToast(
          `🥷 成功從 ${result.targetName || "對手"} 搶奪到 ${result.stolenCard.emoji}【${result.stolenCard.name}】，已加入你的咭庫！`
        );
      }

      // 讓擲骰翻滾動畫至少順暢播放 380ms；非擲骰動作即時結束
      if (rolling) {
        const elapsed = Date.now() - startTs;
        if (elapsed < 380) {
          await new Promise((r) => setTimeout(r, 380 - elapsed));
        }
      }

      await onRefresh();
    } finally {
      setActionLoading(false);
      if (rolling) setIsRollingDice(false);
    }
  };

  const toggleSound = () => {
    const next = sounds.toggleSound();
    setSoundEnabled(next);
  };

  const handleVolumeChange = (val: number) => {
    const next = sounds.setVolume(val);
    setSoundVolume(next);
    setSoundEnabled(sounds.isEnabled());
  };

  const toggle3D = (next: boolean) => {
    sounds.playClick();
    setIs3D(next);
    if (!next) {
      setRotateAngle(0);
    }
    try {
      localStorage.setItem(STORAGE_3D_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const handleCopyRoomLink = () => {
    if (typeof window === "undefined") return;
    sounds.playClick();
    const url = `${window.location.origin}?room=${room.id}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const openAssetsFor = (playerId?: string) => {
    sounds.playClick();
    setFocusedAssetPlayerId(playerId || null);
    setShowAssetsModal(true);
  };

  /* ===== 放大模式：以自己棋子為中心 + 拖曳平移 ===== */
  const ZOOM_BOARD_PX = 2460; // 820 x 300%
  const ZOOM_PAD_PX = 12; // board shell p-3

  const centerOnMyToken = () => {
    const el = zoomScrollRef.current;
    if (!el) return;
    const myId = myPlayer?.id;
    const myPos = (myId && displayPositions[myId]) ?? myPlayer?.position ?? 0;
    const { row, col } = tileGridPos(myPos);
    const gridPx = ZOOM_BOARD_PX - ZOOM_PAD_PX * 2;
    const cellPx = gridPx / 11;
    const centerX = ZOOM_PAD_PX + (col - 0.5) * cellPx;
    const centerY = ZOOM_PAD_PX + (row - 0.5) * cellPx;
    el.scrollLeft = Math.max(0, centerX - el.clientWidth / 2);
    el.scrollTop = Math.max(0, centerY - el.clientHeight / 2);
  };

  // 開啟放大時自動對準自己的棋子
  useEffect(() => {
    if (!boardZoomed) return;
    const raf = requestAnimationFrame(() => centerOnMyToken());
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardZoomed]);

  const onZoomPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = zoomScrollRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
    el.setPointerCapture(e.pointerId);
  };

  const onZoomPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    const el = zoomScrollRef.current;
    if (!st.active || !el) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) st.moved = true;
    el.scrollLeft = st.scrollLeft - dx;
    el.scrollTop = st.scrollTop - dy;
  };

  const endZoomDrag = () => {
    dragRef.current.active = false;
  };

  // 拖曳後抑制誤觸點擊
  const zoomClickBlocked = () => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return true;
    }
    return false;
  };

  // Landed tile & build eligibility
  const landedTile = myPlayer ? BOARD_TILES[myPlayer.position] : null;
  const landedProp = myPlayer ? propMap[myPlayer.position] : null;
  const canBuildOnCurrentTile = Boolean(
    isMyTurn &&
      room.turnPhase === "action_completed" &&
      (room.buildsThisLanding || 0) < 1 &&
      landedTile?.type === "property" &&
      landedProp &&
      landedProp.ownerPlayerId === myPlayer?.id &&
      !landedProp.isMortgaged &&
      !landedProp.hasHotel &&
      landedTile?.houseCost &&
      myPlayer &&
      myPlayer.cash >= landedTile.houseCost
  );

  const pending = room.pendingAction;
  const debtAmount =
    pending?.type === "cover_deficit"
      ? Math.max(0, -(myPlayer?.cash ?? 0))
      : pending?.amount || 0;
  const canSettleDebt = Boolean(
    isMyTurn &&
      room.turnPhase === "in_debt" &&
      myPlayer &&
      (pending?.type === "cover_deficit"
        ? myPlayer.cash >= 0
        : myPlayer.cash >= (pending?.amount || 0))
  );
  const canDeclareBankruptcy = !properties.some(
    (p) =>
      p.ownerPlayerId === myPlayer?.id &&
      (!p.isMortgaged || p.houses > 0 || p.hasHotel)
  );

  // Automatically re-open buy popup whenever a new buying phase starts for me
  const buyTileIndex =
    room.turnPhase === "buying"
      ? room.pendingAction?.propertyId ?? myPlayer?.position
      : null;
  const buyTile =
    buyTileIndex !== null && buyTileIndex !== undefined
      ? BOARD_TILES[buyTileIndex]
      : null;

  useEffect(() => {
    if (room.turnPhase === "buying" && isMyTurn && !isSpectator) {
      setBuyModalDismissed(false);
    } else {
      setBuyModalDismissed(false);
    }
  }, [room.turnPhase, buyTileIndex, isMyTurn, isSpectator]);

  const showBuyPopup = Boolean(
    room.status === "playing" &&
      room.turnPhase === "buying" &&
      isMyTurn &&
      !isSpectator &&
      !buyModalDismissed &&
      buyTile?.price
  );

  // 規則：第一個圈（未經過起點完成一圈）不能買地
  const canBuyNowFirstLap = (myPlayer?.lapsCompleted || 0) >= 1;
  const myMonsterCards = myPlayer?.monsterCards || 0;
  const canUseMonsterNow = Boolean(
    isMyTurn &&
      !isSpectator &&
      room.status === "playing" &&
      room.turnPhase === "roll" &&
      myMonsterCards > 0
  );

  // 規則：只可於自己回合擲骰之前使用咭牌
  const canUseCardNow = Boolean(
    isMyTurn && !isSpectator && room.status === "playing" && room.turnPhase === "roll"
  );

  // 持有咭牌總數（資產總覽只顯示數目，隱藏咭名）
  const myTotalCards =
    (myPlayer?.monsterCards || 0) +
    (myPlayer?.outOfJailCards || 0) +
    Object.values((myPlayer?.heldCards || {}) as Record<string, number>).reduce(
      (sum, n) => sum + (n || 0),
      0
    );

  const doublesAgainOnBoard = Boolean(
    room?.doublesCount > 0 &&
      room?.doublesCount < 3 &&
      !myPlayer?.inJail &&
      room?.dice &&
      room.dice[0] === room.dice[1]
  );

  const canEndTurnOnBoard = Boolean(
    room.status === "playing" &&
      isMyTurn &&
      !isSpectator &&
      room.turnPhase === "action_completed" &&
      (myPlayer?.cash ?? 0) >= 0
  );

  const recentBoardLogs = logs.slice(-4);

  const boardLogDot = (type: string) => {
    switch (type) {
      case "buy":
        return "bg-emerald-500";
      case "rent":
        return "bg-sky-500";
      case "build":
        return "bg-teal-600";
      case "card":
        return "bg-amber-500";
      case "jail":
        return "bg-orange-600";
      case "bankruptcy":
        return "bg-rose-600";
      default:
        return "bg-slate-400";
    }
  };

  // 地契彈窗：計算目前應付租金與業主
  const selectedProp = selectedTile ? propMap[selectedTile.index] : undefined;
  const selectedOwner = selectedProp?.ownerPlayerId
    ? players.find((p) => p.id === selectedProp.ownerPlayerId)
    : undefined;
  const selectedRentInfo =
    selectedTile && selectedProp?.ownerPlayerId
      ? calculateRent(selectedTile.index, propMap, 7)
      : null;
  const selectedOwnsFullSet = Boolean(
    selectedTile?.group &&
      selectedProp?.ownerPlayerId &&
      selectedTile.type === "property" &&
      playerOwnsFullGroup(selectedTile.group, selectedProp.ownerPlayerId, propMap)
  );

  const turnTokenEmoji =
    TOKEN_ICONS.find((t) => t.id === currentTurnPlayer?.tokenIcon)?.emoji || "🎲";

  const turnPhaseHint =
    room.turnPhase === "roll"
      ? "請擲骰或使用咭片"
      : room.turnPhase === "buying"
      ? "決定是否購地"
      : room.turnPhase === "tax"
      ? "繳納稅款"
      : room.turnPhase === "card_drawn"
      ? "處理卡片"
      : room.turnPhase === "in_debt"
      ? "籌資還債"
      : "可結束回合";

  // Center Content Inside Board (no backdrop-filter so 3D preserve-3d button clicks work reliably)
  const renderCenterContent = (isZoomView: boolean = false) => {
    return (
      <div
        className={`flex h-full select-none flex-col justify-between gap-1 p-1.5 text-center text-slate-800 sm:gap-2 sm:p-3 ${
          is3D ? "[transform-style:preserve-3d]" : ""
        }`}
      >
        {/* Top Room Info & Zoom Hint Bar */}
        <div className="flex items-center justify-between gap-1 rounded-lg border border-emerald-900/15 bg-white/92 px-1.5 py-0.5 text-[8px] font-bold shadow-xs sm:rounded-xl sm:px-2.5 sm:py-1 sm:text-xs">
          <span className="font-mono font-black text-emerald-900">
            #{room.id}{room.isTestMode ? " 🧪" : ""}
          </span>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <span
              className="flex items-center gap-0.5 text-emerald-700 sm:gap-1"
              title="建築無限供應"
            >
              <Home className="h-2.5 w-2.5 text-emerald-600 sm:h-3 sm:w-3" /> 無限
            </span>
            <span
              className="flex items-center gap-0.5 text-rose-700 sm:gap-1"
              title="酒店無限供應"
            >
              <Building2 className="h-2.5 w-2.5 text-rose-600 sm:h-3 sm:w-3" /> 無限
            </span>
          </div>

          <span className="text-[7px] font-black text-amber-700 sm:text-[10px]">
            {isZoomView ? "點空白關閉" : "🔍 放大"}
          </span>
        </div>

        {/* Enlarged Prominent Turn Banner right on the board */}
        <div
          className={`mx-auto flex w-full items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-1 shadow-md transition-all sm:gap-2.5 sm:rounded-2xl sm:px-4 sm:py-2 ${
            isMyTurn
              ? "border-amber-400 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 shadow-amber-500/30"
              : "border-slate-700/20 bg-white/95 text-slate-900"
          }`}
          style={
            !isMyTurn && currentTurnPlayer?.color
              ? { borderColor: currentTurnPlayer.color }
              : undefined
          }
        >
          <span className="text-sm leading-none sm:text-2xl">{turnTokenEmoji}</span>
          <div className="flex flex-wrap items-baseline justify-center gap-x-1.5">
            <span className="text-xs font-black tracking-tight sm:text-lg md:text-xl">
              {isMyTurn
                ? "🔥 輪到你了！"
                : `輪到 ${currentTurnPlayer?.name || "玩家"} 回合`}
            </span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[8px] font-black sm:px-2 sm:py-0.5 sm:text-xs ${
                isMyTurn
                  ? "bg-slate-950 text-amber-300"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {turnPhaseHint}
            </span>
          </div>
        </div>

        {/* Middle Decks + Luxury Dice + 3 Main Controls */}
        <div
          className={`my-auto flex flex-col items-center gap-1.5 sm:gap-2.5 ${
            is3D ? "[transform-style:preserve-3d]" : ""
          }`}
        >
          {/* Stacked Card Decks */}
          <div
            className={`pointer-events-none flex items-center justify-center gap-2 sm:gap-5 ${
              is3D ? "[transform-style:preserve-3d]" : ""
            }`}
          >
            <div
              className={`flex h-7 w-14 flex-col items-center justify-center rounded-lg border border-white bg-gradient-to-br from-amber-400 to-orange-500 p-0.5 text-white sm:h-12 sm:w-24 sm:rounded-xl sm:border-2 sm:p-1 ${
                is3D ? "card-deck-3d-chance" : "shadow-md"
              }`}
              title={`機會卡疊 (${CHANCE_CARDS.length}張)`}
            >
              <div className="text-[7px] font-black uppercase tracking-tight sm:text-[10px]">
                機會 CHANCE
              </div>
              <div className="text-[7px] font-bold sm:text-xs">
                {CHANCE_CARDS.length} 張
              </div>
            </div>

            <div
              className={`flex h-7 w-14 flex-col items-center justify-center rounded-lg border border-white bg-gradient-to-br from-sky-400 to-indigo-600 p-0.5 text-white sm:h-12 sm:w-24 sm:rounded-xl sm:border-2 sm:p-1 ${
                is3D ? "card-deck-3d-community" : "shadow-md"
              }`}
              title="公益福利卡疊 (16張)"
            >
              <div className="text-[7px] font-black uppercase tracking-tight sm:text-[10px]">
                公益福利
              </div>
              <div className="text-[7px] font-bold sm:text-xs">16 張</div>
            </div>
          </div>

          {/* Luxury 3D / 2D Dice — ONLY tumbles when rolling dice (never on end_turn) */}
          <div
            className="relative z-30"
            style={is3D ? { transform: "translateZ(10px)" } : undefined}
          >
            <DiceView
              dice={room.dice || [1, 1]}
              rolling={isRollingDice}
              is3D={is3D}
              canRoll={
                isMyTurn &&
                !isSpectator &&
                room.status === "playing" &&
                room.turnPhase === "roll" &&
                !actionLoading
              }
              onRoll={() => handleAction("roll_dice")}
            />
          </div>

          {/* 棋盤中央三大按鍵：擲骰 / 使用咭片 / 結束回合（已移除重覆的較小結束回合鍵） */}
          {!isSpectator && (
            <div
              className="relative z-30 flex w-full items-stretch justify-center gap-1 sm:gap-2"
              style={is3D ? { transform: "translateZ(14px)" } : undefined}
            >
              <button
                type="button"
                disabled={!isMyTurn || room.turnPhase !== "roll" || actionLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAction("roll_dice");
                }}
                style={{ touchAction: "manipulation" }}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-1.5 py-1.5 text-[9px] font-black text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:py-2.5 sm:text-xs"
              >
                <Dices className="h-3 w-3 sm:h-4 sm:w-4" /> 擲骰
              </button>

              <button
                type="button"
                disabled={!canUseCardNow}
                onClick={(e) => {
                  e.stopPropagation();
                  sounds.playClick();
                  setShowUseCardModal(true);
                }}
                style={{ touchAction: "manipulation" }}
                className="relative flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-1.5 py-1.5 text-[9px] font-black text-slate-950 shadow-md transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:py-2.5 sm:text-xs"
              >
                <Zap className="h-3 w-3 sm:h-4 sm:w-4" /> 使用咭片
                {myTotalCards > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white ring-2 ring-white">
                    {myTotalCards}
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={!canEndTurnOnBoard || actionLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAction("end_turn");
                }}
                style={{ touchAction: "manipulation" }}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-slate-900 px-1.5 py-1.5 text-[9px] font-black text-amber-300 shadow-md ring-1 ring-amber-400/60 transition hover:brightness-125 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 sm:py-2.5 sm:text-xs"
              >
                {doublesAgainOnBoard ? "孖骰再擲" : "結束回合"}
                <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4" />
              </button>
            </div>
          )}

          {/* Optional Quick Build / Reopen Buy Popup Buttons (NO duplicate end_turn button!) */}
          {(canBuildOnCurrentTile ||
            (room.turnPhase === "buying" &&
              isMyTurn &&
              !isSpectator &&
              buyModalDismissed &&
              buyTile)) && (
            <div
              className="relative z-30 flex flex-wrap items-center justify-center gap-1 sm:gap-1.5"
              style={is3D ? { transform: "translateZ(14px)" } : undefined}
            >
              {canBuildOnCurrentTile && (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAction("build_house", { tileIndex: myPlayer.position });
                  }}
                  style={{ touchAction: "manipulation" }}
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-emerald-600 px-2.5 py-1 text-[9px] font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50 sm:px-3 sm:text-xs"
                >
                  <Home className="h-3 w-3" /> 起樓 -${landedTile?.houseCost}
                </button>
              )}

              {room.turnPhase === "buying" &&
                isMyTurn &&
                !isSpectator &&
                buyModalDismissed &&
                buyTile && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sounds.playClick();
                      setBuyModalDismissed(false);
                    }}
                    style={{ touchAction: "manipulation" }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[9px] font-black text-white shadow-md animate-pulse sm:px-3 sm:text-xs"
                  >
                    🏬 決定購入【{buyTile.name}】
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Live Game Activity Feed directly on the board */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full cursor-default rounded-lg border border-emerald-900/15 bg-white/92 px-2 py-1 text-left shadow-xs sm:rounded-xl sm:px-2.5 sm:py-1.5"
        >
          <div className="mb-0.5 flex items-center justify-between text-[7px] font-black uppercase tracking-wider text-emerald-900/70 sm:text-[9px]">
            <span>即時動態</span>
            <span>最新 {recentBoardLogs.length} 則</span>
          </div>
          <div className="max-h-[38px] space-y-0.5 overflow-y-auto pr-0.5 sm:max-h-[72px] sm:space-y-1">
            {recentBoardLogs.length === 0 ? (
              <div className="text-[7.5px] font-semibold text-slate-500 sm:text-[10px]">
                點擊棋盤任意地契可查看租金表
              </div>
            ) : (
              recentBoardLogs
                .slice()
                .reverse()
                .map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-1 text-[7.5px] leading-snug sm:gap-1.5 sm:text-[10.5px] ${
                      idx === 0
                        ? "font-black text-slate-900"
                        : "font-semibold text-slate-600"
                    }`}
                  >
                    <span
                      className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${boardLogDot(
                        entry.type
                      )}`}
                    />
                    <span className="line-clamp-1">{entry.message}</span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col p-2 pb-28 text-white sm:p-4">
      {/* Top Polished Navigation & Controls Bar */}
      <header className="mx-auto mb-3 flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/80 px-3.5 py-2.5 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-sm font-black text-slate-950 shadow-md">
            富
          </div>
          <div>
            <div className="text-xs font-black tracking-wide text-amber-300 sm:text-sm">
              香港地產大富翁
            </div>
            <button
              type="button"
              onClick={handleCopyRoomLink}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 transition hover:text-amber-300"
              title="點擊複製房間邀請連結"
            >
              房號 <span className="font-mono text-slate-200">{room.id}</span>
              {copiedCode ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
          </div>
        </div>

        {/* Right Controls: 2D/3D Toggle, Assets, Sound + Volume, Rules, Leave */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* 2D / 3D Switch */}
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950/90 p-0.5 text-[11px] font-black">
            <button
              type="button"
              onClick={() => toggle3D(false)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                !is3D
                  ? "bg-slate-700 text-white shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> 2D
            </button>
            <button
              type="button"
              onClick={() => toggle3D(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                is3D
                  ? "bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Box className="h-3.5 w-3.5" /> 3D 立體
            </button>
          </div>

          {/* All Players Assets Button */}
          <button
            type="button"
            onClick={() => openAssetsFor()}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">即時資產</span>
          </button>

          {/* Sound Control + Volume Popover */}
          <div className="relative">
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-700 bg-slate-800/90">
              <button
                type="button"
                onClick={toggleSound}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold transition ${
                  soundEnabled
                    ? "text-amber-300 hover:bg-slate-700"
                    : "text-slate-400 hover:bg-slate-700"
                }`}
                title={soundEnabled ? "點擊靜音" : "點擊開啟音效"}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">
                  {soundEnabled ? `${Math.round(soundVolume * 100)}%` : "靜音"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowVolumePopover((v) => !v)}
                className="border-l border-slate-700 px-1.5 py-1.5 text-[10px] text-slate-400 hover:bg-slate-700 hover:text-white"
                title="調整音量"
              >
                ▾
              </button>
            </div>

            {showVolumePopover && (
              <div className="absolute right-0 top-10 z-50 w-52 rounded-2xl border border-slate-700 bg-slate-900 p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-300">音效音量</span>
                  <span className="text-amber-300">
                    {soundEnabled ? `${Math.round(soundVolume * 100)}%` : "已靜音"}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={soundEnabled ? Math.round(soundVolume * 100) : 0}
                  onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                  className="w-full accent-amber-400"
                />
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => sounds.playCashSound()}
                    className="flex-1 rounded-lg bg-slate-800 py-1 text-[10px] font-bold text-amber-300 hover:bg-slate-700"
                  >
                    測試音效
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVolumePopover(false)}
                    className="rounded-lg bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-300 hover:bg-slate-700"
                  >
                    完成
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onOpenRules();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
          >
            <HelpCircle className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">規則</span>
          </button>

          {onLeave && (
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">離開</span>
            </button>
          )}
        </div>
      </header>

      {/* Live Player Asset HUD Cards */}
      <section className="mx-auto mb-3 w-full max-w-7xl sm:mb-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {players.map((p) => {
            const tokenDef = TOKEN_ICONS.find((t) => t.id === p.tokenIcon);
            const isTurn = p.id === room.currentTurnPlayerId;
            const isMe = p.id === currentUser?.id;
            const isLeader = p.id === richestPlayerId && !p.isBankrupt;
            const summary = assetMap[p.id];

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => openAssetsFor(p.id)}
                className={`group relative overflow-hidden rounded-2xl border p-2.5 text-left transition-all ${
                  p.isBankrupt
                    ? "border-slate-800 bg-slate-900/40 opacity-50"
                    : isTurn
                    ? "border-2 border-amber-400 bg-slate-900/95 shadow-lg shadow-amber-400/15"
                    : "border-slate-800 bg-slate-900/85 hover:border-slate-600"
                }`}
              >
                {/* Accent Top Color Bar */}
                <span
                  className="absolute left-0 right-0 top-0 h-1"
                  style={{ backgroundColor: p.color }}
                />

                {/* Name + Avatar */}
                <div className="mb-1.5 flex items-center justify-between gap-1 pt-0.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {isLeader && (
                      <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                    <span className="truncate text-xs font-black text-white">
                      {p.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-base">
                    {tokenDef?.emoji || "🚗"}
                  </span>
                </div>

                {/* Cash & Net Worth */}
                <div className="flex items-end justify-between gap-1">
                  <div>
                    <div className="text-[9px] font-bold text-slate-400">現金</div>
                    <div
                      className={`text-xs font-black ${
                        p.cash < 0 ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      ${p.cash.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] font-bold text-slate-400">
                      總資產
                    </div>
                    <div className="text-xs font-black text-amber-300">
                      ${(summary?.netWorth ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Mini Property Color Pips */}
                <div className="mt-1.5 flex min-h-[10px] flex-wrap items-center gap-1">
                  {summary && summary.ownedProperties.length > 0 ? (
                    summary.ownedProperties.slice(0, 10).map(({ tile, state }) => (
                      <span
                        key={tile.index}
                        className={`h-1.5 w-3 rounded-2xs ${
                          state.isMortgaged ? "opacity-35 ring-1 ring-rose-400" : ""
                        }`}
                        style={{ backgroundColor: tile.colorHex || "#94A3B8" }}
                      />
                    ))
                  ) : (
                    <span className="text-[9px] text-slate-500">無物業</span>
                  )}
                  {summary && summary.ownedProperties.length > 10 && (
                    <span className="text-[9px] font-bold text-slate-400">
                      +{summary.ownedProperties.length - 10}
                    </span>
                  )}
                </div>

                {/* Status Badges */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {isMe && (
                    <span className="rounded bg-blue-500/20 px-1 text-[9px] font-bold text-blue-300">
                      你
                    </span>
                  )}
                  {p.isAi && (
                    <span className="rounded bg-purple-500/20 px-1 text-[9px] font-bold text-purple-300">
                      AI
                    </span>
                  )}
                  {summary && summary.propertyCount > 0 && (
                    <span className="rounded bg-slate-800 px-1 text-[9px] font-bold text-slate-300">
                      {summary.propertyCount}地
                      {summary.houseCount > 0 ? ` ${summary.houseCount}屋` : ""}
                      {summary.hotelCount > 0 ? ` ${summary.hotelCount}酒` : ""}
                    </span>
                  )}
                  {p.inJail && !p.isBankrupt && (
                    <span className="rounded bg-rose-500/20 px-1 text-[9px] font-bold text-rose-300">
                      獄中({p.jailTurns})
                    </span>
                  )}
                  {p.isBankrupt && (
                    <span className="rounded bg-slate-800 px-1 text-[9px] font-bold text-slate-500">
                      破產
                    </span>
                  )}
                  {p.outOfJailCards > 0 && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                      證x{p.outOfJailCards}
                    </span>
                  )}
                  {/* 只顯示咭牌張數，隱藏咭牌名稱 */}
                  {cardCountOf(p) > 0 && (
                    <span
                      className="rounded bg-lime-500/20 px-1 text-[9px] font-bold text-lime-300"
                      title="收藏咭牌張數（名稱保密）"
                    >
                      🎴x{cardCountOf(p)}
                    </span>
                  )}
                  {(p.turtleTurns || 0) > 0 && (
                    <span className="rounded bg-emerald-500/20 px-1 text-[9px] font-bold text-emerald-300">
                      🐢{p.turtleTurns}回合
                    </span>
                  )}
                  {p.pendingDecision && (
                    <span className="animate-pulse rounded bg-lime-400 px-1 text-[9px] font-black text-slate-950">
                      {p.pendingDecision.type === "buy"
                        ? "待決定買地"
                        : p.pendingDecision.type === "scapegoat"
                        ? "待決定嫁禍"
                        : "待決定起屋"}
                    </span>
                  )}
                  {!p.isBankrupt && (
                    <span
                      className={`rounded px-1 text-[9px] font-bold ${
                        (p.lapsCompleted || 0) < 1
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-slate-800 text-slate-300"
                      }`}
                      title="首圈不能買地，須先經過起點完成一圈"
                    >
                      {(p.lapsCompleted || 0) < 1
                        ? "首圈禁買"
                        : `第${p.lapsCompleted + 1}圈`}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Private Notification Banner (e.g. which card you stole — visible only to you!) */}
      {privateNotice && (
        <div className="mx-auto mb-3 flex w-full max-w-7xl items-center justify-between gap-2 rounded-2xl border-2 border-lime-400 bg-lime-950/90 px-4 py-2.5 text-xs font-black text-lime-100 shadow-lg shadow-lime-500/20 sm:text-sm">
          <span>{privateNotice}</span>
          <button
            type="button"
            onClick={() => setPrivateNotice(null)}
            className="rounded-lg bg-lime-900/80 px-2 py-1 text-[11px] text-lime-200 hover:bg-lime-800"
          >
            關閉
          </button>
        </div>
      )}

      {/* Enlarged Prominent Turn Spotlight Banner */}
      <div
        className={`mx-auto mb-3 flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3 shadow-xl transition-all sm:px-5 sm:py-3.5 ${
          isMyTurn
            ? "border-amber-400 bg-gradient-to-r from-amber-500/25 via-yellow-400/20 to-emerald-500/20 shadow-amber-500/20"
            : "border-slate-700/90 bg-slate-900/90"
        }`}
        style={
          !isMyTurn && currentTurnPlayer?.color
            ? { borderColor: `${currentTurnPlayer.color}88` }
            : undefined
        }
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-2xl border-2 text-2xl shadow-md sm:h-12 sm:w-12 sm:text-3xl ${
              isMyTurn ? "animate-bounce border-amber-300 bg-amber-400/20" : "bg-slate-800"
            }`}
            style={
              !isMyTurn && currentTurnPlayer?.color
                ? { borderColor: currentTurnPlayer.color }
                : undefined
            }
          >
            {turnTokenEmoji}
          </div>
          <div>
            <div className="text-lg font-black tracking-tight text-white sm:text-2xl">
              {isMyTurn ? (
                <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-300 bg-clip-text text-transparent">
                  🔥 輪到你的回合！
                </span>
              ) : (
                <span>
                  輪到{" "}
                  <span style={{ color: currentTurnPlayer?.color || "#fbbf24" }}>
                    {currentTurnPlayer?.name || "對手"}
                  </span>{" "}
                  的回合
                </span>
              )}
            </div>
            <div className="text-xs font-bold text-slate-300 sm:text-sm">
              當前階段：<span className="text-amber-300">{turnPhaseHint}</span>
              {currentTurnPlayer && (
                <span className="ml-2 text-slate-400">
                  · 位置：{BOARD_TILES[currentTurnPlayer.position ?? 0]?.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isMyTurn && !isSpectator && (
            <button
              type="button"
              disabled={!canUseCardNow}
              onClick={() => {
                sounds.playClick();
                setShowUseCardModal(true);
              }}
              className="relative inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-xs font-black text-slate-950 shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-40 sm:text-sm"
              title={canUseCardNow ? "擲骰前使用收藏咭" : "只可於擲骰前使用"}
            >
              <Zap className="h-4 w-4" /> 使用咭片
              {myTotalCards > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white ring-2 ring-slate-900">
                  {myTotalCards}
                </span>
              )}
            </button>
          )}
          {room.isTestMode && (
            <button
              type="button"
              onClick={() => setShowTestPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/20 px-3 py-2 text-xs font-black text-fuchsia-200 transition hover:bg-fuchsia-500/30"
            >
              <FlaskConical className="h-4 w-4" />
              {showTestPanel ? "收起測試工具" : "展開測試工具"}
            </button>
          )}
        </div>
      </div>

      {/* Test Mode In-Game Toolbar */}
      {room.isTestMode && showTestPanel && !isSpectator && (
        <div className="mx-auto mb-3 w-full max-w-7xl rounded-2xl border border-fuchsia-500/40 bg-fuchsia-950/35 p-3 shadow-lg backdrop-blur-sm">
          <div className="mb-2 flex items-center justify-between text-xs font-black text-fuchsia-200">
            <span className="flex items-center gap-1.5">
              <FlaskConical className="h-4 w-4 text-fuchsia-400" />
              🧪 測試模式快捷工具（指定點數／補咭／抽指定機會咭／加錢）
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Custom dice roll */}
            <div className="flex items-center gap-1.5 rounded-xl border border-fuchsia-500/30 bg-slate-900/80 px-2.5 py-1.5">
              <span className="text-[11px] font-bold text-slate-300">指定骰:</span>
              <select
                value={testDie1}
                onChange={(e) => setTestDie1(Number(e.target.value))}
                className="rounded-lg bg-slate-800 px-1.5 py-0.5 text-xs font-black text-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <span className="text-slate-400">+</span>
              <select
                value={testDie2}
                onChange={(e) => setTestDie2(Number(e.target.value))}
                className="rounded-lg bg-slate-800 px-1.5 py-0.5 text-xs font-black text-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!isMyTurn || room.turnPhase !== "roll" || actionLoading}
                onClick={() => handleAction("roll_dice", { d1: testDie1, d2: testDie2 })}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                擲出 {testDie1 + testDie2}
              </button>
            </div>

            {/* Draw specific Chance card */}
            <div className="flex items-center gap-1.5 rounded-xl border border-fuchsia-500/30 bg-slate-900/80 px-2.5 py-1.5">
              <select
                value={testChanceCardId}
                onChange={(e) => setTestChanceCardId(Number(e.target.value))}
                className="max-w-[165px] rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-white"
              >
                {CHANCE_CARDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} {c.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!isMyTurn || actionLoading}
                onClick={() => handleAction("test_draw_card", { cardIndex: testChanceCardId })}
                className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                抽此咭
              </button>
            </div>

            {/* Refill all cards */}
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleAction("test_grant_all_cards", { count: 1, targetAll: false })}
              className="rounded-xl bg-fuchsia-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-fuchsia-500 disabled:opacity-40"
            >
              🎴 自己補全套咭
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleAction("test_grant_all_cards", { count: 1, targetAll: true })}
              className="rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-indigo-500 disabled:opacity-40"
            >
              🎴 全場補全套咭
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleAction("test_add_cash", { amount: 2000 })}
              className="rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-teal-500 disabled:opacity-40"
            >
              💵 +$2000
            </button>
          </div>
        </div>
      )}

      {/* Main Board & SidePanel Layout */}
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left 8 cols: Board + 3D Camera Controls + Action Dock */}
        <div className="space-y-3 lg:col-span-8">
          {/* 3D Camera Controls Bar (shown when 3D mode active) */}
          {is3D && (
            <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/30 bg-slate-900/85 px-3 py-2 text-[11px] font-bold backdrop-blur-md">
              <div className="flex items-center gap-1.5 text-amber-300">
                <Box className="h-3.5 w-3.5" />
                <span>3D 視角控制</span>
              </div>

              {/* Tilt Presets */}
              <div className="flex items-center gap-1">
                <span className="mr-1 text-[10px] text-slate-400">傾角:</span>
                {[
                  { label: "輕斜", val: 28 },
                  { label: "經典", val: 42 },
                  { label: "立體", val: 54 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setTiltAngle(preset.val);
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-black transition ${
                      tiltAngle === preset.val
                        ? "bg-amber-400 text-slate-950"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Rotate Buttons */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setRotateAngle((a) => a - 90);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] text-slate-200 transition hover:bg-slate-700"
                  title="向左旋轉 90°"
                >
                  <RotateCcw className="h-3 w-3" /> 左轉
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setRotateAngle((a) => a + 90);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] text-slate-200 transition hover:bg-slate-700"
                  title="向右旋轉 90°"
                >
                  <RotateCw className="h-3 w-3" /> 右轉
                </button>
                {rotateAngle !== 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      setRotateAngle(0);
                    }}
                    className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] text-amber-300 hover:bg-slate-700"
                  >
                    重置
                  </button>
                )}
              </div>
            </div>
          )}

          <MonopolyBoard
            properties={propMap}
            players={players}
            displayPositions={displayPositions}
            hoppingPlayerId={hoppingPlayerId}
            currentTurnPlayerId={room.currentTurnPlayerId}
            is3D={is3D}
            tiltAngle={tiltAngle}
            rotateAngle={rotateAngle}
            roadblocks={room.roadblocks || []}
            onTileClick={(tile) => {
              sounds.playClick();
              setSelectedTile(tile);
            }}
            onCenterClick={() => {
              sounds.playClick();
              setBoardZoomed(true);
            }}
            centerContent={renderCenterContent()}
          />

          <ActionDock
            room={room}
            myPlayer={myPlayer}
            myNetWorth={myPlayer ? assetMap[myPlayer.id]?.netWorth : undefined}
            isMyTurn={isMyTurn && !isSpectator}
            isSpectator={isSpectator}
            currentTurnName={currentTurnPlayer?.name}
            landedName={landedTile?.name}
            landedColor={landedTile?.colorHex}
            landedPrice={landedTile?.price}
            houseCost={landedTile?.houseCost}
            canBuild={canBuildOnCurrentTile}
            actionLoading={actionLoading}
            debtAmount={debtAmount}
            canSettleDebt={canSettleDebt}
            canDeclareBankruptcy={canDeclareBankruptcy}
            incomingTradeCount={incomingTradeCount}
            monsterCards={myMonsterCards}
            canUseMonster={canUseMonsterNow}
            canBuyNow={canBuyNowFirstLap}
            pendingDecision={myPlayer?.pendingDecision || null}
            allPlayers={players}
            onAction={handleAction}
            onUseMonster={() => {
              sounds.playClick();
              setShowMonsterModal(true);
            }}
            totalCards={myTotalCards}
            canUseCard={canUseCardNow}
            onUseCard={() => {
              sounds.playClick();
              setShowUseCardModal(true);
            }}
            onManage={() => {
              sounds.playClick();
              setShowManageModal(true);
            }}
            onTrade={() => {
              sounds.playClick();
              setShowTradeModal(true);
            }}
            onBuyCard={() => {
              sounds.playClick();
              setShowBuyCardDialog(true);
            }}
            onOpenAssets={() => openAssetsFor()}
          />
        </div>

        {/* Right 4 cols: Real-Time Assets / Logs / Trade / Chat */}
        <div className="lg:col-span-4">
          <SidePanel
            logs={logs}
            chats={chats}
            trades={trades}
            players={players}
            properties={properties}
            currentUserId={currentUser?.id}
            currentTurnPlayerId={room.currentTurnPlayerId}
            onSendChat={async (message) => {
              await handleAction("chat", { message });
            }}
            onRespondTrade={async (offerId, accept) => {
              await handleAction("respond_trade", { offerId, accept });
            }}
            onSelectTile={(tile) => {
              sounds.playClick();
              setSelectedTile(tile);
            }}
            onOpenFullAssets={(pid) => openAssetsFor(pid)}
          />
        </div>
      </div>

      {/* BOARD ZOOM OVERLAY — 300% 原大小，以我的棋子為中心，可拖曳平移 */}
      {boardZoomed && (
        <div className="board-zoom-overlay fixed inset-0 z-40 flex flex-col bg-slate-950/96 backdrop-blur-md">
          {/* Sticky toolbar */}
          <div className="z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2.5 shadow-xl">
            <span className="text-[11px] font-black text-amber-300 sm:text-xs">
              🔍 放大 300% — 拖曳平移檢視周圍，已對準你的棋子
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  centerOnMyToken();
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-amber-300"
              >
                <Crosshair className="h-3.5 w-3.5" /> 回到我的棋子
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playClick();
                  setBoardZoomed(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
              >
                <X className="h-4 w-4" /> 關閉
              </button>
            </div>
          </div>

          {/* Draggable pan viewport — 單點空白地方退回 */}
          <div
            ref={zoomScrollRef}
            className="relative flex-1 cursor-grab overflow-auto active:cursor-grabbing"
            style={{ touchAction: "none", overscrollBehavior: "contain" }}
            onPointerDown={onZoomPointerDown}
            onPointerMove={onZoomPointerMove}
            onPointerUp={endZoomDrag}
            onPointerCancel={endZoomDrag}
            onPointerLeave={endZoomDrag}
            onClick={(e) => {
              // 拖曳後不當作點擊；點到空白（非棋盤／按鈕）即退回
              if (zoomClickBlocked()) return;
              const target = e.target as HTMLElement;
              const isInteractive = target.closest(
                "button, .board-shell, [data-zoom-keep]"
              );
              if (!isInteractive) {
                sounds.playClick();
                setBoardZoomed(false);
              }
            }}
          >
            <div className="mx-auto w-max p-3 sm:p-5">
              <MonopolyBoard
                properties={propMap}
                players={players}
                displayPositions={displayPositions}
                hoppingPlayerId={hoppingPlayerId}
                currentTurnPlayerId={room.currentTurnPlayerId}
                is3D={is3D}
                tiltAngle={tiltAngle}
                rotateAngle={rotateAngle}
                zoomed
                roadblocks={room.roadblocks || []}
                onTileClick={(tile) => {
                  if (zoomClickBlocked()) return;
                  sounds.playClick();
                  setSelectedTile(tile);
                }}
                onCenterClick={() => {
                  if (zoomClickBlocked()) return;
                  setBoardZoomed(false);
                }}
                centerContent={renderCenterContent(true)}
              />
            </div>
          </div>

          {/* Pan hint */}
          <div className="z-30 shrink-0 border-t border-slate-800 bg-slate-900/90 px-3 py-1.5 text-center text-[10px] font-bold text-slate-400">
            按住並拖曳棋盤即可平移；點擊地契查看租金表，點擊骰子可擲骰
          </div>
        </div>
      )}

      {/* MODALS */}
      <PropertyCardModal
        tile={selectedTile}
        propertyState={selectedTile ? propMap[selectedTile.index] : undefined}
        ownerName={selectedOwner?.name}
        ownerInJail={Boolean(selectedOwner?.inJail)}
        currentRent={selectedRentInfo?.rent}
        rentReason={selectedRentInfo?.reason}
        ownsFullSet={selectedOwnsFullSet}
        onClose={() => setSelectedTile(null)}
      />

      <PlayerAssetsModal
        isOpen={showAssetsModal}
        initialPlayerId={focusedAssetPlayerId}
        onClose={() => setShowAssetsModal(false)}
        players={players}
        properties={properties}
        currentTurnPlayerId={room.currentTurnPlayerId}
        currentUserId={currentUser?.id}
        onSelectTile={(tile) => {
          sounds.playClick();
          setSelectedTile(tile);
        }}
      />

      <BuyPropertyModal
        isOpen={showBuyPopup}
        tile={buyTile}
        playerCash={myPlayer?.cash ?? 0}
        loading={actionLoading}
        canBuyNow={canBuyNowFirstLap}
        blockReason={
          canBuyNowFirstLap
            ? undefined
            : "第一個圈不能買地！須先經過起點完成一圈才可購入。"
        }
        onBuy={() => handleAction("buy_property")}
        onPass={() => handleAction("pass_property")}
        onDismiss={() => {
          sounds.playClick();
          setBuyModalDismissed(true);
        }}
      />

      <UseCardModal
        isOpen={showUseCardModal}
        onClose={() => setShowUseCardModal(false)}
        player={myPlayer}
        players={players}
        properties={properties}
        roadblocks={room.roadblocks || []}
        canUseNow={canUseCardNow}
        loading={actionLoading}
        onUse={async (payload) => {
          await handleAction("use_card", payload);
        }}
      />

      <MonsterCardModal
        isOpen={showMonsterModal}
        onClose={() => setShowMonsterModal(false)}
        monsterCards={myPlayer?.monsterCards || 0}
        properties={properties}
        players={players}
        actorName={myPlayer?.name}
        loading={actionLoading}
        onUse={async (tileIndex) => {
          await handleAction("use_monster_card", { tileIndex });
          setShowMonsterModal(false);
        }}
      />

      <CardModal
        card={room.activeCard}
        isCurrentPlayer={isMyTurn}
        onConfirm={() => handleAction("resolve_card")}
        loading={actionLoading}
      />

      <ManagePropertiesModal
        isOpen={showManageModal}
        onClose={() => setShowManageModal(false)}
        player={myPlayer}
        properties={properties}
        bankHouses={room.bankHouses}
        bankHotels={room.bankHotels}
        buildableTileIndex={canBuildOnCurrentTile ? myPlayer?.position : null}
        onAction={handleAction}
      />

      <TradeModal
        isOpen={showTradeModal}
        onClose={() => setShowTradeModal(false)}
        player={myPlayer}
        allPlayers={players}
        properties={properties}
        onTrade={(payload) => handleAction("trade", payload)}
      />

      <RulesModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
      />

      {/* Buy Jail Card Dialog */}
      {showBuyCardDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <h3 className="text-sm font-black text-amber-400">
              向其他玩家購買監獄通行證
            </h3>
            <p className="text-xs text-slate-300">
              會送出購買提議，對方同意後你先收到通行證，再自行使用出獄。價格不能超過 $50。
            </p>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-400">
                選擇持有人:
              </label>
              <select
                value={sellerPlayerId}
                onChange={(e) => setSellerPlayerId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-2 text-xs text-white"
              >
                <option value="">請選擇持有通行證的玩家</option>
                {players
                  .filter((p) => p.id !== myPlayer?.id && p.outOfJailCards > 0)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (持有 {p.outOfJailCards} 張)
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-400">
                購買價格 ($1 ~ $50):
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={buyPriceOffer}
                onChange={(e) =>
                  setBuyPriceOffer(
                    Math.max(1, Math.min(50, Number(e.target.value)))
                  )
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-2 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowBuyCardDialog(false)}
                className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-300"
              >
                取消
              </button>
              <button
                disabled={!sellerPlayerId}
                onClick={async () => {
                  await handleAction("buy_jail_card_from_player", {
                    sellerId: sellerPlayerId,
                    price: buyPriceOffer,
                  });
                  setShowBuyCardDialog(false);
                }}
                className="rounded-xl bg-amber-500 px-4 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                送出購買提議
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Winner Celebration Screen */}
      {room.status === "ended" && room.winnerPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl border-2 border-amber-400 bg-gradient-to-b from-amber-500/20 via-slate-900 to-slate-950 p-6 text-center text-white shadow-2xl shadow-amber-400/20 sm:p-8">
            <Trophy className="mx-auto mb-4 h-20 w-20 animate-bounce text-amber-400" />
            <h2 className="mb-1 text-3xl font-black text-amber-300">
              🎉 遊戲勝利！
            </h2>
            <p className="mb-2 text-lg font-bold text-white">
              {players.find((p) => p.id === room.winnerPlayerId)?.name}{" "}
              榮登大富翁之王！
            </p>
            <p className="mb-2 text-sm font-black text-emerald-400">
              最終總資產：$
              {(assetMap[room.winnerPlayerId]?.netWorth ?? 0).toLocaleString()}
            </p>
            <p className="mb-6 text-xs text-slate-400">
              所有其他對手均已宣告破產！最終霸主誕生！
            </p>

            <button
              onClick={() => {
                localStorage.removeItem("monopoly_room_id");
                window.location.href = "/";
              }}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-3.5 text-sm font-black text-slate-950 shadow-lg transition hover:from-amber-400 hover:to-orange-400"
            >
              返回大廳 / 再玩一局
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
