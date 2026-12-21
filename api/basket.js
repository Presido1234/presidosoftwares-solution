/* Anonymous quote baskets stored online so visitors keep their items across devices. */
const store = require("../lib/store.js");

function clean(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 120);
}

function validId(id) {
  return /^[A-Za-z0-9_-]{8,80}$/.test(String(id || ""));
}

function normalizeItems(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 20).map(function (item) {
    const qty = Number(item && item.qty);
    return {
      id: clean(item && item.id, 80),
      name: clean(item && item.name, 120),
      price: clean(item && item.price, 120),
      qty: Math.min(50, Math.max(1, Number.isFinite(qty) ? Math.round(qty) : 1))
    };
  }).filter(function (item) { return item.name; });
}

module.exports = async function handler(req, res) {
  try {
    const query = req.query || {};
    const body = req.body || {};
    const basketId = clean(query.basketId || body.basketId, 80);

    if (!validId(basketId)) {
      return store.json(res, 400, { ok: false, error: "invalid_basket_id" });
    }

    const pathname = `baskets/${basketId}.json`;

    if (req.method === "GET") {
      const items = normalizeItems(await store.readPath(pathname, []));
      return store.json(res, 200, {
        ok: true,
        items: items,
        online: store.storageConfigured()
      });
    }

    if (req.method === "POST" || req.method === "PUT") {
      const items = normalizeItems(body.items);
      if (!store.storageConfigured()) {
        return store.json(res, 200, { ok: true, items: items, online: false });
      }
      await store.writePath(pathname, { items: items, updatedAt: new Date().toISOString() });
      return store.json(res, 200, { ok: true, items: items, online: true });
    }

    if (req.method === "DELETE") {
      if (store.storageConfigured()) {
        await store.writePath(pathname, { items: [], updatedAt: new Date().toISOString() });
      }
      return store.json(res, 200, { ok: true, items: [], online: store.storageConfigured() });
    }

    return store.json(res, 405, { ok: false, error: "method_not_allowed" });
  } catch (error) {
    console.error("basket error:", error);
    return store.json(res, 500, { ok: false, error: "server_error", message: "Could not sync your quote basket." });
  }
};
