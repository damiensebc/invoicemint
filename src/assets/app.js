import { calculateInvoiceTotals, calculateUkLatePayment } from "./invoiceEngine.mjs";

const symMap = { GBP: "£", USD: "$", EUR: "€" };
const fmt = (n, cur) => new Intl.NumberFormat(cur === "USD" ? "en-US" : "en-GB", { style: "currency", currency: cur || "GBP", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);
const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function initInvoiceApp(root) {
  const f = (k) => root.querySelector(`[data-field="${k}"]`);
  const set = (k, v) => { const el = root.querySelector(`[data-out="${k}"]`); if (el) el.textContent = v; };
  const rowsBody = root.querySelector('[data-rows]');
  const addBtn = root.querySelector('[data-add-row]');
  const printBtn = root.querySelector('[data-print]');

  let items = JSON.parse(root.dataset.items || '[{"desc":"Consulting / Services","qty":1,"rate":500}]');

  // Load saved sender details from localStorage
  try {
    const saved = JSON.parse(localStorage.getItem("invoicemint_sender") || "{}");
    ["fromName", "fromAddr", "bankDetails"].forEach((k) => { if (saved[k] && f(k)) f(k).value = saved[k]; });
  } catch {}

  const saveSender = () => {
    try {
      localStorage.setItem("invoicemint_sender", JSON.stringify({
        fromName: f("fromName")?.value || "",
        fromAddr: f("fromAddr")?.value || "",
        bankDetails: f("bankDetails")?.value || "",
      }));
    } catch {}
  };

  const renderRows = () => {
    rowsBody.innerHTML = items.map((it, idx) => `<tr>
      <td><input type="text" value="${esc(it.desc)}" data-idx="${idx}" data-k="desc" style="width:100%;padding:7px;border:1px solid var(--border);border-radius:6px;"></td>
      <td style="width:82px;"><input type="number" step="0.5" min="0" value="${it.qty}" data-idx="${idx}" data-k="qty" style="width:100%;padding:7px;border:1px solid var(--border);border-radius:6px;"></td>
      <td style="width:110px;"><input type="number" step="0.01" min="0" value="${it.rate}" data-idx="${idx}" data-k="rate" style="width:100%;padding:7px;border:1px solid var(--border);border-radius:6px;"></td>
      <td style="width:110px;text-align:right;font-weight:600;" data-line-total="${idx}">0.00</td>
      <td class="no-print" style="width:40px;text-align:center;"><button type="button" data-del="${idx}" style="border:none;background:none;color:#b91c1c;cursor:pointer;font-size:1.1rem;" title="Remove">&times;</button></td>
    </tr>`).join("");
    recalc();
  };

  const recalc = () => {
    const cur = f("currency")?.value || "GBP";
    const t = calculateInvoiceTotals({
      items,
      discountPct: Number(f("discount")?.value || 0),
      taxPct: Number(f("tax")?.value || 0),
      cisDeductionPct: Number(f("cis")?.value || 0),
    });
    items.forEach((it, idx) => {
      const cell = rowsBody.querySelector(`[data-line-total="${idx}"]`);
      if (cell) cell.textContent = fmt((Number(it.qty) || 0) * (Number(it.rate) || 0), cur);
    });
    set("subtotal", fmt(t.subtotal, cur));
    set("discount", fmt(t.discountAmount, cur));
    set("tax", fmt(t.taxAmount, cur));
    set("cis", fmt(t.cisAmount, cur));
    set("total", fmt(t.totalDue, cur));
    set("curSym", symMap[cur] || "£");
    const cisRow = root.querySelector('[data-cis-row]');
    if (cisRow) cisRow.style.display = t.cisAmount > 0 ? "flex" : "none";
  };

  rowsBody.addEventListener("input", (e) => {
    const idx = Number(e.target.dataset.idx), k = e.target.dataset.k;
    if (!Number.isNaN(idx) && k) { items[idx][k] = k === "desc" ? e.target.value : Number(e.target.value || 0); recalc(); }
  });
  rowsBody.addEventListener("click", (e) => {
    if ("del" in e.target.dataset) {
      items.splice(Number(e.target.dataset.del), 1);
      if (!items.length) items.push({ desc: "", qty: 1, rate: 0 });
      renderRows();
    }
  });
  if (addBtn) addBtn.addEventListener("click", () => { items.push({ desc: "", qty: 1, rate: 0 }); renderRows(); });
  ["currency", "discount", "tax", "cis"].forEach((k) => { const el = f(k); if (el) { el.addEventListener("input", recalc); el.addEventListener("change", recalc); } });
  ["fromName", "fromAddr", "bankDetails"].forEach((k) => { const el = f(k); if (el) el.addEventListener("input", saveSender); });
  if (printBtn) printBtn.addEventListener("click", () => window.print());

  renderRows();
}

function initLateCalc(root) {
  const f = (k) => root.querySelector(`[data-field="${k}"]`);
  const set = (k, v) => { const el = root.querySelector(`[data-out="${k}"]`); if (el) el.textContent = v; };
  const run = () => {
    const r = calculateUkLatePayment({
      invoiceAmount: Number(f("amt")?.value || 2000),
      daysLate: Number(f("days")?.value || 30),
      boeBaseRatePct: Number(f("boe")?.value || 4.5),
    });
    set("rate", `${r.annualRatePct.toFixed(2)}%`);
    set("interest", fmt(r.interest, "GBP"));
    set("fee", fmt(r.fixedFee, "GBP"));
    set("claim", fmt(r.totalClaimable, "GBP"));
  };
  ["amt", "days", "boe"].forEach((k) => { const el = f(k); if (el) el.addEventListener("input", run); });
  run();
}

function initFilter() {
  const input = document.querySelector("[data-dir-search]"), cards = document.querySelectorAll("[data-dir-card]"), count = document.querySelector("[data-dir-count]");
  if (!input || !cards.length) return;
  const run = () => { const q = input.value.trim().toLowerCase(); let n = 0; cards.forEach((c) => { const ok = !q || (c.dataset.search || "").toLowerCase().includes(q); c.classList.toggle("hidden", !ok); if (ok) n++; }); if (count) count.textContent = `Showing ${n} of ${cards.length} templates`; };
  input.addEventListener("input", run); run();
}

function initCopy() {
  document.querySelectorAll("[data-copy-target]").forEach((btn) => { btn.addEventListener("click", async () => { const t = document.getElementById(btn.dataset.copyTarget); if (!t) return; try { await navigator.clipboard.writeText(t.textContent || ""); } catch {} const o = btn.textContent; btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = o; }, 1400); }); });
}

document.querySelectorAll("[data-invoice-app]").forEach(initInvoiceApp);
document.querySelectorAll("[data-late-calc]").forEach(initLateCalc);
initFilter();
initCopy();
