/* PresidoSoftwaresSolution — online content, accounts, logo and quote basket for every public page. */
(function () {
  "use strict";

  var BASKET_KEY = "ps_quote_basket";
  var BASKET_ID_KEY = "ps_basket_id";
  var DEFAULT_WHATSAPP = "2348139390725";
  var currentContent = null;

  function readLocal(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeLocal(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* Browsers can block storage; the site still works for this page view. */
    }
  }

  function getBasketId() {
    var id = "";
    try { id = window.localStorage.getItem(BASKET_ID_KEY) || ""; } catch (error) { id = ""; }
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) {
      id = window.crypto && typeof window.crypto.randomUUID === "function"
        ? window.crypto.randomUUID()
        : "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { window.localStorage.setItem(BASKET_ID_KEY, id); } catch (error) { /* ignore */ }
    }
    return id;
  }

  function normalizeItems(items) {
    if (!Array.isArray(items)) return [];
    return items.slice(0, 20).map(function (item) {
      var qty = Number(item && item.qty);
      return {
        id: String((item && item.id) || "").slice(0, 80),
        name: String((item && item.name) || "").trim().slice(0, 120),
        price: String((item && item.price) || "").trim().slice(0, 120),
        qty: Math.min(50, Math.max(1, Number.isFinite(qty) ? Math.round(qty) : 1))
      };
    }).filter(function (item) { return item.name; });
  }

  function getBasket() {
    return normalizeItems(readLocal(BASKET_KEY, []));
  }

  function basketCount() {
    return getBasket().reduce(function (total, item) { return total + (Number(item.qty) || 1); }, 0);
  }

  function notifyBasket() {
    window.dispatchEvent(new CustomEvent("ps:basket-change", { detail: { count: basketCount() } }));
  }

  function persistOnline(items) {
    try {
      fetch("/api/basket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ basketId: getBasketId(), items: items })
      }).catch(function () { /* Local copy is still available. */ });
    } catch (error) {
      /* No fetch available; local copy is still available. */
    }
  }

  function saveBasket(items) {
    var next = normalizeItems(items);
    writeLocal(BASKET_KEY, next);
    notifyBasket();
    persistOnline(next);
  }

  function loadBasket() {
    var local = getBasket();
    try {
      return fetch("/api/basket?basketId=" + encodeURIComponent(getBasketId()), { cache: "no-store" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (data && data.ok && Array.isArray(data.items)) {
            var online = normalizeItems(data.items);
            writeLocal(BASKET_KEY, online);
            notifyBasket();
            return online;
          }
          return local;
        })
        .catch(function () { return local; });
    } catch (error) {
      return Promise.resolve(local);
    }
  }

  function addToBasket(product) {
    if (!product || !product.name) return;
    var items = getBasket();
    var existing = items.find(function (item) { return item.name === product.name; });
    if (existing) existing.qty = Math.min(50, (Number(existing.qty) || 1) + 1);
    else items.push({
      id: product.id || "",
      name: product.name,
      price: product.price || "",
      qty: 1
    });
    saveBasket(items);
    showBasketPrompt(product.name);
  }

  function setQty(name, qty) {
    var items = getBasket();
    var existing = items.find(function (item) { return item.name === name; });
    if (!existing) return;
    var value = Math.round(Number(qty) || 0);
    if (value <= 0) {
      saveBasket(items.filter(function (item) { return item.name !== name; }));
      return;
    }
    existing.qty = Math.min(50, value);
    saveBasket(items);
  }

  function removeFromBasket(name) {
    saveBasket(getBasket().filter(function (item) { return item.name !== name; }));
  }

  function showBasketPrompt(name) {
    var prompt = document.getElementById("ps-basket-prompt");
    if (!prompt) {
      prompt = document.createElement("div");
      prompt.id = "ps-basket-prompt";
      prompt.className = "basket-prompt";
      prompt.setAttribute("role", "status");
      prompt.setAttribute("aria-live", "polite");
      prompt.innerHTML =
        '<div class="basket-prompt-icon" aria-hidden="true">✓</div>' +
        '<div class="basket-prompt-copy"><strong>Thank you!</strong>' +
        '<span class="basket-prompt-message"></span></div>' +
        '<div class="basket-prompt-actions">' +
        '<a class="btn btn-sm btn-primary" href="cart.html">Complete your quote ' +
        '<svg class="arrow-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
        '<path d="M6 14 14 6M8 6h6v6" stroke="currentColor" stroke-width="1.8" ' +
        'stroke-linecap="round" stroke-linejoin="round"/></svg></a>' +
        '<button class="basket-prompt-close" type="button" aria-label="Dismiss message">×</button>' +
        '</div>';
      document.body.appendChild(prompt);
      prompt.querySelector(".basket-prompt-close").addEventListener("click", function () {
        prompt.classList.remove("show");
      });
      prompt.addEventListener("click", function (event) {
        if (event.target.closest("a")) prompt.classList.remove("show");
      });
    }
    prompt.querySelector(".basket-prompt-message").textContent =
      name + " is in your quote basket. Let's complete your quote and send it to us.";
    prompt.classList.add("show");
    window.clearTimeout(showBasketPrompt.timer);
    showBasketPrompt.timer = window.setTimeout(function () {
      prompt.classList.remove("show");
    }, 8000);
  }

  function setText(selector, value) {
    if (!value) return;
    var el = document.querySelector(selector);
    if (el) el.textContent = value;
  }

  function replaceInText(root, from, to) {
    if (!from || !to || from === to || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      if (node.nodeValue.indexOf(from) !== -1) {
        node.nodeValue = node.nodeValue.split(from).join(to);
      }
    });
  }

  function setBrandText(el, name) {
    if (!el || !name) return;
    el.textContent = "";
    var marker = "softwares";
    var index = name.toLowerCase().indexOf(marker);
    if (index === -1) {
      el.textContent = name;
      return;
    }
    el.appendChild(document.createTextNode(name.slice(0, index)));
    var span = document.createElement("span");
    span.textContent = name.slice(index, index + marker.length);
    el.appendChild(span);
    el.appendChild(document.createTextNode(name.slice(index + marker.length)));
  }

  function setFooterTagline(el, tagline, motto) {
    if (!el) return;
    el.textContent = "";
    el.appendChild(document.createTextNode((tagline || "") + " "));
    var strong = document.createElement("strong");
    strong.textContent = motto || "";
    el.appendChild(strong);
  }

  function applyContent(content) {
    if (!content) return;
    currentContent = content;

    document.querySelectorAll(".brand-text").forEach(function (el) { setBrandText(el, content.siteName); });
    setText("#hero-title", content.heroTitle);
    setText(".hero-lede", content.heroText);
    setFooterTagline(document.querySelector(".footer-tagline"), content.footerTagline, content.motto);

    if (content.logoDataUrl && /^data:image\//.test(content.logoDataUrl)) {
      document.querySelectorAll(".brand-mark").forEach(function (mark) {
        mark.textContent = "";
        var img = document.createElement("img");
        img.src = content.logoDataUrl;
        img.alt = "";
        mark.appendChild(img);
      });
    }

    var phone = content.phoneDisplay || "";
    var phoneHref = "tel:" + (phone.replace(/[^\d+]/g, "") || "+" + DEFAULT_WHATSAPP);
    document.querySelectorAll('a[href^="tel:"]').forEach(function (link) {
      link.setAttribute("href", phoneHref);
      if (phone) link.textContent = phone;
    });

    replaceInText(document.body, "08139390725", content.phoneLocal || "08139390725");
    replaceInText(document.body, "info@presidosoftwaressolution.com", content.email || "info@presidosoftwaressolution.com");
    replaceInText(document.body, "Abeokuta, Ogun State, Nigeria", content.address || "Abeokuta, Ogun State, Nigeria");
    replaceInText(document.body, "Monday – Friday, business hours", content.workingHours || "Monday – Friday, business hours");

    document.querySelectorAll('a[href^="mailto:"]').forEach(function (link) {
      if (content.email) link.setAttribute("href", "mailto:" + content.email);
    });

    var socials = [
      ["facebook.com", content.facebook],
      ["instagram.com", content.instagram],
      ["linkedin.com", content.linkedin],
      ["x.com", content.x]
    ];
    socials.forEach(function (pair) {
      if (!pair[1]) return;
      document.querySelectorAll("a[href]").forEach(function (link) {
        if (link.getAttribute("href").indexOf(pair[0]) !== -1) link.setAttribute("href", pair[1]);
      });
    });
  }

  function applyImages(images) {
    if (!images || typeof images !== "object") return;
    document.querySelectorAll("[data-pic]").forEach(function (holder) {
      var slot = holder.getAttribute("data-pic");
      var entry = images[slot];
      var img = holder.querySelector("img");
      if (!entry || !entry.url || !img) return;
      img.src = entry.url;
      holder.classList.add("has-custom-image");
    });
  }

  function addAccountLink() {
    if (document.getElementById("account-nav-link")) return;
    var menu = document.getElementById("primary-menu");
    if (!menu) return;
    var li = document.createElement("li");
    var link = document.createElement("a");
    link.className = "nav-link";
    link.id = "account-nav-link";
    link.href = "account.html";
    link.textContent = "Account";
    li.appendChild(link);
    menu.appendChild(li);
  }

  function addBasketButton() {
    if (document.getElementById("basket-float")) return;
    var link = document.createElement("a");
    link.id = "basket-float";
    link.className = "basket-float";
    link.href = "cart.html";
    link.setAttribute("aria-label", "Open quote basket");
    link.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M4 7h16l-1.4 12H5.4L4 7Z"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/></svg>' +
      '<span class="basket-count">0</span>';
    document.body.appendChild(link);
    updateBasketBadge();
  }

  function bumpBadge(badge) {
    if (!badge) return;
    badge.classList.remove("bump");
    void badge.offsetWidth;
    badge.classList.add("bump");
  }

  function updateBasketBadge() {
    var count = basketCount();
    var badge = document.querySelector("#basket-float .basket-count");
    var navBadge = document.querySelector("#cart-nav-link .basket-count");
    if (badge) { badge.textContent = String(count); bumpBadge(badge); }
    if (navBadge) { navBadge.textContent = String(count); bumpBadge(navBadge); }
  }

  function popBasketButton(button) {
    var original = button.dataset.originalLabel || button.textContent;
    button.dataset.originalLabel = original;

    button.classList.remove("pop");
    void button.offsetWidth;
    button.classList.add("pop", "added");
    button.textContent = "Added to quote basket";

    window.clearTimeout(button._popTimer);
    button._popTimer = window.setTimeout(function () {
      button.classList.remove("added");
      button.textContent = original;
    }, 1600);

    button.addEventListener("animationend", function clearPop(event) {
      if (event.animationName !== "basket-button-pop") return;
      button.classList.remove("pop");
      button.removeEventListener("animationend", clearPop);
    });
  }

  function addBasketButtonsToCards(products) {
    var serviceHrefs = ["website-development.html", "app-development.html", "software-installation.html"];
    document.querySelectorAll(".card").forEach(function (card) {
      var links = Array.prototype.slice.call(card.querySelectorAll("a[href]"));
      var isServiceCard = links.some(function (link) {
        return serviceHrefs.some(function (href) { return link.getAttribute("href").indexOf(href) !== -1; });
      });
      if (!isServiceCard || card.querySelector(".add-to-basket")) return;
      var heading = card.querySelector("h3");
      if (!heading) return;
      var name = heading.textContent.trim();
      var product = (products || []).find(function (p) { return p.name === name; }) || { name: name };
      var button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-sm btn-ghost add-to-basket";
      button.textContent = "Add to quote basket";
      button.addEventListener("click", function () {
        popBasketButton(button);
        addToBasket(product);
      });
      var paragraph = card.querySelector("p");
      if (paragraph && paragraph.nextSibling) card.insertBefore(button, paragraph.nextSibling);
      else card.appendChild(button);
    });
  }

  function init() {
    window.PSContent = {
      get: function () { return currentContent; },
      apply: applyContent,
      applyImages: applyImages
    };

    window.PSBasket = {
      get: getBasket,
      add: addToBasket,
      count: basketCount,
      clear: function () { saveBasket([]); },
      load: loadBasket,
      setQty: setQty,
      remove: removeFromBasket,
      onChange: function (handler) {
        window.addEventListener("ps:basket-change", handler);
      }
    };

    addAccountLink();
    addBasketButton();
    window.addEventListener("ps:basket-change", updateBasketBadge);

    var contentPromise = fetch("/api/content", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    var productsPromise = fetch("/api/products", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    var imagesPromise = fetch("/api/images", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });

    Promise.all([contentPromise, productsPromise, imagesPromise, loadBasket()]).then(function (results) {
      var contentResult = results[0];
      var productsResult = results[1];
      var imagesResult = results[2];
      if (contentResult && contentResult.ok) applyContent(contentResult.content);
      if (imagesResult && imagesResult.ok) applyImages(imagesResult.images);
      var products = productsResult && productsResult.ok ? productsResult.products : [];
      addBasketButtonsToCards(products);
      updateBasketBadge();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
