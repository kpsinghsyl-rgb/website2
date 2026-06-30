// PM2 Ecosystem Config — sylCloud Website
module.exports = {
  apps: [{
    name:              'sylcloud-website',
    script:            './server.js',
    cwd:               __dirname.replace('/config', ''),
    instances:         'max',          // cluster mode — 1 per CPU core
    exec_mode:         'cluster',
    env_production: {
      NODE_ENV: 'production',
      PORT:     3000,
    },
    env_staging: {
      NODE_ENV: 'staging',
      PORT:     3001,
    },
    max_memory_restart: '512M',
    error_file:  './logs/pm2-error.log',
    out_file:    './logs/pm2-out.log',
    time:        true,
    autorestart: true,
    watch:       false,
    restart_delay: 1000,
    max_restarts:  10,
  }]
};
