FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY src ./src
COPY public ./public
# Runs as root because hosts such as Railway mount storage volumes owned by root.
CMD ["node", "--disable-warning=ExperimentalWarning", "src/server.js"]
