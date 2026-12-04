export interface Lesson {
  id: string;
  title: string;
  minutes: string;
  body: string[];
}

export const lessons: Lesson[] = [
  {
    id: 'leverage',
    title: 'What leverage changes',
    minutes: '2 min',
    body: [
      'Leverage does not change the direction of a trade. It changes how large the trade is relative to the cash you set aside.',
      'At 1×, a 2% move changes the margin by about 2%. At 10×, that same move changes it by about 20%. The liquidation estimate moves closer as leverage rises.',
      'Chartroom caps leverage for practice and shows the estimate before you submit. Nothing here is a recommendation to use leverage.',
    ],
  },
  {
    id: 'liquidation',
    title: 'How a liquidation estimate works',
    minutes: '2 min',
    body: [
      'An isolated position sets aside a fixed margin. If the loss consumes that margin down to a small maintenance buffer, the simulator closes the trade.',
      'For a long, that price is below your entry. For a short, it is above. The formula used here is a teaching model: entry × (1 ∓ 1/leverage ± maintenance).',
      'A stop-loss can close the trade earlier, at a loss you chose. Without one, the liquidation price is the backstop in this paper account.',
    ],
  },
  {
    id: 'stop-loss',
    title: 'Stops and targets',
    minutes: '2 min',
    body: [
      'A stop-loss is an advance decision: “If price gets here, I’m out.” A take-profit does the same in your favor.',
      'Chartroom triggers them when the live price crosses the level. Perps fill at that level. Meme sells include slippage, because those markets are thin.',
      'A stop is not insurance. In a real market, price can jump past it. The risk panel shows the paper loss if your stop fills, including estimated fees.',
    ],
  },
  {
    id: 'fees',
    title: 'Fees, maker, and taker',
    minutes: '2 min',
    body: [
      'A market order removes liquidity and pays the taker fee. A limit that rests on the book pays the maker fee in this model. If your limit is already marketable, it fills immediately and pays the taker fee.',
      'Fees are charged on notional, not on margin. A high-leverage trade can have a fee that is large relative to the cash you posted.',
      'Defaults are 0.045% taker and 0.015% maker for perps, and 0.10% plus slippage for meme spot. Change them in Settings if you want to practice with different assumptions.',
    ],
  },
  {
    id: 'funding',
    title: 'Funding, without the charge',
    minutes: '2 min',
    body: [
      'Perpetual contracts do not expire. Funding is a transfer between longs and shorts that nudges the perp toward the broader market.',
      'The rate on the chart is the latest figure published by the data source. A positive rate usually means longs pay shorts.',
      'Chartroom does not debit funding. The number is there so you can learn what it is, not so the paper account tracks a venue’s funding engine.',
    ],
  },
  {
    id: 'candles',
    title: 'Reading a candle',
    minutes: '3 min',
    body: [
      'One candle is one stretch of time. The body is the open-to-close range. The wicks are the high and the low.',
      'Green means the close finished above the open. Red means it finished below. Neither color says what the next candle will do.',
      'Turn on pattern labels to practice names such as doji, hammer, engulfing, and morning or evening star. The tooltip is a definition. It is not a trade idea.',
    ],
  },
  {
    id: 'memes',
    title: 'Why meme coins are marked high risk',
    minutes: '2 min',
    body: [
      'New tokens can be created in minutes, with thin liquidity and prices that move many times over in a day. Many go to zero.',
      'Chartroom’s meme tab is paper-only. Buys and sells use your simulated balance, with slippage and a fee, and never a wallet or a purchase link.',
      'There is no leverage on meme trades here. You can still lose the full paper amount you spend if the token’s price collapses.',
    ],
  },
];
