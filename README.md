# Price Snapshot API

Live USD price for a crypto symbol, paid per call with x402 on Base.

- `POST /api/price` with `{ "symbol": "ETH" }`
- Price: $0.001 USDC on Base (`eip155:8453`, exact scheme, x402 v2)
- Payout wallet: the linked vAPI agent wallet
- Price source: CoinGecko free API (no key)
- OpenAPI: `/openapi.json`

## Deploy

Import this repo in Vercel (free Hobby plan) and deploy. No environment
variables or build step needed. The function runs on Node with zero
dependencies.

## List on vAPI Call

After deploy, the endpoint is `https://<app>.vercel.app/api/price`.
Publish it with the vAPI CLI:

```text
vapi publish https://<app>.vercel.app --mode origin --select paid --name "Price Snapshot API" --description "Live USD price for a crypto symbol." --category crypto
vapi publish activate <slug>
```
