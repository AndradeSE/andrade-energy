# Hospedagem do portal web

O portal fica na Cloudflare (Worker `andrade-energy-portal`, configurado em `wrangler.jsonc`).

- Cada push no ramo de produção configurado no painel publica sozinho (Workers Builds: pasta `portal-web`, build `npm ci && npm run build`, deploy `npx wrangler deploy --env preview --keep-vars && npx wrangler deploy`).
- As páginas saem direto dos arquivos estáticos e não contam na cota diária do Worker.
- Só `/api/*`, `/oauth/*` e `/downloads/*` passam pelo Worker (`worker/index.js`).
- `/api` segue a contingência da API igual aos apps (`worker/api-proxy.js`): consulta quem atende a produção e troca sozinho para a reserva.
- `/downloads/*.apk` redireciona para os arquivos no GitHub, sem gastar banda do site.
