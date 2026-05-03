# Nexus OS — VPS Kurulum Rehberi (Hostinger KVM2 / K2)

## Sistem Gereksinimleri

### Minimum (paper trading / geliştirme)
| Kaynak | Minimum | Önerilen |
|--------|---------|----------|
| CPU | 2 vCPU | 4 vCPU |
| RAM | 4 GB | 8 GB |
| Disk | 40 GB NVMe | 100 GB NVMe |
| Bant genişliği | 100 Mbps | 1 Gbps |
| OS | Ubuntu 22.04 LTS | Ubuntu 24.04 LTS |

### Hostinger KVM2 (önerilen başlangıç planı)
- ✅ 2 vCPU, 8 GB RAM, 100 GB NVMe SSD
- ✅ Aylık ~1-2 TB trafik
- ✅ Tam root erişimi
- Fiyat: ~$10-15/ay

## Kurulum Adımları

### 1. Sistem güncelleme
```bash
apt update && apt upgrade -y
apt install -y curl git make ufw fail2ban
```

### 2. Docker kurulum
```bash
curl -fsSL https://get.docker.com | sh
systemctl enable docker && systemctl start docker
# Docker Compose v2
apt install -y docker-compose-plugin
```

### 3. Güvenlik duvarı
```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

### 4. Fail2ban (SSH bruteforce koruması)
```bash
systemctl enable fail2ban && systemctl start fail2ban
```

### 5. Projeyi klonla
```bash
mkdir -p /opt/nexus
cd /opt/nexus
git clone https://github.com/your-repo/nexus-os.git .
```

### 6. Ortam değişkenlerini ayarla
```bash
cp .env.example .env
nano .env
# ANTHROPIC_API_KEY, exchange API keys, SESSION_SECRET doldur
```

### 7. Web dashboard derle
```bash
cd artifacts/dataclaw
pnpm install && pnpm build
cd /opt/nexus
```

### 8. Docker Compose ile başlat
```bash
docker compose up -d
docker compose logs -f api  # Logları izle
```

### 9. Nginx SSL (Let's Encrypt)
```bash
apt install -y certbot
certbot certonly --standalone -d yourdomain.com
# Sonra nginx-proxy.conf içinde SSL yollarını güncelle
docker compose restart proxy
```

## `.env` Şablonu
```env
# AI
ANTHROPIC_API_KEY=sk-ant-...

# Exchange (public data - no key needed)
PUBLIC_EXCHANGE=kucoin

# Exchange API (live trading - isteğe bağlı)
BINANCE_API_KEY=
BINANCE_API_SECRET=
BYBIT_API_KEY=
BYBIT_API_SECRET=
OKX_API_KEY=
OKX_API_SECRET=
OKX_API_PASSPHRASE=
KUCOIN_API_KEY=
KUCOIN_API_SECRET=
KUCOIN_API_PASSPHRASE=

# Uygulama
SESSION_SECRET=changeme_very_long_random_string_here
PORT=8080
NODE_ENV=production
```

## Servis Portları
| Servis | Port | Erişim |
|--------|------|--------|
| API Server | 8080 | Dahili (proxy üzerinden) |
| Web Dashboard | 3000 | Dahili (proxy üzerinden) |
| Nginx Proxy | 80/443 | Genel |

## Nginx Proxy Yapılandırması (`nginx-proxy.conf`)
```nginx
events { worker_connections 1024; }

http {
  upstream api { server api:8080; }
  upstream web { server web:80; }

  server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
  }

  server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    # API routes
    location /api/ {
      proxy_pass http://api;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection "upgrade";
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      # SSE support
      proxy_buffering off;
      proxy_cache off;
      proxy_read_timeout 86400;
    }

    # Web dashboard
    location / {
      proxy_pass http://web;
      proxy_set_header Host $host;
    }
  }
}
```

## Freqtrade Karşılaştırması
| Özellik | Freqtrade | Nexus OS |
|---------|-----------|----------|
| Dil | Python | TypeScript |
| Backtest | ✅ TA-Lib + Pandas | ✅ Custom CCXT |
| Canlı Trading | ✅ | ✅ |
| Paper Trading | ✅ | ✅ |
| Strateji Sistemi | Python class | JSON + Vibe Agent (NLP) |
| Çoklu Borsa | ✅ | ✅ CCXT |
| API UI | ✅ FreqUI | ✅ React Dashboard |
| AI Entegrasyonu | ❌ | ✅ Claude |
| Sürü Ajan | ❌ | ✅ 4 agent (Mirofish/Betafish/Onyx/OpenClaw) |
| Mobil App | ❌ | ✅ Expo React Native |
| Duygu Analizi | ❌ | ✅ Claude tabanlı |
| Haberler | Üçüncü taraf | ✅ AI piyasa analizi |

## Hummingbot Karşılaştırması
| Özellik | Hummingbot | Nexus OS |
|---------|------------|----------|
| Market Making | ✅ PMM | Planlı |
| Arbitraj | ✅ | ❌ |
| DEX/AMM | ✅ | ❌ |
| Risk Yönetimi | ✅ | ✅ PolicyGuard (11 kural) |
| Kelly Criterion | ❌ | ✅ |
| Kill Switch | ✅ | ✅ |
| Web UI | ✅ | ✅ |
| Dil | Python | TypeScript |

## İzleme & Bakım

### Log rotasyonu
```bash
# /etc/logrotate.d/nexus
/opt/nexus/data/*.jsonl {
    daily
    rotate 30
    compress
    missingok
    notifempty
}
```

### Otomatik yeniden başlatma
Docker `restart: unless-stopped` ile servisler otomatik yeniden başlar.

### Güncelleme
```bash
cd /opt/nexus
git pull
docker compose build api
docker compose up -d api
```

### Yedekleme
```bash
# data/ klasörünü yedekle (ledger, positions, risk profile, strategies)
tar -czf nexus-backup-$(date +%Y%m%d).tar.gz data/
```
