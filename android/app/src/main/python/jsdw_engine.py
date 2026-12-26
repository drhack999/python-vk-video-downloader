import importlib
import json
import os
import re
import sys
import threading
import time
from pathlib import Path

os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8")

try:
    import certifi
    ca = certifi.where()
    if ca and os.path.exists(ca):
        os.environ.setdefault("SSL_CERT_FILE", ca)
        os.environ.setdefault("REQUESTS_CA_BUNDLE", ca)
except Exception:
    pass

_cancel_lock = threading.Lock()
_cancel_tokens = {}

PROXY_ENV_KEYS = (
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "http_proxy",
    "https_proxy",
    "all_proxy",
)

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


class _DownloadCancelled(Exception):
    pass


def _strip_proxy_env():
    for k in PROXY_ENV_KEYS:
        os.environ.pop(k, None)


def _apply_proxy_env(proxy):
    _strip_proxy_env()
    if proxy:
        os.environ["HTTP_PROXY"] = proxy
        os.environ["HTTPS_PROXY"] = proxy


def _set_cancelled(job_id, value):
    with _cancel_lock:
        if value:
            _cancel_tokens[job_id] = True
        else:
            _cancel_tokens.pop(job_id, None)


def cancel_job(job_id):
    _set_cancelled(str(job_id), True)


def _is_cancelled(job_id):
    with _cancel_lock:
        return bool(_cancel_tokens.get(str(job_id), False))


def _clear_module_prefix(prefix):
    to_remove = [
        name for name in list(sys.modules.keys())
        if name == prefix or name.startswith(prefix + ".")
    ]
    for name in to_remove:
        sys.modules.pop(name, None)


def set_engine_paths(ytdlp_dir="", gdl_dir=""):
    for d in (ytdlp_dir, gdl_dir):
        if d and os.path.isdir(d):
            if d in sys.path:
                sys.path.remove(d)
            sys.path.insert(0, d)
    if ytdlp_dir:
        _clear_module_prefix("yt_dlp")
    if gdl_dir:
        _clear_module_prefix("gallery_dl")
    importlib.invalidate_caches()
    return get_versions()


def get_versions():
    yt_ver = "unknown"
    gdl_ver = "unknown"
    try:
        import yt_dlp.version as ytv
        yt_ver = str(getattr(ytv, "__version__", "unknown"))
    except Exception:
        pass
    try:
        import gallery_dl.version as gdlv
        gdl_ver = str(getattr(gdlv, "__version__", "unknown"))
    except Exception:
        pass
    return json.dumps(
        {
            "yt_dlp": yt_ver,
            "gallery_dl": gdl_ver,
            "python": sys.version.split()[0],
        },
        ensure_ascii=False,
    )


def _format_bytes(size):
    if not size or size <= 0:
        return ""
    mb = size / (1024.0 * 1024.0)
    if mb >= 1024:
        return f"~{mb / 1024.0:.1f} GB"
    if mb >= 1:
        return f"~{mb:.0f} MB"
    kb = size / 1024.0
    return f"~{kb:.0f} KB"


def _format_speed(bps):
    if not bps or bps <= 0:
        return ""
    if bps >= 1024 * 1024:
        return f"{bps / (1024.0 * 1024.0):.1f} MB/s"
    if bps >= 1024:
        return f"{bps / 1024.0:.0f} KB/s"
    return f"{int(bps)} B/s"


def _format_eta(sec):
    if sec is None or sec < 0:
        return ""
    s = int(sec)
    m, s = divmod(s, 60)
    h, m = divmod(m, 60)
    if h > 0:
        return f"{h:02d}:{m:02d}:{s:02d}"
    return f"{m:02d}:{s:02d}"


def _clean_text(value):
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value)).strip()


def _base_ydl_opts(cookie_file="", proxy=""):
    opts = {
        "quiet": True,
        "no_warnings": True,
        "no_color": True,
        "cachedir": False,
        "socket_timeout": 20,
        "retries": 3,
        "fragment_retries": 5,
        "extractor_retries": 2,
        "file_access_retries": 2,
        "encoding": "utf-8",
        "http_headers": {"User-Agent": BROWSER_UA},
        "nocheckcertificate": False,
        "nopart": False,
        "restrictfilenames": False,
        "windowsfilenames": True,
        "concurrent_fragment_downloads": 4,
    }
    if cookie_file and os.path.isfile(cookie_file):
        opts["cookiefile"] = cookie_file
    if proxy:
        opts["proxy"] = proxy
        _apply_proxy_env(proxy)
    else:
        opts["proxy"] = ""
        opts["noproxy"] = "*"
        _strip_proxy_env()
    return opts


def _is_audio_only_format(f):
    vcodec = str(f.get("vcodec") or "none").lower()
    if vcodec != "none":
        return False
    acodec = str(f.get("acodec") or "").lower()
    ext = str(f.get("ext") or "").lower()
    if acodec and acodec != "none":
        return True
    if ext in ("m4a", "mp3", "opus", "ogg", "aac", "flac", "wav"):
        return True
    # YouTube HLS dubbed audio tracks (233-xx / 234-xx) report ext=mp4 and acodec=None
    if ext == "mp4" and (f.get("language") or "dub" in str(f.get("format_note") or "").lower() or "original" in str(f.get("format_note") or "").lower()):
        return True
    return False


def _is_hls_format(f):
    proto = str(f.get("protocol") or "").lower()
    return "m3u8" in proto


def _audio_lang_label(lang_code, note, is_original):
    pretty_map = {
        "ru": "Русский",
        "en": "English",
        "en-us": "English (US)",
        "en-gb": "English (UK)",
        "uk": "Українська",
        "es": "Español",
        "de": "Deutsch",
        "fr": "Français",
        "pt": "Português",
        "pt-br": "Português (BR)",
        "it": "Italiano",
        "ja": "日本語",
        "ko": "한국어",
        "zh": "中文",
        "tr": "Türkçe",
        "pl": "Polski",
        "ar": "العربية",
        "hi": "हिन्दी",
    }
    lc = (lang_code or "").lower()
    base = pretty_map.get(lc) or pretty_map.get(lc.split("-", 1)[0])
    if not base:
        cleaned_note = str(note or "").split(",", 1)[0].split(" - ", 1)[0].strip()
        base = cleaned_note[:22] if cleaned_note else lang_code
    if is_original and "orig" not in base.lower():
        return f"{base} (orig)"
    return base


def _extract_audio_tracks(formats):
    by_lang = {}
    for f in formats:
        if not _is_audio_only_format(f):
            continue
        lang = str(f.get("language") or "").strip()
        if not lang:
            continue
        note = str(f.get("format_note") or "")
        is_orig = (
            "original" in note.lower()
            or "default" in note.lower()
            or int(f.get("language_preference") or 0) >= 10
        )
        is_hls = _is_hls_format(f)
        acodec = str(f.get("acodec") or "").lower()
        ext = str(f.get("ext") or "").lower()
        abr = float(f.get("abr") or f.get("tbr") or 0)
        score = (
            (0 if is_hls else 100)
            + (50 if (acodec.startswith("mp4a") or ext == "m4a") else 0)
            + (20 if acodec.startswith("opus") else 0)
            + abr * 0.1
        )
        prev = by_lang.get(lang.lower())
        if prev is None or score > prev["score"]:
            by_lang[lang.lower()] = {
                "lang": lang,
                "label": _audio_lang_label(lang, note, is_orig),
                "is_original": bool(is_orig),
                "is_russian": lang.lower().startswith("ru"),
                "score": score,
            }

    tracks = list(by_lang.values())
    tracks.sort(
        key=lambda t: (
            0 if t["is_russian"] else (1 if t["is_original"] else (2 if t["lang"].lower().startswith("en") else 3)),
            t["label"].lower(),
        )
    )
    return [
        {
            "lang": t["lang"],
            "label": t["label"],
            "is_original": t["is_original"],
            "is_russian": t["is_russian"],
        }
        for t in tracks
    ]


def _lang_matches(fmt_lang, wanted):
    if not wanted:
        return False
    fl = str(fmt_lang or "").strip().lower()
    wl = wanted.strip().lower()
    if not fl:
        return False
    return fl == wl or fl.split("-", 1)[0] == wl.split("-", 1)[0]


def _audio_score(f, wanted_lang=""):
    acodec = str(f.get("acodec") or "").lower()
    ext = str(f.get("ext") or "").lower()
    fid = str(f.get("format_id") or "")
    tbr = float(f.get("abr") or f.get("tbr") or 0)
    is_hls = _is_hls_format(f)
    is_aac = acodec.startswith("mp4a") or ext == "m4a"
    is_opus = acodec.startswith("opus")
    lang_hit = 1000 if (wanted_lang and _lang_matches(f.get("language"), wanted_lang)) else 0
    # Prefer direct HTTPS M4A/AAC (like YouTube 140-xx) over HLS m3u8 (234-xx) and low (139-xx / 233-xx)
    proto_bonus = 0 if is_hls else 120
    codec_bonus = 80 if is_aac else (30 if is_opus else 10)
    hls_bonus = 15 if fid.startswith("234-") else 0
    quality_bonus = 25 if (fid.startswith("140-") or "medium" in str(f.get("format_note") or "").lower()) else 0
    return lang_hit + proto_bonus + codec_bonus + hls_bonus + quality_bonus + tbr * 0.05


def probe_url(url, cookie_file="", proxy="", expand_playlist=False):
    import yt_dlp

    opts = _base_ydl_opts(cookie_file, proxy)
    opts["noplaylist"] = not expand_playlist
    opts["extract_flat"] = "in_playlist" if expand_playlist else False

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
        if not info:
            return json.dumps({"ok": False, "error": "Empty media response"}, ensure_ascii=False)

        if info.get("_type") == "playlist" and expand_playlist:
            entries = []
            for e in (info.get("entries") or [])[:100]:
                if not e:
                    continue
                eu = e.get("url") or e.get("webpage_url") or ""
                if eu and not str(eu).startswith("http"):
                    if "youtube" in url or "youtu.be" in url:
                        eu = f"https://www.youtube.com/watch?v={eu}"
                if not eu:
                    continue
                entries.append(
                    {
                        "url": str(eu),
                        "title": _clean_text(e.get("title") or eu),
                        "duration": int(e.get("duration") or 0),
                    }
                )
            return json.dumps(
                {
                    "ok": True,
                    "is_playlist": True,
                    "title": _clean_text(info.get("title") or "Playlist"),
                    "uploader": _clean_text(info.get("uploader") or info.get("channel") or ""),
                    "playlist_count": len(entries),
                    "entries": entries,
                },
                ensure_ascii=False,
            )

        if info.get("_type") == "playlist":
            raw_entries = [e for e in (info.get("entries") or []) if e]
            if not raw_entries:
                return json.dumps({"ok": False, "error": "Empty media response"}, ensure_ascii=False)
            info = raw_entries[0]

        formats = info.get("formats") or []
        audio_tracks = _extract_audio_tracks(formats)
        height_sizes = {}
        best_audio_size = 0
        for f in formats:
            if _is_audio_only_format(f):
                sz = f.get("filesize") or f.get("filesize_approx") or 0
                if sz > best_audio_size:
                    best_audio_size = sz
                continue
            acodec = str(f.get("acodec") or "none").lower()
            vcodec = str(f.get("vcodec") or "none").lower()
            if vcodec == "none":
                continue
            h = f.get("height")
            if not h or h < 144:
                continue
            h = int(h)
            sz = f.get("filesize") or f.get("filesize_approx") or 0
            ext = str(f.get("ext") or "")
            is_h264 = vcodec.startswith("avc")
            is_prog = acodec != "none"
            prev = height_sizes.get(h)
            score = (2 if is_prog else 0) + (2 if is_h264 else 0) + (1 if ext == "mp4" else 0)
            if prev is None or score > prev[0] or (score == prev[0] and sz > prev[1]):
                height_sizes[h] = (score, sz, is_prog)

        heights = []
        for h in sorted(height_sizes.keys(), reverse=True)[:8]:
            _, sz, is_prog = height_sizes[h]
            total = sz if is_prog else (sz + best_audio_size if sz else 0)
            heights.append(
                {
                    "height": h,
                    "size_label": _format_bytes(total),
                    "progressive": bool(is_prog),
                }
            )

        best_road = None
        for h in sorted(height_sizes.keys(), reverse=True):
            if h <= 720:
                best_road = h
                break

        road_size = ""
        if best_road and best_road in height_sizes:
            _, sz, is_prog = height_sizes[best_road]
            total = sz if is_prog else (sz + best_audio_size if sz else 0)
            road_size = _format_bytes(total)

        best_size = heights[0]["size_label"] if heights else ""

        return json.dumps(
            {
                "ok": True,
                "is_playlist": False,
                "title": _clean_text(info.get("title") or "Video"),
                "uploader": _clean_text(info.get("uploader") or info.get("channel") or ""),
                "duration": int(info.get("duration") or 0),
                "thumbnail": str(info.get("thumbnail") or ""),
                "webpage_url": str(info.get("webpage_url") or url),
                "heights": heights,
                "audio_tracks": audio_tracks,
                "road_size": road_size,
                "best_size": best_size,
                "audio_size": _format_bytes(best_audio_size),
            },
            ensure_ascii=False,
        )
    except Exception as e:
        return json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False)


def _pick_streams(formats, max_height=None, exact_height=None, audio_lang=""):
    videos = []
    audios = []
    prog = []

    for f in formats:
        fid = f.get("format_id")
        if not fid:
            continue
        if _is_audio_only_format(f):
            audios.append((_audio_score(f, audio_lang), str(f.get("ext") or "").lower(), str(f.get("acodec") or "").lower(), str(f.get("language") or ""), str(fid)))
            continue

        vcodec = str(f.get("vcodec") or "none").lower()
        acodec = str(f.get("acodec") or "none").lower()
        ext = str(f.get("ext") or "").lower()
        h = int(f.get("height") or 0)
        tbr = float(f.get("tbr") or f.get("vbr") or f.get("abr") or 0)

        if vcodec != "none" and acodec != "none":
            if exact_height and h != exact_height:
                continue
            if max_height and h > max_height:
                continue
            score = (
                (100 if ext == "mp4" else 0)
                + (50 if vcodec.startswith("avc") else 0)
                + (20 if acodec.startswith("mp4a") else 0)
                + h * 0.1
                + tbr * 0.001
            )
            prog.append((score, h, ext, vcodec, acodec, str(fid)))
        elif vcodec != "none":
            if exact_height and h != exact_height:
                continue
            if max_height and h > max_height:
                continue
            if vcodec.startswith("av01"):
                continue
            is_h264 = vcodec.startswith("avc")
            is_vp9 = vcodec.startswith("vp9") or vcodec.startswith("vp09")
            score = (
                (200 if is_h264 else (80 if is_vp9 else 10))
                + (50 if ext == "mp4" else 0)
                + (30 if not _is_hls_format(f) else 0)
                + h * 0.5
                + tbr * 0.001
            )
            videos.append((score, h, ext, vcodec, str(fid)))

    prog.sort(key=lambda x: x[0], reverse=True)
    videos.sort(key=lambda x: x[0], reverse=True)
    audios.sort(key=lambda x: x[0], reverse=True)

    best_prog = prog[0] if prog else None
    best_vid = videos[0] if videos else None
    lang_matched_audio = (
        next((a for a in audios if audio_lang and _lang_matches(a[3], audio_lang)), None)
        if audio_lang
        else None
    )

    # When user requested a specific audio track (e.g. Russian dub on MrBeast),
    # ALWAYS mux separate video + requested audio rather than taking progressive English MP4.
    if lang_matched_audio and best_vid:
        v_is_h264 = best_vid[3].startswith("avc")
        a_is_opus = lang_matched_audio[2].startswith("opus") or lang_matched_audio[1] == "webm"
        out_ext = "webm" if (not v_is_h264 and a_is_opus) else "mp4"
        return ("mux", best_vid[4], lang_matched_audio[4], out_ext)

    if best_vid and audios:
        aac_aud = next((a for a in audios if a[2].startswith("mp4a") or a[1] in ("m4a", "mp4")), None)
        opus_aud = next((a for a in audios if a[2].startswith("opus")), None)
        if best_vid[3].startswith("avc") and aac_aud:
            if not best_prog or best_vid[1] > best_prog[1] or (exact_height and best_prog[1] != exact_height):
                return ("mux", best_vid[4], aac_aud[4], "mp4")
        if (best_vid[3].startswith("vp9") or best_vid[3].startswith("vp09")) and opus_aud:
            if not best_prog or best_vid[1] > best_prog[1]:
                return ("mux", best_vid[4], opus_aud[4], "webm")

    if best_prog:
        return ("single", best_prog[5], "", best_prog[2] or "mp4")

    if best_vid and audios:
        aud = audios[0]
        out_ext = "webm" if ("vp9" in best_vid[3] or "opus" in aud[2]) else "mp4"
        return ("mux", best_vid[4], aud[4], out_ext)

    return ("fallback", "", "", "mp4")


def _safe_filename_stem(title, fallback="jsdw_media"):
    cleaned = _clean_text(title)
    cleaned = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', "_", cleaned)
    cleaned = cleaned.strip(" ._")
    if not cleaned:
        cleaned = fallback
    return cleaned[:80]


def download_ytdlp(job_id, url, out_dir, mode, cookie_file="", proxy="", audio_lang="", callback=None):
    import yt_dlp

    _set_cancelled(job_id, False)
    os.makedirs(out_dir, exist_ok=True)
    last_emit = [0.0]

    def make_hook(stage_label, weight_offset=0.0, weight_scale=1.0):
        def _hook(d):
            if _is_cancelled(job_id):
                raise _DownloadCancelled("cancelled")
            st = d.get("status")
            if st == "downloading":
                now = time.monotonic()
                if now - last_emit[0] < 0.18:
                    return
                last_emit[0] = now
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                done = d.get("downloaded_bytes") or 0
                pct = (done / total * 100.0) if total > 0 else 0.0
                overall = max(0.0, min(99.0, weight_offset + pct * weight_scale))
                spd = _format_speed(d.get("speed"))
                eta = _format_eta(d.get("eta"))
                if callback:
                    callback.onProgress(float(overall), spd, eta, stage_label)
            elif st == "finished":
                if callback:
                    callback.onProgress(
                        float(min(99.0, weight_offset + 100.0 * weight_scale)),
                        "",
                        "",
                        stage_label,
                    )
        return _hook

    def run_single(fmt_expr, out_template, stage_label, offset, scale):
        opts = _base_ydl_opts(cookie_file, proxy)
        opts["format"] = fmt_expr
        opts["outtmpl"] = out_template
        opts["noplaylist"] = True
        opts["merge_output_format"] = None
        opts["postprocessors"] = []
        opts["progress_hooks"] = [make_hook(stage_label, offset, scale)]
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
            path = ydl.prepare_filename(info)
            reqs = info.get("requested_downloads") or []
            if reqs and reqs[0].get("filepath") and os.path.exists(reqs[0]["filepath"]):
                path = reqs[0]["filepath"]
            return path, info

    try:
        # Probe first so multi-language audio tracks (including HLS 234-xx) are picked accurately
        probe_opts = _base_ydl_opts(cookie_file, proxy)
        probe_opts["noplaylist"] = True
        with yt_dlp.YoutubeDL(probe_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        if not info:
            return json.dumps({"ok": False, "error": "Empty media response"}, ensure_ascii=False)
        if info.get("_type") == "playlist":
            entries = [e for e in (info.get("entries") or []) if e]
            if not entries:
                return json.dumps({"ok": False, "error": "Empty media response"}, ensure_ascii=False)
            info = entries[0]

        formats = info.get("formats") or []
        title = _clean_text(info.get("title") or "video")
        stem = _safe_filename_stem(title, "jsdw_video")

        if mode == "audio":
            if callback:
                callback.onProgress(0.0, "", "", "audio")
            aud_candidates = [f for f in formats if _is_audio_only_format(f)]
            aud_candidates.sort(key=lambda f: _audio_score(f, audio_lang), reverse=True)
            fmt = str(aud_candidates[0]["format_id"]) if aud_candidates else "bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio/best"
            tmpl = os.path.join(out_dir, "audio_%(id)s.%(ext)s")
            path, dl_info = run_single(fmt, tmpl, "audio", 0.0, 1.0)
            vcodec = str(dl_info.get("vcodec") or "none").lower()
            ext = Path(path).suffix.lstrip(".").lower() or "m4a"
            needs_extract = vcodec != "none"
            return json.dumps(
                {
                    "ok": True,
                    "status": "extract_audio" if needs_extract else "ok",
                    "files": [path],
                    "title": title,
                    "stem": _safe_filename_stem(title, "jsdw_audio"),
                    "ext": ext,
                    "is_audio": True,
                },
                ensure_ascii=False,
            )

        max_h = 720 if mode == "road" else None
        exact_h = None
        if mode.startswith("height:"):
            try:
                exact_h = int(mode.split(":", 1)[1])
            except ValueError:
                exact_h = None

        kind, f1, f2, out_ext = _pick_streams(formats, max_height=max_h, exact_height=exact_h, audio_lang=audio_lang)

        if kind == "mux" and f1 and f2:
            vid_tmpl = os.path.join(out_dir, "v_%(id)s.%(ext)s")
            aud_tmpl = os.path.join(out_dir, "a_%(id)s.%(ext)s")
            vid_path, _ = run_single(f1, vid_tmpl, "video", 0.0, 0.78)
            if _is_cancelled(job_id):
                raise _DownloadCancelled("cancelled")
            aud_path, _ = run_single(f2, aud_tmpl, "audio", 78.0, 0.18)
            return json.dumps(
                {
                    "ok": True,
                    "status": "mux_needed",
                    "video_path": vid_path,
                    "audio_path": aud_path,
                    "output_ext": out_ext,
                    "title": title,
                    "stem": stem,
                    "is_audio": False,
                },
                ensure_ascii=False,
            )

        if kind == "single" and f1:
            fmt_expr = f1
        elif mode == "road":
            fmt_expr = "best[height<=720][ext=mp4]/best[height<=720]/best[ext=mp4]/best"
        elif exact_h:
            fmt_expr = f"best[height={exact_h}][ext=mp4]/best[height<={exact_h}][ext=mp4]/best[height<={exact_h}]/best"
        else:
            fmt_expr = "best[ext=mp4]/best"

        tmpl = os.path.join(out_dir, "m_%(id)s.%(ext)s")
        path, _ = run_single(fmt_expr, tmpl, "video", 0.0, 1.0)
        ext = Path(path).suffix.lstrip(".").lower() or "mp4"
        return json.dumps(
            {
                "ok": True,
                "status": "ok",
                "files": [path],
                "title": title,
                "stem": stem,
                "ext": ext,
                "is_audio": False,
            },
            ensure_ascii=False,
        )
    except _DownloadCancelled:
        return json.dumps({"ok": False, "error": "cancelled"}, ensure_ascii=False)
    except Exception as e:
        return json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False)
    finally:
        _set_cancelled(job_id, False)


def _snapshot_files(root_dir):
    out = set()
    for base, _, files in os.walk(root_dir):
        for name in files:
            if name.endswith(".part"):
                continue
            out.add(os.path.join(base, name))
    return out


def download_gallery(job_id, url, out_dir, mode="gallery-all", cookie_file="", proxy="", callback=None):
    from gallery_dl import config, job

    _set_cancelled(job_id, False)
    os.makedirs(out_dir, exist_ok=True)
    before = _snapshot_files(out_dir)

    try:
        config.clear()
        config.set(("extractor",), "base-directory", out_dir)
        config.set(("extractor",), "directory", [])
        config.set(("extractor",), "filename", "{num:>02}_{id}.{extension}")
        config.set(("extractor",), "user-agent", BROWSER_UA)
        config.set(("extractor",), "postprocessors", [])
        config.set(("extractor",), "retries", 3)
        config.set(("extractor",), "timeout", 20.0)
        config.set(("extractor",), "cookies-update", False)

        if cookie_file and os.path.isfile(cookie_file):
            config.set(("extractor",), "cookies", cookie_file)

        if proxy:
            config.set(("extractor",), "proxy", proxy)
            _apply_proxy_env(proxy)
        else:
            config.set(("extractor",), "proxy", None)
            _strip_proxy_env()

        if mode == "gallery-all":
            config.set(("extractor",), "filter", "extension not in ('mp4', 'webm', 'mov', 'mkv', 'm4v')")
            config.set(("extractor", "pinterest"), "videos", False)

        if callback:
            callback.onProgress(5.0, "", "", "gallery")

        dl_job = job.DownloadJob(url)
        dl_job.run()

        if _is_cancelled(job_id):
            return json.dumps({"ok": False, "error": "cancelled"}, ensure_ascii=False)

        after = _snapshot_files(out_dir)
        new_files = sorted(after - before)
        if not new_files:
            return json.dumps(
                {"ok": False, "error": "No media files downloaded by gallery-dl"},
                ensure_ascii=False,
            )

        if callback:
            callback.onProgress(98.0, "", "", "gallery")

        return json.dumps(
            {
                "ok": True,
                "status": "ok",
                "files": new_files,
                "count": len(new_files),
            },
            ensure_ascii=False,
        )
    except Exception as e:
        return json.dumps({"ok": False, "error": str(e)}, ensure_ascii=False)
    finally:
        _set_cancelled(job_id, False)
