# iDIRECTOR — Studio & Command Edition

**DIRECT THE TEAM. BUILD THE THING.**

iDIRECTOR by Billy Fouts, creator of iDIRECTOR — direct an AI software team in plain English, right in your browser. You give the order. The team builds it. You review and approve it.

- **Free demo:** https://blueisbetta.github.io/idirector/ — 5 dispatches a day, no setup
- **Studio & Command Edition:** $14.99 one time — https://buy.stripe.com/00w3cx0vm3P84Pdgbagfu01
- **License key:** emailed automatically after checkout from licenses@getidirector.com; paste it in Settings → Brain to activate
- **Brain:** runs on your own free NVIDIA or Gemini API key

Creator: Billy Fouts.

## GitHub Pages

This repository publishes the static app (`index.html`, `lib/`, `stats.js`) through GitHub Pages from the `main` branch root: https://blueisbetta.github.io/idirector/

## NVIDIA relay

GitHub Pages cannot run the `/api/nvidia` serverless relay, and NVIDIA's API sends no CORS headers, so NVIDIA brain calls from the Pages build need the Cloudflare Worker in `worker/nvidia-relay.js`:

```sh
npx wrangler deploy
```

Then point the app's NVIDIA base URL at the deployed Worker URL. The relay forwards the caller's own NVIDIA key from the `Authorization` header; no key is stored in this repository or the Worker.
