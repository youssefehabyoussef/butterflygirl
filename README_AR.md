# ButterflyGirl — نسخة Vercel + Cloudflare D1 + GitHub Storage

هذه نسخة تشغيل مُحدّثة من مشروع ButterflyGirl. تحافظ على تصميم الموقع الأصلي، وتضيف إدارة Discord، وSecret Museum، وإدارة الإيفنتات وتصويت Kick وواجهة OBS. لعبة Butterfly Effect التفاعلية **مؤجلة وغير مضمّنة في هذا الإصدار**.

## 1) شكل البنية

- **GitHub:** ملفات الكود وملفات Museum في مستودعات Private؛ لا تفتح مستودع المصدر للعامة. لا يتضمن المشروع ترخيص Open Source؛ لا تنشره عامًا أو تمنح ترخيصًا للكود/الأصول قبل حسم الحقوق.
- **Vercel:** يشغّل تطبيق Flask والموقع ولوحة `/control`. قوالب Jinja تُعرض من `app/templates`؛ مجلد `public/` مخصص للأصول الثابتة فقط.
- **Cloudflare Workers:** واجهة API آمنة بين الموقع والبيانات.
- **Cloudflare D1:** التعاونات، الصور وبيانات المتحف، الإيفنتات، المشاركون، التصويتات، الجلسات وسجل النشاط.
- **GitHub Storage:** ملفات صور Secret Museum في مستودع خاص، ويقدّمها Worker عبر مسار صور عام دون كشف Token أو فتح المستودع.
- **Discord OAuth:** تسجيل دخول Developer / Admin / Co-Owner / Webmaster بصلاحيات مختلفة.
- **Kick Webhooks:** استقبال رسائل التقييم والتحقق من توقيع Kick.
- **OBS Browser Source:** يعرض حالة الإيفنت والتصويت والنتائج داخل البث. الموقع لا يعرض البث نفسه.

> لا تحتوي هذه الحزمة على أسرار حساباتك ولا تنفّذ النشر داخل حساباتك. إعداد D1 الحالي مضمّن في `wrangler.toml`؛ تحقّق من Database ID في Cloudflare قبل تطبيق أي Migration.

## 2) رفع المشروع إلى GitHub

1. فك ضغط النسخة في مجلد مستقل.
2. افتح GitHub وأنشئ مستودعًا **Private** أو افتح المستودع الحالي المتصل بـVercel.
3. انسخ ملفات النسخة إلى مجلد المستودع المحلي، مع عدم نسخ ملف `.env` أو أي مفاتيح شخصية.
4. تتم مزامنة `app/static` إلى `public/static` تلقائيًا أثناء Build على Vercel عبر `[tool.vercel.scripts]` في `pyproject.toml`. محليًا يمكنك تشغيل `python scripts/sync_static.py` للاختبار.
5. من الطرفية داخل مجلد المشروع نفّذ:

```bash
git status
git add .
git commit -m "Prepare ButterflyGirl for Vercel and Cloudflare D1"
git push origin main
```

إذا كان المستودع جديدًا ولم تربطه من قبل:

```bash
git init
git branch -M main
git remote add origin https://github.com/USERNAME/REPOSITORY.git
git add .
git commit -m "Initial ButterflyGirl deployment"
git push -u origin main
```

استبدل `USERNAME/REPOSITORY` برابط مستودعك الفعلي. لا تضع رابطًا خاصًا أو Token في ملف README.

## 3) نشر الموقع على Vercel

1. افتح Vercel ثم **Add New → Project**.
2. اربط حساب GitHub واختر مستودع ButterflyGirl.
3. اترك إعداد Framework على الاكتشاف التلقائي؛ المشروع Flask ويحتوي `wsgi.py` وفيه متغير `app`.
4. استخدم Python **3.12** (محدد في `.python-version`). لا تحتاج إلى وضع مفتاح Cloudflare داخل ملفات الواجهة.
5. أضف Environment Variables التالية في Project Settings → Environment Variables، على الأقل لبيئة Production:

| المتغير | القيمة |
|---|---|
| `SECRET_KEY` | قيمة عشوائية ثابتة طويلة، مثل ناتج `openssl rand -hex 32` |
| `DISCORD_CLIENT_ID` | Application Client ID من Discord Developer Portal |
| `DISCORD_CLIENT_SECRET` | Client Secret من Discord Developer Portal |
| `DISCORD_REDIRECT_URI` | `https://YOUR-DOMAIN/control/callback` |
| `CLOUDFLARE_WORKER_URL` | عنوان Worker النهائي، مثل `https://butterflygirl-admin-worker.YOUR-SUBDOMAIN.workers.dev` |
| `BUTTERFLYGIRL_ADMIN_API` | نفس عنوان Worker |
| `BUTTERFLYGIRL_ADMIN_API_TOKEN` | نفس السر الذي ستضعه في Worker باسم `ADMIN_API_TOKEN` |

أنشئ `SECRET_KEY` مرة واحدة واحتفظ بنفس القيمة في Vercel. لا تغيّره في كل Deployment، وإلا ستُبطل جلسات الموقع. أعد النشر بعد إضافة المتغيرات.

### متغيرات اختيارية للموقع

يمكن إضافة روابط المنصات ومفاتيح مزودي الحالة من `.env.example` إذا كانت لديك. لا تحتاج هذه المتغيرات لتشغيل الصفحات الأساسية، لكنها تشغّل مزايا حالة البث والفيديوهات وفق إعداداتها.

## 4) تجهيز Cloudflare D1 وWorker وGitHub Storage

افتح الطرفية داخل `cloudflare-worker`:

```bash
npm install
npx wrangler login
```

الحزمة مهيأة حاليًا لاسم Worker `butterflygirl-admin-worker` وقاعدة D1 المسماة `butterflygirl-admin-staging-db` ومعرّفها الموجود في `wrangler.toml`. قبل أي Migration، افتح Cloudflare Dashboard وتأكد أن المعرّف والقاعدة هما المقصودان فعلًا. لا تنشئ قاعدة جديدة ولا تستبدل Database ID عشوائيًا.

لمعاينة حالة الـ Migrations:

```bash
npm run db:migrate:local
npx wrangler d1 migrations list butterflygirl-admin-staging-db --remote
```

بعد مراجعة القاعدة المستهدفة والنسخ الاحتياطي، طبّق الـ Migrations الناقصة:

```bash
npm run db:migrate:remote
```

لا يوجد R2 في هذا المشروع. صور المتحف تُرفع إلى مجلد `app/static/uploads/museum/` داخل مستودع GitHub الخاص وتُقرأ عبر Worker. لاحظ أن كل رفع/حذف ينشئ Commit؛ إن كان مستودع الكود متصلًا بـVercel فقد يطلق ذلك Deployment. لتجنب ذلك مستقبلًا، أنشئ مستودع وسائط GitHub خاصًا منفصلًا واضبط `GITHUB_REPO` عليه، مع نقل الصور الحالية وتحديث إعدادات Worker بعد اختبار النسخة الجديدة.

أضف أسرار Worker من الطرفية. استخدم قيمة `ADMIN_API_TOKEN` نفسها في Vercel:

```bash
openssl rand -hex 32
npx wrangler secret put ADMIN_API_TOKEN
openssl rand -hex 32
npx wrangler secret put SESSION_ENCRYPTION_KEY
npx wrangler secret put GITHUB_TOKEN
```

يجب أن يمتلك `GITHUB_TOKEN` صلاحيات Contents read/write على المستودع الخاص المحدد في `wrangler.toml` فقط. لا تضعه في Vercel أو ملفات Git. أدخل قيمة مختلفة لـ`SESSION_ENCRYPTION_KEY` عن `ADMIN_API_TOKEN`. مفتاح التشفير يجب أن يكون ثابتًا؛ تغييره سيمنع فك تشفير جلسات Discord المحفوظة سابقًا.

لإعداد تقييم Kick، أضف مفاتيح تطبيق Kick ومعرّف قناة البث:

```bash
npx wrangler secret put KICK_CLIENT_ID
npx wrangler secret put KICK_CLIENT_SECRET
npx wrangler secret put KICK_BROADCASTER_USER_ID
```

ثم شغّل اختبارات Worker المحلية قبل النشر:

```bash
npm test
```

ثم انشر Worker:

```bash
npx wrangler deploy
```

بعد النشر انسخ عنوان Worker النهائي وضعه في `CLOUDFLARE_WORKER_URL` و`BUTTERFLYGIRL_ADMIN_API` داخل إعدادات Vercel، وضع `ADMIN_API_TOKEN` نفسه في `BUTTERFLYGIRL_ADMIN_API_TOKEN`، ثم أعد نشر Vercel.

تحقق من:

```text
https://YOUR-WORKER-URL/health
```

يعرض `/health` حالة اتصال D1، وما إذا كان مستودع GitHub مضبوطًا ويمكن الوصول إليه (`storage_configured` و`storage`). يجب أن تبقى المستودعات خاصة.

## 5) إعداد Discord والصلاحيات

في Discord Developer Portal:

1. أنشئ Application أو استخدم التطبيق الذي ستخصصه للموقع.
2. من OAuth2 أضف Redirect URL المطابق تمامًا لـ`DISCORD_REDIRECT_URI`.
3. انسخ Client ID وClient Secret إلى Vercel Environment Variables.
4. نطاقات OAuth المستخدمة هي `identify` و`guilds.members.read`.
5. Google Login غير موجود في هذا الإصدار.

افتح `config/discord_roles.json` وعدّل القيم التالية:

- `developer.discord_user_id`: ضع Discord User ID الخاص بحساب Developer الوحيد بدل `YOUR_DISCORD_USER_ID`.
- `discord.roles.admin`: أضف Admin Role IDs المسموح بها.
- `discord.roles.webmaster`: أضف Webmaster Role IDs المسموح بها.
- `discord.server_id`: يحتوي بالفعل على Server ID الذي زودتني به.

ثم ارفع التعديل إلى GitHub. فحص عضوية Discord والرتبة يتم عند كل طلب محمي للوحة. Developer يتخطى فحص الرتبة فقط بعد مطابقة User ID حرفيًا؛ لا يوجد تجاوز عام.

### صلاحيات الأدوار

| العملية | Developer | Admin | Co-Owner | Webmaster |
|---|:---:|:---:|:---:|:---:|
| Full Access وأقسام Dashboard الإدارية | نعم | نعم | نعم | لا |
| إضافة/إرسال طلب تعاون | نعم | نعم | نعم | نعم |
| مراجعة طلبات التعاون | نعم | نعم | نعم | لا |
| تغيير ترتيب/حالة نشر التعاون وتعديله | نعم | نعم | نعم | لا |
| رفع صور Secret Museum | نعم | نعم | نعم | نعم |
| تعديل/إخفاء/نشر/حذف صور Museum | نعم | نعم | نعم | لا |
| إدارة الإيفنتات وKick وOBS | نعم | نعم | نعم | لا |
| إعدادات الأمان وسجل النشاط | نعم | نعم | نعم | لا |
| إدارة قائمة الفريق وسحب الوصول من داخل الموقع | نعم | لا | لا | لا |

صور Secret Museum تُنشر مباشرة بعد التحقق من نوع الملف وحجمه وتأكيد الحقوق. Webmaster يستطيع الرفع؛ وFull Access يدير البيانات والإخفاء والحذف. يجب تحديد بيانات الفنان/المصدر/الترخيص وتأكيد امتلاك الحق أو الإذن قبل النشر.

## 6) إعداد Kick والتقييم

التقييم يعمل عبر رسائل شات Kick وليس من الموقع:

1. جهّز تطبيق Kick Developer واحصل على Client ID وClient Secret.
2. اضبط `KICK_BROADCASTER_USER_ID` في Worker.
3. من إعدادات تطبيقك في Kick Developer Portal فعّل **Enable Webhooks**، ثم ضع عنوان الاستقبال العام التالي في خانة **Webhook URL** واحفظه: `https://YOUR-WORKER-URL/webhooks/kick`.
4. بعد نشر Worker وربط Vercel وDiscord، افتح `/control` بحساب Developer أو Admin.
5. من قسم الإيفنتات اضغط **ربط Kick Chat Webhook**؛ يطلب Worker اشتراك حدث `chat.message.sent` للقناة المحددة.
6. عند فتح التقييم، يقبل النظام رسالة تحتوي رقمًا واحدًا من `1` إلى `10` فقط، ويمنع احتساب أكثر من صوت للحساب نفسه على المشارك نفسه في الإيفنت نفسه.
7. مدة التقييم الافتراضية 16 ثانية، ويمكن تحديد مدة بين 5 و120 ثانية عند إنشاء الإيفنت.

يتحقق Worker من توقيع Kick باستخدام المفتاح العام الرسمي قبل قبول الحدث، ويمنع معالجة Webhook مكرر. لا تضع أسرار Kick في GitHub أو في JavaScript.

## 7) إضافة OBS Browser Source

1. أنشئ الإيفنت من Dashboard وأضف المشاركين.
2. اختر الإيفنت من القائمة.
3. انسخ رابط **OBS Browser Source URL** الظاهر في اللوحة.
4. في OBS: Sources → + → Browser، ثم الصق الرابط.
5. ابدأ الإيفنت وحدد المشارك الحالي، وبعد العرض افتح التقييم. واجهة OBS تعرض العد التنازلي والأصوات ومتوسط الدرجات والترتيب.

الرابط لا يعرض بث Kick أو فيديو المشاركين؛ هو Overlay للعرض فقط.

## 8) إدارة صور Secret Museum

من Dashboard افتح Secret Museum:

- ارفع JPG أو PNG أو WebP أو GIF، بحد أقصى 4MB للصورة لتبقى ضمن حد الطلب أثناء المرور عبر Vercel.
- أدخل العنوان واسم الفنان والنسبة ورابط المصدر والترخيص/الإذن.
- أكد امتلاك الإذن أو الحق في النشر.
- تُرفع الصورة إلى مستودع GitHub الخاص بواسطة Worker، ثم تُسجل بياناتها في D1. يعرض Worker الصورة للزوار دون كشف مستودع GitHub أو Token.
- Webmaster يستطيع رفع الصور. Developer وAdmin وCo-Owner يستطيعون تعديل بيانات الصور وإخفاءها/نشرها وحذفها.

تسجيل بيانات المصدر لا يمنح حق النشر من تلقاء نفسه؛ يجب وجود إذن أو ترخيص فعلي.

## 9) Secret Museum Puzzle وEaster Eggs

- المتحف يفتح من خلال الأحجية. بعد ترتيب القطع اضغط `Check`؛ اكتمال الترتيب وحده لا يفتح المتحف.
- تقدم حل الأحجية محفوظ في متصفح المستخدم بعد النجاح.
- Search Bar موحد للأسرار. على الكمبيوتر اضغط `/` لفتحه.
- على الموبايل: اضغط مرتين على الصورة الكبيرة في الصفحة الرئيسية، ثم اضغط مرتين على الصورة الصغيرة بجانب اسم ButterflyGirl في شريط التنقل.
- فحص الأكواد لا يفرق بين حالة الأحرف أو المسافات، ولا يغيّر النص في الحقل. كلمة `palette` تفتح غرفة اختيار الثيمات.
- الاكتشافات محفوظة في Local Storage على نفس المتصفح/الجهاز فقط؛ مسح بيانات الموقع أو تغيير المتصفح قد يمسحها.
- مشهد `credits` يعرض أربعة أشخاص كلٌّ في شريحة مستقلة، ثم شريحة جماعية مركبة من صورهم، وبعدها يعود إلى الصفحة الرئيسية ويعرض رسالة بترفلاي. مسارات الصور داخل `app/static/assets/credits/people/`.
- لعبة Butterfly Effect مؤجلة بالكامل، ولا يوجد مسار تفعيل أو Portal للعبة في هذه النسخة.

## 10) الحقوق والخصوصية

راجع `docs/RIGHTS_PRIVACY_AR.md` قبل نشر صور أو محتوى طرف ثالث. لوحة المتحف تسجل المصدر والإسناد والترخيص/الإذن وموافقة الرافع. جلسات Discord تُحفظ في D1 بعد تشفير Access/Refresh Tokens باستخدام `SESSION_ENCRYPTION_KEY`. سجل النشاط يسجل نوع العملية ومعرف الحساب والدور، ولا يسجل OAuth tokens. رسائل Kick تستخدم لتسجيل درجة التقييم ومعرف المشاهد لمنع التصويت المتكرر.

هذه الملاحظات التقنية ليست استشارة قانونية ولا تضمن امتثالًا تلقائيًا لقوانين جميع الدول أو شروط كل منصة. يجب مراجعة تراخيص المواد وحقوق أصحابها قبل النشر.

## 11) الاختبار المحلي

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/sync_static.py
python run.py
```

للتطوير المحلي، لا تحتاج إعداد Discord OAuth أو Cloudflare حتى تتصفح الصفحة الرئيسية. لوحة التحكم وإدارة المحتوى لن تعمل إلا بعد ضبط Worker وDiscord. اختبر Worker محليًا من داخل `cloudflare-worker` باستخدام:

```bash
npm run dev
```

## 12) ما لا يزال يحتاج بيانات حساباتك أو تحققًا خارجيًا

- Developer Discord User ID.
- Admin Role IDs.
- Discord Application Client ID وClient Secret وRedirect URL النهائي.
- Cloudflare D1 Database ID بعد إنشائه.
- Cloudflare Worker URL بعد النشر.
- `ADMIN_API_TOKEN` و`SESSION_ENCRYPTION_KEY`.
- بيانات تطبيق Kick وBroadcaster User ID.
- اعتماد ظهور الموقع على نطاق Vercel بعد ربط المستودع.

هذه النسخة مُجهزة للرفع والإعداد، لكنها لم تُنشر إلى حسابات GitHub/Vercel/Cloudflare من داخل المحادثة؛ لم يتم توفير صلاحيات الحسابات أو أسرارها. كما أن اختبار التكامل الحي مع Discord وKick يتطلب بيانات التطبيقات الفعلية وتفعيل Webhooks.
