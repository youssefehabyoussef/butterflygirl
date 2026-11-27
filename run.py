import os
from app import create_app

app = create_app()

if __name__ == "__main__":
    # Local development only. In production (Render) gunicorn runs `run:app`.
    # Debug mode is OFF unless you ask for it:  set FLASK_DEBUG=1
    app.run(
        debug=os.getenv("FLASK_DEBUG") == "1",
        host=os.getenv("HOST", "0.0.0.0"),   # HOST=0.0.0.0 to open it from your phone on the same Wi-Fi
        port=int(os.getenv("PORT", "5000")),
    )
