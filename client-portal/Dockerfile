FROM nginx:alpine

# Copy standalone Stitch-designed Client Portal SPA assets
COPY index.html /usr/share/nginx/html/index.html
COPY styles.css /usr/share/nginx/html/styles.css
COPY app.js /usr/share/nginx/html/app.js
COPY shareindia-logo.png /usr/share/nginx/html/shareindia-logo.png

# Copy Nginx config (routes ONLY /api/client/* to the shared backend)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
