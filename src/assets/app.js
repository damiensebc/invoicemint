import { calculateInvoiceTotals, calculateUkLatePayment } from "./invoiceEngine.mjs";

const symMap = { GBP: "£", USD: "$", EUR: "€" };
const fmt = (n, cur) => new Intl.NumberFormat(cur === "USD" ? "en-US" : "en-GB", { style: "currency", currency: cur || "GBP", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);
const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const PRO_KEY_STORAGE = "invoicemint_pro_key";
const LICENSE_VERIFY_URL = "https://regcalc-compliance-api.damiensebc.workers.dev/v1/license/verify";
const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function computeImntChecksum(token) {
  const payload = `IMNT|PRO|${token}|INVMINT27`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let out = "";
  let h = hash;
  for (let j = 0; j < 4; j++) {
    out += KEY_ALPHABET.charAt(h % KEY_ALPHABET.length);
    h = Math.floor(h / KEY_ALPHABET.length) ^ ((hash >>> (j * 4)) & 0xff);
  }
  return out;
}

function validateProKeyOffline(rawKey) {
  const cleaned = String(rawKey || "").trim().toUpperCase();
  const match = /^IMNT-PRO-([A-Z2-9]{4})-([A-Z2-9]{4})$/.exec(cleaned);
  if (!match) {
    return { valid: false, key: cleaned, error: "Key must match IMNT-PRO-XXXX-CCCC." };
  }
  const expected = computeImntChecksum(match[1]);
  if (match[2] !== expected) {
    return { valid: false, key: cleaned, error: "License key checksum mismatch. Check for typos." };
  }
  return { valid: true, key: cleaned, tier: "pro", source: "offline" };
}

async function verifyProKey(rawKey) {
  const offline = validateProKeyOffline(rawKey);
  if (!offline.valid) return offline;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const resp = await fetch(LICENSE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licenseKey: offline.key, product: "invoicemint" }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.valid === false) {
        return { valid: false, key: offline.key, error: data.error || "License key rejected.", source: "remote" };
      }
      if (data && data.valid === true) {
        return { valid: true, key: offline.key, tier: data.tier || "pro", source: data.source || "remote" };
      }
    }
  } catch {}
  return offline;
}

function initInvoiceApp(root) {
  const f = (k) => root.querySelector(`[data-field="${k}"]`);
  const set = (k, v) => { const el = root.querySelector(`[data-out="${k}"]`); if (el) el.textContent = v; };
  const rowsBody = root.querySelector('[data-rows]');
  const addBtn = root.querySelector('[data-add-row]');
  const printBtn = root.querySelector('[data-print]');

  let items = JSON.parse(root.dataset.items || '[{"desc":"Consulting / Services","qty":1,"rate":500}]');
  let lastTotal = 0;

  const FREE_CLIENT_CAP = 3;
  const FREE_HISTORY_CAP = 5;
  const CLIENTS_KEY = "invoicemint_clients";
  const HISTORY_KEY = "invoicemint_history";

  const readJson = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); } catch { return fallback; }
  };
  const writeJson = (key, val) => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  };

  const clientSelect = root.querySelector("[data-client-select]");
  const saveClientBtn = root.querySelector("[data-save-client]");
  const delClientBtn = root.querySelector("[data-del-client]");
  const saveInvBtn = root.querySelector("[data-save-invoice]");
  const exportCsvBtn = root.querySelector("[data-export-csv]");
  const historyBody = root.querySelector("[data-history-rows]");
  const historyCountEl = root.querySelector("[data-history-count]");
  const upgradeNotice = root.querySelector("[data-upgrade-notice]");
  const proKeyInput = root.querySelector("[data-pro-key-input]");
  const proActivateBtn = root.querySelector("[data-pro-activate]");
  const proDeactivateBtn = root.querySelector("[data-pro-deactivate]");
  const proStatusEl = root.querySelector("[data-pro-status]");

  const getStoredProKey = () => {
    try { return localStorage.getItem(PRO_KEY_STORAGE) || ""; } catch { return ""; }
  };
  const isPro = () => validateProKeyOffline(getStoredProKey()).valid;

  const renderProState = () => {
    const key = getStoredProKey();
    const active = validateProKeyOffline(key).valid;
    if (proStatusEl) {
      proStatusEl.textContent = active ? `Pro Active (${key.slice(0, 13)}••••)` : "Free tier (3 clients / 5 invoices)";
      proStatusEl.style.color = active ? "#065f46" : "var(--ink-soft)";
      proStatusEl.style.fontWeight = active ? "700" : "400";
    }
    if (proKeyInput) {
      proKeyInput.style.display = active ? "none" : "";
    }
    if (proActivateBtn) {
      proActivateBtn.style.display = active ? "none" : "";
    }
    if (proDeactivateBtn) {
      proDeactivateBtn.style.display = active ? "" : "none";
    }
  };

  const showNotice = (msg, isUpgrade = false) => {
    if (!upgradeNotice) return;
    upgradeNotice.innerHTML = isUpgrade
      ? `${esc(msg)} <a href="/toolkit/#pro-pass" style="font-weight:700;text-decoration:underline;">Upgrade to InvoiceMint Pro Pass &rarr;</a>`
      : esc(msg);
    upgradeNotice.style.display = "block";
    upgradeNotice.style.background = isUpgrade ? "#fef3c7" : "#ecfdf5";
    upgradeNotice.style.borderColor = isUpgrade ? "#f59e0b" : "#10b981";
    upgradeNotice.style.color = isUpgrade ? "#92400e" : "#065f46";
  };

  const renderClients = () => {
    if (!clientSelect) return;
    const clients = readJson(CLIENTS_KEY, []);
    const label = isPro()
      ? `-- Load saved client (${clients.length} saved • Pro Unlimited) --`
      : `-- Load saved client (${clients.length}/${FREE_CLIENT_CAP} free) --`;
    clientSelect.innerHTML = `<option value="">${label}</option>` +
      clients.map((c, i) => `<option value="${i}">${esc(c.label)}</option>`).join("");
  };

  const STATUS_NEXT = { Draft: "Sent", Sent: "Paid", Paid: "Draft" };
  const renderHistory = () => {
    if (!historyBody) return;
    const hist = readJson(HISTORY_KEY, []);
    if (historyCountEl) {
      historyCountEl.textContent = isPro()
        ? `${hist.length} saved invoices (Pro Pass Unlimited)`
        : `${hist.length}/${FREE_HISTORY_CAP} free local invoices saved`;
    }
    if (!hist.length) {
      historyBody.innerHTML = `<tr><td colspan="6" style="color:var(--ink-soft);font-size:0.86rem;padding:10px 6px;">No invoices saved yet. Click &ldquo;Save to History&rdquo; above to track Draft / Sent / Paid status &amp; export CSV.</td></tr>`;
      return;
    }
    historyBody.innerHTML = hist.map((inv, idx) => `<tr>
      <td style="font-weight:600;padding:6px 4px;">${esc(inv.invNo)}</td>
      <td style="padding:6px 4px;font-size:0.85rem;">${esc((inv.billTo || "—").split("\n")[0].slice(0, 28))}</td>
      <td style="padding:6px 4px;font-size:0.85rem;">${esc(inv.invDate || "")}</td>
      <td style="padding:6px 4px;text-align:right;font-weight:600;">${fmt(inv.total, inv.currency)}</td>
      <td style="padding:6px 4px;text-align:center;"><button type="button" data-hist-status="${idx}" class="mtd-pill" style="cursor:pointer;border:none;">${esc(inv.status || "Draft")}</button></td>
      <td style="padding:6px 4px;text-align:right;white-space:nowrap;">
        <button type="button" data-hist-load="${idx}" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:0.75rem;">Load</button>
        <button type="button" data-hist-del="${idx}" style="border:none;background:none;color:#b91c1c;cursor:pointer;font-size:1rem;margin-left:4px;" title="Delete">&times;</button>
      </td>
    </tr>`).join("");
  };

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
    lastTotal = Number(t.totalDue) || 0;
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

  if (clientSelect) {
    clientSelect.addEventListener("change", () => {
      const idx = Number(clientSelect.value);
      const clients = readJson(CLIENTS_KEY, []);
      if (clientSelect.value !== "" && clients[idx] && f("billTo")) {
        f("billTo").value = clients[idx].billTo;
        showNotice(`Loaded client "${clients[idx].label}".`);
      }
    });
  }
  if (saveClientBtn) {
    saveClientBtn.addEventListener("click", () => {
      const billTo = (f("billTo")?.value || "").trim();
      if (!billTo) { showNotice("Enter a client name & address in Bill To first."); return; }
      const label = billTo.split("\n")[0].trim().slice(0, 40) || "Client";
      const clients = readJson(CLIENTS_KEY, []);
      const existingIdx = clients.findIndex((c) => c.label.toLowerCase() === label.toLowerCase());
      if (existingIdx >= 0) {
        clients[existingIdx] = { label, billTo };
        writeJson(CLIENTS_KEY, clients);
        renderClients();
        showNotice(`Updated saved client "${label}".`);
        return;
      }
      if (!isPro() && clients.length >= FREE_CLIENT_CAP) {
        showNotice(`Free tier includes up to ${FREE_CLIENT_CAP} saved clients.`, true);
        return;
      }
      clients.push({ label, billTo });
      writeJson(CLIENTS_KEY, clients);
      renderClients();
      showNotice(
        isPro()
          ? `Saved client "${label}" locally (Pro Unlimited).`
          : `Saved client "${label}" locally (${clients.length}/${FREE_CLIENT_CAP} free).`
      );
    });
  }
  if (delClientBtn) {
    delClientBtn.addEventListener("click", () => {
      if (!clientSelect || clientSelect.value === "") return;
      const idx = Number(clientSelect.value);
      const clients = readJson(CLIENTS_KEY, []);
      if (!clients[idx]) return;
      const removed = clients.splice(idx, 1)[0];
      writeJson(CLIENTS_KEY, clients);
      renderClients();
      showNotice(`Removed client "${removed.label}".`);
    });
  }
  if (saveInvBtn) {
    saveInvBtn.addEventListener("click", () => {
      const hist = readJson(HISTORY_KEY, []);
      const invNo = (f("invNo")?.value || "INV-DRAFT").trim();
      const entry = {
        invNo,
        invDate: f("invDate")?.value || "",
        dueDate: f("dueDate")?.value || "",
        billTo: f("billTo")?.value || "",
        currency: f("currency")?.value || "GBP",
        discount: Number(f("discount")?.value || 0),
        tax: Number(f("tax")?.value || 0),
        cis: Number(f("cis")?.value || 0),
        items: JSON.parse(JSON.stringify(items)),
        total: lastTotal,
        status: "Draft",
      };
      const existingIdx = hist.findIndex((x) => x.invNo === invNo);
      if (existingIdx >= 0) {
        entry.status = hist[existingIdx].status || "Draft";
        hist[existingIdx] = entry;
      } else {
        if (!isPro() && hist.length >= FREE_HISTORY_CAP) {
          showNotice(`Free tier includes up to ${FREE_HISTORY_CAP} saved invoices in local history.`, true);
          return;
        }
        hist.unshift(entry);
      }
      writeJson(HISTORY_KEY, hist);
      renderHistory();
      showNotice(`Saved invoice ${invNo} to local history.`);
    });
  }
  if (historyBody) {
    historyBody.addEventListener("click", (e) => {
      const hist = readJson(HISTORY_KEY, []);
      if ("histStatus" in e.target.dataset) {
        const idx = Number(e.target.dataset.histStatus);
        if (hist[idx]) {
          hist[idx].status = STATUS_NEXT[hist[idx].status] || "Draft";
          writeJson(HISTORY_KEY, hist);
          renderHistory();
        }
      } else if ("histLoad" in e.target.dataset) {
        const idx = Number(e.target.dataset.histLoad);
        const inv = hist[idx];
        if (!inv) return;
        if (f("invNo")) f("invNo").value = inv.invNo || "";
        if (f("invDate")) f("invDate").value = inv.invDate || "";
        if (f("dueDate")) f("dueDate").value = inv.dueDate || "";
        if (f("billTo")) f("billTo").value = inv.billTo || "";
        if (f("currency")) f("currency").value = inv.currency || "GBP";
        if (f("discount")) f("discount").value = String(inv.discount || 0);
        if (f("tax")) f("tax").value = String(inv.tax || 0);
        if (f("cis")) f("cis").value = String(inv.cis || 0);
        items = Array.isArray(inv.items) && inv.items.length ? JSON.parse(JSON.stringify(inv.items)) : [{ desc: "", qty: 1, rate: 0 }];
        renderRows();
        showNotice(`Loaded invoice ${inv.invNo}.`);
      } else if ("histDel" in e.target.dataset) {
        const idx = Number(e.target.dataset.histDel);
        if (!hist[idx]) return;
        hist.splice(idx, 1);
        writeJson(HISTORY_KEY, hist);
        renderHistory();
      }
    });
  }
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener("click", () => {
      const hist = readJson(HISTORY_KEY, []);
      if (!hist.length) { showNotice("Save at least one invoice before exporting CSV."); return; }
      const csvEsc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
      const lines = [["Invoice #", "Date", "Due Date", "Client", "Currency", "Total", "Status"].join(",")];
      hist.forEach((inv) => {
        lines.push([inv.invNo, inv.invDate, inv.dueDate, (inv.billTo || "").replace(/\r?\n/g, " "), inv.currency, Number(inv.total || 0).toFixed(2), inv.status || "Draft"].map(csvEsc).join(","));
      });
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "invoicemint-ledger.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNotice(`Exported ${hist.length} invoice(s) to invoicemint-ledger.csv.`);
    });
  }

  if (proActivateBtn) {
    proActivateBtn.addEventListener("click", async () => {
      const raw = (proKeyInput?.value || "").trim();
      if (!raw) {
        showNotice("Enter your IMNT-PRO-XXXX-CCCC license key first.");
        return;
      }
      proActivateBtn.disabled = true;
      try {
        const res = await verifyProKey(raw);
        if (!res.valid) {
          showNotice(res.error || "Invalid license key.", false);
          return;
        }
        try { localStorage.setItem(PRO_KEY_STORAGE, res.key); } catch {}
        if (proKeyInput) proKeyInput.value = "";
        renderProState();
        renderClients();
        renderHistory();
        showNotice(`InvoiceMint Pro Pass activated (${res.source})! Unlimited local clients & invoice history unlocked.`);
      } finally {
        proActivateBtn.disabled = false;
      }
    });
  }
  if (proDeactivateBtn) {
    proDeactivateBtn.addEventListener("click", () => {
      try { localStorage.removeItem(PRO_KEY_STORAGE); } catch {}
      renderProState();
      renderClients();
      renderHistory();
      showNotice("Pro license key removed. Switched back to Free tier limits.");
    });
  }

  renderRows();
  renderProState();
  renderClients();
  renderHistory();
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

function initLeadForms() {
  document.querySelectorAll("[data-lead-form]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = (form.querySelector('[name="email"]')?.value || "").trim();
      const segment = form.querySelector('[name="segment"]')?.value || "";
      const goal = form.querySelector('[name="goal"]')?.value || "Free Templates";
      const out = form.querySelector("[data-lead-out]");
      const btn = form.querySelector('button[type="submit"]');
      if (!email || !email.includes("@")) {
        if (out) { out.style.display = "block"; out.innerHTML = `<span style="color:#fca5a5;">Please enter a valid email address.</span>`; }
        return;
      }
      const action = (form.dataset.action || "").trim();
      const payload = { email, segment, goal, source: window.location.href };
      if (btn) btn.disabled = true;
      try {
        if (action) {
          const resp = await fetch(action, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        }
        if (out) {
          out.style.display = "block";
          out.innerHTML = `<span style="color:#86efac;"><strong>Thanks!</strong> We registered <strong>${esc(email)}</strong> for ${esc(goal)}.</span>`;
        }
        form.reset();
      } catch {
        if (out) { out.style.display = "block"; out.innerHTML = `<span style="color:#fca5a5;">Could not submit right now. Please try again shortly.</span>`; }
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  });
}

document.querySelectorAll("[data-invoice-app]").forEach(initInvoiceApp);
document.querySelectorAll("[data-late-calc]").forEach(initLateCalc);
initFilter();
initCopy();
initLeadForms();
