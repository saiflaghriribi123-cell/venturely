# Venturely

Live crypto market dashboard for tracking USDT pairs, starring a watchlist, and opening candlestick charts — all in the browser.

Venturely started as a small Binance price board. This version is a complete, recruiter-ready front end: semantic HTML, resilient public-market data, keyboard support, and a layout that works on phones and desktops.

## Features

- Live prices for 12 major USDT pairs, with websocket streaming and REST polling as backup
- Market snapshot cards for Bitcoin, Ethereum, the top gainer, and the volume leader
- Search, best / worst 24h ranking, sortable columns, and a local watchlist
- Pair detail dialog with 15m / 1h / 4h / 1d candlesticks
- Demo feed if the public API cannot be reached, clearly labeled in the UI
- Accessible controls, skip link, visible focus, and reduced-motion support
- No API keys, no account, no backend

## Tech stack

- HTML5, modern CSS, and vanilla JavaScript modules
- [Binance public market data](https://github.com/binance/binance-spot-api-docs) (`data-api.binance.vision` with `api.binance.com` as fallback)
- `localStorage` for the watchlist

## Folder structure

```text
venturely/
├── index.html          # App shell, SEO tags, dialog markup
├── css/style.css       # Layout, theme, responsive rules
├── js/app.js           # UI rendering and interactions
├── js/market.js        # REST, websocket, polling, demo feed
├── js/chart.js         # Candlestick canvas renderer
├── js/format.js        # Price, percent, and sparkline helpers
├── favicon.svg
├── package.json        # Local static server scripts
├── LICENSE
└── README.md
```

## Quick start

Clone the repo and serve the folder. ES modules need HTTP, so opening `index.html` as a file will not load the scripts.

```bash
git clone https://github.com/saiflaghriribi123-cell/venturely.git
cd venturely
npm start
```

Then open [http://localhost:4173](http://localhost:4173).

You can also run:

```bash
python3 -m http.server 4173
```

No install step is required beyond a static file server.

## Using the dashboard

1. Wait for the status pill to switch to **Live**.
2. Search or filter the table, then click a pair to open its chart.
3. Star pairs to build a watchlist. It stays in this browser.
4. Press `/` to jump to search.

## Data and disclaimer

Prices come from Binance public endpoints. Venturely is a portfolio demonstration, not a trading product, and it is not financial advice.

## License

MIT
