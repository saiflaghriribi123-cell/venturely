import { drawCandles } from "./chart.js";
import { formatPct, formatPrice, formatTime, formatVol, sparkSVG } from "./format.js";
import {
  fetchKlines,
  makeDemoCandles,
  startMarket,
  state,
  subscribe,
} from "./market.js";

const $ = (id) => document.getElementById(id);

const rowsEl = $("rows");
const cardsEl = $("market-cards");
const emptyEl = $("empty");
const tableWrap = $("table-wrap");
const modal = $("modal");
const canvas = $("m-chart");
const nav = $("site-nav");
const menuToggle = $("menu-toggle");

const FAV_KEY = "venturely-favs";

let tab = "all";
let query = "";
let sortKey = "vol";
let sortDir = "desc";
let currentModal = null;
let currentInterval = "1h";
let currentCandles = [];
let rowMap = {};
let favs = loadFavs();

function loadFavs() {
  try {
    return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveFavs() {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));
  } catch {
    /* storage may be unavailable */
  }
}

function coins() {
  return Object.values(state.coins);
}

function getList() {
  const needle = query.trim().toLowerCase();
  let list = coins().filter((coin) => {
    if (!needle) return true;
    return `${coin.base} ${coin.name}`.toLowerCase().includes(needle);
  });

  if (tab === "favs") list = list.filter((coin) => favs.has(coin.symbol));

  const direction = sortDir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    if (sortKey === "name") return a.base.localeCompare(b.base) * direction;
    return ((a[sortKey] ?? 0) - (b[sortKey] ?? 0)) * direction;
  });
  return list;
}

function setStatus() {
  $("status").className = `status ${state.statusClass || ""}`.trim();
  $("status-text").textContent = state.status;
  $("source-note").textContent = state.source;
}

function updatePulse() {
  const live = coins().filter((coin) => coin.price > 0);
  const up = live.filter((coin) => coin.change >= 0).length;
  const down = live.length - up;
  $("pulse-up").textContent = live.length ? String(up) : "—";
  $("pulse-down").textContent = live.length ? String(down) : "—";
  $("pulse-time").textContent = formatTime(state.updatedAt);
  $("pulse-title").textContent = live.length
    ? up >= down
      ? "Buyers have the broader tape"
      : "Sellers are leading the session"
    : "Waiting for the first ticks";
}

function setStat(valueId, changeId, price, change) {
  $(valueId).textContent = price;
  const changeEl = $(changeId);
  if (change === null) return;
  changeEl.textContent = formatPct(change);
  changeEl.className = change >= 0 ? "up" : "down";
}

function updateStats() {
  const live = coins().filter((coin) => coin.price > 0);
  if (!live.length) return;

  const btc = state.coins.BTCUSDT;
  const eth = state.coins.ETHUSDT;
  setStat("s-btc", "s-btc-c", `$${formatPrice(btc.price)}`, btc.change);
  setStat("s-eth", "s-eth-c", `$${formatPrice(eth.price)}`, eth.change);

  const gainer = [...live].sort((a, b) => b.change - a.change)[0];
  $("s-gain").textContent = gainer.base;
  $("s-gain-c").textContent = `$${formatPrice(gainer.price)} · ${formatPct(gainer.change)}`;
  $("s-gain-c").className = gainer.change >= 0 ? "up" : "down";

  const volume = [...live].sort((a, b) => b.volume - a.volume)[0];
  $("s-vol").textContent = `${volume.base}/USDT`;
  $("s-vol-c").textContent = `$${formatVol(volume.volume)}`;
}

function updateTicker() {
  const items = coins()
    .filter((coin) => coin.price > 0)
    .map(
      (coin) =>
        `<span class="ticker-item"><span>${coin.base}</span><strong>$${formatPrice(coin.price)}</strong><span class="${coin.change >= 0 ? "up" : "down"}">${formatPct(coin.change)}</span></span>`
    )
    .join("");
  $("ticker-track").innerHTML = items + items;
}

function starButton(coin) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `star${favs.has(coin.symbol) ? " on" : ""}`;
  button.textContent = favs.has(coin.symbol) ? "★" : "☆";
  button.setAttribute("aria-pressed", String(favs.has(coin.symbol)));
  button.setAttribute("aria-label", `Toggle watchlist for ${coin.name}`);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleFav(coin.symbol);
  });
  return button;
}

function toggleFav(symbol) {
  if (favs.has(symbol)) favs.delete(symbol);
  else favs.add(symbol);
  saveFavs();
  renderBoard();
  if (currentModal === symbol) syncModalFav();
}

function pairCell(coin) {
  const wrap = document.createElement("div");
  wrap.className = "pair";
  wrap.innerHTML = `<span class="coin-avatar"></span><div><div class="pair-line"><strong></strong><small>/USDT</small></div><span class="nm"></span></div>`;
  wrap.querySelector(".coin-avatar").textContent = coin.base.slice(0, 3);
  wrap.querySelector("strong").textContent = coin.base;
  wrap.querySelector(".nm").textContent = coin.name;
  return wrap;
}

function renderTable(list) {
  rowsEl.innerHTML = "";
  rowMap = {};

  list.forEach((coin) => {
    const tr = document.createElement("tr");
    tr.tabIndex = 0;
    tr.dataset.symbol = coin.symbol;
    tr.setAttribute("aria-label", `${coin.name} ${formatPrice(coin.price)} USDT`);

    const starTd = document.createElement("td");
    starTd.appendChild(starButton(coin));

    const pairTd = document.createElement("td");
    pairTd.appendChild(pairCell(coin));

    const priceTd = document.createElement("td");
    priceTd.className = "r price-cell";

    const changeTd = document.createElement("td");
    changeTd.className = "r";
    const pill = document.createElement("span");
    changeTd.appendChild(pill);

    const highTd = document.createElement("td");
    highTd.className = "r hide-m mono";
    const lowTd = document.createElement("td");
    lowTd.className = "r hide-m mono";
    const volTd = document.createElement("td");
    volTd.className = "r hide-m mono";
    const sparkTd = document.createElement("td");
    sparkTd.className = "hide-s";
    const spark = document.createElement("div");
    spark.className = "spark";
    sparkTd.appendChild(spark);

    tr.append(starTd, pairTd, priceTd, changeTd, highTd, lowTd, volTd, sparkTd);
    tr.addEventListener("click", () => openModal(coin.symbol));
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openModal(coin.symbol);
      }
    });
    rowsEl.appendChild(tr);
    rowMap[coin.symbol] = { price: priceTd, pill, high: highTd, low: lowTd, vol: volTd, spark };
    paintRow(coin.symbol);
  });
}

function renderCards(list) {
  cardsEl.innerHTML = "";
  list.forEach((coin) => {
    const card = document.createElement("div");
    card.className = "market-card";
    card.dataset.symbol = coin.symbol;
    card.appendChild(starButton(coin));

    const open = document.createElement("button");
    open.type = "button";
    open.className = "market-card-main";
    open.innerHTML = `<span class="coin-avatar"></span><span class="card-meta"><strong></strong><small class="nm"></small></span><span class="r"><strong class="price-cell"></strong><span class="pill"></span></span>`;
    open.querySelector(".coin-avatar").textContent = coin.base.slice(0, 3);
    open.querySelector(".card-meta strong").textContent = coin.base;
    open.querySelector(".nm").textContent = coin.name;
    open.querySelector(".price-cell").textContent = `$${formatPrice(coin.price)}`;
    const pill = open.querySelector(".pill");
    pill.textContent = formatPct(coin.change);
    pill.className = `pill ${coin.change >= 0 ? "up" : "down"}`;
    open.addEventListener("click", () => openModal(coin.symbol));
    card.appendChild(open);
    cardsEl.appendChild(card);
  });
}

function paintRow(symbol, direction) {
  const row = rowMap[symbol];
  const coin = state.coins[symbol];
  if (!row || !coin) return;
  row.price.textContent = formatPrice(coin.price);
  row.price.className = `r price-cell${direction ? ` ${direction} flash-${direction}` : ""}`;
  if (direction) {
    window.setTimeout(() => {
      row.price.classList.remove("up", "down", "flash-up", "flash-down");
    }, 900);
  }
  row.pill.textContent = formatPct(coin.change);
  row.pill.className = `pill ${coin.change >= 0 ? "up" : "down"}`;
  row.high.textContent = formatPrice(coin.high);
  row.low.textContent = formatPrice(coin.low);
  row.vol.textContent = formatVol(coin.volume);
  row.spark.innerHTML = sparkSVG(coin.series, coin.change >= 0);
}

function renderBoard() {
  tableWrap.classList.toggle("is-loading", !state.ready);
  const list = getList();
  renderTable(list);
  renderCards(list);
  emptyEl.hidden = list.length > 0 || !state.ready;
  emptyEl.textContent =
    tab === "favs" ? "Star a pair to build your watchlist." : "No markets match that filter.";
  cardsEl.hidden = list.length === 0;
  if (!list.length && state.ready) {
    cardsEl.hidden = false;
    cardsEl.innerHTML = "";
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = emptyEl.textContent;
    cardsEl.appendChild(note);
  }
}

function syncModalFav() {
  const on = favs.has(currentModal);
  $("m-fav").classList.toggle("on", on);
  $("m-fav").textContent = on ? "★" : "☆";
  $("m-fav").setAttribute("aria-pressed", String(on));
}

function updateModalPrice() {
  const coin = state.coins[currentModal];
  if (!coin) return;
  $("m-price").textContent = `$${formatPrice(coin.price)}`;
  $("m-change").textContent = `${formatPct(coin.change)} (24h)`;
  $("m-change").className = coin.change >= 0 ? "up" : "down";
}

function paintModalStats(candles) {
  const stats = $("m-stats");
  stats.innerHTML = "";
  if (!candles.length) return;
  const high = Math.max(...candles.map((candle) => candle.high));
  const low = Math.min(...candles.map((candle) => candle.low));
  const open = candles[0].open;
  const close = candles[candles.length - 1].close;
  [
    ["Open", open],
    ["High", high],
    ["Low", low],
    ["Close", close],
  ].forEach(([label, value]) => {
    const box = document.createElement("div");
    const small = document.createElement("small");
    small.textContent = `${label} (${currentInterval})`;
    const strong = document.createElement("b");
    strong.textContent = `$${formatPrice(value)}`;
    box.append(small, strong);
    stats.appendChild(box);
  });
}

async function loadModalChart() {
  const coin = state.coins[currentModal];
  if (!coin) return;
  $("chart-empty").hidden = true;
  try {
    currentCandles =
      state.mode === "demo"
        ? makeDemoCandles(coin, currentInterval)
        : await fetchKlines(coin.symbol, currentInterval, 60);
  } catch {
    currentCandles = makeDemoCandles(coin, currentInterval);
  }
  if (!currentModal) return;
  if (!currentCandles.length) {
    $("chart-empty").hidden = false;
    return;
  }
  drawCandles(canvas, currentCandles);
  paintModalStats(currentCandles);
}

function openModal(symbol) {
  const coin = state.coins[symbol];
  currentModal = symbol;
  currentInterval = "1h";
  document.querySelectorAll("#intervals button").forEach((button) => {
    button.classList.toggle("active", button.dataset.int === "1h");
  });
  $("m-pair").textContent = `${coin.base}/USDT`;
  $("m-title").textContent = coin.name;
  syncModalFav();
  updateModalPrice();
  modal.showModal();
  loadModalChart();
}

function refreshLiveBits(detail) {
  updateStats();
  updatePulse();
  updateTicker();
  if (detail?.tick && rowMap[detail.tick]) paintRow(detail.tick, detail.direction);
  if (currentModal) updateModalPrice();
}

function bindEvents() {
  document.querySelectorAll("#tabs .tab").forEach((button) => {
    button.addEventListener("click", () => {
      tab = button.dataset.tab;
      document.querySelectorAll("#tabs .tab").forEach((item) => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", String(active));
      });
      if (tab === "gainers") {
        sortKey = "change";
        sortDir = "desc";
      } else if (tab === "losers") {
        sortKey = "change";
        sortDir = "asc";
      } else {
        sortKey = "vol";
        sortDir = "desc";
      }
      renderBoard();
    });
  });

  $("search").addEventListener("input", (event) => {
    query = event.target.value;
    renderBoard();
  });

  document.querySelectorAll(".sort").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      if (sortKey === key) sortDir = sortDir === "desc" ? "asc" : "desc";
      else {
        sortKey = key;
        sortDir = key === "name" ? "asc" : "desc";
      }
      document.querySelectorAll(".sort").forEach((item) => item.removeAttribute("aria-sort"));
      button.setAttribute("aria-sort", sortDir === "asc" ? "ascending" : "descending");
      renderBoard();
    });
  });

  document.querySelectorAll("#intervals button").forEach((button) => {
    button.addEventListener("click", () => {
      currentInterval = button.dataset.int;
      document.querySelectorAll("#intervals button").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
      loadModalChart();
    });
  });

  $("m-close").addEventListener("click", () => modal.close());
  $("m-fav").addEventListener("click", () => {
    if (currentModal) toggleFav(currentModal);
  });
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
  modal.addEventListener("close", () => {
    currentModal = null;
    currentCandles = [];
  });

  menuToggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      const nextTab = link.dataset.openTab;
      if (nextTab) {
        const tabButton = document.querySelector(`#tabs .tab[data-tab="${nextTab}"]`);
        tabButton?.click();
      }
      nav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && document.activeElement !== $("search")) {
      event.preventDefault();
      $("search").focus();
    }
  });

  window.addEventListener("resize", () => {
    if (currentModal && currentCandles.length) drawCandles(canvas, currentCandles);
  });
}

function init() {
  bindEvents();
  tableWrap.classList.add("is-loading");
  subscribe((detail) => {
    setStatus();
    if (!state.ready) return;
    if (!rowsEl.children.length || tab !== "all" || query) renderBoard();
    else if (detail?.tick) refreshLiveBits(detail);
    else {
      Object.keys(rowMap).forEach((symbol) => paintRow(symbol));
      renderCards(getList());
      refreshLiveBits();
    }
    updateStats();
    updatePulse();
    updateTicker();
  });
  startMarket().then(() => {
    renderBoard();
    updateStats();
    updatePulse();
    updateTicker();
  });
}

init();
