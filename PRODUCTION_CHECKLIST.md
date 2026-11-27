# Checklist قبل نشر ButterflyGirl

- [ ] تأكد أن مستودع GitHub خاص ولا يحتوي `.env` أو Tokens.
- [ ] تأكد من وجود `.gitignore` و`.env.example` وعدم تتبع ملفات الأسرار.
- [ ] تأكد أن Build على Vercel ينفّذ `python scripts/sync_static.py` عبر `pyproject.toml`.
- [ ] تحقق من Worker name وD1 Database ID في `cloudflare-worker/wrangler.toml` قبل أي Deployment أو Migration.
- [ ] خذ نسخة احتياطية من D1، ثم شغّل `npm run db:migrate:remote` لتطبيق الـ Migrations الناقصة على القاعدة المقصودة فقط.
- [ ] اضبط Worker secrets: `ADMIN_API_TOKEN`, `SESSION_ENCRYPTION_KEY`, `GITHUB_TOKEN`، وبيانات Kick عند الحاجة.
- [ ] امنح GitHub Token صلاحيات Contents read/write على مستودع الوسائط الخاص فقط.
- [ ] اضبط Vercel environment variables من `.env.example` مع قيمك الحقيقية.
- [ ] أكمل `config/discord_roles.json`: Developer User ID وAdmin وCo-Owner وWebmaster Role IDs.
- [ ] أضف Discord Redirect URI المطابق تمامًا.
- [ ] اختبر `/health` في Worker و`/api/v1/health` في الموقع. تحقق من `database` و`storage_configured` و`storage`.
- [ ] اختبر تسجيل الدخول وإزالة رتبة مؤقتًا للتأكد من سحب الوصول.
- [ ] اختبر رفع صورة Museum لا تتجاوز 4MB، وظهورها للزوار دون جعل المستودع عامًا.
- [ ] اختبر إخفاء الصورة ثم حذفها، وحالات تعطل GitHub وD1.
- [ ] اختبر التعاونات على المنصات الثلاث، والموافقة، والترتيب.
- [ ] اختبر بدء إيفنت ثانٍ أثناء وجود إيفنت نشط، ويجب أن يُرفض.
- [ ] اختبر الإيفنت وKick webhook وOBS قبل عرض مباشر حقيقي.
- [ ] أضف وسيلة تواصل فعلية لطلبات حقوق النشر والخصوصية.

التعليمات التفصيلية في [`README_AR.md`](README_AR.md).
