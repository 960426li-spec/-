# 工藝散步｜Taiwan Traditional Craft Explorer

為台灣大學生設計的傳統工藝探索與體驗推薦網站。提供工藝據點探索、技法互動關卡、Leaflet / OpenStreetMap 走讀地圖，以及以 SQLite 儲存的預約意願與通關紀錄。

## 專案結構

```text
.
├── app.py
├── data/
│   └── crafts.json
├── templates/
│   ├── base.html
│   ├── index.html
│   ├── lab.html
│   ├── map.html
│   └── craft.html
├── static/
│   ├── css/style.css
│   └── js/{main,home,booking,lab,map}.js
├── requirements.txt
└── Procfile
```

## 本機啟動

建議使用 Python 3.10 以上版本：

```bash
python -m venv .venv
source .venv/bin/activate       # Windows：.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

開啟 <http://localhost:5000>。Flask 啟動時會自動建立 `data/app.db` 及所需資料表。也可用 `PORT` 環境變數指定埠號。

## Render 部署

將專案推送到 GitHub，於 Render 建立 **Web Service** 並連結 repository。設定：

- Runtime：Python 3
- Build Command：`pip install -r requirements.txt`
- Start Command：`gunicorn app:app`

`Procfile` 已提供指定的啟動命令。`gunicorn.conf.py` 會讓 Gunicorn 在 Render 的 `$PORT` 上綁定 `0.0.0.0`；直接以 `python app.py` 執行時也會讀取 `PORT`，預設 5000。

> Render Web Service 的本機磁碟可能會在重新部署或服務重啟時重置。正式保存預約資料時，請為服務掛載 Render Persistent Disk，掛載到專案的 `data/` 目錄，或改用外部資料庫。多人/多 worker 部署若需要可靠的共享寫入，也建議改用 PostgreSQL。

## 功能

- 首頁依風格標籤篩選 12 個工藝據點，提供詳情與預約入口。
- 竹編備料排序、經緯編織和天然染色互動預覽；通關後推薦相關據點，紀錄寫入 SQLite。
- Leaflet 地圖、縣市篩選、工藝標記資訊與瀏覽器走讀清單。
- 工藝詳情頁展示工藝脈絡與體驗介紹；預約表單驗證欄位並寫入 SQLite，回傳登記編號。

## 資料與外部資源

據點名稱與描述依本專案種子資料整理；座標為地圖展示用近似位置，預約前請向工作室確認實際地址與時段。遠端圖片來自 Unsplash，地圖圖磚由 OpenStreetMap 提供，Leaflet 與 Tailwind CSS 使用 CDN，需連線至網際網路才能載入完整前端資源。
