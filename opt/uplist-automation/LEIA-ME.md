# UpLIST Automation (Duplecast + FunPlay Pro)

Serviço separado. Não mexe no seu aplicativo IPTV da VPS.

## Instalar
1. Copie esta pasta para a VPS, ex.: /opt/uplist-automation
2. Gere um segredo: `openssl rand -hex 32` e crie `.env` com `AUTOMATION_SECRET=<segredo>`
3. `docker compose up -d --build`
4. Teste: `curl http://127.0.0.1:8790/health`
5. Exponha via túnel Cloudflare, ex.: `automacao.uplist.site -> http://127.0.0.1:8790`

## Teste de envio
curl -X POST https://automacao.uplist.site/upload-playlist \
  -H "Content-Type: application/json" -H "X-Automation-Secret: <segredo>" \
  -d '{"app":"funplay","deviceId":"AA:BB:CC:DD:EE:FF","deviceKey":"123456","playlistName":"Teste","playlistUrl":"http://..."}'

`app` aceita `duplecast` ou `funplay`. Sem retry automático: se falhar, confira no portal antes de reenviar.

Observação: IP de datacenter pode receber desafios mais difíceis da Cloudflare; se falhar muito, use um PC/proxy residencial.
