# Dockerfile ElipS — untuk hosting gratis tanpa kartu (mis. Back4App Containers).
# Container ini menjalankan server Node ElipS. Database tetap di Turso, foto
# tetap di Cloudflare R2, jadi tidak butuh disk persisten.

FROM node:22-slim

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

# Install dependensi dulu (layer cache lebih efisien).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Salin sisa kode aplikasi.
COPY . .

EXPOSE 3000

CMD ["node", "server.js"]
