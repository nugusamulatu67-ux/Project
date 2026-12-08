# Development stage
FROM node:20-alpine AS development

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./

# Install dependencies
RUN npm ci

COPY . .

EXPOSE 3001

CMD ["npm", "run", "dev"]

# Production stage
FROM node:20-alpine AS production

WORKDIR /app

COPY package*.json ./
COPY turbo.json ./

# Install production dependencies only
RUN npm ci --omit=dev

COPY . .

RUN npm run build

EXPOSE 3001

CMD ["npm", "start"]