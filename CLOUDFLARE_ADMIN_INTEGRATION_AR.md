# Cloudflare Worker + D1 + GitHub Storage

يستخدم المشروع Cloudflare Worker باعتباره واجهة API للموقع، وCloudflare D1 لتخزين بيانات التعاونات وSecret Museum والإيفنتات والجلسات وسجل النشاط. تُحفظ ملفات Museum في مستودع GitHub خاص، ويعيد Worker تقديم الصور المنشورة عبر مسار عام مع الاحتفاظ بسرية المستودع وToken. لا يستخدم الإصدار الحالي Cloudflare R2.

لإنشاء الأسرار، والتحقق من موارد D1 الحالية، وتطبيق الـ Migrations، وربط Vercel وDiscord، اتبع [`README_AR.md`](README_AR.md). لا تستبدل Database ID ولا تطبق Migration على قاعدة الإنتاج قبل التحقق من الهدف ووجود نسخة احتياطية.
