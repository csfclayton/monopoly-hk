"use client";

import React from "react";
import { X, BookOpen, CheckCircle2 } from "lucide-react";

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function RulesModal({ isOpen, onClose }: RulesModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-xl max-h-[90vh] bg-slate-900 border border-slate-700 text-white rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-800/80">
          <h2 className="text-lg font-black flex items-center gap-2 text-amber-400">
            <BookOpen className="w-5 h-5" />
            經典大富翁遊戲規則說明
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300 leading-relaxed">
          {/* Preparation */}
          <div className="bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 space-y-2">
            <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              1. 遊戲預備
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-300">
              <li>每位玩家揀選棋子一枚，置於起點 (GO)。</li>
              <li>銀行提供限定資源：<strong>32 間房屋</strong> 與 <strong>12 間酒店</strong>。</li>
              <li>棋盤中央設有 <strong>16 張公益福利卡</strong> 及 <strong>16 張機會卡</strong>。</li>
              <li>
                開始時各玩家擲兩粒骰，<strong>總和最大者先開始遊戲</strong>，其後<strong>順加入房間先後次序</strong>輪流進行。
              </li>
            </ul>
          </div>

          {/* Special House Rules */}
          <div className="bg-lime-950/30 p-3.5 rounded-2xl border border-lime-500/40 space-y-2">
            <h3 className="text-sm font-black text-lime-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-lime-400" />
              2. 本局特別規則（必讀）
            </h3>
            <ul className="list-disc list-inside space-y-1.5 text-slate-200">
              <li>
                <strong className="text-amber-300">第一個圈不能買地</strong>：
                開局後須先經過起點完成一圈，才可購入土地。首圈踏中無主地只能跳過。
              </li>
              <li>
                <strong className="text-amber-300">第一次買地不能起屋</strong>：
                剛購入的土地當回合不可起樓；日後<strong>再次踏中自己已買的地方</strong>，才可起一層樓。
              </li>
              <li>
                <strong className="text-lime-300">🦖 怪獸咭（機會卡新增第 17 張）</strong>：
                抽到時可<strong>暫時收藏</strong>，到<strong>自己回合開始時（擲骰之前）</strong>使用，
                即可拆掉<strong>地圖上任何一間屋</strong>（酒店視為 4 間屋，逐間計算），
                <strong className="text-rose-300">業主不獲任何賠償</strong>。
              </li>
              <li>
                <strong className="text-amber-300">棋子不能同時踏在同一格</strong>：
                如有玩家到達已有棋子的格位，<strong>原本停留的棋子會被推前一格</strong>；
                若被推到的格已被買下（且未抵押），該玩家須<strong>照價交租</strong>
                （現金不足會自動拆樓、抵押，仍不足即破產）。監獄格豁免。
              </li>
              <li>
                <strong className="text-amber-300">棋盤放大</strong>：
                點擊棋盤中央可放大至<strong>原大小 300%</strong>，以拖曳捲動平移查看細節；
                放大時圖案與地名會按比例縮小以適應棋格。
              </li>
            </ul>
          </div>

          {/* Gameplay */}
          <div className="bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 space-y-2">
            <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              3. 遊戲進行與格位規則
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-300">
              <li>擲兩粒骰，按點數總和順時針前進。若擲出孖骰可多走一回合；<strong>若連續擲出三次孖骰，必須把棋放進監獄</strong>！</li>
              <li><strong>起點 (GO)</strong>：經過或停留起點時，銀行向玩家支付 $200。</li>
              <li><strong>機會 / 公益福利</strong>：抽一張卡並照指示執行。</li>
              <li><strong>入息稅</strong>：到達入息稅，繳付 $200。</li>
              <li><strong>未被購買的土地</strong>：可選擇付錢購買或放棄。</li>
              <li><strong>已購買且未抵押土地</strong>：按地契價目交租。</li>
              <li><strong>探訪監獄 (Just Visiting) / 免費泊車</strong>：無事發生。</li>
            </ul>
          </div>

          {/* Jail Rules */}
          <div className="bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 space-y-2">
            <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              4. 入獄與出獄方法
            </h3>
            <p className="text-slate-400">
              因「前往入獄」、抽中「即時入獄」咭或三次孖骰入獄者，途經起點<strong>不能領取 $200</strong>（如經起點後抽機會卡入獄則可領取）。
            </p>
            <div className="bg-slate-900/80 p-2.5 rounded-xl border border-slate-700 space-y-1">
              <div className="font-bold text-white">出獄的三個方法：</div>
              <ol className="list-decimal list-inside space-y-0.5 text-slate-300">
                <li>在擲骰前使用<strong>監獄通行證</strong>（可向其他玩家購買，<strong>成交價不得超過 $50</strong>）。</li>
                <li>回合擲骰時<strong>擲到孖骰</strong>（立即出獄並前進所擲點數）。</li>
                <li>在擲骰之前<strong>支付 $50 給銀行</strong>。</li>
              </ol>
              <div className="text-rose-400 font-semibold mt-1">
                ※ 若在第三次擲骰後仍無法離開監獄，則必須付銀行 $50 並即時出獄，依該次擲出點數移動！
              </div>
            </div>
          </div>

          {/* New Function Cards */}
          <div className="bg-fuchsia-950/25 p-3.5 rounded-2xl border border-fuchsia-500/40 space-y-2">
            <h3 className="text-sm font-black text-fuchsia-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-fuchsia-400" />
              5. 功能咭牌（機會卡新增，可暫時收藏）
            </h3>
            <p className="text-[11px] text-slate-300">
              除監獄通行證外，所有收藏咭<strong className="text-amber-300">只可於自己回合擲骰之前使用</strong>；
              資產總覽只會顯示各玩家<strong>持有咭牌張數</strong>，咭牌名稱保密。
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-200">
              <li><strong className="text-rose-300">🌪️ 天災咭</strong>：抽中即時生效，隨機選中一種顏色的街道，該整條路段所有房屋全部清除。</li>
              <li><strong className="text-emerald-300">⚖️ 均富咭</strong>：抽中即時生效，強制將所有玩家現金集中後平均分配。</li>
              <li><strong className="text-amber-300">🪙 均貧咭</strong>：可保留，擲骰前使用；揀任何一位玩家，將其所有現金平均分給所有玩家。</li>
              <li><strong className="text-orange-300">🚧 路障咭（4 張）</strong>：可保留，擲骰前放到棋盤任何一格；其他玩家經過即強制停留，並照擲骰前行一樣抽咭／付款／起屋／買地／入獄處理（觸發後消耗，放置者本人不受影響）。</li>
              <li><strong className="text-fuchsia-300">🎭 嫁禍咭（2 張）</strong>：被動咭。當被罰入獄、付地租、繳費或被均貧咭指定時，可選任何一位玩家代替受罰。</li>
              <li><strong className="text-sky-300">🔄 轉移換位咭（2 張）</strong>：可保留，擲骰前與任何一位玩家即時交換位置。</li>
              <li><strong className="text-yellow-200">👼 天使咭</strong>：可保留，擲骰前指定一整條同色路段，該路段所有房屋免費加蓋一級（4 屋升酒店）。</li>
              <li><strong className="text-slate-200">🥷 搶奪咭</strong>：可保留，擲骰前直接搶走任何玩家隨機一張收藏咭。</li>
              <li><strong className="text-indigo-300">🕵️ 陷害咭</strong>：可保留，擲骰前使指定對手直接坐牢；<strong>其坐牢期間不能收取任何租金</strong>。</li>
              <li><strong className="text-emerald-200">🐢 烏龜咭</strong>：可保留，擲骰前使指定玩家連續 3 回合只能走 1 步。</li>
              <li><strong className="text-lime-300">🦖 怪獸咭</strong>：可保留，擲骰前拆掉地圖上任何一間屋，業主不獲賠償。</li>
            </ul>
          </div>

          {/* Extra Rules */}
          <div className="bg-sky-950/25 p-3.5 rounded-2xl border border-sky-500/40 space-y-2">
            <h3 className="text-sm font-black text-sky-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-sky-400" />
              6. 新增規則
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-200">
              <li><strong className="text-amber-300">踏中「探監」要付 $50</strong>：停留於探訪監獄格時，須付 $50 給每位正在坐監的玩家。</li>
              <li><strong className="text-emerald-300">已取消可建房屋及酒店上限</strong>：不再受限於 32 間樓與 12 間酒店，銀行物資無限供應（計數器只作統計）。</li>
              <li><strong className="text-amber-300">坐牢期間不能收租</strong>：任何業主在監獄中時，其物業暫不收取租金。</li>
            </ul>
          </div>

          {/* Building & Demolishing */}
          <div className="bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 space-y-2">
            <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              7. 起樓、拆樓與抵押
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-300">
              <li><strong>起樓</strong>：踏中自己已買地方可起一層樓（或已集齊同組色系）。最高 4 間房屋，之後可升級為 1 間酒店。</li>
              <li><strong>拆樓</strong>：玩家在有需要資金時可拆屋，<strong>拆屋收回房價的一半金錢</strong>。</li>
              <li><strong>抵押</strong>：抵押地契需強制清拆該地全部建築物並回收半價，再向銀行領取抵押金。<strong>抵押狀態中不可收租</strong>。</li>
              <li>
                <strong>解押</strong>：繳付抵押金外加 <strong>10% 利息</strong>（如尾數不足 1 元亦作 1 元計）。
              </li>
            </ul>
          </div>

          {/* Bankruptcy & Victory */}
          <div className="bg-slate-800/60 p-3.5 rounded-2xl border border-slate-700/60 space-y-2">
            <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              8. 破產與勝出遊戲
            </h3>
            <ul className="list-disc list-inside space-y-1 text-slate-300">
              <li><strong>破產</strong>：當玩家拆樓、押地後仍無足夠資金繳清債務時，即告破產淘汰。</li>
              <li>
                <strong>破產予對手</strong>：該對手接管全部資產。對手對接管的抵押土地<strong>須繳付 10% 利息作轉手費</strong>，並可即時付押價解押；若不即時解押，日後解押時需另付 10% 利息。
              </li>
              <li><strong>破產予銀行</strong>：所有物業與地契資產全數歸還銀行，重置為無主狀態。</li>
              <li><strong>勝出遊戲</strong>：當所有其他玩家破產淘汰後，<strong>餘下的唯一玩家即為最後贏家</strong>！</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 text-center">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl transition text-xs shadow-md"
          >
            我瞭解了，開始遊玩
          </button>
        </div>
      </div>
    </div>
  );
}
