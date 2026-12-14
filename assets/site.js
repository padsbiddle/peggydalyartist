// Renders every page from content.json. You should not need to edit this file:
// artworks, prices, email and Instagram all live in content.json.

const euro = (n) => "€" + Number(n).toLocaleString("en-IE");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Original prices are not shown on the site (Padraig, 8 Dec 2026): always "price on request".
const priceOf = () => "Price on request";

const NAV = [
  ["index.html", "Gallery"],
  ["prints.html", "Prints"],
  ["about.html", "About"],
  ["contact.html", "Contact"],
];

function renderChrome(data, page) {
  const current = { gallery: "index.html", artwork: "index.html", prints: "prints.html", about: "about.html", contact: "contact.html" }[page];
  const banner = data.showPreviewBanner
    ? `<div class="preview-banner" role="note">Preview: images, titles, prices and contact details marked PLACEHOLDER are not final.</div>`
    : "";
  document.getElementById("site-header").outerHTML = `${banner}
    <header class="site">
      <a class="name" href="index.html">${esc(data.artist)}${data.role ? ` <span class="role">${esc(data.role)}</span>` : ""}</a>
      <nav aria-label="Main"><ul>${NAV.map(([href, label]) =>
        `<li><a href="${href}"${href === current ? ' aria-current="page"' : ""}>${label}</a></li>`).join("")}</ul></nav>
    </header>`;
  document.getElementById("site-footer").outerHTML = `
    <footer class="site">
      <p>© ${new Date().getFullYear()} ${esc(data.artist)}. All images are the artist's own work and may not be reproduced without permission. <a href="privacy.html">Privacy</a></p>
    </footer>`;
}

// Status comes from the sheet: "available", "sold" or "not for sale".
const originalOf = (a) =>
  a.status === "sold" ? '<span class="sold">Sold</span>' : a.status === "not for sale" ? "Not for sale" : priceOf(a);

const printsFrom = (data) => euro(Math.min(...data.prints.map((p) => p.price)));

function priceLine(a, data) {
  const prints = `Prints from ${printsFrom(data)}`;
  // Sold paintings lead with the prints, so a sale reads as "you can still have this one".
  return a.status === "available" ? `Original: price on request · ${prints}` : `<span class="prints-lead">${prints}</span> · ${a.status === "sold" ? '<span class="sold">Original sold</span>' : "Original not for sale"}`;
}

// Gallery uses the straight-on "image" if there is one, else the first in-situ photo.
const thumbOf = (a) => (a.image ? { src: a.image, alt: a.alt } : (a.photos || [])[0] || { src: "", alt: "" });
// Detail page leads with the in-situ photos, then the straight-on image.
const allPhotos = (a) => [...(a.photos || []), ...(a.image ? [{ src: a.image, alt: a.alt }] : [])];

// Responsive images: smaller copies live in images/sizes/<name>-800.jpg and -1200.jpg
// (made by tools/make-web-images.py). Phones and tablets get those instead of the
// full 2000 px file. If the smaller copies are missing, the full image is used.
function picture(src, alt, sizes, eager = false) {
  const m = /^images\/([^/]+)\.jpe?g$/i.exec(src || "");
  const srcset = m
    ? ` srcset="images/sizes/${esc(m[1])}-800.jpg 800w, images/sizes/${esc(m[1])}-1200.jpg 1200w, ${esc(src)} 2000w" sizes="${sizes}" onerror="if(this.srcset){this.removeAttribute('srcset')}"`
    : "";
  const load = eager ? ' fetchpriority="high"' : ' loading="lazy"';
  return `<img src="${esc(src)}"${srcset} alt="${esc(alt)}"${load} decoding="async" width="1200" height="900">`;
}
const GRID_SIZES = "(min-width: 1100px) 340px, (min-width: 700px) 45vw, 92vw";
const DETAIL_SIZES = "(min-width: 1100px) 640px, (min-width: 760px) 58vw, 92vw";

function figures(list, cls = "photos") {
  return list.length ? `<div class="${cls}">${list.map((p, i) =>
    `<figure>${picture(p.src, p.alt, DETAIL_SIZES, i === 0 && cls === "photos")}</figure>`).join("")}</div>` : "";
}

// Gallery: paintings for sale first, then sold / not-for-sale ones (prints only).
// Within each group the order is the sheet's row order.
function renderGallery(data) {
  const card = (a) => `
    <li>
      <a href="artwork.html?id=${encodeURIComponent(a.id)}">
        <div class="frame">${picture(thumbOf(a).src, thumbOf(a).alt, GRID_SIZES)}${a.status === "sold" ? '<span class="sold-tag">Prints available</span>' : ""}</div>
        <h3 class="title">${esc(a.title)}</h3>
        <p class="meta">${[a.medium, a.framedSize && a.framedSize + " framed"].filter(Boolean).map(esc).join(" · ")}</p>
        <p class="meta">${priceLine(a, data)}</p>
      </a>
    </li>`;
  const groups = {
    "gallery-available": data.artworks.filter((a) => a.status === "available"),
    "gallery-prints": data.artworks.filter((a) => a.status !== "available"),
  };
  for (const [id, list] of Object.entries(groups)) {
    const ul = document.getElementById(id);
    ul.innerHTML = list.map(card).join("");
    ul.closest("section").hidden = list.length === 0;
  }
}

function printTable(data) {
  return `<table>
    <caption class="sr-only">Print sizes and prices</caption>
    <thead><tr><th scope="col">Print size</th><th scope="col">Mount size</th><th scope="col" class="price">Price</th></tr></thead>
    <tbody>${data.prints.map((p) =>
      `<tr><td>${esc(p.print)}</td><td>${esc(p.mount)}</td><td class="price">${euro(p.price)}</td></tr>`).join("")}</tbody>
  </table>
  <p class="meta lead-time">Please allow 2 weeks for prints not currently in stock.</p>`;
}

// Ready-made prints in stock for one painting ("printStock" comes from the sheet's
// Print register, via the "Prints in stock" column of the Website tab).
const dims = (s) => String(s).replace(/(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)/g, "$1 x $2");
const stockCount = (a) => (a.printStock || []).reduce((n, s) => n + s.count, 0);
function stockLabel(s) {
  const m = String(s.product).match(/^(.*?)\s+(mounted|framed)$/i);
  const mount = m ? dims(m[1]) : dims(s.product);
  const kind = m ? m[2].toLowerCase() : "";
  return `${esc(dims(s.print))}" print, ${kind === "framed" ? `framed (${esc(mount)})` : `in ${esc(mount)} mount`}`;
}
function stockList(a) {
  const list = a.printStock || [];
  if (!list.length) return "";
  return `<h3>In stock now</h3>
    <ul class="stock">${list.map((s) => `<li><span>${stockLabel(s)}</span> <span class="price">${typeof s.price === "number" ? euro(s.price) : "Price on request"}</span> <span class="meta">${s.count === 1 ? "1 left" : s.count + " in stock"}</span></li>`).join("")}</ul>`;
}

function renderArtwork(data) {
  const id = new URLSearchParams(location.search).get("id");
  const a = data.artworks.find((x) => x.id === id);
  const el = document.getElementById("artwork");
  if (!a) {
    el.innerHTML = `<h1>Painting not found</h1><p><a href="index.html">Back to the gallery</a></p>`;
    return;
  }
  document.title = `${a.title} | ${data.artist}`;
  const enquire = `contact.html?artwork=${encodeURIComponent(a.title)}`;
  el.innerHTML = `
    <a class="back" href="index.html">← Back to the gallery</a>
    <div class="artwork">
      ${figures(allPhotos(a))}
      <div>
        <h1>${esc(a.title)}</h1>
        ${a.description ? `<p>${esc(a.description)}</p>` : ""}
        <dl>
          ${a.medium ? `<dt>Medium</dt><dd>${esc(a.medium)}</dd>` : ""}
          ${a.framedSize ? `<dt>Framed size</dt><dd>${esc(a.framedSize)}</dd>` : ""}
          <dt>Original</dt><dd>${originalOf(a)}</dd>
        </dl>
        ${a.status === "available" ? `<p><a class="button" href="${enquire}">Enquire about this painting</a></p>` : ""}
        <h2>Prints</h2>
        ${stockList(a)}
        ${a.printStock && a.printStock.length ? "<h3>Standard sizes</h3>" : ""}
        ${printTable(data)}
        <p>${printLink(a, data)}</p>
      </div>
    </div>`;
}

// Prints are sold elsewhere (e.g. Etsy). Each painting links to its own listing ("printUrl"
// from the sheet), else to the shop ("printShop" in content.json), else to the contact form.
function printLink(a, data) {
  const url = a.printUrl || data.printShop;
  return url
    ? `<a class="button" href="${esc(url)}" target="_blank" rel="noopener">Buy a print<span class="sr-only"> of ${esc(a.title)}</span> <span aria-hidden="true">↗</span></a>`
    : `<a class="button" href="contact.html?artwork=${encodeURIComponent(a.title + " (print)")}">Order a print<span class="sr-only"> of ${esc(a.title)}</span></a>`;
}

function renderPrints(data) {
  document.getElementById("print-table").innerHTML = printTable(data);
  document.getElementById("print-photos").innerHTML = figures(data.printPhotos || [], "photos print-photos");
  document.getElementById("print-gallery").innerHTML = data.artworks.map((a) => `
    <li>
      <a href="artwork.html?id=${encodeURIComponent(a.id)}">
        <div class="frame">${picture(thumbOf(a).src, thumbOf(a).alt, GRID_SIZES)}</div>
        <h3 class="title">${esc(a.title)}</h3>
        <p class="meta">${[`Prints from ${printsFrom(data)}`, stockCount(a) && `${stockCount(a)} in stock`].filter(Boolean).join(" · ")}</p>
      </a>
    </li>`).join("");
}

function renderContact(data) {
  const email = document.getElementById("email-link");
  const insta = document.getElementById("instagram-link");
  email.href = "mailto:" + data.email;
  email.textContent = data.email;
  insta.href = "https://instagram.com/" + data.instagram;
  insta.textContent = "@" + data.instagram;

  const artwork = new URLSearchParams(location.search).get("artwork");
  if (artwork) document.getElementById("subject").value = "Enquiry: " + artwork;

  // The form posts to our own Google Apps Script (tools/contact-form.gs), which
  // emails Peggy and saves a copy in the sheet. Its web app URL is "formEndpoint"
  // in content.json. Sent in the background so the visitor sees a thank-you message.
  const form = document.getElementById("contact-form");
  const status = document.getElementById("form-status");
  const button = form.querySelector("button");
  if (!/^https:\/\/script\.google\.com\//.test(data.formEndpoint || "")) {
    document.getElementById("form-notice").classList.remove("hidden");
    button.disabled = true;
    return;
  }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const res = await fetch(data.formEndpoint, {
        method: "POST",
        body: new URLSearchParams(new FormData(form)),
      });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error || "failed");
      form.reset();
      status.textContent = "Thank you. Your message has been sent and Peggy will be in touch soon.";
    } catch {
      status.textContent = "Sorry, that didn't send. Please email " + data.email + " instead.";
    } finally {
      button.disabled = false;
    }
  });
}

(async () => {
  const page = document.body.dataset.page;
  const data = await (await fetch("content.json", { cache: "no-cache" })).json();
  renderChrome(data, page);
  for (const a of document.querySelectorAll(".privacy-email")) {
    a.href = "mailto:" + data.email;
    a.textContent = data.email;
  }
  ({ gallery: renderGallery, artwork: renderArtwork, prints: renderPrints, contact: renderContact }[page] || (() => {}))(data);
})();
