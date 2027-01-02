/**
 * Self-contained GEO (/llms.txt, /llms-full.txt, Dataset JSON-LD) &
 * Unmonetized Affiliate Click-Capture Modal helper.
 * Copied verbatim into each standalone sub-site repo so Pages/Actions builds
 * never import across repository boundaries.
 */

export const AFFILIATE_HOST_PATTERNS =
  /(awin1\.com|partnerstack|grsm\.io|impact\.com|sjv\.io|pxf\.io|onepath\.io|dpbolvw|anrdoezrs|jdoqocy|tkqlhce|kqzyfj|flexlinks|fxo\.co|shareasale|partnerize|prf\.hn|getreditus|refer\.|aff\b|ref=|utm_source=)/i;

function escAttr(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function isTrackedAffiliateUrl(url) {
  return AFFILIATE_HOST_PATTERNS.test(String(url || ""));
}

export function sortAffiliatesTrackedFirst(list) {
  if (!Array.isArray(list)) return [];
  return [...list].sort(
    (a, b) => Number(isTrackedAffiliateUrl(b?.url)) - Number(isTrackedAffiliateUrl(a?.url))
  );
}

export function partnerLinkAttrs(partner) {
  if (!partner || !partner.url || isTrackedAffiliateUrl(partner.url)) return "";
  const badge = partner.badge || partner.category || partner.categoryLabel || "Software";
  return ` data-untracked-partner="${escAttr(partner.name)}" data-partner-badge="${escAttr(badge)}" data-partner-url="${escAttr(partner.url)}"`;
}

export function buildDatasetJsonLd({ config, siteUrl, name, description, keywords = [], temporalCoverage = "2026/2028" }) {
  const cleanSite = String(siteUrl || config?.siteUrl || "").replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: name || `${config?.brand || "Portfolio"} Statutory & Benchmark Dataset`,
    description: description || config?.tagline || "",
    url: `${cleanSite}/`,
    temporalCoverage,
    isAccessibleForFree: true,
    creator: {
      "@type": "Organization",
      name: config?.brand || "QuarterKit",
      url: `${cleanSite}/`,
    },
    keywords,
    distribution: [
      {
        "@type": "DataDownload",
        encodingFormat: "text/markdown",
        contentUrl: `${cleanSite}/llms-full.txt`,
      },
      {
        "@type": "DataDownload",
        encodingFormat: "text/plain",
        contentUrl: `${cleanSite}/llms.txt`,
      },
    ],
  };
}

export function buildGeoFiles({ config, siteUrl, summary, facts = [], sections = [], tablesMd = "" }) {
  const cleanSite = String(siteUrl || config?.siteUrl || "").replace(/\/+$/, "");
  const updated = config?.lastUpdated || new Date().toISOString().slice(0, 10);
  const brand = config?.brand || "Site";

  const llmsLines = [
    `# ${brand}`,
    "",
    `> ${summary || config?.tagline || ""}`,
    "",
    `Updated: ${updated}`,
    `Full machine-readable benchmark & statutory reference: ${cleanSite}/llms-full.txt`,
    "",
  ];
  if (facts.length > 0) {
    llmsLines.push("## Key Facts", ...facts.map((f) => `- ${f}`), "");
  }
  for (const sec of sections) {
    llmsLines.push(`## ${sec.heading}`);
    for (const item of sec.items || []) {
      llmsLines.push(`- [${item.label}](${item.url}): ${item.desc}`);
    }
    llmsLines.push("");
  }
  const llmsTxt = `${llmsLines.join("\n").trim()}\n`;

  const fullLines = [
    `# ${brand} — Complete Reference & Benchmark Data`,
    "",
    `Source: ${cleanSite}/`,
    `Last Updated: ${updated}`,
    "",
    summary || config?.tagline || "",
    "",
  ];
  if (facts.length > 0) {
    fullLines.push("## Statutory & Benchmark Highlights", ...facts.map((f) => `- ${f}`), "");
  }
  if (tablesMd) {
    fullLines.push(tablesMd.trim(), "");
  }
  for (const sec of sections) {
    fullLines.push(`## ${sec.heading}`);
    for (const item of sec.items || []) {
      fullLines.push(`- **${item.label}** (${item.url}) — ${item.desc}`);
    }
    fullLines.push("");
  }
  const llmsFullTxt = `${fullLines.join("\n").trim()}\n`;

  return { llmsTxt, llmsFullTxt };
}

export function renderPartnerCaptureModal({
  brand = "QuarterKit",
  leadFormAction = "",
  toolkitUrl = "",
  toolkitLabel = "Download the 2027 Toolkit",
  livePartner = null,
} = {}) {
  const action = escAttr(leadFormAction || "");
  const safeBrand = escAttr(brand);
  const recHtml = livePartner && livePartner.url
    ? `<a id="qkPmRec" href="${escAttr(livePartner.url)}" target="_blank" rel="sponsored noopener noreferrer" style="display:inline-block;padding:8px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:0.86rem;font-weight:600;text-decoration:none;margin-bottom:10px;">Vetted live alternative: ${escAttr(livePartner.name)} &rarr;</a>`
    : toolkitUrl
      ? `<a id="qkPmRec" href="${escAttr(toolkitUrl)}" style="display:inline-block;padding:8px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:0.86rem;font-weight:600;text-decoration:none;margin-bottom:10px;">${escAttr(toolkitLabel)} &rarr;</a>`
      : "";

  return `
<div id="qkPartnerModal" hidden role="dialog" aria-modal="true" aria-labelledby="qkPmTitle" style="position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.62);display:none;align-items:center;justify-content:center;padding:16px;">
  <div style="background:#ffffff;color:#0f172a;max-width:480px;width:100%;border-radius:14px;padding:24px;box-shadow:0 20px 50px rgba(15,23,42,0.28);position:relative;text-align:left;">
    <button type="button" id="qkPmClose" aria-label="Close modal" style="position:absolute;top:12px;right:12px;border:0;background:#f1f5f9;color:#334155;width:30px;height:30px;border-radius:999px;font-size:18px;cursor:pointer;line-height:1;">&times;</button>
    <div style="font-size:0.75rem;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#047857;margin-bottom:6px;">${safeBrand} &bull; Free Comparison</div>
    <h3 id="qkPmTitle" style="margin:0 0 8px;font-size:1.2rem;line-height:1.3;color:#0f172a;">Before you visit <span id="qkPmName">this provider</span></h3>
    <p style="margin:0 0 14px;font-size:0.9rem;color:#475569;line-height:1.45;">Want our free 2027 comparison &amp; fee checklist emailed to you so you can compare options side by side?</p>
    ${recHtml}
    <form id="qkPmForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <input id="qkPmEmail" type="email" required placeholder="you@business.com" aria-label="Email address" style="flex:1;min-width:190px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.92rem;color:#0f172a;background:#fff;">
      <button type="submit" id="qkPmSubmit" style="padding:10px 16px;border:0;border-radius:8px;background:#0f172a;color:#fff;font-weight:600;cursor:pointer;font-size:0.9rem;">Send Checklist</button>
    </form>
    <div id="qkPmMsg" aria-live="polite" style="font-size:0.84rem;min-height:18px;margin-bottom:10px;color:#065f46;"></div>
    <div style="border-top:1px solid #e2e8f0;padding-top:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <a id="qkPmContinue" href="#" target="_blank" rel="noopener noreferrer" style="font-size:0.88rem;font-weight:600;color:#0f172a;text-decoration:underline;">Continue directly to provider &rarr;</a>
      <button type="button" id="qkPmDismiss" style="border:0;background:transparent;color:#64748b;font-size:0.82rem;cursor:pointer;">Cancel</button>
    </div>
  </div>
</div>
<script>
(function(){
  var modal = document.getElementById("qkPartnerModal");
  if (!modal) return;
  var nameEl = document.getElementById("qkPmName");
  var contEl = document.getElementById("qkPmContinue");
  var form = document.getElementById("qkPmForm");
  var emailEl = document.getElementById("qkPmEmail");
  var msgEl = document.getElementById("qkPmMsg");
  var submitBtn = document.getElementById("qkPmSubmit");
  var currentPartner = "";
  var currentUrl = "";
  var action = ${JSON.stringify(leadFormAction || "")};

  function close() {
    modal.style.display = "none";
    modal.hidden = true;
    msgEl.textContent = "";
  }
  function open(name, url) {
    currentPartner = name || "this provider";
    currentUrl = url || "#";
    if (nameEl) nameEl.textContent = currentPartner;
    if (contEl) {
      contEl.href = currentUrl;
      contEl.textContent = "Continue directly to " + currentPartner + " \u2192";
    }
    msgEl.textContent = "";
    modal.hidden = false;
    modal.style.display = "flex";
    if (emailEl) setTimeout(function(){ emailEl.focus(); }, 30);
  }
  document.addEventListener("click", function(e) {
    var link = e.target.closest ? e.target.closest("[data-untracked-partner]") : null;
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    open(link.getAttribute("data-untracked-partner"), link.getAttribute("data-partner-url") || link.getAttribute("href"));
  });
  document.getElementById("qkPmClose")?.addEventListener("click", close);
  document.getElementById("qkPmDismiss")?.addEventListener("click", close);
  modal.addEventListener("click", function(e){ if (e.target === modal) close(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && !modal.hidden) close(); });
  if (form) {
    form.addEventListener("submit", async function(e) {
      e.preventDefault();
      var em = (emailEl.value || "").trim();
      if (!em || em.indexOf("@") === -1) {
        msgEl.style.color = "#b91c1c";
        msgEl.textContent = "Please enter a valid email address.";
        return;
      }
      if (submitBtn) submitBtn.disabled = true;
      msgEl.style.color = "#475569";
      msgEl.textContent = "Sending...";
      try {
        if (action) {
          var r = await fetch(action, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              email: em,
              segment: ${JSON.stringify(brand)},
              goal: "Comparison & Match: " + currentPartner,
              source: window.location.href,
            }),
          });
          if (!r.ok) throw new Error("HTTP " + r.status);
        }
        msgEl.style.color = "#065f46";
        msgEl.textContent = "Sent! Check " + em + " — or click Continue below.";
        form.reset();
      } catch (err) {
        msgEl.style.color = "#b91c1c";
        msgEl.textContent = "Could not send right now. You can continue directly below.";
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
</script>`;
}
