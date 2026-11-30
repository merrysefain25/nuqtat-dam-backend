FROM node:20
WORKDIR /home/node/app
COPY --chown=node:node package*.json ./
USER node
RUN npm install --omit=dev
COPY --chown=node:node . .
ENV PORT=7860
EXPOSE 7860
CMD ["node", "index.js"]