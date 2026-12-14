FROM node:20-bookworm
WORKDIR /app
ENV NODE_ENV=production PORT=8790 DISPLAY=:99
RUN apt-get update && apt-get install -y --no-install-recommends xvfb && rm -rf /var/lib/apt/lists/*
COPY package.json ./
RUN npm install --omit=dev && (npx patchright install --with-deps chrome || npx patchright install --with-deps chromium)
COPY server.mjs ./
EXPOSE 8790
CMD ["sh", "-c", "rm -f /tmp/.X99-lock && (Xvfb :99 -screen 0 1366x768x24 -ac -nolisten tcp >/tmp/xvfb.log 2>&1 &) && sleep 1 && exec node server.mjs"]
