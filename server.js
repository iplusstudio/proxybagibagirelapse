// Server donasi BagiBagi -> Roblox. Panduan: SETUP_GUIDE.md
// Token dan API key JANGAN ditulis di file ini. Isi di Vercel > Settings > Environment Variables.
//
// BagiBagi calls /webhook/bagibagi for every donation. Donations with the right secret or signature are added to the game's own
// data stores through Roblox Open Cloud, each transaction once, and announced to live servers.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import express from "express";

const UNIVERSE = "10791830989"; // [RELAPSE] Somewhere We Belong
const TOTALS = "SupporterTotals_v1"; // <userId> -> rupiah, read by SupporterService
const SEEN = "SupporterSeen_v1"; // <hashed transaction id> -> rupiah
const TOPIC = "Supporters";

const reply = (status, body) => ({ status, body });
// one way to recognise BagiBagi is enough: ?secret=WEBHOOK_SECRET in the address, or its signature
const missing = () => [
  ...(process.env.ROBLOX_API_KEY ? [] : ["ROBLOX_API_KEY"]),
  ...(process.env.WEBHOOK_SECRET || process.env.BAGIBAGI_WEBHOOK_TOKEN ? [] : ["WEBHOOK_SECRET"]),
];

function cloud(method, path, body) {
  return fetch(`https://apis.roblox.com/cloud/v2/universes/${UNIVERSE}${path}`, {
    method,
    headers: { "x-api-key": process.env.ROBLOX_API_KEY, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}
const entries = (store) => `/ordered-data-stores/${store}/scopes/global/entries`;

function secretMatches(given) {
  const expected = process.env.WEBHOOK_SECRET;
  const hash = (text) => createHash("sha256").update(text).digest();
  return Boolean(expected) && typeof given === "string" && timingSafeEqual(hash(given), hash(expected));
}

function signed(raw, body, header) {
  const token = process.env.BAGIBAGI_WEBHOOK_TOKEN;
  if (!token || !/^[a-f0-9]{64}$/i.test(header || "")) return false;
  const given = Buffer.from(header, "hex");
  // the exact bytes received, or the same JSON written compactly
  return [raw, JSON.stringify(body)].some((text) =>
    timingSafeEqual(given, createHmac("sha256", token).update(text).digest()));
}

// Donors type their Roblox username as the name. "Seseorang" is BagiBagi's hidden donor.
// Returns 0 when nobody has that username: the donation is then thanked as "Someone".
async function userIdOf(typed) {
  const name = String(typed ?? "").trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name) || name.toLowerCase() === "seseorang") return 0;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch("https://users.roblox.com/v1/usernames/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernames: [name], excludeBannedUsers: true }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) throw new Error("username lookup answered " + res.status);
      return (await res.json()).data[0]?.id ?? 0;
    } catch (err) {
      if (attempt === 3) throw err;
    }
  }
}

async function donation(raw, signature, secret) {
  if (missing().length) return reply(500, { error: "not set: " + missing().join(", ") });

  let body;
  try { body = JSON.parse(raw); } catch { return reply(400, { error: "not JSON" }); }
  if (!body || typeof body !== "object") return reply(400, { error: "not an object" });
  if (!secretMatches(secret) && !signed(raw, body, signature)) {
    console.warn("Refused: wrong secret or signature");
    return reply(401, { error: "wrong secret or signature" });
  }
  const amount = Math.round(Number(body.amount));
  if (!body.transaction_id || !(amount > 0 && amount <= 1e9))
    return reply(400, { error: "bad transaction_id or amount" });
  const id = createHash("sha256").update(String(body.transaction_id)).digest("hex").slice(0, 40);

  try {
    const userId = await userIdOf(body.name);

    // creating the same entry twice is refused, so a repeated call can't count twice
    const created = await cloud("POST", `${entries(SEEN)}?id=${id}`, { value: amount });
    if (!created.ok) {
      if ((await cloud("GET", `${entries(SEEN)}/${id}`)).ok) return reply(200, { ok: true, duplicate: true });
      throw new Error("Roblox refused the transaction entry: " + created.status);
    }
    if (userId) {
      const added = await cloud("POST", `${entries(TOTALS)}/${userId}:increment`, { amount });
      if (!added.ok) {
        await cloud("DELETE", `${entries(SEEN)}/${id}`); // lets a repeated call try again
        throw new Error("Roblox refused the total: " + added.status);
      }
    }
    // only a thank-you on screen: the total is already safe if this fails
    const sent = await cloud("POST", ":publishMessage", { topic: TOPIC, message: JSON.stringify({ userId, amount }) })
      .catch((err) => ({ ok: false, status: err.message }));
    if (!sent.ok) console.warn("Thank-you not sent to the game:", sent.status);
    return reply(200, { ok: true, duplicate: false });
  } catch (err) {
    console.error("NOT SAVED", JSON.stringify({ transaction: body.transaction_id, amount }), err.message);
    return reply(500, { error: "not saved" });
  }
}

const app = express();

// the body is kept as plain text, because the signature is made from the exact text
app.post("/webhook/bagibagi", express.text({ type: () => true, limit: "100kb" }), async (req, res) => {
  const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? null);
  const { status, body } = await donation(raw, req.get("x-bagibagi-signature"), req.query.secret);
  res.status(status).json(body);
});

// Opening the address in a browser shows whether the setup is complete (never the values).
app.get(["/", "/webhook/bagibagi"], (req, res) => {
  res.json({ service: "relapse-supporters", missing: missing() });
});

app.listen(process.env.PORT || 3000);

export default app;
