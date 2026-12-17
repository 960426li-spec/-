import json
import os
import sqlite3
import uuid
from datetime import datetime
from pathlib import Path

from flask import Flask, abort, jsonify, render_template, request

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "app.db"
CRAFTS_PATH = DATA_DIR / "crafts.json"
TAIWAN_CITY_ORDER = (
    "基隆市", "臺北市", "新北市", "桃園市", "新竹縣", "新竹市", "苗栗縣",
    "臺中市", "彰化縣", "南投縣", "雲林縣", "嘉義縣", "嘉義市", "臺南市",
    "高雄市", "屏東縣", "宜蘭縣", "花蓮縣", "臺東縣", "澎湖縣", "金門縣", "連江縣",
)
CITY_ALIASES = {
    "基隆市": ("基隆市", "基隆"), "臺北市": ("臺北市", "台北市", "臺北", "台北"),
    "新北市": ("新北市", "新北"), "桃園市": ("桃園市", "桃園"),
    "新竹縣": ("新竹縣",), "新竹市": ("新竹市",), "苗栗縣": ("苗栗縣", "苗栗"),
    "臺中市": ("臺中市", "台中市", "臺中", "台中"), "彰化縣": ("彰化縣", "彰化"),
    "南投縣": ("南投縣", "南投"), "雲林縣": ("雲林縣", "雲林"),
    "嘉義縣": ("嘉義縣",), "嘉義市": ("嘉義市",), "臺南市": ("臺南市", "台南市", "臺南", "台南"),
    "高雄市": ("高雄市", "高雄"), "屏東縣": ("屏東縣", "屏東"),
    "宜蘭縣": ("宜蘭縣", "宜蘭"), "花蓮縣": ("花蓮縣", "花蓮"),
    "臺東縣": ("臺東縣", "台東縣", "臺東", "台東"), "澎湖縣": ("澎湖縣", "澎湖"),
    "金門縣": ("金門縣", "金門"), "連江縣": ("連江縣", "連江"),
}
app = Flask(__name__)
app.config["JSON_AS_ASCII"] = False


def resolve_city(value):
    text = str(value or "").strip()
    for city in TAIWAN_CITY_ORDER:
        if text in CITY_ALIASES[city]:
            return city
    matches = [city for city in TAIWAN_CITY_ORDER if any(alias in text for alias in CITY_ALIASES[city])]
    return matches[0] if len(matches) == 1 else ""


def normalize_craft_city(craft):
    city = resolve_city(craft.get("city"))
    if city:
        return city
    source = craft.get("sourceDetails") or {}
    for value in (craft.get("address"), source.get("sourceRegion"), craft.get("area"),
                  craft.get("name"), craft.get("story"), craft.get("heritage")):
        city = resolve_city(value)
        if city:
            return city
    return ""


def get_catalog():
    with CRAFTS_PATH.open(encoding="utf-8") as f:
        catalog = json.load(f)
    # Accept the original list format for compatibility with older data files.
    if isinstance(catalog, list):
        catalog = {"crafts": catalog, "intangible_assets": []}
    if not isinstance(catalog, dict) or not isinstance(catalog.get("crafts"), list):
        raise ValueError("data/crafts.json must contain a crafts list")
    return catalog


def get_crafts(featured_only=False):
    crafts = get_catalog()["crafts"]
    for craft in crafts:
        craft["city"] = normalize_craft_city(craft)
    return [craft for craft in crafts if craft.get("featured")] if featured_only else crafts


def get_intangible_assets():
    assets = get_catalog().get("intangible_assets", [])
    if not isinstance(assets, list):
        raise ValueError("data/crafts.json intangible_assets must be a list")
    return assets


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    DATA_DIR.mkdir(exist_ok=True)
    with get_db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference TEXT NOT NULL UNIQUE,
            craft_id TEXT NOT NULL,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            party_size INTEGER NOT NULL,
            visit_date TEXT NOT NULL,
            activity TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS game_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            game TEXT NOT NULL,
            craft_id TEXT,
            player_name TEXT,
            completed_at TEXT NOT NULL
        );
        """)


init_db()


@app.get("/")
def home():
    crafts = get_crafts()
    categories = get_catalog().get("style_categories", [])
    categories = [
        {
            "name": category["name"],
            "count": sum(
                category["name"] in craft.get("styleCategories", [])
                for craft in crafts
            ),
        }
        for category in categories
    ]
    return render_template(
        "index.html",
        crafts=crafts,
        craft_count=len(crafts),
        style_categories=categories,
    )


@app.get("/lab")
def lab():
    return render_template("lab.html", crafts=get_crafts())


@app.get("/map")
def craft_map():
    crafts = get_crafts()
    cities_present = {craft["city"] for craft in crafts if craft.get("city")}
    city_options = [city for city in TAIWAN_CITY_ORDER if city in cities_present]
    return render_template("map.html", crafts=crafts, city_options=city_options)


@app.get("/craft/<craft_id>")
def craft_detail(craft_id):
    craft = next((item for item in get_crafts() if item["id"] == craft_id), None)
    if not craft:
        abort(404)
    return render_template("craft.html", craft=craft)


@app.get("/api/crafts")
def list_crafts():
    """Return the full craft catalogue with optional city, tag, and text filters."""
    crafts = get_crafts()
    city = request.args.get("city", "").strip()
    tag = request.args.get("tag", "").strip()
    style = request.args.get("style", "").strip()
    query = request.args.get("q", "").strip().casefold()
    if city:
        crafts = [craft for craft in crafts if craft.get("city") == city]
    if tag:
        crafts = [craft for craft in crafts if tag in craft.get("tags", [])]
    if style:
        crafts = [craft for craft in crafts if style in craft.get("styleCategories", [])]
    if query:
        crafts = [craft for craft in crafts if query in " ".join((
            craft.get("name", ""), craft.get("maker", ""), craft.get("craft", ""),
            craft.get("story", ""), craft.get("representativeWork", ""),
            craft.get("area", ""), craft.get("city", ""),
        )).casefold()]
    return jsonify(count=len(crafts), crafts=crafts)


@app.get("/api/assets")
def list_intangible_assets():
    """Return intangible craft assets imported from the supplemental workbook."""
    assets = get_intangible_assets()
    category = request.args.get("category", "").strip()
    query = request.args.get("q", "").strip().casefold()
    if category:
        assets = [asset for asset in assets if category in (
            asset.get("craftType", ""), asset.get("assetClass", "")
        )]
    if query:
        assets = [asset for asset in assets if query in " ".join((
            asset.get("name", ""), asset.get("alternateName", ""),
            asset.get("craftType", ""), asset.get("assetClass", ""),
            asset.get("mentionedPlace", ""),
        )).casefold()]
    return jsonify(count=len(assets), assets=assets)


@app.post("/api/booking")
def create_booking():
    payload = request.get_json(silent=True) or request.form
    required = ("craft_id", "name", "email", "party_size", "visit_date", "activity")
    if any(not str(payload.get(field, "")).strip() for field in required):
        return jsonify(error="請完整填寫預約資料。"), 400
    craft = next((item for item in get_crafts() if item["id"] == payload["craft_id"]), None)
    if not craft:
        return jsonify(error="找不到這個工藝據點。"), 404
    try:
        party_size = int(payload["party_size"])
        if party_size < 1 or party_size > 30:
            raise ValueError
        visit_date = datetime.strptime(payload["visit_date"], "%Y-%m-%d").date()
        if visit_date < datetime.now().date():
            return jsonify(error="請選擇今天或之後的日期。"), 400
    except (ValueError, TypeError):
        return jsonify(error="同行人數或日期格式不正確。"), 400
    email = str(payload["email"]).strip()
    if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
        return jsonify(error="請填寫有效的 Email。"), 400
    reference = "TC-" + uuid.uuid4().hex[:8].upper()
    with get_db() as db:
        db.execute("INSERT INTO bookings (reference, craft_id, name, email, party_size, visit_date, activity, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                   (reference, craft["id"], str(payload["name"]).strip(), email, party_size, visit_date.isoformat(), str(payload["activity"]).strip(), datetime.utcnow().isoformat(timespec="seconds")))
    return jsonify(reference=reference, message="意願已送出！這是預約意願登記，工作室會再與你確認時段。"), 201


@app.post("/api/game-record")
def save_game_record():
    payload = request.get_json(silent=True) or {}
    game = payload.get("game")
    if game not in ("bamboo", "dye"):
        return jsonify(error="關卡資料不正確。"), 400
    craft_id = payload.get("craft_id")
    with get_db() as db:
        db.execute("INSERT INTO game_records (game, craft_id, player_name, completed_at) VALUES (?, ?, ?, ?)",
                   (game, craft_id, str(payload.get("player_name", ""))[:60], datetime.utcnow().isoformat(timespec="seconds")))
    return jsonify(saved=True), 201


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
