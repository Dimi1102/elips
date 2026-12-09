# Dockerfile ElipS — untuk hosting gratis tanpa kartu (mis. Hugging Face Spaces).
# Hugging Face Spaces (SDK: Docker) menjalankan container ini dan meneruskan
# trafik ke port 7860. Database tetap di Turso, foto tetap di Cloudflare R2,
# jadi tidak butuh disk persisten.

FROM node:22-slim

ENV NODE_ENV=production
ENV PORT=7860

WORKDIR /app

# Install dependensi dulu (layer cache lebih efisien).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Salin sisa kode aplikasi.
COPY . .

EXPOSE 7860

CMD ["node", "server.js"]
