/* Quote basket page: sync items, send them as a single quote request. */
(function () {
  "use strict";

  const FORM_ENDPOINT = "/api/quote";
  const DEFAULT_EMAIL = "info@presidosoftwaressolution.com";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function businessEmail() {
    const content = window.PSContent && window.PSContent.get && window.PSContent.get();
    return (content && content.email) || DEFAULT_EMAIL;
  }

  function status(message, type) {
    const box = document.getElementById("cart-status");
    if (!box) return;
    box.textContent = message;
    box.className = "form-status" + (type ? " " + type : "");
  }

  function setSuggestedService(items) {
    const select = document.getElementById("cart-service");
    if (!select || !items.length) return;
    const preset = new URLSearchParams(window.location.search).get("service");
    if (preset) {
      Array.from(select.options).forEach(function (option) {
        if (option.value.toLowerCase() === preset.toLowerCase()) option.selected = true;
      });
      return;
    }
    const value = items.length > 1 ? "Multiple services" : items[0].name;
    Array.from(select.options).forEach(function (option) {
      if (option.value === value) option.selected = true;
    });
  }

  function renderItems(items) {
    const container = document.getElementById("cart-items");
    const empty = document.getElementById("cart-empty");
    if (!container) return;

    container.textContent = "";
    if (empty) empty.hidden = items.length > 0;

    items.forEach(function (item) {
      const row = element("div", "cart-item");
      const info = element("div");
      info.appendChild(element("strong", "", item.name));
      if (item.price) info.appendChild(element("small", "", item.price));

      const qtyWrap = element("div", "cart-qty");
      const qty = document.createElement("input");
      qty.type = "number";
      qty.min = "1";
      qty.max = "50";
      qty.value = String(item.qty || 1);
      qty.setAttribute("aria-label", "Quantity for " + item.name);
      qty.addEventListener("change", function () {
        if (window.PSBasket) window.PSBasket.setQty(item.name, qty.value);
      });
      qtyWrap.appendChild(qty);

      const remove = element("button", "cart-remove", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + item.name);
      remove.addEventListener("click", function () {
        if (window.PSBasket) window.PSBasket.remove(item.name);
      });

      row.appendChild(info);
      row.appendChild(qtyWrap);
      row.appendChild(remove);
      container.appendChild(row);
    });

    setSuggestedService(items);
  }

  function renderSuggestions(products) {
    const container = document.getElementById("cart-suggestions");
    if (!container || !Array.isArray(products) || !products.length) return;
    container.textContent = "";

    products.forEach(function (product) {
      const card = element("div", "cart-suggestion");
      card.appendChild(element("h4", "", product.name));
      if (product.description) card.appendChild(element("p", "", product.description));
      if (product.price) card.appendChild(element("small", "", product.price));
      const button = element("button", "btn btn-sm btn-ghost", "Add to basket");
      button.type = "button";
      button.addEventListener("click", function () {
        if (window.PSBasket) window.PSBasket.add(product);
      });
      card.appendChild(button);
      container.appendChild(card);
    });
  }

  function buildMailto(values) {
    const subject = "Quote request from your basket: " + values.service;
    const itemLines = values.items.map(function (item) {
      return "- " + item.qty + " x " + item.name + (item.price ? " (" + item.price + ")" : "");
    });
    const body = [
      "Full name: " + values.name,
      "Email: " + (values.email || "Not provided"),
      "Phone: " + (values.phone || "Not provided"),
      "Service needed: " + values.service,
      "Budget range: " + (values.budget || "Not provided"),
      "",
      "Quote basket:",
      itemLines.join("\n"),
      "",
      "Project details:",
      values.details
    ].join("\n");
    return "mailto:" + businessEmail() + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  function init() {
    const form = document.getElementById("cart-form");
    const clear = document.getElementById("clear-basket");

    if (!window.PSBasket) {
      status("The quote basket is still loading. Please refresh the page.", "error");
      return;
    }

    window.PSBasket.onChange(function () {
      renderItems(window.PSBasket.get());
    });

    if (clear) {
      clear.addEventListener("click", function () {
        if (window.confirm("Clear all items from your quote basket?")) {
          window.PSBasket.clear();
          status("Your quote basket is now empty.", "");
        }
      });
    }

    window.PSBasket.load().then(function (items) {
      renderItems(items || []);
    });

    fetch("/api/products", { cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) { renderSuggestions(data && data.ok ? data.products : []); })
      .catch(function () { /* Service cards still work without the live list. */ });

    if (!form) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const items = window.PSBasket.get();

      const values = {
        name: form.elements.name.value.trim(),
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        service: form.elements.service.value,
        budget: form.elements.budget ? form.elements.budget.value : "",
        details: form.elements.details.value.trim(),
        items: items,
        source: "quote-basket",
        website: form.elements.website ? form.elements.website.value : ""
      };

      const missing = [];
      if (!values.name) missing.push("full name");
      if (!values.email && !values.phone) missing.push("email or phone");
      if (!values.service) missing.push("service needed");
      if (!values.details) missing.push("project details");
      if (!items.length) missing.push("at least one basket item");
      if (missing.length) {
        status("Please complete: " + missing.join(", ") + ".", "error");
        return;
      }

      if (values.website) {
        status("We received your request and will reply within one business day.", "success");
        window.PSBasket.clear();
        form.reset();
        return;
      }

      status("Sending your request…", "");
      fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      })
        .then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (data) {
            return { ok: response.ok, data: data };
          });
        })
        .then(function (result) {
          if (result.ok && result.data && result.data.ok) {
            status("We received your request and will reply within one business day.", "success");
            window.PSBasket.clear();
            form.reset();
          } else {
            status("Our form service is not connected yet, so we've opened your email app with your request ready to send.", "success");
            window.location.href = buildMailto(values);
          }
        })
        .catch(function () {
          status("We couldn't send online, so we've opened your email app with your request ready to send.", "success");
          window.location.href = buildMailto(values);
        });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
