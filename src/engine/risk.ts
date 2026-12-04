import { distanceToLiquidation, liquidationPrice, pnlUsd } from './math';
import type { Side } from './types';

export interface RiskInput {
  kind: 'perp' | 'spot';
  side: Side;
  /** Reference price in USD (mid for a market order, limit price for a limit). */
  price: number;
  fx: number;
  leverage: number;
  /** Account-currency margin (perp) or spend (spot). */
  marginAccount: number;
  stop?: number;
  feeRate: number;
  /** Applied to spot stop fills. Perps pass 0. */
  slippage: number;
  maintenanceRate: number;
  /** Paper equity used as the "% of balance" base. */
  balance: number;
  warnPct: number;
  dangerPct: number;
}

export interface RiskView {
  size: number;
  marginAccount: number;
  marginPct: number;
  notionalUsd: number;
  notionalAccount: number;
  liquidationPrice: number | null;
  liquidationDistancePct: number | null;
  /** Positive number means a loss if the stop fills, including estimated fees. */
  riskAccount: number | null;
  riskPct: number | null;
  openFeeAccount: number;
  closeFeeAccount: number;
  stopSet: boolean;
  stopValid: boolean;
  overWarn: boolean;
  overDanger: boolean;
}

export function assessRisk(input: RiskInput): RiskView {
  const fx = input.fx > 0 ? input.fx : 1;
  const price = input.price;
  const balance = input.balance > 0 ? input.balance : 0;
  const empty: RiskView = {
    size: 0,
    marginAccount: input.marginAccount,
    marginPct: 0,
    notionalUsd: 0,
    notionalAccount: 0,
    liquidationPrice: null,
    liquidationDistancePct: null,
    riskAccount: null,
    riskPct: null,
    openFeeAccount: 0,
    closeFeeAccount: 0,
    stopSet: input.stop !== undefined && Number.isFinite(input.stop),
    stopValid: false,
    overWarn: false,
    overDanger: false,
  };
  if (!(price > 0) || !(input.marginAccount > 0)) return empty;

  let size = 0;
  let notionalUsd = 0;
  let openFeeUsd = 0;
  if (input.kind === 'spot') {
    const spendUsd = input.marginAccount / fx;
    openFeeUsd = spendUsd * input.feeRate;
    const fill = price * (1 + input.slippage);
    const netUsd = spendUsd - openFeeUsd;
    size = fill > 0 ? netUsd / fill : 0;
    notionalUsd = size * fill;
  } else {
    const marginUsd = input.marginAccount / fx;
    notionalUsd = marginUsd * input.leverage;
    size = notionalUsd / price;
    openFeeUsd = notionalUsd * input.feeRate;
  }

  const notionalAccount = notionalUsd * fx;
  const openFeeAccount = openFeeUsd * fx;
  const marginPct = balance > 0 ? input.marginAccount / balance : 0;

  let liq: number | null = null;
  let liqDist: number | null = null;
  if (input.kind === 'perp' && input.leverage > 0) {
    liq = liquidationPrice(price, input.leverage, input.side, input.maintenanceRate);
    liqDist = distanceToLiquidation(price, liq, input.side);
  }

  const stopSet = input.stop !== undefined && Number.isFinite(input.stop) && (input.stop as number) > 0;
  let stopValid = false;
  let riskAccount: number | null = null;
  let closeFeeAccount = 0;
  if (stopSet) {
    const stop = input.stop as number;
    stopValid = input.side === 'long' ? stop < price : stop > price;
    if (stopValid && size > 0) {
      if (input.kind === 'spot') {
        const fill = stop * (1 - input.slippage);
        const grossUsd = size * fill;
        const feeUsd = grossUsd * input.feeRate;
        closeFeeAccount = feeUsd * fx;
        const proceeds = (grossUsd - feeUsd) * fx;
        riskAccount = input.marginAccount - proceeds;
      } else {
        const lossUsd = -pnlUsd(input.side, price, stop, size);
        const closeNotional = size * stop;
        const closeFeeUsd = closeNotional * input.feeRate;
        closeFeeAccount = closeFeeUsd * fx;
        riskAccount = (lossUsd + openFeeUsd + closeFeeUsd) * fx;
      }
    }
  }

  const riskPct = riskAccount !== null && balance > 0 ? riskAccount / balance : null;
  const overWarn = riskPct !== null && riskPct > input.warnPct;
  const overDanger = riskPct !== null && riskPct > input.dangerPct;

  return {
    size,
    marginAccount: input.marginAccount,
    marginPct,
    notionalUsd,
    notionalAccount,
    liquidationPrice: liq,
    liquidationDistancePct: liqDist,
    riskAccount,
    riskPct,
    openFeeAccount,
    closeFeeAccount,
    stopSet,
    stopValid,
    overWarn,
    overDanger,
  };
}
