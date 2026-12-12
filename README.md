# iDIRECTOR

Studio & Command Edition by Billy Fouts — direct a capable dev team in plain words and receive a working result.

## GitHub Pages

This repository publishes the static app (`index.html`, `lib/`, `stats.js`) through GitHub Pages from the `main` branch root.

## NVIDIA relay

GitHub Pages cannot run the `/api/nvidia` serverless relay, and NVIDIA's API sends no CORS headers, so NVIDIA brain calls from the Pages build need the Cloudflare Worker in `worker/nvidia-relay.js`:

```sh
npx wrangler deploy
```

Then point the app's NVIDIA base URL at the deployed Worker URL. The relay forwards the caller's own NVIDIA key from the `Authorization` header; no key is stored in this repository or the Worker.

Creator: Billy Fouts.
