import time
from threading import Lock

_cache = {}
_lock = Lock()

def get(key):
    with _lock:
        item = _cache.get(key)
        if not item:
            return None
        expires_at, value = item
        if expires_at <= time.time():
            _cache.pop(key, None)
            return None
        return value

def set_value(key, value, ttl):
    with _lock:
        _cache[key] = (time.time() + max(0, ttl), value)
    return value
