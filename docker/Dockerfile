# Builds one static app: docker build -f docker/Dockerfile --build-arg APP=kiosk .
FROM node:22-alpine AS build
ARG APP=kiosk
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_ANON_KEY=
ARG VITE_STAFF_PIN=
ARG VITE_PREVIEW=mock
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY VITE_STAFF_PIN=$VITE_STAFF_PIN VITE_PREVIEW=$VITE_PREVIEW
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter "@hairapp/${APP}" build

FROM nginx:1.27-alpine
ARG APP=kiosk
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/${APP}/dist /usr/share/nginx/html
EXPOSE 80
