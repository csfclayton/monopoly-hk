import { BOARD_TILES, COLOR_GROUPS, TileInfo } from "./monopoly-constants";

export interface PropertyState {
  tileIndex: number;
  ownerPlayerId: string | null;
  houses: number;
  hasHotel: boolean;
  isMortgaged: boolean;
}

export function getTile(index: number): TileInfo {
  return BOARD_TILES[index % 40];
}

/**
 * Checks if a player owns all properties in a given group
 */
export function playerOwnsFullGroup(
  group: keyof typeof COLOR_GROUPS,
  playerId: string,
  properties: Record<number, PropertyState>
): boolean {
  const groupTiles = COLOR_GROUPS[group];
  if (!groupTiles) return false;
  return groupTiles.every(
    (tileIdx) => properties[tileIdx]?.ownerPlayerId === playerId
  );
}

/**
 * Computes rent for landing on a property
 */
export function calculateRent(
  tileIndex: number,
  properties: Record<number, PropertyState>,
  diceTotal: number = 7,
  multiplier: number = 1
): { rent: number; ownerId: string | null; reason: string } {
  const tile = getTile(tileIndex);
  const prop = properties[tileIndex];

  if (!prop || !prop.ownerPlayerId) {
    return { rent: 0, ownerId: null, reason: "未被購買" };
  }

  if (prop.isMortgaged) {
    return { rent: 0, ownerId: prop.ownerPlayerId, reason: "物業已抵押，不收租金" };
  }

  const ownerId = prop.ownerPlayerId;

  // Station
  if (tile.type === "station") {
    const stationIndices = COLOR_GROUPS.station;
    const ownedCount = stationIndices.filter(
      (idx) => properties[idx]?.ownerPlayerId === ownerId
    ).length;
    const rentRates = [25, 50, 100, 200];
    const baseRent = rentRates[Math.min(ownedCount - 1, 3)] || 25;
    const finalRent = baseRent * multiplier;
    return {
      rent: finalRent,
      ownerId,
      reason: `擁有 ${ownedCount} 個火車站 (租金 $${finalRent}${multiplier > 1 ? `，機會翻倍 x${multiplier}` : ""})`,
    };
  }

  // Utility
  if (tile.type === "utility") {
    const utilityIndices = COLOR_GROUPS.utility;
    const ownedCount = utilityIndices.filter(
      (idx) => properties[idx]?.ownerPlayerId === ownerId
    ).length;
    const factor = ownedCount >= 2 ? 10 : 4;
    const finalFactor = multiplier > 1 ? multiplier : factor;
    const finalRent = diceTotal * finalFactor;
    return {
      rent: finalRent,
      ownerId,
      reason: `公用事業 (${ownedCount === 2 ? "擁有全部" : "擁有1間"}，骰子 ${diceTotal} x ${finalFactor} = $${finalRent})`,
    };
  }

  // Street property
  if (tile.type === "property" && tile.rent && tile.group) {
    if (prop.hasHotel) {
      return {
        rent: tile.rent[5] * multiplier,
        ownerId,
        reason: `酒店租金 $${tile.rent[5] * multiplier}`,
      };
    }
    if (prop.houses > 0) {
      return {
        rent: tile.rent[prop.houses] * multiplier,
        ownerId,
        reason: `${prop.houses} 間房屋租金 $${tile.rent[prop.houses] * multiplier}`,
      };
    }

    // 0 houses: check full set
    const ownsSet = playerOwnsFullGroup(tile.group, ownerId, properties);
    if (ownsSet) {
      return {
        rent: tile.rent[0] * 2 * multiplier,
        ownerId,
        reason: `擁有同色系全套物業，基礎租金翻倍: $${tile.rent[0] * 2 * multiplier}`,
      };
    }

    return {
      rent: tile.rent[0] * multiplier,
      ownerId,
      reason: `空地租金 $${tile.rent[0] * multiplier}`,
    };
  }

  return { rent: 0, ownerId: null, reason: "不收租" };
}

/**
 * Calculates how much cash unmortgaging costs
 * "解押時需繳付的費用為：抵押時所獲取得款項，額外加上10%利息，如尾不足1元，亦作1元計。"
 */
export function getUnmortgageCost(mortgageValue: number): number {
  return Math.ceil(mortgageValue * 1.1);
}

/**
 * Calculates transfer fee for mortgaged property acquired via bankruptcy:
 * "對手對抵押的地須繳付10%利息作轉手費"
 */
export function getTransferFee(mortgageValue: number): number {
  return Math.ceil(mortgageValue * 0.1);
}

/**
 * Checks if a step crossed GO
 */
export function didPassGo(fromPos: number, toPos: number): boolean {
  return toPos < fromPos || toPos === 0;
}

export interface OwnedPropertySummary {
  tile: TileInfo;
  state: PropertyState;
  currentRent: number;
  landNetValue: number;
  buildingValue: number;
}

export interface PlayerAssetSummary {
  playerId: string;
  cash: number;
  landValue: number;
  buildingValue: number;
  netWorth: number;
  liquidValue: number;
  propertyCount: number;
  mortgagedCount: number;
  houseCount: number;
  hotelCount: number;
  monopolyGroups: string[];
  ownedProperties: OwnedPropertySummary[];
}

/**
 * Computes real-time net worth and detailed asset breakdown for a player.
 */
export function calculatePlayerAssets(
  player: { id: string; cash: number; isBankrupt?: boolean },
  properties: PropertyState[]
): PlayerAssetSummary {
  const propMap: Record<number, PropertyState> = {};
  for (const p of properties) {
    propMap[p.tileIndex] = p;
  }

  const ownedStates = properties
    .filter((p) => p.ownerPlayerId === player.id)
    .sort((a, b) => a.tileIndex - b.tileIndex);

  let landValue = 0;
  let buildingValue = 0;
  let liquidExtra = 0;
  let mortgagedCount = 0;
  let houseCount = 0;
  let hotelCount = 0;

  const ownedProperties: OwnedPropertySummary[] = ownedStates.map((state) => {
    const tile = getTile(state.tileIndex);
    const price = tile.price || 0;
    const mortgageVal = tile.mortgage || Math.floor(price / 2);
    const houseCost = tile.houseCost || 0;

    let tileLandNet = 0;
    if (state.isMortgaged) {
      mortgagedCount += 1;
      // Equity remaining on mortgaged land is half price
      tileLandNet = Math.max(0, price - mortgageVal);
    } else {
      tileLandNet = price;
      liquidExtra += mortgageVal;
    }
    landValue += tileLandNet;

    let tileBuildingVal = 0;
    if (state.hasHotel) {
      hotelCount += 1;
      tileBuildingVal = houseCost * 5;
      liquidExtra += Math.floor(houseCost / 2) * 5;
    } else if (state.houses > 0) {
      houseCount += state.houses;
      tileBuildingVal = houseCost * state.houses;
      liquidExtra += Math.floor(houseCost / 2) * state.houses;
    }
    buildingValue += tileBuildingVal;

    const { rent } = calculateRent(state.tileIndex, propMap, 7);

    return {
      tile,
      state,
      currentRent: rent,
      landNetValue: tileLandNet,
      buildingValue: tileBuildingVal,
    };
  });

  const monopolyGroups: string[] = [];
  for (const group of Object.keys(COLOR_GROUPS) as Array<keyof typeof COLOR_GROUPS>) {
    if (group === "station" || group === "utility") continue;
    if (playerOwnsFullGroup(group, player.id, propMap)) {
      monopolyGroups.push(group);
    }
  }

  const cash = player.isBankrupt ? 0 : player.cash;
  const netWorth = player.isBankrupt ? 0 : cash + landValue + buildingValue;
  const liquidValue = player.isBankrupt ? 0 : cash + liquidExtra;

  return {
    playerId: player.id,
    cash,
    landValue,
    buildingValue,
    netWorth,
    liquidValue,
    propertyCount: ownedStates.length,
    mortgagedCount,
    houseCount,
    hotelCount,
    monopolyGroups,
    ownedProperties,
  };
}
