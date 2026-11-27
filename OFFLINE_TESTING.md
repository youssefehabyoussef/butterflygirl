# الاختبار المحلي

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/sync_static.py
python run.py
```

الرابط المحلي: `http://127.0.0.1:5000/`.

يمكن تجربة أوضاع حالة البث الوهمية بإضافة `?test=offline` أو `?test=kick` أو `?test=twitch` أو `?test=youtube` أو `?test=tiktok` أو `?test=multi` أو `?test=vods`.

لوحة Discord، إدارة D1/GitHub Storage والإيفنتات لا تعمل بالكامل دون إعداد Worker وDiscord OAuth وبيانات Kick. راجع `README_AR.md`.
