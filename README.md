# sylCloud Website

**AIoT Platform Website — SYL Technologies Pvt Ltd**
www.sylcloud.com | sales@syltechnologies.in | +91-9820133192

---

## ⚡ Deploy on Vercel (Recommended — 2 minutes)

### Step 1 — Upload to GitHub
1. Create a new GitHub repository (e.g. `sylcloud-website`)
2. Upload/push this entire folder to it

### Step 2 — Deploy on Vercel
1. Go to **vercel.com** → New Project
2. Import your GitHub repo
3. Vercel auto-detects `vercel.json` — **do not change any settings**
4. Click **Deploy**
5. Done ✅

> **That's it.** `vercel.json` tells Vercel to serve the `public/` folder as static files.
> No build step, no Node.js runtime needed on Vercel.

### Step 3 — Custom Domain (optional)
1. Vercel Dashboard → Project → Settings → Domains
2. Add `www.sylcloud.com` and `sylcloud.com`
3. Update your DNS: add CNAME pointing to `cname.vercel-dns.com`

---

## 🖥️ Self-Hosted VPS Deployment

```bash
# 1. Upload project to server
scp -r ./sylcloud-website user@yourserver:/var/www/

# 2. Install PM2 globally
npm install -g pm2

# 3. Start server
cd /var/www/sylcloud-website
pm2 start config/ecosystem.config.js --env production
pm2 save && pm2 startup

# 4. Configure Nginx (reverse proxy)
sudo cp config/nginx.conf /etc/nginx/sites-available/sylcloud
sudo ln -s /etc/nginx/sites-available/sylcloud /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 5. SSL
sudo certbot --nginx -d sylcloud.com -d www.sylcloud.com
```

---

## Project Structure

```
sylcloud-website/
├── vercel.json              ← Vercel config (static, rewrites, headers)
├── server.js                ← VPS/Node.js server (for self-hosting)
├── package.json
├── README.md
├── public/                  ← ALL website files served here
│   ├── index.html           ← Homepage
│   ├── privacy-policy.html
│   ├── terms-of-use.html
│   ├── sitemap.xml          ← Static sitemap (56 URLs)
│   ├── robots.txt           ← AI crawlers welcome
│   ├── contact.html         ← Redirect to homepage contact form
│   └── *.html               ← 53 product pages
├── config/
│   ├── nginx.conf           ← Nginx reverse proxy
│   └── ecosystem.config.js  ← PM2 cluster config
└── scripts/
    ├── audit.js             ← SEO/quality audit
    └── deploy.sh            ← Deployment automation
```

---

## Pending Tasks After Deployment

| Task | Action |
|------|--------|
| Formspree contact form | Replace `formspree.io/f/sylcloud` with real Formspree ID |
| Google Play link | Update `id=com.sylcloud.iot` with real app ID |
| App Store link | Update `id0000000000` with real Apple app ID |

---

*© 2026 SYL Technologies Pvt Ltd — sylCloud, an AIoT Platform established 2016*
