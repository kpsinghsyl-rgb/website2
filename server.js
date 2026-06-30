/**
 * sylCloud Website — Production Server
 * Pure Node.js (no external dependencies)
 * SYL Technologies Pvt Ltd — www.sylcloud.com
 */

'use strict';

const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');
const url   = require('url');
const zlib  = require('zlib');
const os    = require('os');

// ─────────────────────────────────────────────────────────────
// CONFIGURATION
// ─────────────────────────────────────────────────────────────
const CONFIG = {
  PORT:       parseInt(process.env.PORT  || '3000', 10),
  HOST:       process.env.HOST           || '0.0.0.0',
  NODE_ENV:   process.env.NODE_ENV       || 'production',
  PUBLIC_DIR: path.join(__dirname, 'public'),
  LOG_DIR:    path.join(__dirname, 'logs'),

  // Security
  RATE_LIMIT_WINDOW_MS: 60 * 1000,   // 1 minute
  RATE_LIMIT_MAX:       300,          // requests per window per IP

  // Cache (seconds)
  CACHE_HTML:    3600,       // 1 hour
  CACHE_ASSETS:  2592000,    // 30 days
  CACHE_STATIC:  86400,      // 1 day

  // Compression
  GZIP_MIN_SIZE: 1024,       // bytes
};

// ─────────────────────────────────────────────────────────────
// MIME TYPES
// ─────────────────────────────────────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml':  'application/xml',
  '.txt':  'text/plain; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.webp': 'image/webp',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.eot':  'application/vnd.ms-fontobject',
  '.pdf':  'application/pdf',
  '.mp4':  'video/mp4',
  '.webm': 'video/webm',
};

// ─────────────────────────────────────────────────────────────
// SECURITY HEADERS
// ─────────────────────────────────────────────────────────────
const SECURITY_HEADERS = {
  'X-Content-Type-Options':    'nosniff',
  'X-Frame-Options':           'SAMEORIGIN',
  'X-XSS-Protection':          '1; mode=block',
  'Referrer-Policy':           'strict-origin-when-cross-origin',
  'Permissions-Policy':        'camera=(), microphone=(), geolocation=(self)',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Content-Security-Policy':
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://fonts.googleapis.com https://api.anthropic.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com; " +
    "img-src 'self' data: https: blob:; " +
    "connect-src 'self' https://api.anthropic.com https://www.google-analytics.com https://formspree.io https://wa.me; " +
    "frame-src 'none'; " +
    "object-src 'none'; " +
    "base-uri 'self';",
};

// ─────────────────────────────────────────────────────────────
// URL ROUTES / REDIRECTS
// ─────────────────────────────────────────────────────────────
const REDIRECTS = {
  '/home':         '/',
  '/index':        '/',
  '/index.html':   '/',
  '/privacy':      '/privacy-policy.html',
  '/terms':        '/terms-of-use.html',
  '/sitemap':      '/sitemap.xml',
  '/shop':         'https://sylcloud.com/shop',
  '/contact':      '/#contact-form',
  '/solutions':    '/#solutions',
};

// ─────────────────────────────────────────────────────────────
// RATE LIMITER
// ─────────────────────────────────────────────────────────────
const rateLimitMap = new Map();

function checkRateLimit(ip) {
  const now   = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now - entry.start > CONFIG.RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(ip, { count: 1, start: now });
    return true;
  }
  entry.count++;
  if (entry.count > CONFIG.RATE_LIMIT_MAX) return false;
  return true;
}

// Cleanup rate limit map every 5 minutes
setInterval(() => {
  const cutoff = Date.now() - CONFIG.RATE_LIMIT_WINDOW_MS * 2;
  for (const [ip, entry] of rateLimitMap) {
    if (entry.start < cutoff) rateLimitMap.delete(ip);
  }
}, 5 * 60 * 1000);

// ─────────────────────────────────────────────────────────────
// LOGGER
// ─────────────────────────────────────────────────────────────
if (!fs.existsSync(CONFIG.LOG_DIR)) fs.mkdirSync(CONFIG.LOG_DIR, { recursive: true });

const accessLogStream = fs.createWriteStream(
  path.join(CONFIG.LOG_DIR, 'access.log'),
  { flags: 'a' }
);
const errorLogStream = fs.createWriteStream(
  path.join(CONFIG.LOG_DIR, 'error.log'),
  { flags: 'a' }
);

function log(type, msg) {
  const line = `[${new Date().toISOString()}] [${type}] ${msg}\n`;
  if (type === 'ERROR') {
    errorLogStream.write(line);
    process.stderr.write(line);
  } else {
    accessLogStream.write(line);
    if (CONFIG.NODE_ENV !== 'production') process.stdout.write(line);
  }
}

// ─────────────────────────────────────────────────────────────
// UTILITIES
// ─────────────────────────────────────────────────────────────
function getClientIP(req) {
  return (
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.headers['x-real-ip'] ||
    req.socket.remoteAddress ||
    '0.0.0.0'
  );
}

function getCacheHeader(ext) {
  if (ext === '.html') return `public, max-age=${CONFIG.CACHE_HTML}`;
  if (['.png','.jpg','.jpeg','.gif','.webp','.ico','.woff','.woff2'].includes(ext))
    return `public, max-age=${CONFIG.CACHE_ASSETS}, immutable`;
  return `public, max-age=${CONFIG.CACHE_STATIC}`;
}

function shouldCompress(mimeType, size) {
  if (size < CONFIG.GZIP_MIN_SIZE) return false;
  return /^(text|application\/(javascript|json|xml))/.test(mimeType);
}

function serveError(res, code, message) {
  const body = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${code} | sylCloud</title>
<style>*{box-sizing:border-box;margin:0;padding:0}
body{background:#040D1A;color:#fff;font-family:"Outfit",system-ui,sans-serif;
  min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px}
.box{text-align:center;max-width:480px}
h1{font-size:96px;font-weight:800;color:#E8190A;line-height:1;margin-bottom:8px}
h2{font-size:22px;font-weight:700;margin-bottom:14px;color:#fff}
p{font-size:15px;color:#94A3B8;line-height:1.6;margin-bottom:28px}
a{display:inline-block;background:linear-gradient(135deg,#E8190A,#C0150A);
  color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;
  font-weight:700;font-size:14px;box-shadow:0 0 20px rgba(232,25,10,.3)}</style></head>
<body><div class="box">
<h1>${code}</h1>
<h2>${message}</h2>
<p>The page you are looking for is not available. Return to the sylCloud AIoT Platform.</p>
<a href="/">← Back to sylCloud</a>
</div></body></html>`;
  res.writeHead(code, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

// ─────────────────────────────────────────────────────────────
// HEALTH CHECK ENDPOINT
// ─────────────────────────────────────────────────────────────
function serveHealth(res) {
  const info = JSON.stringify({
    status:   'ok',
    app:      'sylCloud Website',
    company:  'SYL Technologies Pvt Ltd',
    version:  '1.0.0',
    env:      CONFIG.NODE_ENV,
    uptime:   Math.floor(process.uptime()),
    memory:   process.memoryUsage(),
    hostname: os.hostname(),
    timestamp: new Date().toISOString(),
  });
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(info);
}

// ─────────────────────────────────────────────────────────────
// SITEMAP
// ─────────────────────────────────────────────────────────────
function serveSitemap(res) {
  const htmlFiles = fs.readdirSync(CONFIG.PUBLIC_DIR)
    .filter(f => f.endsWith('.html') && !f.startsWith('sylcloud_website'))
    .sort();

  const baseUrl = 'https://www.sylcloud.com';
  const now     = new Date().toISOString().split('T')[0];

  const urls = htmlFiles.map(f => {
    const loc  = f === 'index.html' ? baseUrl + '/' : `${baseUrl}/${f}`;
    const pri  = f === 'index.html' ? '1.0' : '0.8';
    const freq = f === 'index.html' ? 'daily' : 'weekly';
    return `  <url><loc>${loc}</loc><lastmod>${now}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`;
  }).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  res.writeHead(200, {
    'Content-Type': 'application/xml',
    'Cache-Control': `public, max-age=${CONFIG.CACHE_STATIC}`,
  });
  res.end(xml);
}

// ─────────────────────────────────────────────────────────────
// ROBOTS.TXT
// ─────────────────────────────────────────────────────────────
function serveRobots(res) {
  const txt = `User-agent: *
Allow: /
Disallow: /logs/
Disallow: /config/
Disallow: /.env
Disallow: /server.js

Sitemap: https://www.sylcloud.com/sitemap.xml

# AI Crawlers — Welcome
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Bytespider
Allow: /

User-agent: Applebot
Allow: /

User-agent: Grok
Allow: /`;

  res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': `public, max-age=${CONFIG.CACHE_STATIC}` });
  res.end(txt);
}

// ─────────────────────────────────────────────────────────────
// STATIC FILE SERVER
// ─────────────────────────────────────────────────────────────
function serveFile(req, res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return serveError(res, 404, 'Page Not Found');

    const ext      = path.extname(filePath).toLowerCase();
    const mimeType = MIME[ext] || 'application/octet-stream';
    const etag     = `"${stat.size}-${stat.mtimeMs}"`;

    // ETag / conditional GET
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag });
      return res.end();
    }

    const headers = {
      'Content-Type':  mimeType,
      'Cache-Control': getCacheHeader(ext),
      'ETag':          etag,
      'Last-Modified': stat.mtime.toUTCString(),
      'Vary':          'Accept-Encoding',
      ...SECURITY_HEADERS,
    };

    const acceptEncoding = req.headers['accept-encoding'] || '';
    const useGzip = shouldCompress(mimeType, stat.size) && acceptEncoding.includes('gzip');

    if (useGzip) {
      headers['Content-Encoding'] = 'gzip';
      delete headers['Content-Length'];
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
    } else {
      headers['Content-Length'] = stat.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath).pipe(res);
    }
  });
}

// ─────────────────────────────────────────────────────────────
// CONTACT FORM HANDLER (POST /api/contact)
// ─────────────────────────────────────────────────────────────
function handleContact(req, res) {
  let body = '';
  req.on('data', chunk => {
    body += chunk.toString();
    if (body.length > 50000) { req.destroy(); return; }
  });
  req.on('end', () => {
    try {
      const data = JSON.parse(body);
      const required = ['name', 'email', 'message'];
      const missing  = required.filter(k => !data[k] || !String(data[k]).trim());
      if (missing.length) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, error: `Missing: ${missing.join(', ')}` }));
      }
      // Log enquiry (in production, integrate with email service)
      log('ENQUIRY', `name=${data.name} email=${data.email} solution=${data.solution || '-'}`);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, message: 'Enquiry received. We will contact you within 24 hours.' }));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid request' }));
    }
  });
}

// ─────────────────────────────────────────────────────────────
// MAIN REQUEST HANDLER
// ─────────────────────────────────────────────────────────────
function requestHandler(req, res) {
  const ip      = getClientIP(req);
  const start   = Date.now();
  const parsed  = url.parse(req.url);
  let   reqPath = decodeURIComponent(parsed.pathname || '/').replace(/\.\./g, '');

  // Rate limiting
  if (!checkRateLimit(ip)) {
    res.writeHead(429, { 'Content-Type': 'text/plain', 'Retry-After': '60' });
    res.end('429 Too Many Requests');
    return;
  }

  // Only GET/HEAD/POST
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD, POST' });
    return res.end('405 Method Not Allowed');
  }

  // Special endpoints
  if (reqPath === '/health' || reqPath === '/api/health') return serveHealth(res);
  if (reqPath === '/sitemap.xml')                          return serveSitemap(res);
  if (reqPath === '/robots.txt')                          return serveRobots(res);
  if (reqPath === '/api/contact' && req.method === 'POST') return handleContact(req, res);

  // Redirects
  if (REDIRECTS[reqPath]) {
    const dest = REDIRECTS[reqPath];
    const code = dest.startsWith('http') ? 301 : 301;
    res.writeHead(code, { Location: dest, 'Cache-Control': 'public, max-age=3600' });
    res.end();
    log('REDIRECT', `${ip} ${req.method} ${reqPath} → ${dest}`);
    return;
  }

  // Remove trailing slash (except root)
  if (reqPath.length > 1 && reqPath.endsWith('/')) {
    res.writeHead(301, { Location: reqPath.slice(0, -1) });
    return res.end();
  }

  // Serve index for root
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  // Security: block hidden files and sensitive paths
  const basename = path.basename(reqPath);
  if (basename.startsWith('.') || basename === 'server.js' || reqPath.includes('/logs/') || reqPath.includes('/config/')) {
    return serveError(res, 403, 'Forbidden');
  }

  // Resolve file path
  const filePath = path.join(CONFIG.PUBLIC_DIR, reqPath);

  // Ensure within public dir (path traversal protection)
  if (!filePath.startsWith(CONFIG.PUBLIC_DIR + path.sep) && filePath !== CONFIG.PUBLIC_DIR) {
    return serveError(res, 403, 'Forbidden');
  }

  // Try exact file, then .html, then 404
  fs.access(filePath, fs.constants.F_OK, err => {
    if (!err) {
      serveFile(req, res, filePath);
    } else {
      // Try adding .html
      const withHtml = filePath + '.html';
      fs.access(withHtml, fs.constants.F_OK, err2 => {
        if (!err2) {
          serveFile(req, res, withHtml);
        } else {
          serveError(res, 404, 'Page Not Found');
        }
      });
    }
  });

  // Logging (after handler setup, captures response code via write override)
  res.on('finish', () => {
    const ms = Date.now() - start;
    log('ACCESS', `${ip} ${req.method} ${reqPath} ${res.statusCode} ${ms}ms`);
  });
}

// ─────────────────────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────────────────────
const server = http.createServer(requestHandler);

server.on('error', err => {
  log('ERROR', `Server error: ${err.message}`);
  if (err.code === 'EADDRINUSE') {
    log('ERROR', `Port ${CONFIG.PORT} is in use`);
    process.exit(1);
  }
});

server.listen(CONFIG.PORT, CONFIG.HOST, () => {
  log('START', `sylCloud server running on http://${CONFIG.HOST}:${CONFIG.PORT} [${CONFIG.NODE_ENV}]`);
  log('START', `Serving ${fs.readdirSync(CONFIG.PUBLIC_DIR).filter(f => f.endsWith('.html')).length} pages from ${CONFIG.PUBLIC_DIR}`);
});

// ─────────────────────────────────────────────────────────────
// GRACEFUL SHUTDOWN
// ─────────────────────────────────────────────────────────────
function shutdown(signal) {
  log('START', `${signal} received. Shutting down gracefully...`);
  server.close(() => {
    log('START', 'Server closed. Process exit.');
    accessLogStream.end();
    errorLogStream.end();
    process.exit(0);
  });
  setTimeout(() => { log('ERROR', 'Forced shutdown after timeout'); process.exit(1); }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('uncaughtException', err => { log('ERROR', `Uncaught: ${err.message}\n${err.stack}`); });
process.on('unhandledRejection', reason => { log('ERROR', `Unhandled rejection: ${reason}`); });
