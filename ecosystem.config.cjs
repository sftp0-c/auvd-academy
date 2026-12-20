// PM2 (https://pm2.keymetrics.io) — запуск на VPS без Docker:
//   npm ci && npm run build
//   pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'auvd-academy',
      script: 'node_modules/next/dist/bin/next',
      args: 'start',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        // Обязательно для сохранности данных на хостинге:
        AUVD_DATA_DIR: process.env.AUVD_DATA_DIR || '/var/lib/auvd',
      },
    },
  ],
};
