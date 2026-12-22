# payme-switch: one Payme cashbox for UZARO and IMEGO

The TGROUP cashbox has one endpoint, `https://uzaromessenger.uz/v1/payments/payme`, and UZARO already lives there.
`switch.mjs` runs next to UZARO's API, on the UZARO server, and shares that address between the two projects.
UZARO's code and the endpoint set in Payme do not change.

| Payme call | Goes to |
| --- | --- |
| `account.order_id` starts with `imego-` | IMEGO |
| everything else | UZARO first, unchanged |
| UZARO answers "transaction not found" | IMEGO |
| `GetStatement` | both, joined |

If IMEGO is down, UZARO payments still work. If the switch is down, Caddy goes straight to UZARO.
The switch holds no keys: each project checks Payme's `Authorization` header itself.

## Turning it on (in this order)

1. **IMEGO server**, `.env` (the same merchant id and key UZARO uses), then restart IMEGO:
   `PAYME_WALLET_MERCHANT_ID`, `PAYME_WALLET_KEY`, and `PAYME_ALLOWED_IPS="185.234.113.0/28,<UZARO server IP>"`.
   IMEGO must answer first: until its key is set, a joined `GetStatement` returns an error.
2. **UZARO server** (installed 2026-12-22, not in Caddy yet). `sado-api` trusts proxies of `nurbozor_default` through
   `FORWARDED_ALLOW_IPS`, and refuses any `Host` but its public name, so the switch passes the original `Host` on.

   ```sh
   docker run -d --name payme-switch --restart unless-stopped --network nurbozor_default \
     -v /opt/payme-switch/switch.mjs:/switch.mjs:ro --user node --read-only --memory 128m --log-opt max-size=5m --log-opt max-file=2 \
     -e UZARO_URL=http://sado-api:8080/v1/payments/payme \
     -e IMEGO_URL=https://imei.temdon.uz/api/payme/wallet \
     node:22-alpine node /switch.mjs
   ```

3. **Caddy** (`nurbozor-caddy-1`, shared by many sites; file `/opt/NurBozor/deploy/Caddyfile`): back up the file, add this
   inside `uzaromessenger.uz { ... }` above `@api`, then `caddy validate` and `caddy reload`. The file is mounted by
   itself, so write into it (`cat new > Caddyfile`): `mv` or `sed -i` would leave the container on the old copy.

   ```caddy
   handle /v1/payments/payme {
   	reverse_proxy payme-switch:8090 sado-api:8080 {
   		lb_policy first
   		lb_try_duration 3s
   		fail_duration 10s
   	}
   }
   ```

4. Check: an unauthenticated `POST` still answers `-32504`; then make one small real top-up in UZARO and one in IMEGO.

**Undo:** remove the `handle /v1/payments/payme` block and reload Caddy. UZARO is back exactly as before.
