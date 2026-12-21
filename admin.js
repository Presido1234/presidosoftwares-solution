/* Owner-only admin: content/logo, quote basket items, leads, users and Vercel stats. */
(function () {
  "use strict";

  const CONTENT_FIELDS = [
    "siteName", "heroTitle", "heroText", "motto", "footerTagline",
    "phoneDisplay", "phoneLocal", "email", "address", "workingHours",
    "facebook", "instagram", "linkedin", "x"
  ];

  const DEFAULT_PICS = {
    "project-1": "assets/pic-web.svg",
    "project-2": "assets/pic-web-2.svg",
    "project-3": "assets/pic-app.svg",
    "project-4": "assets/pic-app-2.svg",
    "project-5": "assets/pic-install.svg",
    "project-6": "assets/pic-install-2.svg",
    "team-1": "assets/pic-team.svg",
    "team-2": "assets/pic-team.svg",
    "team-3": "assets/pic-team.svg",
    "team-4": "assets/pic-team.svg",
    "story": "assets/pic-story.svg"
  };

  let currentLogoDataUrl = "";

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setStatus(id, message, type) {
    const box = byId(id);
    if (!box) return;
    box.textContent = message || "";
    box.className = "form-status" + (type ? " " + type : "");
  }

  async function api(path, options) {
    const config = Object.assign({ credentials: "same-origin", cache: "no-store" }, options || {});
    config.headers = Object.assign({ "Content-Type": "application/json" }, (options && options.headers) || {});
    const response = await fetch(path, config);
    const data = await response.json().catch(function () { return {}; });
    return { ok: response.ok, data: data };
  }

  function showPanel(name) {
    document.querySelectorAll(".admin-tab").forEach(function (tab) {
      const active = tab.dataset.tab === name;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".admin-panel").forEach(function (panel) {
      const active = panel.id === "panel-" + name;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }

  function setupTabs() {
    document.querySelectorAll(".admin-tab").forEach(function (tab) {
      tab.addEventListener("click", function () { showPanel(tab.dataset.tab); });
    });
  }

  /* --------------------------- Site content --------------------------- */
  function setLogoPreview(dataUrl) {
    const box = byId("logo-preview");
    if (!box) return;
    box.textContent = "";
    if (dataUrl && /^data:image\//.test(dataUrl)) {
      const img = document.createElement("img");
      img.src = dataUrl;
      img.alt = "Current logo preview";
      box.appendChild(img);
    } else {
      box.appendChild(el("span", "", "Default mark"));
    }
  }

  async function loadContent() {
    try {
      const result = await api("/api/content");
      if (!result.ok || !result.data.ok) return;
      const content = result.data.content || {};
      const form = byId("content-form");
      CONTENT_FIELDS.forEach(function (key) {
        if (form.elements[key]) form.elements[key].value = content[key] || "";
      });
      currentLogoDataUrl = content.logoDataUrl || "";
      setLogoPreview(currentLogoDataUrl);
    } catch (error) {
      setStatus("content-status", "Could not load site content.", "error");
    }
  }

  function setupContent() {
    byId("content-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("content-status", "Saving…", "");
      const payload = { logoDataUrl: currentLogoDataUrl };
      CONTENT_FIELDS.forEach(function (key) {
        payload[key] = this.elements[key] ? this.elements[key].value : "";
      }, this);
      try {
        const result = await api("/api/content", { method: "PUT", body: JSON.stringify(payload) });
        setStatus(
          "content-status",
          result.ok && result.data.ok ? "Saved. Refresh the public site to see the changes." : (result.data.message || "Could not save content."),
          result.ok && result.data.ok ? "success" : "error"
        );
      } catch (error) {
        setStatus("content-status", "The content service is unavailable right now.", "error");
      }
    });

    byId("logo-file").addEventListener("change", function () {
      const file = this.files && this.files[0];
      if (!file) return;
      if (file.size > 1024 * 1024) {
        setStatus("logo-status", "Please choose a logo under 1 MB.", "error");
        this.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        currentLogoDataUrl = String(reader.result || "");
        setLogoPreview(currentLogoDataUrl);
        setStatus("logo-status", "Logo ready to save.", "");
      };
      reader.onerror = function () { setStatus("logo-status", "Could not read that file.", "error"); };
      reader.readAsDataURL(file);
    });

    byId("save-logo").addEventListener("click", async function () {
      if (!currentLogoDataUrl) {
        setStatus("logo-status", "Choose a logo file first.", "error");
        return;
      }
      setStatus("logo-status", "Saving logo…", "");
      try {
        const result = await api("/api/content", {
          method: "PUT",
          body: JSON.stringify({ logoDataUrl: currentLogoDataUrl })
        });
        setStatus("logo-status", result.ok && result.data.ok ? "Logo saved." : (result.data.message || "Could not save logo."), result.ok ? "success" : "error");
      } catch (error) {
        setStatus("logo-status", "The content service is unavailable right now.", "error");
      }
    });

    byId("remove-logo").addEventListener("click", async function () {
      currentLogoDataUrl = "";
      setLogoPreview("");
      try {
        const result = await api("/api/content", { method: "PUT", body: JSON.stringify({ logoDataUrl: "" }) });
        setStatus("logo-status", result.ok && result.data.ok ? "Default mark restored." : "Could not restore the default mark.", result.ok ? "success" : "error");
      } catch (error) {
        setStatus("logo-status", "The content service is unavailable right now.", "error");
      }
    });

    byId("refresh-products").addEventListener("click", loadProducts);
    byId("refresh-leads").addEventListener("click", loadLeads);
    byId("refresh-stats").addEventListener("click", loadStats);
    byId("refresh-users").addEventListener("click", loadUsers);
  }

  /* ----------------------------- Pictures ----------------------------- */
  function defaultPic(slot) {
    return DEFAULT_PICS[slot] || "assets/pic-story.svg";
  }

  function picCard(slot, label, entry) {
    const card = el("article", "pic-card");

    const preview = el("div", "pic-preview");
    const img = document.createElement("img");
    img.src = entry && entry.url ? entry.url : defaultPic(slot);
    img.alt = "Preview for " + label;
    preview.appendChild(img);
    card.appendChild(preview);

    const info = el("div", "pic-info");
    info.appendChild(el("h4", "", label));
    info.appendChild(el("p", "", entry && entry.url ? "Your picture is live on the website." : "Showing the default picture."));

    const inputId = "pic-file-" + slot;
    const fileRow = el("div", "form-row");
    const fileLabel = el("label", "", "Choose a picture");
    fileLabel.setAttribute("for", inputId);
    const fileInput = document.createElement("input");
    fileInput.id = inputId;
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
    fileRow.appendChild(fileLabel);
    fileRow.appendChild(fileInput);
    info.appendChild(fileRow);

    const status = el("p", "form-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    let pending = null;

    fileInput.addEventListener("change", function () {
      const file = this.files && this.files[0];
      pending = null;
      if (!file) return;
      if (file.size > 900 * 1024) {
        status.textContent = "Choose an image under 900 KB.";
        status.className = "form-status error";
        this.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        pending = String(reader.result || "");
        status.textContent = "Picture ready. Select “Save picture” to publish it.";
        status.className = "form-status";
      };
      reader.onerror = function () {
        status.textContent = "Could not read that file.";
        status.className = "form-status error";
      };
      reader.readAsDataURL(file);
    });

    const actions = el("div", "admin-list-actions");
    const upload = el("button", "btn btn-sm btn-green", "Save picture");
    upload.type = "button";
    upload.addEventListener("click", async function () {
      if (!pending) {
        status.textContent = "Choose a picture first.";
        status.className = "form-status error";
        return;
      }
      status.textContent = "Saving picture…";
      status.className = "form-status";
      try {
        const result = await api("/api/images", {
          method: "POST",
          body: JSON.stringify({ slot: slot, dataUrl: pending })
        });
        if (result.ok && result.data.ok) {
          img.src = result.data.image.url;
          status.textContent = "Saved. Your picture is now live on the website.";
          status.className = "form-status success";
          reset.disabled = false;
          fileInput.value = "";
          pending = null;
        } else {
          status.textContent = result.data.message || "Could not save the picture.";
          status.className = "form-status error";
        }
      } catch (error) {
        status.textContent = "The picture service is unavailable right now.";
        status.className = "form-status error";
      }
    });

    const reset = el("button", "btn btn-sm btn-ghost", "Use default");
    reset.type = "button";
    reset.disabled = !(entry && entry.url);
    reset.addEventListener("click", async function () {
      if (!window.confirm("Reset " + label + " to the default picture?")) return;
      status.textContent = "Restoring default…";
      status.className = "form-status";
      try {
        const result = await api("/api/images", {
          method: "DELETE",
          body: JSON.stringify({ slot: slot })
        });
        if (result.ok && result.data.ok) {
          img.src = defaultPic(slot);
          reset.disabled = true;
          status.textContent = "Default picture restored.";
          status.className = "form-status success";
        } else {
          status.textContent = result.data.message || "Could not restore the default picture.";
          status.className = "form-status error";
        }
      } catch (error) {
        status.textContent = "The picture service is unavailable right now.";
        status.className = "form-status error";
      }
    });

    actions.appendChild(upload);
    actions.appendChild(reset);
    info.appendChild(actions);
    info.appendChild(status);
    card.appendChild(info);
    return card;
  }

  function renderPictures(data) {
    const grid = byId("pic-grid");
    if (!grid) return;
    grid.textContent = "";
    const slots = data && data.slots ? data.slots : {};
    const images = data && data.images ? data.images : {};
    const keys = Object.keys(slots);
    if (!keys.length) {
      grid.appendChild(el("p", "empty-note", "Picture slots are unavailable right now."));
      return;
    }
    keys.forEach(function (slot) {
      grid.appendChild(picCard(slot, slots[slot], images[slot]));
    });
  }

  async function loadPictures() {
    try {
      const result = await api("/api/images");
      if (result.ok && result.data.ok) renderPictures(result.data);
      else setStatus("pictures-status", result.data.message || "Could not load picture slots.", "error");
    } catch (error) {
      setStatus("pictures-status", "The picture service is unavailable right now.", "error");
    }
  }

  function setupPictures() {
    byId("refresh-pictures").addEventListener("click", loadPictures);
  }

  /* ------------------------- Quote basket items ----------------------- */
  function productField(label, name, value, type) {
    const row = el("div", "form-row");
    row.appendChild(el("label", "", label));
    let input;
    if (type === "textarea") {
      input = document.createElement("textarea");
      input.rows = 3;
      input.value = value || "";
    } else {
      input = document.createElement("input");
      input.type = type || "text";
      input.value = value || "";
    }
    input.name = name;
    row.appendChild(input);
    return row;
  }

  function renderProducts(products) {
    const container = byId("product-list");
    if (!container) return;
    container.textContent = "";
    if (!products.length) {
      container.appendChild(el("p", "empty-note", "No basket items yet. Add one using the form."));
      return;
    }

    products.forEach(function (product) {
      const card = el("article", "admin-list-item");
      card.appendChild(el("h4", "", product.name || "Untitled item"));

      const form = document.createElement("form");
      form.appendChild(productField("Name", "name", product.name));
      form.appendChild(productField("Description", "description", product.description, "textarea"));
      form.appendChild(productField("Price label", "price", product.price));
      form.appendChild(productField("Category", "category", product.category));

      const checkRow = el("label", "check-row");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.name = "active";
      check.checked = product.active !== false;
      checkRow.appendChild(check);
      checkRow.appendChild(el("span", "", "Visible to visitors"));
      form.appendChild(checkRow);

      const actions = el("div", "admin-list-actions");
      const save = el("button", "btn btn-sm btn-green", "Save item");
      save.type = "submit";
      actions.appendChild(save);

      const remove = el("button", "btn btn-sm btn-ghost", "Delete item");
      remove.type = "button";
      remove.addEventListener("click", async function () {
        if (!window.confirm("Delete “" + product.name + "” from the quote basket?")) return;
        try {
          const result = await api("/api/products?id=" + encodeURIComponent(product.id), {
            method: "DELETE",
            body: JSON.stringify({ id: product.id })
          });
          setStatus("product-status", result.ok ? "Item deleted." : (result.data.message || "Could not delete item."), result.ok ? "success" : "error");
          loadProducts();
        } catch (error) {
          setStatus("product-status", "The basket service is unavailable right now.", "error");
        }
      });
      actions.appendChild(remove);
      form.appendChild(actions);

      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        const payload = {
          id: product.id,
          name: form.elements.name.value.trim(),
          description: form.elements.description.value.trim(),
          price: form.elements.price.value.trim(),
          category: form.elements.category.value.trim(),
          active: check.checked
        };
        if (!payload.name) {
          setStatus("product-status", "Give the item a name.", "error");
          return;
        }
        try {
          const result = await api("/api/products", { method: "PUT", body: JSON.stringify(payload) });
          setStatus("product-status", result.ok ? "Item saved." : (result.data.message || "Could not save item."), result.ok ? "success" : "error");
          loadProducts();
        } catch (error) {
          setStatus("product-status", "The basket service is unavailable right now.", "error");
        }
      });

      card.appendChild(form);
      container.appendChild(card);
    });
  }

  async function loadProducts() {
    try {
      const result = await api("/api/products");
      renderProducts(result.ok && result.data.ok ? result.data.products || [] : []);
    } catch (error) {
      setStatus("product-status", "Could not load basket items.", "error");
    }
  }

  function setupProducts() {
    byId("product-form").addEventListener("submit", async function (event) {
      event.preventDefault();
      const form = this;
      const payload = {
        name: form.elements.name.value.trim(),
        description: form.elements.description.value.trim(),
        price: form.elements.price.value.trim(),
        category: form.elements.category.value.trim(),
        active: form.elements.active.checked
      };
      if (!payload.name) {
        setStatus("product-status", "Give the item a name.", "error");
        return;
      }
      setStatus("product-status", "Adding item…", "");
      try {
        const result = await api("/api/products", { method: "POST", body: JSON.stringify(payload) });
        setStatus("product-status", result.ok ? "Item added." : (result.data.message || "Could not add item."), result.ok ? "success" : "error");
        if (result.ok) {
          form.reset();
          form.elements.active.checked = true;
          loadProducts();
        }
      } catch (error) {
        setStatus("product-status", "The basket service is unavailable right now.", "error");
      }
    });
  }

  /* ---------------------------- Quote leads --------------------------- */
  function renderLeads(leads) {
    const container = byId("leads-list");
    if (!container) return;
    container.textContent = "";
    if (!leads.length) {
      container.appendChild(el("p", "empty-note", "No quote requests have been received yet."));
      return;
    }

    leads.forEach(function (lead) {
      const card = el("article", "admin-list-item");
      card.appendChild(el("h4", "", (lead.name || "Unnamed requester") + " — " + (lead.service || "Service not stated")));
      card.appendChild(el("p", "", "Received: " + (lead.receivedAt ? new Date(lead.receivedAt).toLocaleString() : "Unknown")));
      card.appendChild(el("p", "", "Contact: " + [lead.email, lead.phone].filter(Boolean).join(" · ") || "Not provided"));
      if (lead.budget) card.appendChild(el("p", "", "Budget: " + lead.budget));
      if (Array.isArray(lead.items) && lead.items.length) {
        card.appendChild(el("p", "", "Basket: " + lead.items.map(function (item) {
          return (item.qty || 1) + " × " + item.name;
        }).join(", ")));
      }
      const details = el("p", "lead-details", lead.details || "");
      card.appendChild(details);
      container.appendChild(card);
    });
  }

  async function loadLeads() {
    try {
      const result = await api("/api/leads");
      renderLeads(result.ok && result.data.ok ? result.data.leads || [] : []);
    } catch (error) {
      byId("leads-list").textContent = "Could not load quote requests.";
    }
  }

  /* -------------------------- Vercel stats ---------------------------- */
  function renderStats(data) {
    const message = byId("stats-message");
    if (message) message.textContent = data.message || "";

    const grid = byId("stat-grid");
    grid.textContent = "";
    const pairs = [
      ["Visitors", data.visitors || 0],
      ["Pageviews", data.pageviews || 0]
    ];
    pairs.forEach(function (pair) {
      const card = el("div", "stat-card");
      card.appendChild(el("strong", "", pair[1]));
      card.appendChild(el("span", "", pair[0] + " · last 30 days"));
      grid.appendChild(card);
    });

    const chart = byId("stats-chart");
    chart.textContent = "";
    const series = Array.isArray(data.series) ? data.series : [];
    if (!series.length) {
      chart.appendChild(el("p", "chart-empty", "No daily visitor data available yet."));
    } else {
      const max = series.reduce(function (highest, row) {
        return Math.max(highest, Number(row.visitors) || 0, Number(row.pageviews) || 0);
      }, 1);
      series.forEach(function (row) {
        const value = Number(row.visitors) || 0;
        const bar = el("div", "chart-bar");
        bar.style.height = Math.max(4, Math.round((value / max) * 100)) + "%";
        bar.title = String(row.date || "") + ": " + value + " visitors";
        const label = String(row.date || "").slice(5, 10) || "—";
        bar.appendChild(el("span", "", label));
        chart.appendChild(bar);
      });
    }

    const pages = byId("top-pages");
    pages.textContent = "";
    const topPages = Array.isArray(data.topPages) ? data.topPages : [];
    if (!topPages.length) {
      pages.appendChild(el("p", "empty-note", "No page data available yet."));
      return;
    }
    topPages.forEach(function (page) {
      const item = el("div", "admin-list-item");
      item.appendChild(el("h4", "", page.path || "Unknown page"));
      item.appendChild(el("p", "", (page.visitors || 0) + " visitors · " + (page.pageviews || 0) + " pageviews"));
      pages.appendChild(item);
    });
  }

  async function loadStats() {
    try {
      const result = await api("/api/stats");
      renderStats(result.ok && result.data ? result.data : { message: "Visitor stats are unavailable right now." });
    } catch (error) {
      renderStats({ message: "Visitor stats are unavailable right now." });
    }
  }

  /* ------------------------------ Users ------------------------------- */
  function renderUsers(users) {
    const tbody = document.querySelector("#users-table tbody");
    if (!tbody) return;
    tbody.textContent = "";
    if (!users.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.textContent = "No accounts yet.";
      row.appendChild(cell);
      tbody.appendChild(row);
      return;
    }
    users.forEach(function (user) {
      const row = document.createElement("tr");
      row.appendChild(el("td", "", user.name || "—"));
      row.appendChild(el("td", "", user.email || "—"));
      row.appendChild(el("td", "", user.role || "user"));
      row.appendChild(el("td", "", user.emailVerified ? "Yes" : "No"));
      row.appendChild(el("td", "", user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"));
      tbody.appendChild(row);
    });
  }

  async function loadUsers() {
    try {
      const result = await api("/api/auth?action=list");
      renderUsers(result.ok && result.data.ok ? result.data.users || [] : []);
    } catch (error) {
      renderUsers([]);
    }
  }

  /* ------------------------------- Init -------------------------------- */
  async function init() {
    setupTabs();
    setupContent();
    setupPictures();
    setupProducts();

    byId("admin-logout").addEventListener("click", async function () {
      try { await api("/api/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }); }
      catch (error) { /* Go back to account either way. */ }
      window.location.href = "account.html";
    });

    try {
      const result = await api("/api/auth?action=me");
      const user = result.ok && result.data.ok ? result.data.user : null;
      if (!user || user.role !== "admin") {
        byId("admin-app").hidden = true;
        byId("admin-denied").hidden = false;
        byId("denied-message").textContent = user
          ? "You are signed in as " + user.email + ". Admin access belongs only to the verified owner of olobadeidowu001@gmail.com."
          : "Please sign in with the verified owner email to open this panel.";
        return;
      }
      byId("admin-denied").hidden = true;
      byId("admin-app").hidden = false;
      byId("admin-welcome").textContent = "Welcome, " + (user.name || "owner") + ".";
      loadContent();
      loadPictures();
      loadProducts();
      loadLeads();
      loadStats();
      loadUsers();
    } catch (error) {
      byId("admin-app").hidden = true;
      byId("admin-denied").hidden = false;
      byId("denied-message").textContent = "The account service is unavailable right now. Please try again later.";
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
