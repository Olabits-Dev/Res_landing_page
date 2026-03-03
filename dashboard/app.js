const $ = (sel) => document.querySelector(sel);

const sidebar = document.querySelector(".sidebar");
const sidebarToggle = $("#sidebarToggle");
const periodSelect = $("#periodSelect");
const statusFilter = $("#statusFilter");
const sortSelect = $("#sortSelect");
const searchInput = $("#searchInput");
const exportBtn = $("#exportBtn");

const kpiRevenue = $("#kpiRevenue");
const kpiOrders = $("#kpiOrders");
const kpiAov = $("#kpiAov");
const kpiLowStock = $("#kpiLowStock");

const ordersBody = $("#ordersBody");
const tableCount = $("#tableCount");
const pageMeta = $("#pageMeta");
const prevPage = $("#prevPage");
const nextPage = $("#nextPage");

const activityList = $("#activityList");
const refreshActivityBtn = $("#refreshActivityBtn");

const chartCanvas = $("#trendChart");
const ctx = chartCanvas.getContext("2d");

let chartMode = "revenue";
let page = 1;
const pageSize = 7;

// ------- Fake dataset (replace with API later) -------
const data = {
  inventory: [
    { name: "Seafood Pasta", qty: 9, threshold: 12 },
    { name: "Mini Boil", qty: 4, threshold: 10 },
    { name: "Fisherman Soup", qty: 15, threshold: 12 },
    { name: "Seabite Roll", qty: 6, threshold: 8 },
  ],
  orders: generateOrders(38),
  trend: generateTrend(30),
};

function generateOrders(n){
  const statuses = ["paid", "pending", "refunded"];
  const names = ["Amina", "Tunde", "Chidera", "Ibrahim", "Zainab", "Kelechi", "Seyi"];
  const out = [];

  for(let i=0;i<n;i++){
    const daysAgo = Math.floor(Math.random() * 30);
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);

    const status = statuses[Math.floor(Math.random()*statuses.length)];
    const total = Math.round((20 + Math.random()*240) * 100) / 100;

    out.push({
      id: 2200 + i,
      customer: names[Math.floor(Math.random()*names.length)],
      status,
      date,
      total
    });
  }
  return out;
}

function generateTrend(days){
  const points = [];
  let baseRevenue = 900;
  let baseOrders = 22;

  for(let i=days-1;i>=0;i--){
    const d = new Date();
    d.setDate(d.getDate() - i);
    baseRevenue += (Math.random()*140 - 60);
    baseOrders += (Math.random()*6 - 2);

    points.push({
      date: d,
      revenue: Math.max(0, Math.round(baseRevenue)),
      orders: Math.max(0, Math.round(baseOrders))
    });
  }
  return points;
}

// ------- UI Events -------
sidebarToggle.addEventListener("click", () => {
  sidebar.classList.toggle("is-collapsed");
});

periodSelect.addEventListener("change", () => {
  const days = Number(periodSelect.value);
  data.trend = generateTrend(days);
  renderAll();
});

statusFilter.addEventListener("change", () => { page = 1; renderTable(); });
sortSelect.addEventListener("change", () => { page = 1; renderTable(); });
searchInput.addEventListener("input", () => { page = 1; renderTable(); });

prevPage.addEventListener("click", () => { page = Math.max(1, page-1); renderTable(); });
nextPage.addEventListener("click", () => { page = page+1; renderTable(); });

exportBtn.addEventListener("click", exportCsv);
refreshActivityBtn.addEventListener("click", renderActivity);

document.querySelectorAll(".segmented__btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".segmented__btn").forEach(b => b.classList.remove("is-active"));
    btn.classList.add("is-active");
    chartMode = btn.dataset.mode;
    renderChart();
  });
});

// ------- Rendering -------
function renderAll(){
  renderKpis();
  renderChart();
  renderActivity();
  renderTable();
}

function renderKpis(){
  const orders = filteredOrders({ ignorePaging:true });
  const revenue = sum(orders.map(o => o.total));
  const aov = orders.length ? (revenue / orders.length) : 0;

  const lowStockCount = data.inventory.filter(i => i.qty < i.threshold).length;

  kpiRevenue.textContent = fmtMoney(revenue);
  kpiOrders.textContent = String(orders.length);
  kpiAov.textContent = fmtMoney(aov);
  kpiLowStock.textContent = String(lowStockCount);

  // Simple “delta” placeholder (in real project, compare with previous period)
  $("#kpiRevenueDelta").textContent = `+${(6 + Math.random()*14).toFixed(1)}%`;
  $("#kpiOrdersDelta").textContent = `+${(2 + Math.random()*10).toFixed(1)}%`;
  $("#kpiAovDelta").textContent = `${(Math.random() > .5 ? "+" : "-")}${(1 + Math.random()*6).toFixed(1)}%`;
}

function renderActivity(){
  const items = [
    { title:"New order paid", desc:"Order #2311 marked as Paid.", time:"2m ago" },
    { title:"Inventory alert", desc:"Mini Boil is below threshold.", time:"18m ago" },
    { title:"Refund processed", desc:"Order #2297 refunded successfully.", time:"1h ago" },
    { title:"New customer", desc:"Customer profile created: Amina.", time:"3h ago" },
  ].sort(() => Math.random() - 0.5);

  activityList.innerHTML = items.map(i => `
    <li>
      <div class="activity__top">
        <div class="activity__title">${escapeHtml(i.title)}</div>
        <div class="activity__time">${escapeHtml(i.time)}</div>
      </div>
      <div class="activity__desc">${escapeHtml(i.desc)}</div>
    </li>
  `).join("");
}

function renderTable(){
  const list = filteredOrders({ ignorePaging:false });

  ordersBody.innerHTML = list.items.map(o => `
    <tr>
      <td>#${o.id}</td>
      <td>${escapeHtml(o.customer)}</td>
      <td>${renderStatus(o.status)}</td>
      <td>${fmtDate(o.date)}</td>
      <td class="right">${fmtMoney(o.total)}</td>
    </tr>
  `).join("");

  tableCount.textContent = `${list.total} orders`;
  pageMeta.textContent = `Page ${list.page} / ${list.pages}`;

  prevPage.disabled = list.page <= 1;
  nextPage.disabled = list.page >= list.pages;

  renderKpis();
  renderChart(); // chart responds to filters/search in this sample (optional)
}

function filteredOrders({ ignorePaging }){
  const q = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;
  const sort = sortSelect.value;

  let items = [...data.orders];

  if(status !== "all"){
    items = items.filter(o => o.status === status);
  }
  if(q){
    items = items.filter(o =>
      String(o.id).includes(q) ||
      o.customer.toLowerCase().includes(q) ||
      o.status.toLowerCase().includes(q)
    );
  }

  items.sort((a,b) => {
    if(sort === "date_desc") return b.date - a.date;
    if(sort === "date_asc") return a.date - b.date;
    if(sort === "total_desc") return b.total - a.total;
    if(sort === "total_asc") return a.total - b.total;
    return 0;
  });

  const total = items.length;

  if(ignorePaging){
    return items;
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  page = Math.min(page, pages);
  const start = (page - 1) * pageSize;
  const sliced = items.slice(start, start + pageSize);

  return { items: sliced, total, page, pages };
}

function renderStatus(status){
  const cls = status === "paid" ? "status--paid"
            : status === "pending" ? "status--pending"
            : "status--refunded";
  const label = status[0].toUpperCase() + status.slice(1);
  return `<span class="status ${cls}"><span class="dot"></span>${label}</span>`;
}

// ------- Simple Canvas Chart (no libraries) -------
function renderChart(){
  const points = data.trend;
  const values = points.map(p => chartMode === "revenue" ? p.revenue : p.orders);

  // Clear
  ctx.clearRect(0,0,chartCanvas.width, chartCanvas.height);

  // Background grid
  drawGrid();

  // Plot
  const padding = { l: 50, r: 18, t: 14, b: 34 };
  const w = chartCanvas.width - padding.l - padding.r;
  const h = chartCanvas.height - padding.t - padding.b;

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);

  const xStep = w / (values.length - 1 || 1);
  const yScale = (val) => {
    const t = (val - min) / (max - min || 1);
    return padding.t + (1 - t) * h;
  };

  // Line
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = padding.l + i * xStep;
    const y = yScale(v);
    if(i === 0) ctx.moveTo(x,y);
    else ctx.lineTo(x,y);
  });
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(232,238,252,.9)";
  ctx.stroke();

  // Fill
  ctx.lineTo(padding.l + (values.length - 1) * xStep, padding.t + h);
  ctx.lineTo(padding.l, padding.t + h);
  ctx.closePath();
  ctx.fillStyle = "rgba(232,238,252,.08)";
  ctx.fill();

  // Labels
  ctx.fillStyle = "rgba(159,176,208,.9)";
  ctx.font = "12px ui-sans-serif, system-ui";

  // Y axis labels
  const ticks = 4;
  for(let i=0;i<=ticks;i++){
    const t = i/ticks;
    const val = Math.round((1-t)*max);
    const y = padding.t + t*h;
    ctx.fillText(String(val), 10, y + 4);
  }

  // X axis labels (start/end)
  const first = points[0]?.date;
  const last = points[points.length-1]?.date;
  ctx.fillText(first ? fmtShortDate(first) : "", padding.l, chartCanvas.height - 12);
  ctx.fillText(last ? fmtShortDate(last) : "", padding.l + w - 60, chartCanvas.height - 12);

  // Title
  ctx.fillStyle = "rgba(232,238,252,.9)";
  ctx.font = "13px ui-sans-serif, system-ui";
  ctx.fillText(chartMode === "revenue" ? "Revenue ($)" : "Orders", padding.l, 18);
}

function drawGrid(){
  const w = chartCanvas.width;
  const h = chartCanvas.height;
  ctx.strokeStyle = "rgba(255,255,255,.06)";
  ctx.lineWidth = 1;

  // horizontal
  for(let y=40; y<h; y+=40){
    ctx.beginPath();
    ctx.moveTo(0,y);
    ctx.lineTo(w,y);
    ctx.stroke();
  }
  // vertical
  for(let x=80; x<w; x+=80){
    ctx.beginPath();
    ctx.moveTo(x,0);
    ctx.lineTo(x,h);
    ctx.stroke();
  }
}

// ------- Export -------
function exportCsv(){
  const rows = filteredOrders({ ignorePaging:true });
  const header = ["id","customer","status","date","total"];
  const lines = [header.join(",")];

  rows.forEach(o => {
    lines.push([
      o.id,
      escapeCsv(o.customer),
      o.status,
      o.date.toISOString(),
      o.total
    ].join(","));
  });

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "orders-export.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ------- Helpers -------
function sum(arr){ return arr.reduce((a,b)=>a+b,0); }
function fmtMoney(v){ return new Intl.NumberFormat(undefined, { style:"currency", currency:"USD" }).format(v); }
function fmtDate(d){ return new Intl.DateTimeFormat(undefined, { year:"numeric", month:"short", day:"2-digit" }).format(d); }
function fmtShortDate(d){ return new Intl.DateTimeFormat(undefined, { month:"short", day:"2-digit" }).format(d); }
function escapeHtml(str){
  return String(str)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}
function escapeCsv(str){
  const s = String(str);
  if(/[,"\n]/.test(s)) return `"${s.replaceAll('"','""')}"`;
  return s;
}

renderAll();