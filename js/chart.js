function cssSize(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

export function drawCandles(canvas, candles) {
  if (!canvas) return;
  const { ctx, width, height } = cssSize(canvas);
  ctx.clearRect(0, 0, width, height);

  if (!candles || candles.length < 2) return;

  const padX = 12;
  const padY = 16;
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const range = max - min || 1;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const slot = plotW / candles.length;
  const bodyW = Math.max(2, slot * 0.58);

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const y = padY + (plotH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
  }

  candles.forEach((candle, index) => {
    const x = padX + slot * index + slot / 2;
    const yHigh = padY + ((max - candle.high) / range) * plotH;
    const yLow = padY + ((max - candle.low) / range) * plotH;
    const yOpen = padY + ((max - candle.open) / range) * plotH;
    const yClose = padY + ((max - candle.close) / range) * plotH;
    const up = candle.close >= candle.open;
    const color = up ? "#3dd68c" : "#ff5d73";

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, yHigh);
    ctx.lineTo(x, yLow);
    ctx.stroke();

    const top = Math.min(yOpen, yClose);
    const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
    ctx.fillRect(x - bodyW / 2, top, bodyW, bodyH);
  });
}
