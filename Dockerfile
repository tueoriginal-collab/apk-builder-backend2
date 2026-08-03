FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# Cria pastas necessárias
RUN mkdir -p uploads builds

EXPOSE 3001

CMD ["node", "server.js"]
