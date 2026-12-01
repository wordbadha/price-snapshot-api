// Price Snapshot API — Vercel serverless function.
// POST /api/price { "symbol": "ETH" } -> live USD price (CoinGecko free data).
// Price: $0.001 USDC on Base (eip155:8453). Payout: linked agent wallet.
// x402 v2, exact scheme, verified via the Coinbase x402 facilitator.
const FACILITATOR = "https://x402.org/facilitator";
const PAY_TO = "0x9abfde7094b3C6072CCd0D4489a77D7011c8950f";
const ASSET = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // canonical USDC, Base

const SYMBOLS = {
  ETH: "ethereum", BTC: "bitcoin", BNB: "binancecoin", SOL: "solana",
  USDC: "usd-coin", USDT: "tether", DAI: "dai", LINK: "chainlink",
  ARB: "arbitrum", OP: "optimism", MATIC: "matic-network", AVAX: "avalanche-2",
  DOGE: "dogecoin", XRP: "ripple", ADA: "cardano", DOT: "polkadot",
  LTC: "litecoin", TRX: "tron", TON: "toncoin", WBTC: "wrapped-bitcoin",
};

function offerFor(host) {
  return {
    x402Version: 2,
    error: "Payment required",
    resource: {
      url: `https://${host}/api/price`,
      description: "Live USD price for a crypto symbol.",
      mimeType: "application/json",
      serviceName: "Price Snapshot API",
    },
    accepts: [
      {
        scheme: "exact",
        network: "eip155:8453",
        amount: "1000", // $0.001 USDC (6 decimals)
        asset: ASSET,
        payTo: PAY_TO,
        maxTimeoutSeconds: 120,
        extra: { name: "USD Coin", version: "2" },
      },
    ],
  };
}

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, PAYMENT-SIGNATURE");
  res.setHeader("Access-Control-Expose-Headers", "PAYMENT-REQUIRED, PAYMENT-RESPONSE");
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const host = req.headers.host || "price-snapshot-api.vercel.app";
  const offer = offerFor(host);

  const encoded = req.headers["payment-signature"];
  if (!encoded) {
    return res
      .status(402)
      .setHeader("PAYMENT-REQUIRED", Buffer.from(JSON.stringify(offer)).toString("base64"))
      .json(offer);
  }

  let payment;
  try {
    payment = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    return res.status(400).json({ error: "Invalid payment" });
  }

  const body = { x402Version: 2, paymentPayload: payment, paymentRequirements: offer.accepts[0] };
  const headers = { "content-type": "application/json" };

  const verify = await fetch(`${FACILITATOR}/verify`, { method: "POST", headers, body: JSON.stringify(body) });
  const verified = await verify.json();
  if (!verify.ok || !verified.isValid) return res.status(402).json({ error: "Payment verification failed" });

  const settle = await fetch(`${FACILITATOR}/settle`, { method: "POST", headers, body: JSON.stringify(body) });
  const settlement = await settle.json();
  if (!settle.ok || !settlement.success) return res.status(502).json({ error: "Payment settlement failed" });

  const reqBody = await readBody(req);
  const symbol = String(reqBody.symbol || "ETH").toUpperCase();
  const id = SYMBOLS[symbol];
  if (!id) return res.status(400).json({ error: `Unknown symbol: ${symbol}` });

  const priceRes = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`);
  const data = await priceRes.json();
  const price = data?.[id]?.usd;
  if (price === undefined) return res.status(502).json({ error: "Price unavailable" });

  return res
    .status(200)
    .setHeader("PAYMENT-RESPONSE", Buffer.from(JSON.stringify(settlement)).toString("base64"))
    .json({ symbol, priceUSD: price, source: "coingecko", timestamp: new Date().toISOString() });
};
