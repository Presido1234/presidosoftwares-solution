/*
 * Quote form endpoint.
 * Saves every request to private storage, notifies the business, and sends the
 * automatic confirmation email. If nothing is configured, the browser falls
 * back to opening the visitor's email app so no lead is lost.
 */
const store = require("../lib/store.js");

function clean(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 2000);
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json");

  if (req.method !== "POST") {
    return store.json(res, 405, { ok: false, error: "method_not_allowed" });
  }

  const body = req.body || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const values = {
    name: clean(body.name, 120),
    email: clean(body.email, 160),
    phone: clean(body.phone, 60),
    service: clean(body.service, 160),
    budget: clean(body.budget, 120),
    details: clean(body.details, 5000),
    items: rawItems.slice(0, 20).map(function (item) {
      return {
        id: clean(item && item.id, 80),
        name: clean(item && item.name, 120),
        price: clean(item && item.price, 120),
        qty: Math.min(50, Math.max(1, Number(item && item.qty) || 1))
      };
    }),
    receivedAt: new Date().toISOString(),
    source: clean(body.source, 40) || "quote-form"
  };

  // Honeypot: bots fill this hidden field. Accept silently, store nothing.
  if (body.website) {
    return store.json(res, 200, { ok: true });
  }

  if (!values.name || (!values.email && !values.phone) || !values.service || !values.details) {
    return store.json(res, 400, { ok: false, error: "missing_fields" });
  }

  let saved = false;
  try {
    if (store.storageConfigured()) {
      const leads = await store.readJson("leads.json", []);
      const list = Array.isArray(leads) ? leads : [];
      list.unshift(values);
      await store.writeJson("leads.json", list.slice(0, 500));
      saved = true;
    }
  } catch (error) {
    console.error("lead save failed:", error);
  }

  const businessEmail = process.env.BUSINESS_EMAIL || store.DEFAULT_CONTENT.email;
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.SITE_FROM_EMAIL || businessEmail;
  const sheetUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;

  const itemLines = values.items.map(function (item) {
    return "- " + item.qty + " x " + item.name + (item.price ? " (" + item.price + ")" : "");
  });

  const summary = [
    "Full name: " + values.name,
    "Email: " + (values.email || "Not provided"),
    "Phone: " + (values.phone || "Not provided"),
    "Service needed: " + values.service,
    "Budget range: " + (values.budget || "Not provided"),
    "",
    "Quote basket:",
    itemLines.length ? itemLines.join("\n") : "No items added",
    "",
    "Project details:",
    values.details
  ].join("\n");

  const deliveries = [];
  if (resendKey && fromEmail) {
    deliveries.push(
      store.sendEmail(
        businessEmail,
        "New quote request: " + values.service + " — " + values.name,
        summary
      )
    );
    if (values.email) {
      deliveries.push(
        store.sendEmail(
          values.email,
          "We received your request",
          "Hello " + values.name + ",\n\nWe received your request and will reply within one business day.\n\nWe serve you better.\nPresidoSoftwaresSolution"
        )
      );
    }
  }
  if (sheetUrl) {
    deliveries.push(
      fetch(sheetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      }).catch(function () { return null; })
    );
  }

  const outcomes = await Promise.all(deliveries);
  const delivered = outcomes.some(function (result) {
    return result === true || (result && typeof result.ok === "function" ? true : result && result.ok);
  });

  if (!saved && !delivered) {
    return store.json(res, 200, { ok: false, reason: "not_configured" });
  }

  return store.json(res, 200, {
    ok: true,
    saved: saved,
    emailed: Boolean(resendKey && fromEmail),
    confirmationSent: Boolean(resendKey && fromEmail && values.email)
  });
};
