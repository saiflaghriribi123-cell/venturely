export const PAIRS = [
  { base: "BTC", name: "Bitcoin" },
  { base: "ETH", name: "Ethereum" },
  { base: "BNB", name: "BNB" },
  { base: "SOL", name: "Solana" },
  { base: "XRP", name: "XRP" },
  { base: "ADA", name: "Cardano" },
  { base: "DOGE", name: "Dogecoin" },
  { base: "TRX", name: "TRON" },
  { base: "AVAX", name: "Avalanche" },
  { base: "LINK", name: "Chainlink" },
  { base: "DOT", name: "Polkadot" },
  { base: "LTC", name: "Litecoin" },
];

export const SYMBOLS = PAIRS.map((pair) => `${pair.base}USDT`);

const REST_HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
];

const WS_HOSTS = [
  "wss://data-stream.binance.vision/stream?streams=",
  "wss://stream.binance.com:9443/stream?streams=",
];

const DEMO_PRICES = {
  BTC: 48320,
  ETH: 1536,
  BNB: 612,
  SOL: 148,
  XRP: 2.14,
  ADA: 0.72,
  DOGE: 0.16,
  TRX: 0.24,
  AVAX: 28.4,
  LINK: 16.8,
  DOT: 5.1,
  LTC: 84,
};

const listeners = new Set();

export const state = {
  coins: {},
  status: "Connecting…",
  statusClass: "warn",
  mode: "live",
  source: "Public Binance market data",
  updatedAt: null,
  ready: false,
};

PAIRS.forEach((pair) => {
  const symbol = `${pair.base}USDT`;
  state.coins[symbol] = {
    symbol,
    base: pair.base,
    name: pair.name,
    price: 0,
    change: 0,
    high: 0,
    low: 0,
    volume: 0,
    series: [],
  };
});

function emit(detail = {}) {
  listeners.forEach((listener) => listener(detail));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setStatus(status, statusClass, extra = {}) {
  state.status = status;
  state.statusClass = statusClass;
  Object.assign(state, extra);
  emit();
}

async function fetchJSON(path) {
  let lastError = new Error("No market host responded");
  for (const host of REST_HOSTS) {
    try {
      const response = await fetch(`${host}${path}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function applyTicker(ticker) {
  const symbol = ticker.symbol || ticker.s;
  const coin = state.coins[symbol];
  if (!coin) return null;
  const price = Number(ticker.lastPrice ?? ticker.c);
  const previous = coin.price;
  coin.price = price;
  coin.change = Number(ticker.priceChangePercent ?? ticker.P);
  coin.high = Number(ticker.highPrice ?? ticker.h);
  coin.low = Number(ticker.lowPrice ?? ticker.l);
  coin.volume = Number(ticker.quoteVolume ?? ticker.q);
  if (coin.series.length) coin.series[coin.series.length - 1] = price;
  state.updatedAt = new Date();
  if (!previous) return null;
  if (price > previous) return "up";
  if (price < previous) return "down";
  return null;
}

export async function fetchKlines(symbol, interval, limit = 60) {
  const rows = await fetchJSON(
    `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&limit=${limit}`
  );
  return rows.map((row) => ({
    time: row[0],
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  }));
}

async function loadInitial() {
  const query = encodeURIComponent(JSON.stringify(SYMBOLS));
  const tickers = await fetchJSON(`/api/v3/ticker/24hr?symbols=${query}`);
  tickers.forEach((ticker) => applyTicker(ticker));

  await Promise.all(
    SYMBOLS.map(async (symbol) => {
      try {
        const candles = await fetchKlines(symbol, "1h", 24);
        state.coins[symbol].series = candles.map((candle) => candle.close);
      } catch {
        const price = state.coins[symbol].price;
        state.coins[symbol].series = [price, price];
      }
    })
  );
}

let socket = null;
let socketHostIndex = 0;
let pollTimer = 0;
let demoTimer = 0;
let reconnectTimer = 0;

function connectSocket() {
  if (state.mode === "demo") return;
  const streams = SYMBOLS.map((symbol) => `${symbol.toLowerCase()}@ticker`).join("/");
  const host = WS_HOSTS[socketHostIndex % WS_HOSTS.length];
  socket = new WebSocket(`${host}${streams}`);

  socket.addEventListener("open", () => {
    setStatus("Live", "live", { mode: "live", source: "Public Binance market data" });
  });

  socket.addEventListener("message", (event) => {
    try {
      const payload = JSON.parse(event.data);
      const tick = payload.data || payload;
      const direction = applyTicker(tick);
      emit({ tick: tick.s, direction });
    } catch {
      /* ignore malformed frames */
    }
  });

  socket.addEventListener("close", () => {
    if (state.mode === "demo") return;
    socketHostIndex += 1;
    setStatus("Reconnecting…", "warn");
    reconnectTimer = window.setTimeout(connectSocket, 2500);
  });

  socket.addEventListener("error", () => {
    socket.close();
  });
}

async function pollREST() {
  if (state.mode === "demo") return;
  if (socket && socket.readyState === WebSocket.OPEN) return;
  try {
    const query = encodeURIComponent(JSON.stringify(SYMBOLS));
    const tickers = await fetchJSON(`/api/v3/ticker/24hr?symbols=${query}`);
    tickers.forEach((ticker) => applyTicker(ticker));
    setStatus("Live · polling", "live");
  } catch {
    setStatus("Reconnecting…", "warn");
  }
}

function startDemo() {
  state.mode = "demo";
  state.source = "Demo feed · public API unreachable";
  PAIRS.forEach((pair) => {
    const coin = state.coins[`${pair.base}USDT`];
    const price = DEMO_PRICES[pair.base];
    const series = [price];
    for (let i = 1; i < 24; i += 1) {
      series.unshift(series[0] * (1 + (Math.random() - 0.5) * 0.03));
    }
    coin.series = series;
    coin.price = price;
    coin.change = (price / series[0] - 1) * 100;
    coin.high = price * 1.03;
    coin.low = price * 0.97;
    coin.volume = 80_000_000 + Math.random() * 900_000_000;
  });
  state.ready = true;
  state.updatedAt = new Date();
  setStatus("Demo mode", "warn");

  demoTimer = window.setInterval(() => {
    Object.values(state.coins).forEach((coin) => {
      if (Math.random() < 0.55) {
        const next = coin.price * (1 + (Math.random() - 0.5) * 0.004);
        applyTicker({
          symbol: coin.symbol,
          lastPrice: next,
          priceChangePercent: coin.change + (next / coin.price - 1) * 100,
          highPrice: Math.max(coin.high, next),
          lowPrice: Math.min(coin.low, next),
          quoteVolume: coin.volume,
        });
      }
    });
    emit();
  }, 1200);
}

export async function startMarket() {
  setStatus("Connecting…", "warn");
  try {
    await loadInitial();
    state.ready = true;
    emit();
    connectSocket();
    pollTimer = window.setInterval(pollREST, 5000);
  } catch {
    startDemo();
  }
}

export function makeDemoCandles(coin, interval) {
  const points = interval === "1d" ? 30 : 48;
  const candles = [];
  let close = coin.series[0] || coin.price;
  for (let i = 0; i < points; i += 1) {
    const open = close;
    close = open * (1 + (Math.random() - 0.5) * 0.02);
    const high = Math.max(open, close) * (1 + Math.random() * 0.008);
    const low = Math.min(open, close) * (1 - Math.random() * 0.008);
    candles.push({ time: Date.now() - (points - i) * 3600000, open, high, low, close, volume: 0 });
  }
  candles[candles.length - 1].close = coin.price;
  return candles;
}

export function stopMarket() {
  window.clearInterval(pollTimer);
  window.clearInterval(demoTimer);
  window.clearTimeout(reconnectTimer);
  if (socket) socket.close();
}
