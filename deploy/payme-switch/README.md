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
2. **UZARO server**: check the Docker network of `sado-api`, and that its `FORWARDED_ALLOW_IPS` covers other containers of
   that network. If it does not and `PAYME_ENFORCE_IPS` is on, UZARO would refuse calls coming through the switch.

   ```sh
   docker inspect sado-api --format '{{json .NetworkSettings.Networks}}'
   docker run -d --name payme-switch --restart unless-stopped --network <that network> \
     -v /opt/payme-switch/switch.mjs:/switch.mjs:ro --user node --read-only --memory 128m \
     -e UZARO_URL=http://sado-api:8080/v1/payments/payme \
     -e IMEGO_URL=https://imei.temdon.uz/api/payme/wallet \
     node:22-alpine node /switch.mjs
   ```

3. **Caddy** on the UZARO server: back up the file, add this inside `uzaromessenger.uz { ... }` above `handle @api`,
   then `caddy validate` and `caddy reload`:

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
