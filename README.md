```text
PPE_SYSTEM/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── crud.py
│   │   ├── utils.py
│   │   ├── routers/
│   │   │   ├── __init__.py
│   │   │   ├── auth.py
│   │   │   ├── dashboard.py
│   │   │   ├── detection.py
│   │   │   ├── stations.py
│   │   │   ├── reports.py
│   │   │   └── telegram.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── yolo_service.py
│   │   │   ├── telegram_service.py
│   │   │   └── alert_service.py
│   │   └── static/
│   │       ├── uploads/
│   │       └── reports/
│   ├── yolo_model/
│   │   ├── yolo11m.pt
│   │   └── data.yaml
│   ├── alembic/
│   │   └── versions/
│   ├── .env
│   ├── .env.example
│   ├── requirements.txt
│   ├── alembic.ini
│   └── run.py
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── api/
│   │   │   ├── client.ts
│   │   │   ├── auth.ts
│   │   │   ├── detection.ts
│   │   │   └── stations.ts
│   │   ├── components/
│   │   │   ├── common/
│   │   │   │   ├── Navbar.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── LoadingSpinner.tsx
│   │   │   │   └── ErrorBoundary.tsx
│   │   │   ├── dashboard/
│   │   │   │   ├── StatsCard.tsx
│   │   │   │   ├── Chart.tsx
│   │   │   │   └── RecentDetections.tsx
│   │   │   ├── detection/
│   │   │   │   ├── CameraFeed.tsx
│   │   │   │   ├── ImageUploader.tsx
│   │   │   │   ├── VideoProcessor.tsx
│   │   │   │   ├── DetectionResult.tsx
│   │   │   │   └── BoundingBoxes.tsx
│   │   │   └── stations/
│   │   │       ├── StationCard.tsx
│   │   │       └── StationSelector.tsx
│   │   ├── pages/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── CameraPage.tsx
│   │   │   ├── UploadPage.tsx
│   │   │   ├── ReportsPage.tsx
│   │   │   ├── StationsPage.tsx
│   │   │   ├── HistoryPage.tsx
│   │   │   ├── Login.tsx
│   │   │   └── Settings.tsx
│   │   ├── hooks/
│   │   │   ├── useCamera.ts
│   │   │   ├── useDetection.ts
│   │   │   └── useWebSocket.ts
│   │   ├── utils/
│   │   │   ├── constants.ts
│   │   │   └── helpers.ts
│   │   ├── types/
│   │   │   └── index.ts
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── postcss.config.js
└── README.md
```
