export interface GlossaryTerm {
  id: string;
  term: string;
  short: string;
  body: string;
  beginner?: string;
}

/** Editable copy for tooltips and the Learn glossary. Not financial advice. */
export const terms: GlossaryTerm[] = [
  {
    id: 'leverage',
    term: 'Leverage',
    short: 'Leverage lets a position be larger than the cash set aside for it. It magnifies both gains and losses.',
    beginner: 'A multiplier. 2× means a 1% price move changes the position by about 2%.',
    body: 'Leverage is a multiplier on a perp. If you set aside 100 of margin at 5×, the position notional is about 500. Profits and losses are calculated on the full notional, so a small price move has a larger effect on your paper account. Higher leverage also moves the estimated liquidation price closer.',
  },
  {
    id: 'margin',
    term: 'Margin',
    short: 'Margin is the paper cash locked to keep a leveraged position open.',
    beginner: 'The amount of your paper account set aside for this trade.',
    body: 'In this simulator, margin is isolated. It is deducted from cash when the position opens and returned, adjusted for profit or loss and fees, when the position closes. Spot meme buys do not use leverage, so the whole spend is the cost of the tokens.',
  },
  {
    id: 'liquidation',
    term: 'Liquidation',
    short: 'Liquidation is a forced close when a leveraged position has lost most of its margin.',
    beginner: 'If price moves far enough against a leveraged trade, the simulator closes it so the loss stays near the margin you set aside.',
    body: 'Chartroom estimates an isolated liquidation price from entry, leverage, and a maintenance buffer. A long liquidates below that price and a short liquidates above it. The figure is a teaching model, not a venue’s live liquidation engine. Spot tokens are not liquidated; they can still fall toward zero.',
  },
  {
    id: 'spread',
    term: 'Spread',
    short: 'The spread is the gap between the best buy price and the best sell price.',
    body: 'This feed publishes a mid price, not a full order book, so Chartroom does not invent a bid/ask spread. Perp market orders fill at the mid. A real market would also charge the spread. Meme spot fills add a configurable slippage estimate instead.',
  },
  {
    id: 'mark-price',
    term: 'Mark price',
    short: 'The mark is a reference price venues use for margin and liquidation. The mid is the latest market midpoint.',
    body: 'Hyperliquid publishes both a mid and a mark. Chartroom fills simulated perp orders at the mid (or your limit). The mark is shown in Pro mode so you can compare the two. They can differ when the market is moving quickly.',
  },
  {
    id: 'funding',
    term: 'Funding',
    short: 'Funding is a periodic payment between longs and shorts so a perp stays near the spot market.',
    body: 'When funding is positive, longs typically pay shorts; when it is negative, shorts pay longs. Chartroom shows the latest published funding rate for study. This simulator does not charge funding.',
  },
  {
    id: 'fees',
    term: 'Fees',
    short: 'Fees are a small charge on the notional of a fill. Taker fills pay more than maker fills in this model.',
    beginner: 'A small paper cost charged when a trade fills. It is subtracted from the account.',
    body: 'Market orders use the taker rate (default 0.045%). Resting limits use the maker rate (default 0.015%). Meme spot trades use their own rate (default 0.10%) plus slippage. You can change the rates in Settings. They are teaching defaults, not a quote from a venue.',
  },
  {
    id: 'stop-loss',
    term: 'Stop-loss',
    short: 'A stop-loss is a price that closes the trade if the market moves against you.',
    beginner: 'A safety exit. If price reaches it, the simulator closes the trade.',
    body: 'A long stop sits below price and a short stop sits above it. Chartroom triggers the stop when price crosses that level, then fills perps at the stop and meme sells at the stop minus slippage. Real markets can gap through a stop and fill worse.',
  },
  {
    id: 'take-profit',
    term: 'Take-profit',
    short: 'A take-profit is a price that closes the trade in your favor if it is reached.',
    beginner: 'A target. If price reaches it, the simulator closes the trade.',
    body: 'A long target sits above price and a short target sits below it. The trigger is a cross of that price. It is a planning tool in this simulator, not a promise that the market will trade there.',
  },
  {
    id: 'candlestick',
    term: 'Candlestick',
    short: 'Each candle packs a period’s open, high, low, and close into a body and wicks.',
    body: 'The body covers the open and close. If the close is above the open, this app draws the body in green; if the close is below, it draws red. Wicks show the high and low. Patterns such as doji or engulfing are labels for those shapes. They describe what already printed. They do not predict the next candle.',
  },
  {
    id: 'notional',
    term: 'Notional',
    short: 'Notional is the full size of a position in currency: price times quantity.',
    body: 'Margin times leverage is approximately the notional. P&L and fees are based on notional, not on the margin alone.',
  },
  {
    id: 'slippage',
    term: 'Slippage',
    short: 'Slippage is the difference between the price you see and the price a fill uses.',
    body: 'Meme buys fill a bit above the shown price and sells a bit below it, using the slippage setting. It stands in for thin liquidity. Perp market orders in this simulator fill at the mid, with no extra slippage.',
  },
];

export function findTerm(id: string): GlossaryTerm | undefined {
  return terms.find((term) => term.id === id);
}
