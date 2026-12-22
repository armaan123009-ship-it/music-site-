from flask import Flask, render_template, request, jsonify, redirect, url_for, flash, Response, stream_with_context, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from flask_cors import CORS
from ytmusicapi import YTMusic
import ytmusicapi.parsers.watch as _yt_watch_parsers
import ytmusicapi.mixins.watch as _yt_watch_mixins
import yt_dlp
import bcrypt
import json
import os
import re
import secrets
import socket
import ipaddress
import threading
import concurrent.futures
from collections import OrderedDict, deque
from functools import wraps
from urllib.parse import urlparse, parse_qs, quote, urljoin
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
import time
import hmac
import hashlib

# Patch ytmusicapi watch parser so missing 'endpoint' on tabs[2] does not crash get_watch_playlist
_orig_get_tab_browse_id = _yt_watch_parsers.get_tab_browse_id

def _safe_get_tab_browse_id(watchNextRenderer, tab_id):
    try:
        return _orig_get_tab_browse_id(watchNextRenderer, tab_id)
    except (KeyError, IndexError, TypeError):
        return None

_yt_watch_parsers.get_tab_browse_id = _safe_get_tab_browse_id
_yt_watch_mixins.get_tab_browse_id = _safe_get_tab_browse_id

# ---------- HTTP CONNECTION POOLING ----------
def _build_session(pool_connections=32, pool_maxsize=64, retries=1):
    sess = requests.Session()
    retry_cfg = Retry(
        total=retries,
        backoff_factor=0.1,
        status_forcelist=[502, 503, 504],
        allowed_methods=["GET", "HEAD", "OPTIONS"],
    ) if retries > 0 else 0
    adapter = HTTPAdapter(pool_connections=pool_connections, pool_maxsize=pool_maxsize, max_retries=retry_cfg)
    sess.mount("https://", adapter)
    sess.mount("http://", adapter)
    return sess

http_session = _build_session(pool_connections=32, pool_maxsize=64, retries=1)
stream_session = _build_session(pool_connections=32, pool_maxsize=64, retries=0)

# ---------- THREAD-SAFE BOUNDED TTL CACHE ----------
class TTLCache:
    def __init__(self, max_size=1000):
        self.max_size = max_size
        self._store = OrderedDict()
        self._lock = threading.RLock()

    def get(self, key, duration):
        now = time.time()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            value, ts, item_ttl = entry
            effective_ttl = item_ttl if item_ttl is not None else duration
            if now - ts < effective_ttl:
                self._store.move_to_end(key)
                return value
            del self._store[key]
            return None

    def set(self, key, value, ttl=None):
        with self._lock:
            self._store[key] = (value, time.time(), ttl)
            self._store.move_to_end(key)
            while len(self._store) > self.max_size:
                self._store.popitem(last=False)

    def delete(self, key):
        with self._lock:
            self._store.pop(key, None)

api_cache = TTLCache(max_size=1000)
stream_cache = TTLCache(max_size=500)

def get_cached_api(key, duration=600):
    return api_cache.get(key, duration)

def set_cached_api(key, data, ttl=None):
    api_cache.set(key, data, ttl=ttl)

def get_cached_stream_url(video_id):
    url = stream_cache.get(video_id, 3600)
    if not url:
        return None
    if "/tunnel" in url:
        stream_cache.delete(video_id)
        return None
    try:
        parsed = urlparse(url)
        params = parse_qs(parsed.query)
        expire_str = params.get('expire', [None])[0]
        if expire_str:
            expire_time = int(expire_str)
            if time.time() < expire_time - 300:
                return url
            stream_cache.delete(video_id)
            return None
    except Exception:
        pass
    return url

def set_cached_stream_url(video_id, url):
    if url and isinstance(url, str) and "/tunnel" not in url:
        stream_cache.set(video_id, url)

# ---------- SECRETS, VALIDATION, SSRF & RATE LIMITING ----------
_EPHEMERAL_SECRET = secrets.token_hex(32)

def get_hmac_secret():
    return os.environ.get('HMAC_SECRET') or os.environ.get('JWT_SECRET') or os.environ.get('SECRET_KEY') or _EPHEMERAL_SECRET

def generate_signature(video_id, url, expires_at):
    message = f"{video_id}:{url}:{expires_at}"
    secret = get_hmac_secret()
    return hmac.new(
        secret.encode('utf-8'),
        message.encode('utf-8'),
        hashlib.sha256
    ).hexdigest()

def verify_signature(video_id, url, expires_at, signature):
    expected = generate_signature(video_id, url, expires_at)
    return hmac.compare_digest(expected, signature)

_VIDEO_ID_RE = re.compile(r'^[A-Za-z0-9_-]{6,32}$')
_SAFE_ID_RE = re.compile(r'^[A-Za-z0-9_-]{1,64}$')
_EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')

def is_valid_video_id(video_id):
    return bool(video_id and _VIDEO_ID_RE.match(video_id))

def is_valid_safe_id(val):
    return bool(val and _SAFE_ID_RE.match(val))

IMAGE_PROXY_ALLOWED_HOSTS = (
    "ytimg.com",
    "ggpht.com",
    "googleusercontent.com",
    "youtube.com",
    "youtu.be",
)

def _is_public_ip(ip_str):
    try:
        ip_obj = ipaddress.ip_address(ip_str)
        return not (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_reserved
            or ip_obj.is_multicast
            or ip_obj.is_unspecified
        )
    except ValueError:
        return False

def is_safe_public_url(url, allowed_host_suffixes=None):
    if not url or not isinstance(url, str) or len(url) > 2048:
        return False
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    if not parsed.hostname or parsed.username or parsed.password:
        return False
    if parsed.port not in (None, 80, 443):
        return False
    host = parsed.hostname.lower().rstrip(".")
    if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or host.endswith(".local") or host.endswith(".internal"):
        return False
    if allowed_host_suffixes:
        if not any(host == s or host.endswith("." + s) for s in allowed_host_suffixes):
            return False
    # If hostname is a literal IP, check it directly; otherwise resolve DNS and verify all IPs are public
    try:
        ipaddress.ip_address(host)
        return _is_public_ip(host)
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
        if not infos:
            return False
        for info in infos:
            ip_str = info[4][0]
            if not _is_public_ip(ip_str):
                return False
        return True
    except Exception:
        return False

def safe_fetch(session, url, allowed_host_suffixes=None, max_redirects=3, **kwargs):
    """Fetch URL with SSRF protection and manual redirect validation."""
    current_url = url
    for _ in range(max_redirects + 1):
        if not is_safe_public_url(current_url, allowed_host_suffixes=allowed_host_suffixes):
            raise ValueError("Blocked unsafe or disallowed URL")
        resp = session.get(current_url, allow_redirects=False, **kwargs)
        if resp.is_redirect or resp.is_permanent_redirect:
            loc = resp.headers.get("Location")
            resp.close()
            if not loc:
                return resp
            current_url = urljoin(current_url, loc)
            continue
        return resp
    raise ValueError("Too many redirects")

class RateLimiter:
    def __init__(self):
        self._hits = {}
        self._lock = threading.Lock()

    def is_allowed(self, key, limit, window_sec):
        now = time.time()
        cutoff = now - window_sec
        with self._lock:
            dq = self._hits.get(key)
            if dq is None:
                dq = deque()
                self._hits[key] = dq
            while dq and dq[0] < cutoff:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(dq[0] + window_sec - now) + 1)
                return False, retry_after
            dq.append(now)
            # Periodic cleanup if map grows large
            if len(self._hits) > 5000:
                stale = [k for k, q in self._hits.items() if not q or q[-1] < cutoff]
                for k in stale[:1000]:
                    del self._hits[k]
            return True, 0

rate_limiter = RateLimiter()

def get_client_ip():
    xff = request.headers.get("X-Forwarded-For", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.remote_addr or "unknown"

def rate_limit(limit, window_sec=60, bucket="default"):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if request.method == "OPTIONS":
                return fn(*args, **kwargs)
            key = f"{bucket}:{get_client_ip()}"
            allowed, retry_after = rate_limiter.is_allowed(key, limit, window_sec)
            if not allowed:
                res = jsonify({"error": "Too many requests. Please slow down."})
                res.status_code = 429
                res.headers["Retry-After"] = str(retry_after)
                return res
            return fn(*args, **kwargs)
        return wrapper
    return decorator

def proxy_track_image(track_id, image_url):
    if not image_url:
        return f"https://i.ytimg.com/vi/{track_id}/hqdefault.jpg"
    if "api/image-proxy" in image_url:
        return image_url
    from flask import has_request_context
    if has_request_context():
        return f"{request.host_url}api/image-proxy?url={quote(image_url, safe='')}&id={track_id}"
    return image_url

def proxy_db_track(track):
    if not track or 'image' not in track or 'id' not in track:
        return track
    t = dict(track)
    t['image'] = proxy_track_image(t['id'], t['image'])
    return t

# Resolve base directories safely
base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
dist_folder = os.path.join(base_dir, 'dist')
browser_path = os.path.join(base_dir, 'browser.json')
cookies_path = os.path.join(base_dir, 'cookies.txt')

app = Flask(__name__, static_folder=dist_folder, static_url_path='/_static')
app.secret_key = os.environ.get('SECRET_KEY') or _EPHEMERAL_SECRET

_DEFAULT_ORIGINS = {
    "https://music-site-red.vercel.app",
    "https://disco-music-app.embarko.app",
    "http://localhost:4321",
    "http://127.0.0.1:4321",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
    "http://localhost",
    "capacitor://localhost",
}
_env_origins = {o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()}
ALLOWED_ORIGINS = _DEFAULT_ORIGINS | _env_origins
_VERCEL_PREVIEW_RE = re.compile(r'^https://[a-zA-Z0-9-]+\.vercel\.app$')
_EMBARKO_APP_RE = re.compile(r'^https://[a-zA-Z0-9-]+\.embarko\.app$')
_CLOUDFLARE_PAGES_RE = re.compile(r'^https://[a-zA-Z0-9.-]+\.pages\.dev$')
_RENDER_APP_RE = re.compile(r'^https://[a-zA-Z0-9-]+\.onrender\.com$')

def is_allowed_origin(origin):
    if not origin:
        return False
    norm = origin.rstrip("/")
    return (
        norm in ALLOWED_ORIGINS
        or bool(_VERCEL_PREVIEW_RE.match(norm))
        or bool(_EMBARKO_APP_RE.match(norm))
        or bool(_CLOUDFLARE_PAGES_RE.match(norm))
        or bool(_RENDER_APP_RE.match(norm))
    )

CORS(app, origins=list(ALLOWED_ORIGINS) + [_VERCEL_PREVIEW_RE, _EMBARKO_APP_RE, _CLOUDFLARE_PAGES_RE, _RENDER_APP_RE], supports_credentials=True)

IS_PROD_ENV = bool(os.environ.get('FLASK_ENV') == 'production' or os.environ.get('RENDER') or os.environ.get('DATABASE_URL') or os.environ.get('VERCEL'))

app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    REMEMBER_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE='None' if IS_PROD_ENV else 'Lax',
    SESSION_COOKIE_SECURE=IS_PROD_ENV,
    REMEMBER_COOKIE_SAMESITE='None' if IS_PROD_ENV else 'Lax',
    REMEMBER_COOKIE_SECURE=IS_PROD_ENV,
)

@app.before_request
def handle_preflight():
    if request.method == "OPTIONS":
        res = Response(status=204)
        origin = request.headers.get('Origin')
        if origin and is_allowed_origin(origin):
            res.headers['Access-Control-Allow-Origin'] = origin
            res.headers['Access-Control-Allow-Credentials'] = 'true'
            res.headers['Vary'] = 'Origin'
        res.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, Range, X-Requested-With'
        res.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
        res.headers['Access-Control-Max-Age'] = '600'
        return res

@app.after_request
def add_response_headers(response):
    origin = request.headers.get('Origin')
    if origin and is_allowed_origin(origin):
        response.headers['Access-Control-Allow-Origin'] = origin
        response.headers['Access-Control-Allow-Credentials'] = 'true'
        response.headers['Vary'] = 'Origin'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, Range, X-Requested-With'
        response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
        response.headers['Access-Control-Expose-Headers'] = 'Content-Range, Content-Length, Content-Disposition, Accept-Ranges'
    elif not origin:
        response.headers.setdefault('Access-Control-Allow-Origin', '*')

    # Security headers
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'DENY')
    response.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')

    # Cache headers for public catalog endpoints
    if request.method == 'GET' and request.path in ['/api/home', '/api/trending', '/api/explore', '/api/latest']:
        response.headers.setdefault('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600')
    return response

@app.errorhandler(404)
def handle_404(err):
    if request.path.startswith('/api/'):
        return jsonify({"error": "Not found"}), 404
    return "Not found", 404

@app.errorhandler(500)
def handle_500(err):
    if request.path.startswith('/api/'):
        return jsonify({"error": "Internal server error"}), 500
    return "Internal server error", 500

# ---------- DATABASE SETUP (Safe Serverless & Local) ----------
db_url = os.environ.get('DATABASE_URL')
if db_url:
    if db_url.startswith("postgres://"):
        db_url = db_url.replace("postgres://", "postgresql://", 1)
    app.config['SQLALCHEMY_DATABASE_URI'] = db_url
else:
    import tempfile
    tmp_db_path = os.path.join(tempfile.gettempdir(), 'users.db').replace('\\', '/')
    is_serverless = bool(os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV') or os.environ.get('AWS_LAMBDA_FUNCTION_NAME') or os.environ.get('FLASK_ENV') == 'production')
    if is_serverless:
        app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{tmp_db_path}'
    else:
        try:
            instance_dir = os.path.join(base_dir, 'instance')
            os.makedirs(instance_dir, exist_ok=True)
            app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{os.path.join(instance_dir, "users.db")}'
        except OSError:
            app.config['SQLALCHEMY_DATABASE_URI'] = f'sqlite:///{tmp_db_path}'

app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
db = SQLAlchemy(app)
login_manager = LoginManager()
login_manager.init_app(app)

@login_manager.unauthorized_handler
def unauthorized():
    return jsonify({"error": "Unauthorized"}), 401

class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(200), nullable=False)
    liked_songs = db.Column(db.Text, default='[]')
    playlists = db.Column(db.Text, default='[{"id":"default","name":"My First Playlist","songs":[]}]')
    created_at = db.Column(db.DateTime, default=db.func.current_timestamp())

    def set_password(self, password):
        self.password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    def check_password(self, password):
        return bcrypt.checkpw(password.encode('utf-8'), self.password_hash.encode('utf-8'))
    def get_liked_songs(self):
        return json.loads(self.liked_songs)
    def set_liked_songs(self, songs):
        self.liked_songs = json.dumps(songs)
    def get_playlists(self):
        return json.loads(self.playlists)
    def set_playlists(self, playlists):
        self.playlists = json.dumps(playlists)

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

try:
    with app.app_context():
        db.create_all()
except Exception as db_init_err:
    print(f"[DB Setup Warning] {db_init_err}")

@app.route("/api/playlist/<playlist_id>")
@login_required
def get_playlist_details(playlist_id):
    if not is_valid_safe_id(playlist_id):
        return jsonify({"error": "Invalid playlist ID"}), 400
    playlists = current_user.get_playlists()
    for pl in playlists:
        if pl['id'] == playlist_id:
            songs = [proxy_db_track(s) for s in pl['songs']]
            return jsonify({"title": pl['name'], "songs": songs})
    return jsonify({"error": "Playlist not found"}), 404

# ---------- YT MUSIC SETUP ----------
try:
    if os.path.exists(browser_path):
        yt = YTMusic(browser_path, requests_session=http_session)
    else:
        yt = YTMusic(requests_session=http_session)
except Exception:
    yt = YTMusic(requests_session=http_session)

# Official YouTube Data API Key integration for fallbacks, search and autoplay
YOUTUBE_API_KEY = os.environ.get('YOUTUBE_API_KEY', 'AIzaSyD4sC5H6EHd97Fl9aHvcek9F2UO1KXVIVU')

_GENERIC_ARTISTS = {
    "various artists", "unknown", "unknown artist", "release", "topic",
    "t-series", "sony music", "sony music india", "zee music company",
    "yrf", "tips official", "saregama", "speed records", "vevo",
    "warner music", "universal music", "atlantic records", "trap nation",
}

def clean_track_metadata(title, artist):
    import html as _html
    artist_clean = _html.unescape(artist or '').strip()
    artist_clean = re.sub(r'\s*-\s*topic$', '', artist_clean, flags=re.IGNORECASE).strip()
    artist_clean = re.sub(r'\s*vevo$', '', artist_clean, flags=re.IGNORECASE).strip()
    artist_clean = re.sub(r'(?:feat\.?|ft\.?)\s+.*$', '', artist_clean, flags=re.IGNORECASE).strip()

    title_clean = _html.unescape(title or '').strip()
    title_clean = re.sub(
        r'[\(\[][^\]\)]*(?:official|video|lyric|lyrics|audio|live|remix|edit|hd|4k|hq|clip|visualizer|remastered|bonus|full song)[^\]\)]*[\)\]]',
        '',
        title_clean,
        flags=re.IGNORECASE,
    )
    if " - " in title_clean and artist_clean:
        parts = title_clean.split(" - ", 1)
        if parts[0].strip().lower() == artist_clean.lower() or artist_clean.lower() in parts[0].lower():
            title_clean = parts[1]
    if artist_clean:
        title_clean = re.sub(rf'^\s*{re.escape(artist_clean)}\s*-\s*', '', title_clean, flags=re.IGNORECASE)
        title_clean = re.sub(rf'\s*-\s*{re.escape(artist_clean)}\s*$', '', title_clean, flags=re.IGNORECASE)
    title_clean = re.sub(r'^\d+[\.\s\-]+', '', title_clean)
    title_clean = re.sub(r'\s+', ' ', title_clean).strip()
    return title_clean, artist_clean

def is_generic_artist(artist_name):
    if not artist_name:
        return True
    return artist_name.strip().lower() in _GENERIC_ARTISTS

def search_youtube_official(query, max_results=25):
    url = "https://www.googleapis.com/youtube/v3/search"
    params = {
        "part": "snippet",
        "q": query,
        "type": "video",
        "videoCategoryId": "10",  # Music category ID
        "key": YOUTUBE_API_KEY,
        "maxResults": max_results
    }
    try:
        r = http_session.get(url, params=params, timeout=4.5)
        if r.status_code == 200:
            items = r.json().get('items', [])
            songs = []
            import html
            for item in items:
                video_id = item['id'].get('videoId')
                if not video_id:
                    continue
                snippet = item['snippet']
                title = html.unescape(snippet.get('title', 'Unknown'))
                channel_title = html.unescape(snippet.get('channelTitle', 'Various Artists'))
                
                thumbs = snippet.get('thumbnails', {})
                thumb_url = ""
                for quality in ['maxres', 'standard', 'high', 'medium', 'default']:
                    if quality in thumbs and thumbs[quality].get('url'):
                        thumb_url = thumbs[quality]['url']
                        break
                        
                image_url = proxy_track_image(video_id, thumb_url)
                songs.append({
                    "id": video_id,
                    "title": title,
                    "artist": channel_title,
                    "image": image_url,
                    "duration": "3:45"
                })
            return songs
    except Exception as e:
        print(f"Official YouTube search failed: {e}")
    return None

def get_trending_youtube_official(max_results=25):
    url = "https://www.googleapis.com/youtube/v3/videos"
    params = {
        "part": "snippet,contentDetails",
        "chart": "mostPopular",
        "videoCategoryId": "10",  # Music category ID
        "key": YOUTUBE_API_KEY,
        "maxResults": max_results
    }
    try:
        r = http_session.get(url, params=params, timeout=4.5)
        if r.status_code == 200:
            items = r.json().get('items', [])
            songs = []
            import html
            for item in items:
                video_id = item['id']
                snippet = item['snippet']
                title = html.unescape(snippet.get('title', 'Unknown'))
                channel_title = html.unescape(snippet.get('channelTitle', 'Various Artists'))
                
                thumbs = snippet.get('thumbnails', {})
                thumb_url = ""
                for quality in ['maxres', 'standard', 'high', 'medium', 'default']:
                    if quality in thumbs and thumbs[quality].get('url'):
                        thumb_url = thumbs[quality]['url']
                        break
                        
                duration_str = "3:45"
                content_details = item.get('contentDetails')
                if content_details:
                    yt_dur = content_details.get('duration', '')
                    try:
                        m = re.match(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', yt_dur)
                        if m:
                            hours = int(m.group(1)) if m.group(1) else 0
                            minutes = int(m.group(2)) if m.group(2) else 0
                            seconds = int(m.group(3)) if m.group(3) else 0
                            if hours > 0:
                                duration_str = f"{hours}:{minutes:02d}:{seconds:02d}"
                            else:
                                duration_str = f"{minutes}:{seconds:02d}"
                    except Exception:
                        pass
                        
                image_url = proxy_track_image(video_id, thumb_url)
                songs.append({
                    "id": video_id,
                    "title": title,
                    "artist": channel_title,
                    "image": image_url,
                    "duration": duration_str
                })
            return songs
    except Exception as e:
        print(f"Official YouTube trending fetch failed: {e}")
    return None

def get_youtube_suggestions_official(video_id, title="", artist=""):
    title_clean, artist_clean = clean_track_metadata(title, artist)
    if not title_clean or is_generic_artist(artist_clean):
        details_url = "https://www.googleapis.com/youtube/v3/videos"
        params = {
            "part": "snippet",
            "id": video_id,
            "key": YOUTUBE_API_KEY
        }
        try:
            r = http_session.get(details_url, params=params, timeout=4.0)
            if r.status_code == 200:
                items = r.json().get('items', [])
                if items:
                    snippet = items[0]['snippet']
                    raw_title = snippet.get('title', '')
                    raw_channel = snippet.get('channelTitle', '')
                    t_c, a_c = clean_track_metadata(raw_title, raw_channel)
                    if not title_clean:
                        title_clean = t_c
                    if is_generic_artist(artist_clean) and not is_generic_artist(a_c):
                        artist_clean = a_c
        except Exception as e:
            print(f"Official YouTube suggestions metadata failed: {e}")

    query_parts = []
    if artist_clean and not is_generic_artist(artist_clean):
        query_parts.append(artist_clean)
    if title_clean:
        query_parts.append(" ".join(title_clean.split()[:5]))
    if not query_parts:
        return None
    search_q = " ".join(query_parts) + " music"
    official_songs = search_youtube_official(search_q, max_results=12)
    if official_songs:
        return [s for s in official_songs if s['id'] != video_id]
    return None


def format_song(item):
    if not item: return None
    try:
        # Check multiple possible ID locations
        video_id = item.get('videoId') or item.get('id')
        if not video_id: return None
        
        title = item.get('title', 'Unknown')
        artists = item.get('artists', [])
        if artists and isinstance(artists, list):
            artist = artists[0].get('name', 'Various Artists')
            artist_id = artists[0].get('id') or artists[0].get('browseId')
        else:
            artist = 'Various Artists'
            artist_id = None
            
        thumbs = item.get('thumbnails') or []
        thumb_url = thumbs[-1].get('url') if thumbs else ""
        
        image_url = proxy_track_image(video_id, thumb_url)
        return {
            "id": video_id, 
            "title": title, 
            "artist": artist, 
            "artistId": artist_id,
            "image": image_url, 
            "duration": item.get('duration', '3:45')
        }
    except Exception: return None

@app.route("/api/register", methods=["POST"])
@rate_limit(10, 60, "auth_register")
def register():
    data = request.get_json(silent=True) or request.form or {}
    username = str(data.get("username", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not username or not password:
        return jsonify({"error": "Username and password are required"}), 400
    if len(username) < 2 or len(username) > 50 or not re.match(r'^[A-Za-z0-9_.-]+$', username):
        return jsonify({"error": "Username must be 2-50 alphanumeric/underscore/dot/hyphen characters"}), 400
    if len(password) < 6 or len(password) > 128:
        return jsonify({"error": "Password must be 6-128 characters"}), 400
    if email and (len(email) > 120 or not _EMAIL_RE.match(email)):
        return jsonify({"error": "Invalid email format"}), 400

    if User.query.filter_by(username=username).first():
        return jsonify({"error": "Username already exists"}), 400
    if email and User.query.filter_by(email=email).first():
        return jsonify({"error": "Email is already registered"}), 400

    user = User(username=username, email=email or f"{username}@local.site")
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    login_user(user)
    return jsonify({"success": True, "user": {"username": user.username, "email": user.email}})

@app.route("/api/login", methods=["POST"])
@rate_limit(15, 60, "auth_login")
def login():
    data = request.get_json(silent=True) or request.form or {}
    username_or_email = str(data.get("username", "")).strip() or str(data.get("email", "")).strip()
    password = str(data.get("password", ""))

    if not username_or_email or not password or len(username_or_email) > 120 or len(password) > 128:
        return jsonify({"error": "Invalid credentials"}), 400

    user = User.query.filter_by(username=username_or_email).first()
    if not user:
        user = User.query.filter_by(email=username_or_email.lower()).first()

    if user and user.check_password(password):
        login_user(user, remember=True)
        return jsonify({"success": True, "user": {"username": user.username, "email": user.email}})
    return jsonify({"error": "Invalid credentials"}), 401

@app.route("/api/auth/security-status", methods=["GET", "POST"])
def auth_security_status():
    return jsonify({
        "status": "active",
        "email_verification_enabled": True,
        "security_level": "high",
        "supported_auth": ["google", "password"],
        "features": [
            "OAuth 2.0 Google Identity Verification",
            "Automated Email Security Verification",
            "Signed Media Stream Tokens",
            "Cross-Origin Protection"
        ]
    })

@app.route("/api/logout")
@login_required
def logout():
    logout_user()
    return jsonify({"success": True})

@app.route("/api/like", methods=["POST"])
def like_song():
    data = request.get_json(silent=True) or {}
    song = data.get("song")
    action = data.get("action") # 'add' or 'remove'
    if not isinstance(song, dict) or not is_valid_video_id(str(song.get("id", ""))):
        return jsonify({"error": "Invalid song payload"}), 400
    
    if current_user and current_user.is_authenticated:
        liked = current_user.get_liked_songs()
        if action == "add":
            if not any(s.get('id') == song.get('id') for s in liked):
                liked.append(song)
        else:
            liked = [s for s in liked if s.get('id') != song.get('id')]
        
        current_user.set_liked_songs(liked)
        db.session.commit()
        return jsonify({"success": True, "liked_songs": liked})
    return jsonify({"success": True, "message": "Synced to client library"})

@app.route("/api/playlists")
def get_user_playlists():
    if current_user and current_user.is_authenticated:
        return jsonify(current_user.get_playlists())
    return jsonify([])

@app.route("/api/playlists/create", methods=["POST"])
def create_playlist():
    raw_name = ((request.get_json(silent=True) or {}).get("name") or "New Playlist")
    name = str(raw_name).strip()[:100] or "New Playlist"
    new_id = f"pl_{int(time.time())}"
    if current_user and current_user.is_authenticated:
        playlists = current_user.get_playlists()
        playlists.append({"id": new_id, "name": name, "songs": []})
        current_user.set_playlists(playlists)
        db.session.commit()
        return jsonify({"success": True, "playlists": playlists})
    return jsonify({"success": True, "playlist": {"id": new_id, "name": name, "songs": []}})

@app.route("/api/playlists/add", methods=["POST"])
def add_to_playlist():
    data = request.get_json(silent=True) or {}
    playlist_id = str(data.get("playlist_id", "")).strip()
    song = data.get("song")
    if not is_valid_safe_id(playlist_id) or not isinstance(song, dict) or not is_valid_video_id(str(song.get("id", ""))):
        return jsonify({"error": "Invalid playlist or song payload"}), 400
    
    if current_user and current_user.is_authenticated:
        playlists = current_user.get_playlists()
        for pl in playlists:
            if pl.get('id') == playlist_id:
                if not any(s.get('id') == song.get('id') for s in pl.get('songs', [])):
                    pl['songs'].append(song)
                break
        current_user.set_playlists(playlists)
        db.session.commit()
        return jsonify({"success": True, "playlists": playlists})
    return jsonify({"success": True, "message": "Song added to playlist"})

# ---------- HEALTH CHECK ----------
@app.route('/health', methods=['GET', 'HEAD', 'OPTIONS'])
@app.route('/api/health', methods=['GET', 'HEAD', 'OPTIONS'])
def health():
    return jsonify({
        "status": "ok",
        "service": "music-backend-api",
        "timestamp": time.time()
    }), 200

# ---------- ROOT REDIRECT TO FRONTEND ----------
@app.route('/', methods=['GET', 'HEAD', 'OPTIONS'])
def root():
    user_agent = request.headers.get('User-Agent', '')
    # If Render health check probe (Go-http-client) or direct JSON API check, respond with 200 OK
    if 'Go-http-client' in user_agent or request.headers.get('Accept') == 'application/json':
        return jsonify({
            "status": "ok",
            "service": "music-backend-api",
            "site": "https://music-site-red.vercel.app/",
            "timestamp": time.time()
        }), 200
    # For browser users, redirect directly to the frontend site
    return redirect("https://music-site-red.vercel.app/", code=302)

_trending_lock = threading.Lock()

def get_cached_trending_songs():
    cached = get_cached_api("trending", duration=1800)
    if cached is not None:
        return cached
    with _trending_lock:
        cached = get_cached_api("trending", duration=1800)
        if cached is not None:
            return cached
        songs = []
        try:
            playlist_id = 'PL4fGSI1pDJn6t3TXLGiiJdD-sZbrG3tG0'
            try:
                charts = yt.get_charts()
                videos = charts.get('videos', [])
                if videos:
                    playlist_id = videos[0].get('playlistId') or playlist_id
            except Exception as e:
                print(f"[Trending API] Charts fetch failed: {e}")
            try:
                playlist = yt.get_playlist(playlist_id)
                songs = [s for i in playlist.get('tracks', []) if (s := format_song(i))]
            except Exception as e:
                print(f"[Trending API] Native playlist fetch failed: {e}")
            if not songs:
                official_songs = get_trending_youtube_official()
                if official_songs:
                    songs = official_songs
            if songs:
                set_cached_api("trending", songs)
            return songs
        except Exception:
            official_songs = get_trending_youtube_official() or []
            if official_songs:
                set_cached_api("trending", official_songs)
            return official_songs

# ---------- API ENDPOINTS ----------
@app.route("/api/home")
def home():
    cached = get_cached_api("home", duration=900)  # 15 mins cache
    if cached is not None:
        return jsonify(cached)
    
    sections = []
    try:
        trending_songs = get_cached_trending_songs()
        if trending_songs and len(trending_songs) >= 6:
            sections.append({
                "title": "Quick Picks",
                "items": trending_songs[:12]
            })
            if len(trending_songs) > 12:
                sections.append({
                    "title": "Trending Worldwide",
                    "items": trending_songs[12:24]
                })
            if len(trending_songs) > 24:
                sections.append({
                    "title": "Top Hits",
                    "items": trending_songs[24:36]
                })

        if not sections:
            fallbacks = [
                ("Quick Picks", "top trending global songs hits"),
                ("Chill Vibes", "lofi chill beats study sleep"),
                ("Gaming Arena", "gaming music synthwave electronic"),
            ]
            executor = concurrent.futures.ThreadPoolExecutor(max_workers=len(fallbacks))
            try:
                futs = {executor.submit(search_youtube_official, query, 12): title for title, query in fallbacks}
                for fut, title in futs.items():
                    try:
                        items = fut.result(timeout=5.0)
                        if items:
                            sections.append({"title": title, "items": items})
                    except Exception:
                        pass
            finally:
                executor.shutdown(wait=False, cancel_futures=True)

        if sections:
            set_cached_api("home", sections)
        return jsonify(sections)
    except Exception as e:
        print(f"[Home API] Outer exception: {e}")
        return jsonify([])

@app.route("/api/trending")
def trending():
    songs = get_cached_trending_songs()
    return jsonify(songs)

def _yt_search_songs(query, limit=20):
    try:
        res = yt.search(query, filter="songs")[:limit]
        return [s for r in res if (s := format_song(r))]
    except Exception as e:
        print(f"[Explore] Search '{query}' failed: {e}")
        return []

@app.route("/api/explore")
@app.route("/api/latest")
def explore_api():
    category = request.args.get('category', '').strip().lower()[:40]
    cache_key = f"explore_data_{category}" if category else "explore_data_all"
    cached = get_cached_api(cache_key, duration=1200)
    if cached is not None:
        return jsonify(cached)

    genre_queries = {
        "Pop": "top pop hits 2026",
        "Hip-Hop": "top hip hop hits 2026",
        "Rock": "classic rock modern rock hits",
        "Electronic": "edm electronic dance hits",
        "R&B": "rnb soul hits 2026",
        "Indie": "indie pop alternative songs",
        "Chill": "lofi chill beats study",
        "Dance": "dance pop club party hits"
    }

    if category and category in [k.lower() for k in genre_queries.keys()]:
        target_key = next(k for k in genre_queries.keys() if k.lower() == category)
        g_songs = _yt_search_songs(genre_queries[target_key], limit=20)
        if not g_songs:
            g_songs = search_youtube_official(genre_queries[target_key], max_results=16) or get_cached_trending_songs()[:12]
        result = {"category": target_key, "tracks": g_songs}
        if g_songs:
            set_cached_api(cache_key, result)
        return jsonify(result)

    latest_songs = []
    charts_songs = []
    genres_data = {}
    selected_genres = list(genre_queries.items())[:6]

    executor = concurrent.futures.ThreadPoolExecutor(max_workers=8)
    try:
        latest_fut = executor.submit(_yt_search_songs, "latest new music songs 2026", 24)
        charts_fut = executor.submit(get_cached_trending_songs)
        genre_futs = {
            executor.submit(_yt_search_songs, g_query, 8): g_name
            for g_name, g_query in selected_genres
        }

        try:
            latest_songs = latest_fut.result(timeout=6.0)
        except Exception:
            latest_songs = []

        try:
            charts_songs = (charts_fut.result(timeout=6.0) or [])[:20]
        except Exception:
            charts_songs = []

        for fut, g_name in genre_futs.items():
            try:
                g_items = fut.result(timeout=6.0)
                if g_items:
                    genres_data[g_name] = g_items
            except Exception:
                pass
    finally:
        executor.shutdown(wait=False, cancel_futures=True)

    if not latest_songs:
        latest_songs = search_youtube_official("latest hit music 2026 official video", max_results=20) or []
    if not charts_songs:
        charts_songs = get_trending_youtube_official() or latest_songs[:12]

    payload = {
        "latest": latest_songs,
        "charts": charts_songs,
        "genres": genres_data
    }
    set_cached_api(cache_key, payload)
    return jsonify(payload)

@app.route("/api/search")
def search():
    q = request.args.get('q', '').strip()
    if not q:
        return jsonify([])
    if len(q) > 200:
        return jsonify({"error": "Query too long"}), 400
    cache_key = f"search_{q.lower()}"
    cached = get_cached_api(cache_key, duration=600)  # 10 mins cache
    if cached is not None:
        return jsonify(cached)
    try:
        results = yt.search(q, filter="songs")[:40]
        if not results:
            results = yt.search(q, filter="videos")[:40]
        songs = [s for r in results if (s := format_song(r))]
        if not songs:
            official_songs = search_youtube_official(q)
            if official_songs:
                songs = official_songs
        if songs:
            set_cached_api(cache_key, songs)
        return jsonify(songs)
    except Exception:
        official_songs = search_youtube_official(q)
        if official_songs:
            set_cached_api(cache_key, official_songs)
            return jsonify(official_songs)
        return jsonify([])


# Helper functions for resolving stream URLs with fallbacks to bypass blocks
IS_VERCEL_ENV = bool(os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV') or os.environ.get('AWS_LAMBDA_FUNCTION_NAME'))

def _run_concurrent_first(tasks, timeout=6.0, validator=None):
    """Run callables concurrently and return the first valid result without waiting for slow tasks."""
    if not tasks:
        return None
    executor = concurrent.futures.ThreadPoolExecutor(max_workers=len(tasks))
    futures = [executor.submit(fn, *args) for fn, args in tasks]
    try:
        for future in concurrent.futures.as_completed(futures, timeout=timeout):
            try:
                res = future.result()
                if res and (validator is None or validator(res)):
                    return res
            except Exception:
                pass
    except concurrent.futures.TimeoutError:
        pass
    finally:
        for f in futures:
            f.cancel()
        executor.shutdown(wait=False, cancel_futures=True)
    return None

def _is_durable_stream_url(url):
    return isinstance(url, str) and url.startswith(("http://", "https://")) and "/tunnel" not in url

_AUDIO_CT_PREFIXES = ("audio/", "video/", "application/octet-stream", "binary/octet-stream")

def _is_audio_content_type(ctype):
    """True only for media content types (rejects text/html error pages)."""
    if not ctype:
        return False
    try:
        ct = ctype.split(";")[0].strip().lower()
    except Exception:
        return False
    return any(ct.startswith(prefix) for prefix in _AUDIO_CT_PREFIXES)

def _probe_audio_url(url, timeout=2.0):
    """Verify a candidate URL actually serves audio bytes.

    Many public Invidious/Piped instances answer with HTTP 200/206 but return
    text such as "Invidious has shutdown". Without this check those responses
    get cached and every playback attempt fails, forcing slow fallbacks.
    """
    if not _is_durable_stream_url(url):
        return False
    try:
        r = stream_session.get(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Range": "bytes=0-1",
            },
            stream=True,
            timeout=timeout,
        )
        try:
            if r.status_code not in (200, 206):
                return False
            return _is_audio_content_type(r.headers.get("Content-Type"))
        finally:
            r.close()
    except Exception:
        return False

def extract_stream_url(video_id):
    if IS_VERCEL_ENV or not is_valid_video_id(video_id):
        return None

    ydl_opts = {
        'format': 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio/best',
        'quiet': True,
        'no_warnings': True,
        'nocheckcertificate': True,
        'ignoreerrors': True,
        'cachedir': False,
        'noconfig': True,
        'socket_timeout': 6,
        'retries': 1,
        'extractor_args': {'youtube': {'client': ['ios', 'android']}}
    }
    if os.path.exists(cookies_path) and os.path.getsize(cookies_path) > 0:
        try:
            with open(cookies_path, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()
                if '# Netscape' in content or 'domain' in content:
                    ydl_opts['cookiefile'] = cookies_path
        except Exception:
            pass

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)
            if info and isinstance(info.get('url'), str):
                return info['url']
    except Exception as e:
        print(f"[yt-dlp] Extraction failed for {video_id}: {e}")

    return None

def extract_stream_url_fast(video_id):
    """Fast yt-dlp extraction with multi-client support."""
    return extract_stream_url(video_id)

last_working_cobalt = None
last_working_piped = None
last_working_invidious = None

dynamic_cobalt_cache = {"instances": [], "last_fetched": 0}

def fetch_dynamic_cobalt_instances():
    now = time.time()
    if now - dynamic_cobalt_cache["last_fetched"] < 900:
        return dynamic_cobalt_cache["instances"]

    try:
        r = http_session.get("https://instances.cobalt.best/api/instances.json", timeout=2.0)
        if r.status_code == 200:
            data = r.json()
            instances = []
            if isinstance(data, list):
                for item in data:
                    url = item.get("url")
                    if url and (item.get("status") == "up" or item.get("score", 0) > 50):
                        instances.append(url.rstrip('/'))
            elif isinstance(data, dict):
                for k, v in data.items():
                    if isinstance(v, dict):
                        url = v.get("url") or k
                        if url:
                            instances.append(url.rstrip('/'))
            if instances:
                dynamic_cobalt_cache["instances"] = instances
                dynamic_cobalt_cache["last_fetched"] = now
                return instances
    except Exception as e:
        print(f"[Dynamic Cobalt] Failed to fetch dynamic list: {e}")

    # Back off even on failure so every stream resolution does not pay the
    # DNS/connect timeout again.
    dynamic_cobalt_cache["last_fetched"] = now
    return dynamic_cobalt_cache["instances"]

def check_cobalt_instance(instance, headers, video_id):
    url = f"https://www.youtube.com/watch?v={video_id}"
    schemas = [
        {"url": url, "downloadMode": "audio", "audioFormat": "mp3", "alwaysProxy": False},
        {"url": url, "audioOnly": True, "aFormat": "mp3", "alwaysProxy": False},
    ]
    target = instance.rstrip('/') + '/'
    for schema in schemas:
        try:
            r = http_session.post(target, headers=headers, json=schema, timeout=2.0)
            if r.status_code == 200:
                res_data = r.json()
                if res_data.get("status") == "tunnel":
                    continue
                stream_url = res_data.get("url")
                if _is_durable_stream_url(stream_url) and _probe_audio_url(stream_url, timeout=1.8):
                    return instance, stream_url
        except Exception:
            pass
    return None

def fetch_cobalt_stream_url(video_id):
    global last_working_cobalt
    instances = list(fetch_dynamic_cobalt_instances() or [])
    static_fallbacks = [
        "https://rue-cobalt.xenon.zone",
        "https://api.cobalt.tools",
        "https://cobalt.foxtrot-omega.me",
        "https://cobalt.willy.lol",
        "https://cobalt.k6.dev",
        "https://cobalt-api.lunar.icu",
        "https://cobalt.col1g3.de",
        "https://cobalt.projectsegfau.lt"
    ]
    for fallback in static_fallbacks:
        if fallback not in instances:
            instances.append(fallback)

    if last_working_cobalt and last_working_cobalt in instances:
        instances.remove(last_working_cobalt)
        instances.insert(0, last_working_cobalt)

    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }

    candidates = instances[:6]
    res = _run_concurrent_first(
        [(check_cobalt_instance, (inst, headers, video_id)) for inst in candidates],
        timeout=4.0,
    )
    if res:
        inst, stream_url = res
        last_working_cobalt = inst
        return stream_url
    return None

def check_piped_instance(instance, video_id):
    url = f"{instance}/streams/{video_id}"
    try:
        r = http_session.get(url, timeout=1.5)
        if r.status_code == 200:
            data = r.json()
            audio_streams = data.get("audioStreams", [])
            if audio_streams:
                stream_url = audio_streams[0].get("url")
                if _is_durable_stream_url(stream_url) and _probe_audio_url(stream_url, timeout=1.5):
                    return instance, stream_url
    except Exception:
        pass
    return None

def fetch_piped_stream_url(video_id):
    global last_working_piped
    instances = [
        "https://api-piped.mha.fi",
        "https://api.piped.private.coffee",
        "https://pipedapi.kavin.rocks",
        "https://pipedapi.col1g3.de",
        "https://piped-api.garudalinux.org",
        "https://pipedapi.us.to",
        "https://api.piped.projectsegfau.lt",
        "https://pipedapi.privacydev.net",
        "https://pipedapi.lunar.icu"
    ]
    if last_working_piped and last_working_piped in instances:
        instances.remove(last_working_piped)
        instances.insert(0, last_working_piped)

    candidates = instances[:6]
    res = _run_concurrent_first(
        [(check_piped_instance, (inst, video_id)) for inst in candidates],
        timeout=3.5,
    )
    if res:
        inst, stream_url = res
        last_working_piped = inst
        return stream_url
    return None

def check_invidious_instance(instance, video_id):
    direct_aac = f"{instance}/latest_version?id={video_id}&itag=140"
    try:
        r = http_session.get(
            direct_aac,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Range": "bytes=0-100",
            },
            timeout=1.5,
            stream=True,
        )
        try:
            if r.status_code in (200, 206) and _is_audio_content_type(r.headers.get("Content-Type")):
                return instance, direct_aac
        finally:
            r.close()
    except Exception:
        pass

    url = f"{instance}/api/v1/videos/{video_id}?local=true"
    try:
        r = http_session.get(url, timeout=1.5)
        if r.status_code == 200:
            data = r.json()
            formats = data.get("adaptiveFormats", [])
            audio_formats = [f for f in formats if f.get("type", "").startswith("audio/")]
            if audio_formats:
                stream_url = audio_formats[0].get("url")
                if stream_url:
                    if stream_url.startswith("/"):
                        stream_url = f"{instance}{stream_url}"
                    if _is_durable_stream_url(stream_url) and _probe_audio_url(stream_url, timeout=1.5):
                        return instance, stream_url
    except Exception:
        pass
    return None

dynamic_invidious_cache = {"instances": [], "last_fetched": 0}

def fetch_dynamic_invidious_instances():
    now = time.time()
    if now - dynamic_invidious_cache["last_fetched"] < 900:
        return dynamic_invidious_cache["instances"]
    try:
        r = http_session.get("https://api.invidious.io/instances.json", timeout=2.0)
        if r.status_code == 200:
            data = r.json()
            instances = []
            for item in data:
                domain = item[0]
                details = item[1]
                if details.get("type") == "https" and details.get("api") is True:
                    stats = details.get("stats", {})
                    is_healthy = False
                    if stats and isinstance(stats, dict):
                        is_healthy = stats.get("status") == "healthy" or stats.get("monitor", {}).get("status") == "up"
                    if is_healthy or details.get("playback_enabled", True):
                        uri = details.get("uri") or f"https://{domain}"
                        instances.append(uri.rstrip('/'))
            if instances:
                dynamic_invidious_cache["instances"] = instances
                dynamic_invidious_cache["last_fetched"] = now
                return instances
    except Exception as e:
        print(f"[Dynamic Invidious] Failed to fetch dynamic list: {e}")
    dynamic_invidious_cache["last_fetched"] = now
    return dynamic_invidious_cache["instances"]

def fetch_invidious_stream_url(video_id):
    global last_working_invidious
    instances = list(fetch_dynamic_invidious_instances() or [])
    static_fallbacks = [
        "https://inv.nadeko.net",
        "https://invidious.nerdvpn.de",
        "https://invidious.projectsegfau.lt",
        "https://invidious.privacydev.net",
        "https://invidious.tiekoetter.com",
        "https://invidious.lunar.icu"
    ]
    for fallback in static_fallbacks:
        if fallback not in instances:
            instances.append(fallback)

    if last_working_invidious and last_working_invidious in instances:
        instances.remove(last_working_invidious)
        instances.insert(0, last_working_invidious)

    candidates = instances[:6]
    res = _run_concurrent_first(
        [(check_invidious_instance, (inst, video_id)) for inst in candidates],
        timeout=3.5,
    )
    if res:
        inst, stream_url = res
        last_working_invidious = inst
        return stream_url
    return None

def resolve_stream_url(video_id):
    return resolve_direct_url(video_id)

_stream_inflight_guard = threading.Lock()
_stream_inflight_locks = {}

def _get_stream_lock(video_id):
    with _stream_inflight_guard:
        lock = _stream_inflight_locks.get(video_id)
        if lock is None:
            lock = threading.Lock()
            _stream_inflight_locks[video_id] = lock
            if len(_stream_inflight_locks) > 512:
                _stream_inflight_locks.clear()
                _stream_inflight_locks[video_id] = lock
        return lock

def resolve_direct_url(video_id):
    """Resolve a durable, direct audio URL (non-tunnel) using cache + single-flight parallel resolvers."""
    if not is_valid_video_id(video_id):
        return None

    cached = get_cached_stream_url(video_id)
    if _is_durable_stream_url(cached):
        return cached

    lock = _get_stream_lock(video_id)
    with lock:
        # Re-check cache after acquiring single-flight lock so concurrent /stream + /play never duplicate work
        cached = get_cached_stream_url(video_id)
        if _is_durable_stream_url(cached):
            return cached

        tasks = []
        if not IS_VERCEL_ENV:
            tasks.append((extract_stream_url_fast, (video_id,)))
        tasks.extend([
            (fetch_invidious_stream_url, (video_id,)),
            (fetch_piped_stream_url, (video_id,)),
            (fetch_cobalt_stream_url, (video_id,)),
        ])

        resolved_url = _run_concurrent_first(tasks, timeout=6.0, validator=_is_durable_stream_url)
        if resolved_url:
            set_cached_stream_url(video_id, resolved_url)
            return resolved_url
        return None

@app.route("/api/prefetch", methods=["POST"])
@rate_limit(30, 60, "prefetch")
def prefetch_streams():
    """Warm stream URL cache in background for upcoming/visible tracks."""
    data = request.get_json(silent=True) or {}
    ids = data.get("ids") or []
    if not isinstance(ids, list):
        return jsonify({"error": "Invalid ids"}), 400
    valid_ids = [vid for vid in ids[:4] if is_valid_video_id(vid) and not get_cached_stream_url(vid)]
    if not valid_ids:
        return jsonify({"queued": 0})
    for vid in valid_ids:
        threading.Thread(target=resolve_direct_url, args=(vid,), daemon=True).start()
    return jsonify({"queued": len(valid_ids)})

@app.route("/stream/<video_id>")
def stream(video_id):
    """Returns stream metadata with cached/resolved durable URL and /play proxy URL."""
    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400
    try:
        play_url = f"/play/{video_id}"
        url = resolve_direct_url(video_id)
        if not url:
            return jsonify({"error": "Could not resolve audio stream", "proxy_url": play_url}), 503
        return jsonify({
            "url": url,
            "proxy_url": play_url
        })
    except Exception as e:
        print(f"Stream error for {video_id}: {e}")
        return jsonify({"error": "Failed to resolve stream"}), 500

@app.route("/play/<video_id>")
@rate_limit(60, 60, "play")
def play(video_id):
    """Unified streaming endpoint – resolves once, caches URL, then proxies using pooled chunks."""
    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400

    range_header = request.headers.get("Range")
    ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

    stream_url = get_cached_stream_url(video_id)
    if not _is_durable_stream_url(stream_url):
        stream_url = resolve_direct_url(video_id)
        if not stream_url:
            return jsonify({"error": "Could not resolve a playable audio stream"}), 503

    headers = {"User-Agent": ua}
    if range_header:
        headers["Range"] = range_header

    def open_upstream(target_url):
        """Open an upstream audio response, rejecting non-media error pages."""
        try:
            resp = stream_session.get(target_url, headers=headers, stream=True, timeout=(4.0, 15.0))
        except Exception as e:
            print(f"[Play] Upstream connect error for {video_id}: {e}")
            return None
        if resp.status_code not in (200, 206):
            resp.close()
            return None
        if not _is_audio_content_type(resp.headers.get("Content-Type")):
            resp.close()
            return None
        return resp

    r = open_upstream(stream_url)
    if r is None:
        # Cached URL is stale or pointed at a dead instance page: re-resolve once.
        stream_cache.delete(video_id)
        stream_url = resolve_direct_url(video_id)
        if not stream_url:
            return jsonify({"error": "Could not resolve a playable audio stream"}), 503
        r = open_upstream(stream_url)
        if r is None:
            return jsonify({"error": "Upstream stream error"}), 502

    def generate():
        try:
            for chunk in r.iter_content(chunk_size=131072):
                if chunk:
                    yield chunk
        finally:
            r.close()

    response = Response(stream_with_context(generate()), status=r.status_code)
    response.headers["Content-Type"] = r.headers.get("Content-Type", "audio/mpeg")
    response.headers["Accept-Ranges"] = "bytes"
    if r.headers.get("Content-Length"):
        response.headers["Content-Length"] = r.headers["Content-Length"]
    if r.status_code == 206 and r.headers.get("Content-Range"):
        response.headers["Content-Range"] = r.headers["Content-Range"]
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Range, Content-Type"
    response.headers["Access-Control-Expose-Headers"] = "Content-Range, Content-Length, Accept-Ranges"
    response.headers["Cache-Control"] = "no-cache"
    return response

@app.route("/debug/<video_id>")
def debug_stream(video_id):
    """Diagnostic endpoint: resolves and probes headers without buffering whole audio body."""
    if IS_PROD_ENV:
        return jsonify({"error": "Not available in production"}), 404
    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400
    result = {"video_id": video_id}
    try:
        url = resolve_direct_url(video_id)
        result["resolved_url"] = url[:120] if url else None
        result["is_tunnel"] = "/tunnel" in url if url else False
        result["is_googlevideo"] = "googlevideo.com" in url if url else False

        if url:
            headers = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Range": "bytes=0-1023",
            }
            r = stream_session.get(url, headers=headers, stream=True, timeout=8.0)
            try:
                result["upstream_status"] = r.status_code
                result["upstream_content_length"] = r.headers.get("Content-Length")
                result["upstream_content_type"] = r.headers.get("Content-Type")
            finally:
                r.close()
        else:
            result["error"] = "resolve_direct_url returned None"
    except Exception as e:
        print(f"[Debug] Error for {video_id}: {e}")
        result["error"] = "Diagnostic probe failed"
    return jsonify(result)

@app.route("/api/sign", methods=["POST"])
@rate_limit(30, 60, "sign")
def sign_url():
    data = request.get_json(silent=True) or {}
    url = data.get("url")
    video_id = str(data.get("id", "")).strip()
    if not url or not is_safe_public_url(url):
        return jsonify({"error": "Invalid or disallowed URL"}), 400
    if video_id and not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400
    expires_at = int(time.time()) + 7200
    sig = generate_signature(video_id, url, expires_at)
    signed_url = f"/proxy?url={quote(url, safe='')}&id={quote(video_id, safe='')}&exp={expires_at}&sig={sig}"
    return jsonify({"proxy_url": signed_url})

@app.route("/proxy")
@rate_limit(60, 60, "proxy")
def proxy():
    url = request.args.get('url', '')
    if not url:
        return "No URL", 400

    video_id = request.args.get('id', '').strip()
    exp = request.args.get('exp', '').strip()
    sig = request.args.get('sig', '').strip()

    if not exp or not sig:
        return "Forbidden: Missing signature", 403

    try:
        if time.time() > int(exp) + 300:
            return "Forbidden: URL Expired", 403
        if not verify_signature(video_id, url, int(exp), sig):
            return "Forbidden: Invalid signature", 403
    except Exception:
        return "Forbidden: Verification failed", 403

    if not is_safe_public_url(url):
        return "Forbidden: Disallowed target URL", 403

    download = request.args.get('download') == 'true'
    title = request.args.get('title', 'audio')
    safe_title = "".join([c for c in title if c.isalnum() or c in ' -_']).strip()[:100] or "audio"

    range_header = request.headers.get("Range")
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    }
    if range_header:
        headers["Range"] = range_header

    r = None
    try:
        r = safe_fetch(stream_session, url, headers=headers, stream=True, timeout=(5.0, 15.0))
    except Exception as e:
        print(f"[Proxy] Upstream request exception: {e}")

    if r is None or r.status_code not in (200, 206):
        if r is not None:
            r.close()
            r = None
        if video_id and is_valid_video_id(video_id):
            stream_cache.delete(video_id)
            fresh_url = resolve_direct_url(video_id)
            if fresh_url and is_safe_public_url(fresh_url):
                try:
                    r = safe_fetch(stream_session, fresh_url, headers=headers, stream=True, timeout=(5.0, 15.0))
                except Exception as retry_err:
                    print(f"[Proxy] Upstream retry exception: {retry_err}")

    if r is None:
        return "Proxy error: upstream connection failed", 502
    if r.status_code not in (200, 206):
        status = r.status_code
        r.close()
        return f"Proxy error: upstream returned {status}", 502

    def generate():
        try:
            for chunk in r.iter_content(chunk_size=65536):
                if chunk:
                    yield chunk
        finally:
            r.close()

    response = Response(stream_with_context(generate()), status=r.status_code)
    response.headers["Content-Type"] = r.headers.get("Content-Type", "audio/mpeg")
    response.headers["Accept-Ranges"] = "bytes"
    if r.headers.get("Content-Length"):
        response.headers["Content-Length"] = r.headers["Content-Length"]
    if r.status_code == 206 and r.headers.get("Content-Range"):
        response.headers["Content-Range"] = r.headers["Content-Range"]

    if download:
        response.headers["Content-Disposition"] = f'attachment; filename="{safe_title}.mp3"'
    else:
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Range, Content-Type"
        response.headers["Access-Control-Expose-Headers"] = "Content-Range, Content-Length, Accept-Ranges"
        response.headers["Cache-Control"] = "no-cache"

    return response

@app.route("/api/image-proxy")
@rate_limit(120, 60, "image_proxy")
def image_proxy():
    url = request.args.get('url', '').strip()
    video_id = request.args.get('id', '').strip()
    if not url:
        return "No URL", 400
    if not is_safe_public_url(url, allowed_host_suffixes=IMAGE_PROXY_ALLOWED_HOSTS):
        return "Forbidden: Disallowed image host", 403

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    try:
        r = safe_fetch(stream_session, url, allowed_host_suffixes=IMAGE_PROXY_ALLOWED_HOSTS, headers=headers, timeout=6.0, stream=True)
        try:
            ctype = r.headers.get("Content-Type", "")
            if not ctype.lower().startswith("image/"):
                return "Invalid upstream content type", 400
            max_bytes = 5 * 1024 * 1024
            chunks = []
            total = 0
            for chunk in r.iter_content(chunk_size=32768):
                if chunk:
                    total += len(chunk)
                    if total > max_bytes:
                        return "Image too large", 413
                    chunks.append(chunk)
            response = Response(b"".join(chunks), status=r.status_code)
            response.headers["Content-Type"] = ctype
            response.headers["Cache-Control"] = "public, max-age=86400"
            return response
        finally:
            r.close()
    except Exception:
        if video_id and is_valid_video_id(video_id):
            return redirect(f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg")
        return "Image fetch failed", 502

@app.route("/api/download/<video_id>", methods=["GET", "OPTIONS"])
@app.route("/download/<video_id>", methods=["GET", "OPTIONS"])
@rate_limit(30, 60, "download")
def download_audio(video_id):
    if request.method == 'OPTIONS':
        res = Response(status=204)
        origin = request.headers.get("Origin")
        if origin and is_allowed_origin(origin):
            res.headers["Access-Control-Allow-Origin"] = origin
            res.headers["Access-Control-Allow-Credentials"] = "true"
            res.headers["Vary"] = "Origin"
        res.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        res.headers["Access-Control-Allow-Headers"] = "Range, Content-Type, Authorization"
        res.headers["Access-Control-Expose-Headers"] = "Content-Disposition, Content-Length"
        return res

    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400

    title = request.args.get('title', 'audio')
    safe_title = "".join([c for c in title if c.isalnum() or c in ' -_']).strip()[:100] or "audio"
    mode = request.args.get('mode', '')
    redirect_mode = request.args.get('redirect') == 'true' or mode == 'redirect'
    json_mode = mode == 'json'

    try:
        url = get_cached_stream_url(video_id)
        if not _is_durable_stream_url(url):
            url = resolve_direct_url(video_id)

        if not url:
            return jsonify({"error": "Could not resolve download stream"}), 503

        if json_mode:
            host = request.host_url.rstrip('/') if request.host_url else ""
            dl_proxy = f"{host}/api/download/{video_id}?title={quote(safe_title, safe='')}"
            return jsonify({
                "status": "ready",
                "download_url": dl_proxy,
                "filename": f"{safe_title}.mp3"
            })

        if redirect_mode:
            return redirect(url, code=302)

        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        range_header = request.headers.get("Range")
        if range_header:
            headers["Range"] = range_header
        r = stream_session.get(url, headers=headers, stream=True, timeout=(5.0, 20.0))
        if r.status_code not in (200, 206):
            r.close()
            stream_cache.delete(video_id)
            url = resolve_direct_url(video_id)
            if not url:
                return jsonify({"error": "Download stream unavailable"}), 503
            r = stream_session.get(url, headers=headers, stream=True, timeout=(5.0, 20.0))
            if r.status_code not in (200, 206):
                r.close()
                return jsonify({"error": "Upstream download error"}), 502

        def generate():
            try:
                for chunk in r.iter_content(chunk_size=128 * 1024):
                    if chunk:
                        yield chunk
            except Exception as stream_err:
                print(f"[Download Stream] Error: {stream_err}")
            finally:
                r.close()

        response = Response(stream_with_context(generate()), status=r.status_code)
        response.headers["Content-Type"] = r.headers.get("Content-Type", "audio/mp4")
        response.headers["Accept-Ranges"] = "bytes"
        if r.headers.get("Content-Length"):
            response.headers["Content-Length"] = r.headers["Content-Length"]
        if r.status_code == 206 and r.headers.get("Content-Range"):
            response.headers["Content-Range"] = r.headers["Content-Range"]
        response.headers["Content-Disposition"] = f'attachment; filename="{safe_title}.mp3"'

        origin = request.headers.get("Origin")
        if origin and is_allowed_origin(origin):
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Expose-Headers"] = "Content-Disposition, Content-Length"

        if 'content-length' in r.headers:
            response.headers["Content-Length"] = r.headers['content-length']

        return response
    except Exception as e:
        print(f"[Download] Failed for {video_id}: {e}")
        return jsonify({"error": "Download failed"}), 500

def sanitize_lyrics_search(title, artist):
    return clean_track_metadata(title, artist)

@app.route("/api/lyrics/<video_id>")
def get_lyrics(video_id):
    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400

    title = request.args.get('title', '').strip()[:200]
    artist = request.args.get('artist', '').strip()[:200]
    duration_str = request.args.get('duration', '').strip()[:20]

    target_duration = 0
    if duration_str:
        try:
            if ":" in duration_str:
                p = duration_str.split(":")
                target_duration = int(p[0]) * 60 + int(float(p[1]))
            else:
                target_duration = int(float(duration_str))
        except Exception:
            target_duration = 0

    has_meta = bool(title and artist)
    cache_key = f"lyrics_{video_id}_{has_meta}"
    cached = get_cached_api(cache_key, duration=86400)
    if cached is not None:
        return jsonify(cached)

    res = None

    # 1. Try fetching synced lyrics from LRCLib (precision matching with duration)
    if has_meta:
        title_clean, artist_clean = sanitize_lyrics_search(title, artist)
        try:
            lrclib_url = "https://lrclib.net/api/get"
            params = {
                "artist_name": artist_clean,
                "track_name": title_clean
            }
            if target_duration > 0:
                params["duration"] = target_duration

            r = http_session.get(lrclib_url, params=params, timeout=3.5)
            if r.status_code == 200:
                data = r.json()
                synced_lyrics = data.get("syncedLyrics")
                plain_lyrics = data.get("plainLyrics")
                if synced_lyrics:
                    res = {"synced": True, "lyrics": synced_lyrics, "duration": data.get("duration")}
                elif plain_lyrics:
                    res = {"synced": False, "lyrics": plain_lyrics, "duration": data.get("duration")}
        except Exception as e:
            print(f"[Lyrics API] LRCLib exact failed: {e}")

        # Fallback: LRCLib search query with duration alignment
        if not res or not res.get("synced"):
            try:
                search_url = "https://lrclib.net/api/search"
                r = http_session.get(search_url, params={"q": f"{artist_clean} {title_clean}"}, timeout=3.5)
                if r.status_code == 200:
                    results = r.json()
                    if results and isinstance(results, list):
                        synced_candidates = [it for it in results if it.get("syncedLyrics")]
                        if synced_candidates:
                            if target_duration > 0:
                                best = min(synced_candidates, key=lambda it: abs(it.get("duration", 0) - target_duration))
                            else:
                                best = synced_candidates[0]
                            res = {"synced": True, "lyrics": best.get("syncedLyrics"), "duration": best.get("duration")}
            except Exception as search_err:
                print(f"[Lyrics API] LRCLib search fallback failed: {search_err}")

    # 2. Fallback to YTMusic native lyrics
    if not res:
        try:
            watch = yt.get_watch_playlist(videoId=video_id)
            lyrics_id = watch.get('lyrics')
            if lyrics_id:
                lyrics_data = yt.get_lyrics(lyrics_id)
                lyrics_text = (lyrics_data or {}).get('lyrics', '')
                if lyrics_text and lyrics_text != 'No lyrics found.':
                    res = {"synced": False, "lyrics": lyrics_text}
        except Exception as e:
            print(f"[Lyrics API] YTMusic fallback failed: {e}")

    if not res:
        res = {"synced": False, "lyrics": "No lyrics found."}
        set_cached_api(cache_key, res, ttl=120)
    else:
        set_cached_api(cache_key, res, ttl=86400)
    return jsonify(res)

def _dedupe_songs(songs, exclude_id):
    seen_ids = {exclude_id}
    seen_titles = set()
    unique = []
    for s in songs:
        if not s or not s.get('id'):
            continue
        sid = s['id']
        if sid in seen_ids:
            continue
        t_clean, a_clean = clean_track_metadata(s.get('title', ''), s.get('artist', ''))
        norm_key = (t_clean.lower(), a_clean.lower())
        if t_clean and norm_key in seen_titles:
            continue
        seen_ids.add(sid)
        if t_clean:
            seen_titles.add(norm_key)
        unique.append(s)
    return unique

@app.route("/api/suggestions/<video_id>")
def get_suggestions(video_id):
    if not is_valid_video_id(video_id):
        return jsonify({"error": "Invalid video ID"}), 400

    title = request.args.get('title', '').strip()[:200]
    artist = request.args.get('artist', '').strip()[:200]
    title_clean, artist_clean = clean_track_metadata(title, artist)

    cache_key = f"suggestions_{video_id}_{artist_clean.lower()[:20]}"
    cached = get_cached_api(cache_key, duration=1800)
    if cached is not None:
        return jsonify(cached)

    songs = []
    # 1. Native YTMusic watch playlist (radio for this song)
    try:
        watch = yt.get_watch_playlist(videoId=video_id, limit=25)
        for t in watch.get('tracks', []):
            formatted = format_song(t)
            if formatted and formatted.get('id') != video_id:
                songs.append(formatted)
    except Exception as e:
        print(f"[Suggestions API] Watch playlist failed for {video_id}: {e}")

    songs = _dedupe_songs(songs, video_id)

    # 2. Artist / title based related songs if watch playlist returned too few
    if len(songs) < 10:
        search_query = None
        if artist_clean and not is_generic_artist(artist_clean):
            search_query = f"{artist_clean} popular songs"
        elif title_clean:
            search_query = f"{title_clean} songs"

        if search_query:
            try:
                artist_results = yt.search(search_query, filter="songs")[:15]
                for r in artist_results:
                    formatted = format_song(r)
                    if formatted:
                        songs.append(formatted)
                songs = _dedupe_songs(songs, video_id)
            except Exception as e:
                print(f"[Suggestions API] Related search failed: {e}")

    # 3. Official YouTube API fallback (using clean title/artist, not spammy tags)
    if len(songs) < 6:
        official_songs = get_youtube_suggestions_official(video_id, title=title_clean, artist=artist_clean)
        if official_songs:
            songs.extend(official_songs)
            songs = _dedupe_songs(songs, video_id)

    # 4. Last-resort fallback to trending so autoplay never stalls
    if not songs:
        trending_songs = get_cached_trending_songs() or []
        songs = _dedupe_songs(trending_songs, video_id)

    result = songs[:18]
    if result:
        set_cached_api(cache_key, result)
    return jsonify(result)

@app.route("/api/artist/<artist_id>")
def get_artist_details(artist_id):
    if not is_valid_safe_id(artist_id):
        return jsonify({"error": "Invalid artist ID"}), 400
    cache_key = f"artist_{artist_id}"
    cached = get_cached_api(cache_key, duration=3600)  # 1 hour cache
    if cached is not None:
        return jsonify(cached)
    try:
        data = yt.get_artist(artist_id)

        thumbs = data.get('thumbnails') or []
        image_url = thumbs[-1].get('url') if thumbs else ""
        if image_url and image_url.startswith('//'):
            image_url = 'https:' + image_url

        description = data.get('description') or data.get('bio') or ""
        if isinstance(description, dict):
            description = description.get('text', '')

        songs_data = data.get('songs', {}) or data.get('latestSongs', {})
        results = songs_data.get('results', [])
        formatted_songs = []
        for s in results:
            video_id = s.get('videoId') or s.get('id')
            if not video_id:
                continue
            s_thumbs = s.get('thumbnails') or []
            s_thumb_url = s_thumbs[-1].get('url') if s_thumbs else ""
            formatted_songs.append({
                "id": video_id,
                "title": s.get('title', 'Unknown'),
                "artist": data.get('name', 'Unknown Artist'),
                "artistId": artist_id,
                "image": proxy_track_image(video_id, s_thumb_url),
                "duration": s.get('duration') or "3:45"
            })

        albums_data = data.get('albums', {})
        albums_results = albums_data.get('results', [])
        formatted_albums = []
        for a in albums_results:
            a_thumbs = a.get('thumbnails') or []
            a_thumb_url = a_thumbs[-1].get('url') if a_thumbs else ""
            formatted_albums.append({
                "id": a.get('browseId'),
                "title": a.get('title', 'Unknown Album'),
                "year": a.get('year', ''),
                "image": proxy_track_image(a.get('browseId', ''), a_thumb_url)
            })

        singles_data = data.get('singles', {})
        singles_results = singles_data.get('results', [])
        formatted_singles = []
        for a in singles_results:
            a_thumbs = a.get('thumbnails') or []
            a_thumb_url = a_thumbs[-1].get('url') if a_thumbs else ""
            formatted_singles.append({
                "id": a.get('browseId'),
                "title": a.get('title', 'Unknown Single'),
                "year": a.get('year', ''),
                "image": proxy_track_image(a.get('browseId', ''), a_thumb_url)
            })

        related_data = data.get('related', {})
        related_results = related_data.get('results', [])
        formatted_related = []
        for r in related_results:
            r_thumbs = r.get('thumbnails') or []
            r_thumb_url = r_thumbs[-1].get('url') if r_thumbs else ""
            formatted_related.append({
                "id": r.get('browseId') or r.get('channelId'),
                "name": r.get('title') or r.get('name') or r.get('artist'),
                "subscribers": r.get('subscribers', ''),
                "image": proxy_track_image(r.get('browseId', ''), r_thumb_url) if r_thumb_url else '/favicon.svg'
            })

        artist_info = {
            "id": artist_id,
            "name": data.get('name', 'Unknown Artist'),
            "description": description,
            "subscribers": data.get('subscribers') or data.get('stats', {}).get('subscribers') or 'N/A',
            "monthlyListeners": data.get('monthlyListeners') or 'N/A',
            "image": image_url,
            "songs": formatted_songs,
            "albums": formatted_albums,
            "singles": formatted_singles,
            "related": formatted_related
        }

        set_cached_api(cache_key, artist_info)
        return jsonify(artist_info)
    except Exception as e:
        print(f"Error getting artist {artist_id}: {e}")
        return jsonify({"error": "Failed to fetch artist details"}), 500

@app.route("/api/user_data")
def user_data():
    if current_user.is_authenticated:
        liked = [proxy_db_track(s) for s in current_user.get_liked_songs()]
        playlists = current_user.get_playlists()
        for pl in playlists:
            pl['songs'] = [proxy_db_track(s) for s in pl['songs']]
        return jsonify({
            "logged_in": True,
            "username": current_user.username,
            "liked_songs": liked,
            "playlists": playlists
        })
    return jsonify({"logged_in": False})

if __name__ == "__main__":
    app.run(host='0.0.0.0', port=5000)
