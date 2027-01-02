import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDatasetJsonLd,
  buildGeoFiles,
  isTrackedAffiliateUrl,
  partnerLinkAttrs,
  renderPartnerCaptureModal,
  sortAffiliatesTrackedFirst,
} from "./geoAffiliateHelper.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "site.config.json"), "utf8"));
const templates = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "templates.json"), "utf8"));
const siteUrl = config.siteUrl.replace(/\/+$/, "");

const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
const writeOut = (rel, c) => { const f = path.join(DIST, rel); ensureDir(path.dirname(f)); fs.writeFileSync(f, c, "utf8"); };
const copyFile = (s, d) => { const f = path.join(DIST, d); ensureDir(path.dirname(f)); fs.copyFileSync(path.join(ROOT, s), f); };

if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
ensureDir(DIST);
copyFile("src/assets/styles.css", "assets/styles.css");
copyFile("src/assets/og-product.png", "assets/og-product.png");

const buildDigitalOffer = ({ name, price, url, sku, currency = "GBP", country = "GB" }) => ({
  "@type": "Offer",
  name,
  sku,
  price: String(price),
  priceCurrency: currency,
  availability: "https://schema.org/InStock",
  url,
  shippingDetails: {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: "0", currency },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: country },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
    },
  },
  hasMerchantReturnPolicy: {
    "@type": "MerchantReturnPolicy",
    applicableCountry: country,
    returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
  },
});
copyFile("src/assets/app.js", "assets/app.js");
copyFile("src/lib/invoiceEngine.mjs", "assets/invoiceEngine.mjs");

const printCss = `<style>
.inv-sheet{background:#fff;border:1px solid var(--border-strong);border-radius:14px;padding:28px;box-shadow:var(--shadow);}
.inv-table{width:100%;border-collapse:collapse;margin:16px 0;}
.inv-table th{text-align:left;padding:8px;border-bottom:2px solid var(--navy);font-size:0.86rem;}
.inv-table td{padding:6px 4px;border-bottom:1px solid var(--border);}
.inv-totals{max-width:320px;margin-left:auto;}
.inv-row{display:flex;justify-content:space-between;padding:5px 0;font-size:0.95rem;}
.inv-row.grand{border-top:2px solid var(--navy);font-size:1.18rem;font-weight:800;padding-top:10px;margin-top:6px;}
@media print{
  .site-header,.site-footer,.no-print,.hero,.aff-section{display:none!important;}
  body{background:#fff!important;}
  .section{padding:0!important;}
  .inv-sheet{border:none!important;box-shadow:none!important;padding:0!important;}
  input,select,textarea{border:none!important;background:transparent!important;padding:2px 0!important;-webkit-appearance:none;appearance:none;}
}
</style>`;

const sitemap = [];
const reg = (route, html, { priority = "0.75", changefreq = "monthly" } = {}) => {
  const norm = route === "/" ? "/" : `/${route.replace(/^\/+|\/+$/g, "")}/`;
  writeOut(norm === "/" ? "index.html" : `${norm.slice(1)}index.html`, html);
  sitemap.push({ loc: `${siteUrl}${norm}`, lastmod: config.lastUpdated, changefreq, priority });
};
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const amazonUrl = (item) => {
  const tag = (config.amazonAssociateTag || "").trim();
  if (!tag) return item.url;
  const sep = item.url.includes("?") ? "&" : "?";
  return `${item.url}${sep}tag=${encodeURIComponent(tag)}`;
};
const renderAmazonProducts = () => {
  const items = Array.isArray(config.amazonProducts) ? config.amazonProducts : [];
  if (items.length === 0) return "";
  return `<div style="margin-top:30px;"><h2 style="margin:0 0 8px;">Invoicing &amp; Home Office Essentials (Amazon UK)</h2><p style="font-size:0.9rem;color:var(--ink-soft);margin:0 0 16px;">Reliable printers, receipt scanners, and carbonless backup invoice pads for UK freelancers and trades. As an Amazon Associate I earn from qualifying purchases.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px;">${items.map((p) => `<div class="card" style="display:flex;flex-direction:column;"><div class="mtd-pill" style="align-self:flex-start;margin-bottom:8px;">${esc(p.badge)}</div><h3 style="margin:0 0 6px;">${esc(p.title)}</h3><p style="font-size:0.9rem;margin:0 0 10px;">${esc(p.bestFor)}</p><ul style="font-size:0.86rem;padding-left:18px;margin:0 0 14px;">${(p.highlights || []).map((h) => `<li>${esc(h)}</li>`).join("")}</ul><a class="btn btn-secondary btn-sm" style="margin-top:auto;" href="${esc(amazonUrl(p))}" target="_blank" rel="noopener noreferrer sponsored">${esc(p.ctaLabel || "Browse on Amazon UK")} &rarr;</a></div>`).join("")}</div></div>`;
};
const affGrid = () => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px;">${sortAffiliatesTrackedFirst(config.affiliates).map((a) => `<div class="card" style="display:flex;flex-direction:column;"><div class="mtd-pill" style="align-self:flex-start;margin-bottom:8px;">${esc(a.badge)}</div><h3 style="margin:0 0 6px;">${esc(a.name)}</h3><p style="font-size:0.84rem;color:var(--ink-soft);margin:0 0 8px;">${esc(a.priceNote)}</p><p style="font-size:0.9rem;">${esc(a.bestFor)}</p><a class="btn btn-secondary btn-sm" style="margin-top:auto;" href="${esc(a.url)}" target="_blank" rel="noopener sponsored"${partnerLinkAttrs(a)}>Try ${esc(a.name)} &rarr;</a></div>`).join("")}</div>`;

const cfAnalytics = config.cloudflareAnalyticsToken ? `\n<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${esc(config.cloudflareAnalyticsToken)}"}'></script>` : "";
const skimlinksScript = config.skimlinksPublisherId ? `\n<script defer src="https://s.skimresources.com/js/${esc(config.skimlinksPublisherId)}.skimlinks.js"></script>` : "";
const layout = ({ title, description, canonicalPath, ldBlocks = [], body, isHome = false }) => `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(siteUrl + canonicalPath)}">
<meta property="og:type" content="${isHome ? "website" : "article"}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta name="google-site-verification" content="${esc(config.gscVerification)}">
<link rel="stylesheet" href="/assets/styles.css">${printCss}${ldBlocks.map(ld).join("\n")}${cfAnalytics}
</head><body>
<header class="site-header"><div class="container nav-inner">
  <a class="brand" href="/"><span class="brand-mark" style="border-bottom-color:#10b981;">IM</span><span>${esc(config.brand)}</span></a>
  <nav class="nav-links"><a href="/#templates">Templates (${templates.length})</a><a href="/cis-invoice-generator/">CIS Invoice</a><a href="/late-payment-calculator/">Late Payment</a><a class="btn btn-primary btn-sm" href="/toolkit/">Cashflow Pack (£${config.tier1LaunchPriceGbp})</a></nav>
</div></header>
<main>${body}</main>
<footer class="site-footer"><div class="container"><div class="footer-grid">
  <div><h4>${esc(config.brand)}</h4><p style="color:#94a3b8;margin:0 0 10px;">Free, zero-signup print-to-PDF invoice generator with localStorage auto-save, VAT, Sales Tax &amp; UK CIS deduction support.</p></div>
  <div><h4>Tools &amp; Hubs</h4><ul><li><a href="/">Instant Invoice Generator</a></li><li><a href="/cis-invoice-generator/">UK CIS Subcontractor Invoice</a></li><li><a href="/late-payment-calculator/">UK Late Payment Interest Calc</a></li><li><a href="/toolkit/">Cashflow Pack &amp; Pro Pass</a></li><li><a href="/partners/">Partners &amp; Sponsorships</a></li><li><a href="/embed/">Free Embeddable Widget</a></li></ul></div>
  <div><h4>Popular Templates</h4><ul>${templates.slice(0, 6).map((t) => `<li><a href="/templates/${t.slug}/">${esc(t.name)} Invoice</a></li>`).join("")}</ul></div>
</div><div style="border-top:1px solid rgba(255,255,255,0.12);margin-top:20px;padding-top:14px;font-size:0.84rem;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;"><strong style="color:#e2e8f0;">Related free tools:</strong><a href="https://quarterkituk.co.uk/" target="_blank" rel="noopener">QuarterKit UK</a><a href="https://payshift-uk.pages.dev/" target="_blank" rel="noopener">PayShift UK</a><a href="https://damiensebc.github.io/landlordready-uk/" target="_blank" rel="noopener">LandlordReady UK</a><a href="https://scorpshift-us.pages.dev/" target="_blank" rel="noopener">SCorpShift US</a><a href="https://damiensebc.github.io/stackaudit-hq/" target="_blank" rel="noopener">StackAudit HQ</a></div><div class="footer-legal"><p style="margin:0;">Your invoice data stays 100% in your browser — never uploaded to any server. Some links may be affiliate links. &copy; ${new Date().getFullYear()} ${esc(config.brand)}.</p></div></div></footer>
${renderPartnerCaptureModal({
  brand: config.brand,
  leadFormAction: config.leadFormAction || "",
  toolkitUrl: "/toolkit/",
  toolkitLabel: `Cashflow Pack (£${config.tier1LaunchPriceGbp})`,
  livePartner: config.affiliates.find((a) => isTrackedAffiliateUrl(a.url)) || null,
})}
<script type="module" src="/assets/app.js"></script>${skimlinksScript}</body></html>`;

const today = new Date().toISOString().slice(0, 10);
const due = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

const invoiceWidget = ({ cur = "GBP", tax = 0, cis = 0, items = [{ desc: "Professional Services", qty: 1, rate: 500 }], title = "INVOICE" } = {}) => `
<div class="inv-sheet" data-invoice-app data-items='${esc(JSON.stringify(items))}'>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
    <div style="flex:1;min-width:220px;">
      <input type="text" data-field="fromName" placeholder="Your Business Name" value="Your Business Name Ltd" style="font-size:1.25rem;font-weight:800;width:100%;border:1px solid var(--border);border-radius:6px;padding:6px 8px;margin-bottom:6px;">
      <textarea data-field="fromAddr" rows="2" placeholder="Your Address / Email / Phone" style="width:100%;border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-family:inherit;font-size:0.9rem;"></textarea>
    </div>
    <div style="text-align:right;min-width:200px;">
      <div style="font-size:1.8rem;font-weight:800;letter-spacing:0.04em;color:var(--navy);margin-bottom:6px;">${esc(title)}</div>
      <div style="font-size:0.86rem;margin-bottom:4px;">Invoice #: <input type="text" data-field="invNo" value="INV-2026-001" style="width:120px;border:1px solid var(--border);border-radius:4px;padding:3px 6px;text-align:right;"></div>
      <div style="font-size:0.86rem;margin-bottom:4px;">Date: <input type="date" data-field="invDate" value="${today}" style="border:1px solid var(--border);border-radius:4px;padding:3px 6px;"></div>
      <div style="font-size:0.86rem;">Due: <input type="date" data-field="dueDate" value="${due}" style="border:1px solid var(--border);border-radius:4px;padding:3px 6px;"></div>
    </div>
  </div>
  <div style="margin-bottom:16px;max-width:440px;">
    <label style="font-size:0.78rem;font-weight:700;color:var(--ink-soft);text-transform:uppercase;">Bill To</label>
    <div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;">
      <select data-client-select style="flex:1;min-width:180px;padding:5px 8px;border:1px solid var(--border);border-radius:6px;font-size:0.82rem;"><option value="">-- Load saved client --</option></select>
      <button type="button" class="btn btn-secondary btn-sm" data-save-client>Save Client</button>
      <button type="button" class="btn btn-secondary btn-sm" data-del-client title="Remove selected client">&times;</button>
    </div>
    <textarea data-field="billTo" rows="2" placeholder="Client Name, Company & Address" style="width:100%;border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-family:inherit;font-size:0.92rem;margin-top:4px;"></textarea>
  </div>
  <div class="no-print" style="display:flex;gap:12px;flex-wrap:wrap;background:var(--surface-alt);padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:0.86rem;align-items:center;">
    <label>Currency: <select data-field="currency" style="padding:4px;border-radius:4px;border:1px solid var(--border-strong);"><option value="GBP"${cur === "GBP" ? " selected" : ""}>GBP (£)</option><option value="USD"${cur === "USD" ? " selected" : ""}>USD ($)</option><option value="EUR"${cur === "EUR" ? " selected" : ""}>EUR (€)</option></select></label>
    <label>Tax / VAT %: <input type="number" data-field="tax" value="${tax}" min="0" max="50" style="width:58px;padding:4px;border-radius:4px;border:1px solid var(--border-strong);"></label>
    <label>Discount %: <input type="number" data-field="discount" value="0" min="0" max="100" style="width:58px;padding:4px;border-radius:4px;border:1px solid var(--border-strong);"></label>
    <label>UK CIS %: <select data-field="cis" style="padding:4px;border-radius:4px;border:1px solid var(--border-strong);"><option value="0"${cis === 0 ? " selected" : ""}>None</option><option value="20"${cis === 20 ? " selected" : ""}>20% (Registered)</option><option value="30"${cis === 30 ? " selected" : ""}>30% (Unregistered)</option></select></label>
  </div>
  <table class="inv-table"><thead><tr><th>Description</th><th>Qty / Hrs</th><th>Unit Rate</th><th style="text-align:right;">Line Total</th><th class="no-print"></th></tr></thead><tbody data-rows></tbody></table>
  <button type="button" class="btn btn-secondary btn-sm no-print" data-add-row>+ Add Line Item</button>
  <div class="inv-totals">
    <div class="inv-row"><span>Subtotal</span><span data-out="subtotal">£0.00</span></div>
    <div class="inv-row"><span>Discount</span><span data-out="discount">£0.00</span></div>
    <div class="inv-row"><span>VAT / Tax</span><span data-out="tax">£0.00</span></div>
    <div class="inv-row" data-cis-row style="display:none;color:#b45309;"><span>Less CIS Deduction</span><span data-out="cis">£0.00</span></div>
    <div class="inv-row grand"><span>Total Due</span><span data-out="total">£0.00</span></div>
  </div>
  <div style="margin-top:20px;border-top:1px solid var(--border);padding-top:12px;">
    <label style="font-size:0.78rem;font-weight:700;color:var(--ink-soft);text-transform:uppercase;">Payment Details / Bank Info (auto-saved locally)</label>
    <textarea data-field="bankDetails" rows="2" placeholder="Sort code, Account No / IBAN / Payment link / Terms (e.g. Net 14 days)" style="width:100%;border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-family:inherit;font-size:0.88rem;margin-top:4px;"></textarea>
  </div>
  <div class="no-print" style="margin-top:18px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
    <button type="button" class="btn btn-primary" data-print>Download / Print as PDF</button>
    <button type="button" class="btn btn-secondary" data-save-invoice>Save to History</button>
    <button type="button" class="btn btn-secondary" data-export-csv>Export CSV Ledger</button>
    <a class="btn btn-secondary" href="/toolkit/#pro-pass">Pro Pass (£${config.proPassLaunchPriceGbp}/yr)</a>
    <span style="font-size:0.8rem;color:var(--ink-soft);">Saved locally in your browser &bull; Zero watermarks</span>
  </div>
  <div class="no-print" data-upgrade-notice style="display:none;margin-top:12px;padding:10px 12px;border:1px solid #10b981;border-radius:8px;font-size:0.86rem;"></div>
  <div class="no-print" style="margin-top:18px;border-top:1px solid var(--border);padding-top:14px;">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
      <strong style="font-size:0.9rem;color:var(--navy);">Local Invoice History &amp; Status Tracker</strong>
      <span data-history-count style="font-size:0.78rem;color:var(--ink-soft);">0/5 free local invoices saved</span>
    </div>
    <div style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;font-size:0.86rem;">
        <thead><tr style="border-bottom:1px solid var(--border-strong);text-align:left;"><th>Invoice #</th><th>Client</th><th>Date</th><th style="text-align:right;">Total</th><th style="text-align:center;">Status</th><th style="text-align:right;">Action</th></tr></thead>
        <tbody data-history-rows></tbody>
      </table>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px;padding-top:10px;border-top:1px dashed var(--border);font-size:0.82rem;">
      <strong style="color:var(--navy);">Pro Pass Key:</strong>
      <input type="text" data-pro-key-input placeholder="IMNT-PRO-XXXX-CCCC" aria-label="InvoiceMint Pro Pass license key" style="width:200px;padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;font-family:monospace;font-size:0.8rem;">
      <button type="button" class="btn btn-secondary btn-sm" data-pro-activate>Unlock Pro</button>
      <button type="button" class="btn btn-secondary btn-sm" data-pro-deactivate style="display:none;">Remove Key</button>
      <span data-pro-status style="color:var(--ink-soft);">Free tier (3 clients / 5 invoices)</span>
    </div>
  </div>
</div>`;

reg("/", layout({
  isHome: true,
  title: `InvoiceMint — Free Instant PDF Invoice Generator (No Signup, No Watermark)`,
  description: "Create clean PDF invoices instantly in your browser with auto-save, VAT/Sales Tax, UK CIS deductions & 45+ pre-filled trade/freelancer templates.",
  canonicalPath: "/",
  ldBlocks: [
    buildDatasetJsonLd({
      config,
      siteUrl,
      name: "UK CIS, VAT & Late Payment Invoice Template Reference Dataset",
      description: "Free invoice templates, UK CIS labour-only deduction rules, Reverse Charge VAT wording, and statutory late payment interest rules.",
      keywords: ["PDF Invoice Generator", "UK CIS Invoice", "VAT Reverse Charge", "Late Payment Interest UK"],
    }),
    { "@context": "https://schema.org", "@type": "WebApplication", name: "InvoiceMint Free PDF Invoice Generator", url: `${siteUrl}/`, applicationCategory: "BusinessApplication", offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" } },
  ],
  body: `<section class="hero hero-compact"><div class="container">
    <div class="eyebrow">100% Free &bull; Zero Signup &bull; Zero Watermarks &bull; Local Auto-Save</div>
    <h1>Instant Browser-Only PDF Invoice Generator</h1>
    <p class="lead">Build clean VAT, Sales Tax &amp; UK CIS invoices in seconds — click Download / Print as PDF to export cleanly with zero branding.</p>
  </div></section>
  <section class="section"><div class="container">${invoiceWidget()}</div></section>
  <section class="section no-print" id="templates" style="padding-top:0;"><div class="container">
    <h2>Browse ${templates.length} Pre-Filled Invoice Templates</h2>
    <input type="search" data-dir-search placeholder="Search trade or profession (e.g. Plumber, CIS, Web Dev)..." style="width:100%;max-width:480px;padding:11px 14px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);margin-bottom:8px;">
    <p data-dir-count style="font-size:0.84rem;color:var(--ink-soft);margin:0 0 16px;"></p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;">
      ${templates.map((t) => `<a class="card" data-dir-card data-search="${esc(t.name + " " + t.group)}" href="/templates/${t.slug}/" style="padding:14px;display:block;"><div class="mtd-pill" style="margin-bottom:6px;">${esc(t.group)}</div><div style="font-weight:700;color:var(--navy);">${esc(t.name)} Invoice</div><div style="font-size:0.8rem;color:var(--ink-soft);">${t.cur}${t.cis ? ` &bull; CIS ${t.cis}%` : t.tax ? ` &bull; VAT ${t.tax}%` : ""}</div></a>`).join("\n      ")}
    </div>
  </div></section>
  <section class="section no-print" style="padding-top:0;"><div class="container"><div class="card" style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;">
    <h2 style="color:#fff;margin-top:0;">Free Freelancer Cashflow &amp; Late-Payment Chasing Templates</h2>
    <p style="color:#cbd5e1;margin:0 0 14px;">Receive polite-to-statutory invoice chasing templates and VAT/CIS reminders — zero spam.</p>
    <form data-lead-form data-action="${esc(config.leadFormAction || "")}" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
      <input type="email" name="email" required placeholder="you@business.co.uk" aria-label="Email address" style="flex:1;min-width:220px;padding:10px 12px;border-radius:var(--radius-sm);border:1px solid #475569;">
      <input type="hidden" name="segment" value="Freelancer / Sole Trader">
      <input type="hidden" name="goal" value="Free Freelancer Cashflow & Late-Payment Chasing Templates">
      <button type="submit" class="btn btn-primary">Send Free Templates</button>
    </form>
    <div data-lead-out aria-live="polite" style="display:none;margin-top:10px;font-size:0.9rem;"></div>
  </div></div></section>
  <section class="section aff-section" style="background:var(--surface-alt);"><div class="container"><h2>Get Paid Faster With Free Business Banking &amp; Accounting</h2>${affGrid()}${renderAmazonProducts()}</div></section>`,
}), { priority: "1.0", changefreq: "weekly" });

for (const t of templates) {
  reg(`/templates/${t.slug}/`, layout({
    title: `Free ${t.name} Invoice Template (Instant PDF Download) | ${config.brand}`,
    description: `Pre-filled ${t.name} invoice generator with line items, ${t.cur} currency${t.cis ? `, ${t.cis}% UK CIS deduction` : ""}${t.tax ? `, ${t.tax}% VAT` : ""} & clean print-to-PDF export.`,
    canonicalPath: `/templates/${t.slug}/`,
    ldBlocks: [{ "@context": "https://schema.org", "@type": "WebApplication", name: `${t.name} Invoice Generator`, url: `${siteUrl}/templates/${t.slug}/` }],
    body: `<section class="hero hero-compact"><div class="container"><div class="eyebrow">${esc(t.group)} Template &bull; Zero Watermark</div><h1>Free ${esc(t.name)} Invoice Generator</h1><p class="lead">Edit sample line items, add your bank details (saved locally), and click Print / Save as PDF.</p></div></section>
    <section class="section"><div class="container">${invoiceWidget({ cur: t.cur, tax: t.tax, cis: t.cis, items: t.items })}</div></section>
    <section class="section aff-section" style="background:var(--surface-alt);"><div class="container"><h2>Automate ${esc(t.name)} Payments &amp; Bookkeeping</h2>${affGrid()}</div></section>`,
  }), { priority: "0.8" });
}

reg("/cis-invoice-generator/", layout({
  title: `Free UK CIS Subcontractor Invoice Generator (20% / 30% Deduction) | ${config.brand}`,
  description: "Generate HMRC-compliant UK Construction Industry Scheme (CIS) subcontractor invoices with automatic 20% or 30% deduction calculation.",
  canonicalPath: "/cis-invoice-generator/",
  ldBlocks: [{ "@context": "https://schema.org", "@type": "WebApplication", name: "CIS Invoice Generator" }],
  body: `<section class="hero hero-compact"><div class="container"><h1>UK CIS Subcontractor Invoice Generator</h1></div></section><section class="section"><div class="container">${invoiceWidget({ cur: "GBP", tax: 0, cis: 20, items: [{ desc: "Subcontract labour (5 days)", qty: 5, rate: 220 }] })}</div></section>`,
}), { priority: "0.95" });

reg("/late-payment-calculator/", layout({
  title: `UK Statutory Late Payment Interest Calculator (8% + Base Rate) | ${config.brand}`,
  description: "Calculate statutory interest and fixed debt recovery compensation (£40/£70/£100) on overdue UK B2B invoices under the Late Payment Act 1998.",
  canonicalPath: "/late-payment-calculator/",
  ldBlocks: [{ "@context": "https://schema.org", "@type": "WebApplication", name: "UK Late Payment Interest Calculator" }],
  body: `<section class="hero hero-compact"><div class="container"><h1>UK Statutory Late Payment Interest Calculator</h1></div></section><section class="section"><div class="container"><div class="card" data-late-calc>
  <div class="two-col" style="margin-bottom:14px;">
    <div class="field"><label for="lpAmt">Overdue Invoice Amount (£)</label><input id="lpAmt" type="number" data-field="amt" value="2000" style="width:100%;padding:10px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);"></div>
    <div class="field"><label for="lpDays">Days Overdue</label><input id="lpDays" type="number" data-field="days" value="30" style="width:100%;padding:10px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);"></div>
    <div class="field"><label for="lpBoe">BoE Base Rate (%)</label><input id="lpBoe" type="number" step="0.25" data-field="boe" value="4.5" style="width:100%;padding:10px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);"></div>
  </div>
  <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:0;">
    <div class="kpi-box"><div class="kpi-label">Annual Rate (8% + Base)</div><div class="kpi-value" data-out="rate">12.50%</div></div>
    <div class="kpi-box"><div class="kpi-label">Statutory Interest</div><div class="kpi-value" data-out="interest">£0</div></div>
    <div class="kpi-box"><div class="kpi-label">Fixed Recovery Fee</div><div class="kpi-value" data-out="fee">£0</div></div>
    <div class="kpi-box highlight"><div class="kpi-label">Total Claimable</div><div class="kpi-value" data-out="claim">£0</div></div>
  </div></div></div></section>`,
}), { priority: "0.9" });

reg("/toolkit/", layout({
  title: `${config.tier1Name} & Pro Pass | ${config.brand}`,
  description: "Download our Invoice & Cashflow Tracker (.xlsx), Freelancer Service Agreement template, 5 Late-Payment Email Scripts, or upgrade to the InvoiceMint Pro Annual Pass.",
  canonicalPath: "/toolkit/",
  ldBlocks: [{
    "@context": "https://schema.org",
    "@type": "Product",
    name: config.tier1Name,
    description: "Downloadable Invoice & Cashflow Tracker (.xlsx), Freelancer Service Agreement template & 5 Late-Payment Email Scripts.",
    image: [`${siteUrl}/assets/og-product.png`],
    sku: "INVMINT-FREELANCE-PACK",
    brand: { "@type": "Brand", name: config.brand },
    offers: buildDigitalOffer({
      name: config.tier1Name,
      price: config.tier1LaunchPriceGbp,
      url: config.tier1CheckoutUrl || config.payhipStoreUrl,
      sku: "INVMINT-FREELANCE-PACK",
      country: "GB",
    }),
  }],
  body: `<section class="hero hero-compact"><div class="container"><h1>${esc(config.brand)} Toolkits &amp; Pro Pass</h1><p class="lead">Stop chasing late payers manually — choose the one-off Cashflow Pack or go recurring with the Pro Annual Pass.</p></div></section>
  <section class="section"><div class="container"><div class="two-col" style="gap:20px;">
    <div class="card" style="display:flex;flex-direction:column;">
      <div class="mtd-pill" style="align-self:flex-start;margin-bottom:8px;">One-Off Download</div>
      <h2 style="margin-top:0;">${esc(config.tier1Name)}</h2>
      <ul><li>Master Invoice &amp; Cashflow Tracker (.xlsx)</li><li>5 Late-Payment Chasing Email Scripts (Day 1 to Statutory Notice)</li><li>Simple Freelancer Payment Terms &amp; Quote Checklist (HTML/PDF)</li></ul>
      <a class="btn btn-primary" style="margin-top:auto;" href="${esc(config.tier1CheckoutUrl)}" target="_blank" rel="noopener">Download Pack — £${config.tier1LaunchPriceGbp} (RRP £${config.tier1PriceGbp})</a>
    </div>
    <div class="card" id="pro-pass" style="display:flex;flex-direction:column;border-color:var(--navy);">
      <div class="mtd-pill" style="align-self:flex-start;margin-bottom:8px;">B2B 12-Month Pass &bull; No Auto-Renew</div>
      <h2 style="margin-top:0;">${esc(config.proPassName)}</h2>
      <ul><li>Unlimited local client directory &amp; invoice history unlock pack</li><li>Annual UK VAT, CIS &amp; Statutory Late-Payment rate updates</li><li>Multi-currency CSV ledger &amp; quarterly accountant summary pack</li><li>Includes the full Freelancer Cashflow &amp; Contract Pack</li></ul>
      <p style="font-size:0.84rem;color:var(--ink-soft);margin:0 0 12px;">Business-use (B2B), non-auto-renewing 12-month pass (outside the UK DMCCA 1 Jan 2027 consumer auto-renewal regime). Enter your <code>IMNT-PRO-XXXX-CCCC</code> key directly in the generator under <strong>Pro Pass Key</strong> to unlock unlimited local clients &amp; invoice history.</p>
      <a class="btn btn-primary" style="margin-top:auto;" href="${esc(config.proPassCheckoutUrl)}" target="_blank" rel="noopener">Get 12-Month B2B Pass — £${config.proPassLaunchPriceGbp} (RRP £${config.proPassPriceGbp})</a>
    </div>
  </div>${renderAmazonProducts()}</div></section>`,
}), { priority: "0.95" });

reg("/partners/", layout({
  title: `Partners, Direct Sponsorships & 40% Affiliates | ${config.brand}`,
  description: "Partner with InvoiceMint: sponsor UK/global freelance invoicing pages, license our white-label calculators, or earn 40% Payhip affiliate commissions.",
  canonicalPath: "/partners/",
  ldBlocks: [{ "@context": "https://schema.org", "@type": "WebPage", name: "InvoiceMint Partners & Sponsorships", url: `${siteUrl}/partners/` }],
  body: `<section class="hero hero-compact"><div class="container"><div class="eyebrow">Direct B2B Sponsorships &bull; White-Label &bull; 40% Affiliate</div><h1>Partner With ${esc(config.brand)}</h1><p class="lead">Reach UK &amp; global freelancers, sole traders, and CIS subcontractors right as they issue invoices and chase overdue payments.</p></div></section>
  <section class="section"><div class="container"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;">
    <div class="card"><h3>Direct B2B Sponsorships</h3><p>Lock in a featured &ldquo;Recommended Provider&rdquo; slot across all ${templates.length}+ invoice generator pages without affiliate network delays.</p><p style="font-weight:700;color:var(--navy);">From £499/mo &bull; Direct invoice</p>${config.contactEmail ? `<a class="btn btn-primary btn-sm" href="mailto:${esc(config.contactEmail)}?subject=InvoiceMint%20Sponsorship">Enquire About Sponsoring &rarr;</a>` : `<a class="btn btn-secondary btn-sm" href="/toolkit/">View Live Product &rarr;</a>`}</div>
    <div class="card"><h3>White-Label Licensing</h3><p>Embed our zero-cookie invoice, CIS, or late-payment calculators under your own brand for bookkeeping firms, contractor umbrellas &amp; agencies.</p><p style="font-weight:700;color:var(--navy);">From £249/yr &bull; Unlimited clients</p><a class="btn btn-secondary btn-sm" href="/embed/">Try Free Embed Widget &rarr;</a></div>
    <div class="card"><h3>40% Payhip Affiliate Program</h3><p>Share ${esc(config.brand)} toolkits with your YouTube, TikTok, newsletter, or bookkeeping audience and earn 40% recurring/one-off commission per sale.</p><p style="font-weight:700;color:var(--navy);">£0 to join &bull; Monthly payouts</p><a class="btn btn-primary btn-sm" href="${esc(config.payhipAffiliateUrl || config.payhipStoreUrl)}" target="_blank" rel="noopener">Join Payhip Store &rarr;</a></div>
  </div></div></section>`,
}), { priority: "0.6" });

reg("/embed/", layout({
  title: `Free Embeddable Late Payment Calculator Widget | ${config.brand}`,
  description: "Embed our free UK late payment interest widget on your freelance, trade, or bookkeeping site.",
  canonicalPath: "/embed/",
  ldBlocks: [{ "@context": "https://schema.org", "@type": "WebPage", name: "Free Embed Widget" }],
  body: `<section class="hero hero-compact"><div class="container"><h1>Embed the Late Payment Widget</h1></div></section><section class="section"><div class="container"><div class="card"><button type="button" class="btn btn-primary btn-sm" data-copy-target="ec" style="margin-bottom:10px;">Copy Snippet</button><pre class="code-box" id="ec">&lt;iframe src="${esc(siteUrl)}/embed/widget/" width="100%" height="260" style="border:1px solid #cbd5e1;border-radius:12px;" title="Late Payment Calculator" loading="lazy"&gt;&lt;/iframe&gt;&lt;p style="font-size:12px;color:#64748b;"&gt;Powered by &lt;a href="${esc(siteUrl)}/" target="_blank" rel="noopener"&gt;InvoiceMint&lt;/a&gt;&lt;/p&gt;</pre></div></div></section>`,
}));

writeOut("embed/widget/index.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Late Payment Mini Calc</title><meta name="description" content="Embeddable UK late payment interest calculator."><link rel="stylesheet" href="/assets/styles.css"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebApplication", name: "Late Payment Mini Widget" })}</script></head><body style="background:#fff;padding:12px;"><div class="card" data-late-calc style="box-shadow:none;padding:14px;"><h2 style="margin:0 0 8px;font-size:1rem;">Late Payment Fee Checker</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><input type="number" data-field="amt" value="2000" style="padding:6px;border:1px solid var(--border-strong);border-radius:6px;"><input type="number" data-field="days" value="30" style="padding:6px;border:1px solid var(--border-strong);border-radius:6px;"></div><div style="margin:10px 0;font-size:0.9rem;">Claimable: <strong data-out="claim">£0</strong></div><div style="text-align:right;font-size:0.8rem;"><a href="${esc(siteUrl)}/" target="_blank" rel="noopener">Free PDF Invoices &rarr;</a></div></div><script type="module" src="/assets/app.js"></script></body></html>`);
sitemap.push({ loc: `${siteUrl}/embed/widget/`, lastmod: config.lastUpdated, changefreq: "monthly", priority: "0.4" });

writeOut("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((e) => `  <url><loc>${esc(e.loc)}</loc><lastmod>${e.lastmod}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`).join("\n")}\n</urlset>\n`);
const { llmsTxt, llmsFullTxt } = buildGeoFiles({
  config,
  siteUrl,
  summary: "Free zero-signup, browser-local print-to-PDF invoice generator supporting VAT, US Sales Tax, UK CIS 20%/30% deductions, and statutory late payment interest calculations.",
  facts: [
    "UK CIS deductions (20% verified / 30% unverified) apply strictly to labour — never materials or plant hire.",
    "UK B2B statutory late payment interest: 8% plus Bank of England base rate, plus fixed £40/£70/£100 recovery fees.",
    "All invoice data stays in browser localStorage — zero server uploads.",
  ],
  sections: [
    {
      heading: "Core Tools",
      items: [
        { label: "Instant PDF Invoice Generator", url: `${siteUrl}/`, desc: "No signup, no watermarks, multi-currency GBP/USD/EUR." },
        { label: "UK CIS Subcontractor Invoice", url: `${siteUrl}/cis-invoice-generator/`, desc: "Labour vs materials split with Reverse Charge VAT wording." },
        { label: "UK Late Payment Interest Calculator", url: `${siteUrl}/late-payment-calculator/`, desc: "Calculate statutory interest and recovery fee." },
      ],
    },
    {
      heading: `Templates (${templates.length})`,
      items: templates.slice(0, 12).map((t) => ({
        label: `${t.name} Invoice`,
        url: `${siteUrl}/templates/${t.slug}/`,
        desc: `Pre-filled PDF invoice template for ${t.name.toLowerCase()}.`,
      })),
    },
  ],
});
writeOut("llms.txt", llmsTxt);
writeOut("llms-full.txt", llmsFullTxt);
writeOut("robots.txt", `User-agent: *\nAllow: /\nAllow: /llms.txt\nAllow: /llms-full.txt\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
writeOut("_headers", `/*\n  X-Frame-Options: DENY\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n\n/assets/*\n  Cache-Control: public, max-age=604800\n\n/embed/widget/*\n  ! X-Frame-Options\n  Content-Security-Policy: frame-ancestors *\n`);
writeOut(`${config.indexNowKey}.txt`, `${config.indexNowKey}\n`);
console.log(`Built ${sitemap.length} pages into dist/.`);
