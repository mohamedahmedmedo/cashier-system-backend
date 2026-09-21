# نظام الكاشير - محل الملابس 🏪

نظام كاشير احترافي لمحل ملابس مبني على Next.js 15 + Supabase + Vercel مع تكامل تليجرام بوت للإشعارات.

## ✨ المميزات (Phase 1 - MVP)

- ✅ **Auth + PIN سريع** - تسجيل دخول بـ username/password + PIN للسرعة
- ✅ **إدارة المستخدمين** - 4 مستويات: super_admin, admin, cashier, viewer
- ✅ **إدارة المنتجات** - إضافة/تعديل/طباعة باركود + barcode فريد لكل قطعة
- ✅ **نقطة بيع (POS)** - مسح باركود USB، سلة، دفع كاش، فاتورة
- ✅ **الشيفتات** - فتح/تقفيل، نقدية افتتاحية، حساب العجز/الزيادة تلقائياً
- ✅ **تقارير يومية** - مبيعات اليوم/الشهر، شيفتات، منخفض المخزون
- ✅ **Audit Log كامل** - تسجيل كل عملية مع IP + user agent
- ✅ **تلي بوت إشعارات** - كل بيعة/شفت بيبعت رسالة للأدمنز
- ✅ **عزل بيانات (RLS)** - Row Level Security على مستوى الصف

## 🏗️ البنية التقنية

```
┌────────────────────────────────────────┐
│  Next.js 15 (App Router)              │
│  + Server Actions + RSC                │
└──────┬─────────────────────────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│  Supabase    │          │   Telegram   │
│  - Postgres  │          │     Bot      │
│  - Auth      │          │  (grammy)    │
│  - RLS       │          │              │
│  - Realtime  │          │              │
└──────────────┘          └──────────────┘
       ▲
       │
┌──────┴────────┐
│   Vercel      │
│   Hosting     │
└───────────────┘
```

## 🚀 خطوات الإعداد (Setup)

### 1. متطلبات أساسية
- Node.js 20+
- حساب [Supabase](https://supabase.com) (مجاني)
- حساب [Vercel](https://vercel.com) (مجاني)
- بوت تليجرام (عبر @BotFather)

### 2. Supabase Setup

#### إنشاء مشروع:
1. روح [supabase.com/dashboard](https://supabase.com/dashboard)
2. اعمل مشروع جديد
3. احتفظ بـ `Project URL` و `anon key` و `service_role key`

#### تطبيق الـ migrations:
1. روح **SQL Editor** في Supabase
2. شغل الـ migrations بالترتيب:
   - `supabase/migrations/20250921_000001_initial_schema.sql`
   - `supabase/migrations/20250921_000002_seed_and_functions.sql`

#### إنشاء أول مستخدم (Super Admin):
1. روح **Authentication → Users → Add user**
2. اكتب email + password (مثلاً `admin@example.com` / `Admin123!`)
3. بعد ما يتعمل، روح SQL Editor وشغل:
   ```sql
   update public.users
   set role = 'super_admin',
       username = 'admin',
       full_name = 'المدير العام',
       base_salary = 5000,
       commission_rate = 0
   where id = 'USER_ID_HERE';
   ```

### 3. Telegram Bot Setup

#### إنشاء البوت:
1. افتح [@BotFather](https://t.me/BotFather) في تليجرام
2. اكتب `/newbot` واتبع الخطوات
3. احتفظ بالـ **Bot Token**

#### ضبط الـ Webhook:
```bash
curl -X POST "https://api.telegram.org/bot<YOUR_TOKEN>/setWebhook" \
  -d "url=https://YOUR-APP.vercel.app/api/telegram/webhook"
```

#### تفعيل للمستخدمين:
1. كل أدمن يفتح البوت في تليجرام ويكتب `/start`
2. البوت هيبعتله **chat_id**
3. الأدمن العام يدخل chat_id في صفحة **الموظفون → ربط تليجرام**

### 4. Vercel Deploy

#### رفع المشروع:
```bash
# ثبّت الـ Vercel CLI
npm i -g vercel

# من مجلد المشروع
vercel
```

#### Environment Variables (في Vercel Dashboard):
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...
TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
TELEGRAM_WEBHOOK_SECRET=any-random-string
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
```

### 5. تشغيل محلي (Local Dev)
```bash
# ثبّت الـ dependencies
npm install

# انسخ env.example إلى .env.local
cp .env.example .env.local

# عدّل القيم في .env.local

# شغل المشروع
npm run dev
```

روح `http://localhost:3000` وسجل دخول.

## 📊 هيكل قاعدة البيانات

الجداول الأساسية:
- `users` - الموظفين والصلاحيات
- `products` - المنتجات والباركودات
- `categories` - فئات المنتجات
- `shifts` - الشيفتات المفتوحة/المقفلة
- `sales` + `sale_items` - الفواتير
- `customers` - بيانات العملاء
- `inventory_movements` - حركات المخزون
- `audit_log` - سجل المراجعة

## 🔐 الأمان

- ✅ Row Level Security (RLS) على كل الجداول
- ✅ Server Actions مع auth checks
- ✅ bcrypt لكلمات المرور + PIN
- ✅ Audit log بكل العمليات
- ✅ Idempotency keys للعمليات (مستعد للـ offline)
- ✅ HTTP security headers (CSP, X-Frame-Options, etc.)
- ✅ Supabase service role فقط في server-side code

## 📱 الاستخدام اليومي

### للكاشير:
1. يفتح الشفت ويحدد النقدية الافتتاحية
2. يبيع بـ barcode scanner
3. يطبع/يعرض الفاتورة
4. يقفل الشفت بالفلوس الفعلية

### للأدمن:
- يستقبل إشعارات على تليجرام لكل عملية
- يدير الموظفين والمنتجات
- يشوف التقارير والـ audit log

## 🗺️ Roadmap

### Phase 2 (قادم):
- 🔄 الاسترجاع بـ OTP من التليجرام
- 👥 إدارة العملاء المتقدمة
- 🎁 نظام العروض (نسبة، مبلغ، Buy X Get Y، عروض وقتية)
- 📊 تقارير متقدمة + Excel/PDF

### Phase 3:
- ⏰ الحضور والتأخير + سياسة مركبة
- 💰 السلف + حساب المرتبات (Fixed + Commission)
- 📄 كشوف حساب الموظفين

### Phase 4:
- 📴 Offline mode مع Service Worker + IndexedDB
- 🔗 Audit log hash chain (blockchain-style)
- 🔒 Advanced security hardening

## 🛠️ أوامر مفيدة

```bash
npm run dev        # تطوير
npm run build      # بناء production
npm run start      # تشغيل production محلي
npm run lint       # فحص ESLint
npm run typecheck  # فحص TypeScript
```

## 📝 License
Proprietary - جميع الحقوق محفوظة.

---

**Built with ❤️ for retail businesses**