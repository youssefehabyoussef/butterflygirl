# تشغيل ButterflyGirl محليًا

1. فك ضغط المشروع.
2. افتح Terminal داخل المجلد.
3. نفّذ:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/sync_static.py
python run.py
```

افتح `http://127.0.0.1:5000/`. الصفحات العامة تعمل محليًا. وظائف لوحة التحكم والمحتوى المستضاف تحتاج إعداد Discord وCloudflare وفق [`README_AR.md`](README_AR.md).
