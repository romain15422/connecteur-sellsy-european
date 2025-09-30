FROM node:22.11.0

RUN apt-get update && apt-get install -y netcat-openbsd

RUN apt-get update && apt-get install -y default-mysql-client

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

COPY .env .env

CMD ["node", "./bin/www.js"]