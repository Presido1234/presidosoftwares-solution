/* Admin-only visitor stats from Vercel Web Analytics. */
const store = require("../lib/store.js");

const API = "https://api.vercel.com/v1/query/web-analytics";

function analyticsToken() {
  return process.env.VERCEL_ACCESS_TOKEN || process.env.VERCEL_TOKEN || "";
}

function numberFrom(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function pick(row, keys) {
  for (const key of keys) {
    if (row && row[key] !== undefined && row[key] !== null) return row[key];
  }
  return 0;
}

function normalizeRows(payload) {
  const data = payload && payload.data !== undefined ? payload.data : payload;
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    if (Array.isArray(data.rows)) return data.rows;
    if (Array.isArray(data.results)) return data.results;
    return [data];
  }
  return [];
}

async function query(path, params) {
  const token = analyticsToken();
  const projectId = process.env.VERCEL_PROJECT_ID || process.env.VERCEL_PROJECT_NAME;
  if (!token || !projectId) throw new Error("analytics_not_configured");

  const search = new URLSearchParams();
  search.set("projectId", projectId);
  if (process.env.VERCEL_TEAM_ID) search.set("teamId", process.env.VERCEL_TEAM_ID);
  else if (process.env.VERCEL_TEAM_SLUG) search.set("slug", process.env.VERCEL_TEAM_SLUG);
  Object.keys(params || {}).forEach(function (key) {
    if (params[key] !== undefined && params[key] !== null) search.set(key, String(params[key]));
  });

  const response = await fetch(API + path + "?" + search.toString(), {
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    }
  });
  if (!response.ok) {
    const text = await response.text().catch(function () { return ""; });
    throw new Error("analytics_request_failed: " + response.status + " " + text.slice(0, 200));
  }
  return response.json();
}

module.exports = async function handler(req, res) {
  try {
    if (req.method !== "GET") {
      return store.json(res, 405, { ok: false, error: "method_not_allowed" });
    }
    const admin = await store.requireAdmin(req, res);
    if (!admin) return;

    const token = analyticsToken();
    const projectId = process.env.VERCEL_PROJECT_ID || process.env.VERCEL_PROJECT_NAME;
    if (!token || !projectId) {
      return store.json(res, 200, {
        ok: true,
        configured: false,
        visitors: 0,
        pageviews: 0,
        series: [],
        topPages: [],
        message: "Add VERCEL_ACCESS_TOKEN (or VERCEL_TOKEN) and VERCEL_PROJECT_ID to show live visitor stats."
      });
    }

    const until = new Date();
    const since = new Date(until.getTime() - 30 * 24 * 60 * 60 * 1000);
    const range = { since: since.toISOString(), until: until.toISOString() };

    const [countData, dailyData, pagesData] = await Promise.all([
      query("/visits/count", range),
      query("/visits/aggregate", Object.assign({ by: "day", limit: 100 }, range)),
      query("/visits/aggregate", Object.assign({ by: "requestPath", limit: 5 }, range))
    ]);

    const countRows = normalizeRows(countData);
    const countRow = countRows[0] || {};
    const visitors = numberFrom(pick(countRow, ["visitors", "uniqueVisitors", "unique"]));
    const pageviews = numberFrom(pick(countRow, ["pageviews", "views", "count"]));

    const series = normalizeRows(dailyData).map(function (row) {
      return {
        date: pick(row, ["timestamp", "date", "day", "bucket"]),
        visitors: numberFrom(pick(row, ["visitors", "uniqueVisitors", "unique"])),
        pageviews: numberFrom(pick(row, ["pageviews", "views", "count"]))
      };
    });

    const topPages = normalizeRows(pagesData).map(function (row) {
      return {
        path: pick(row, ["requestPath", "route", "path", "name"]),
        visitors: numberFrom(pick(row, ["visitors", "uniqueVisitors", "unique"])),
        pageviews: numberFrom(pick(row, ["pageviews", "views", "count"]))
      };
    });

    return store.json(res, 200, {
      ok: true,
      configured: true,
      visitors: visitors,
      pageviews: pageviews,
      series: series,
      topPages: topPages,
      since: range.since,
      until: range.until,
      message: ""
    });
  } catch (error) {
    console.error("stats error:", error);
    return store.json(res, 200, {
      ok: true,
      configured: false,
      visitors: 0,
      pageviews: 0,
      series: [],
      topPages: [],
      message: error && error.message === "analytics_not_configured"
        ? "Analytics credentials are not configured yet."
        : "Visitor stats are unavailable right now. Check the Vercel token and project ID."
    });
  }
};
