# CM3070-Final-Project

# Prerequisites
Python 3.9.6
Node.js 20.9.0
Git (optional)

# File System
Project/
├── backend/
│   ├── app.py              # Flask server
│   ├── nlp_analysis.py     # NLP functions
│   ├── requirements.txt    # Python dependencies
│   └── routes/             # API route handlers
├── frontend/
│   ├── src/                # React components
│   │   ├── components/     
│   │   ├── pages/          
│   │   ├── services/       
│   │   └── App.js          
│   ├── public/             # Static assets
│   └── package.json        # Node dependencies
├── data_layer/
│   ├── database.db         # SQLite database
│   ├── uploads/            # Uploaded files
│   └── downloads/          # Generated files
├── scripts/
│   ├── setup.sh            # Mac/Linux setup
│   └── setup.bat           # Windows setup
├── .env.example            # Environment variables template
└── README.md

# Quick Start Instructions
* For Mac/Linux
chmod +x scripts/setup.sh
./scripts/setup.sh
If script fails on Mac/Linux:

chmod +x scripts/setup.sh
bash scripts/setup.sh
sed -i 's/\r$//' scripts/setup.sh

* For Windows:
scripts\setup.bat
If script fails on Windows:

Right-click setup.bat → Run as Administrator
powershell -Command "Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser"
