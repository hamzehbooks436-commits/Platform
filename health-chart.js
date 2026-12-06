const monthLabel = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
const axisLabel = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

function monthIndex(month) {
  const [year, number] = month.split("-").map(Number);
  return year * 12 + number - 1;
}

function formatTick(index) {
  return monthLabel.format(Date.UTC(Math.floor(index / 12), index % 12, 1));
}

export function drawHealthChart(canvas, records, metric) {
  const points = records
    .map(([month, record]) => ({ month: monthIndex(month), value: record.metrics[metric.key] }))
    .filter(point => Number.isFinite(point.value));
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height || !points.length) return;

  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(pixelRatio, pixelRatio);

  const firstMonth = monthIndex(records[0][0]);
  const lastMonth = monthIndex(records.at(-1)[0]);
  const values = points.map(point => point.value);
  const isRating = metric.unit === "/ 5";
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const rawStep = Math.max((maximum - minimum) / 4, metric.step);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = isRating ? 1 : [1, 2, 5, 10].find(size => size * magnitude >= rawStep) * magnitude;
  const bottom = isRating ? 1 : Math.max(0, (Math.floor(minimum / step) - 1) * step);
  const top = isRating ? 5 : (Math.ceil(maximum / step) + 1) * step;

  const left = 46;
  const right = width - 32;
  const upper = 20;
  const lower = height - 37;
  const x = month => firstMonth === lastMonth
    ? (left + right) / 2
    : left + (month - firstMonth) / (lastMonth - firstMonth) * (right - left);
  const y = value => lower - (value - bottom) / (top - bottom) * (lower - upper);

  ctx.font = "12px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillStyle = "#424242";
  ctx.strokeStyle = "#dedede";
  const yTickCount = Math.round((top - bottom) / step);
  for (let tick = 0; tick <= yTickCount; tick++) {
    const value = bottom + tick * step;
    const position = y(value);
    ctx.beginPath();
    ctx.moveTo(left, position);
    ctx.lineTo(right, position);
    ctx.stroke();
    ctx.fillText(axisLabel.format(value), left - 7, position);
  }

  ctx.textAlign = "center";
  const xTickCount = Math.min(lastMonth - firstMonth, Math.max(1, Math.floor((right - left) / 76)));
  for (let tick = 0; tick <= xTickCount; tick++) {
    const month = xTickCount ? Math.round(firstMonth + (lastMonth - firstMonth) * tick / xTickCount) : firstMonth;
    const label = formatTick(month);
    const labelWidth = ctx.measureText(label).width;
    const position = Math.max(labelWidth / 2 + 4, Math.min(width - labelWidth / 2 - 4, x(month)));
    ctx.fillText(label, position, lower + 19);
  }

  ctx.strokeStyle = "#245d82";
  ctx.fillStyle = "#245d82";
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((point, index) => {
    const method = points[index - 1]?.month === point.month - 1 ? "lineTo" : "moveTo";
    ctx[method](x(point.month), y(point.value));
  });
  ctx.stroke();

  for (const point of points) {
    ctx.beginPath();
    ctx.arc(x(point.month), y(point.value), 3.5, 0, 2 * Math.PI);
    ctx.fill();
  }
}
