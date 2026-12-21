/* Quote-basket items shown on the public site and managed in the admin panel. */
const nodeCrypto = require("crypto");
const store = require("../lib/store.js");

function clean(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 200);
}

function validProduct(body) {
  return {
    id: clean(body.id, 80),
    name: clean(body.name, 120),
    description: clean(body.description, 600),
    price: clean(body.price, 120),
    category: clean(body.category, 60) || "services",
    active: body.active !== false && body.active !== "false"
  };
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const products = await store.readJson("products.json", store.DEFAULT_PRODUCTS);
      const list = Array.isArray(products) ? products : [];
      const viewer = store.publicUser(await store.currentUser(req));
      const visible = viewer && viewer.role === "admin" ? list : list.filter(function (p) { return p.active !== false; });
      return store.json(res, 200, { ok: true, products: visible });
    }

    const admin = await store.requireAdmin(req, res);
    if (!admin) return;
    const body = req.body || {};
    const products = await store.readJson("products.json", store.DEFAULT_PRODUCTS);
    const list = Array.isArray(products) ? products.slice() : [];

    if (req.method === "POST") {
      const product = validProduct(body);
      if (!product.name) {
        return store.json(res, 400, { ok: false, error: "name_required", message: "Give the item a name." });
      }
      product.id = product.id || nodeCrypto.randomUUID();
      list.push(product);
      await store.writeJson("products.json", list);
      return store.json(res, 200, { ok: true, product: product, products: list });
    }

    if (req.method === "PUT") {
      const id = clean(body.id || (req.query && req.query.id), 80);
      const index = list.findIndex(function (p) { return p.id === id; });
      if (index === -1) return store.json(res, 404, { ok: false, error: "not_found" });
      const updated = validProduct(Object.assign({}, list[index], body));
      updated.id = id;
      list[index] = updated;
      await store.writeJson("products.json", list);
      return store.json(res, 200, { ok: true, product: updated, products: list });
    }

    if (req.method === "DELETE") {
      const id = clean(body.id || (req.query && req.query.id), 80);
      const next = list.filter(function (p) { return p.id !== id; });
      await store.writeJson("products.json", next);
      return store.json(res, 200, { ok: true, products: next });
    }

    return store.json(res, 405, { ok: false, error: "method_not_allowed" });
  } catch (error) {
    console.error("products error:", error);
    const message = error && error.message === "storage_not_configured"
      ? "Online storage is not configured yet."
      : "Could not update the quote basket.";
    return store.json(res, 500, { ok: false, error: "server_error", message: message });
  }
};
