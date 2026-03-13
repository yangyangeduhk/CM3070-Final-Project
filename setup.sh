#!/bin/bash

# Enable colored output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo "==============================================="
echo "=         Complete Setup Script (Unix)        ="
echo "==============================================="
echo ""

# Get the script's current directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Initialize status variables
BACKEND_STATUS="Not Started"
FRONTEND_STATUS="Not Started"
NLTK_STATUS="Not Started"

# Check prerequisites
echo "Checking prerequisites..."
echo ""

# Check for Python 3.9.6 specifically
echo "Checking for Python 3.9.6..."
if command -v python3 &>/dev/null; then
    python_version=$(python3 --version 2>&1 | awk '{print $2}')
    echo "Found Python $python_version"
    
    if [[ $python_version == "3.9.6" ]]; then
        echo -e "${GREEN}[SUCCESS] Python 3.9.6 confirmed${NC}"
    else
        echo -e "${RED}[ERROR] Python 3.9.6 is required. Found $python_version${NC}"
        echo "Please install Python 3.9.6 from: https://www.python.org/downloads/release/python-396/"
        exit 1
    fi
else
    echo -e "${RED}[ERROR] Python not found. Please install Python 3.9.6${NC}"
    echo "Download from: https://www.python.org/downloads/release/python-396/"
    exit 1
fi

# Check for Node.js
echo ""
echo "Checking for Node.js..."
if command -v node &>/dev/null; then
    node_version=$(node --version 2>&1 | sed 's/v//')
    echo "Found Node.js v$node_version"
    
    # Extract major and minor version
    node_major=$(echo $node_version | cut -d. -f1)
    node_minor=$(echo $node_version | cut -d. -f2)
    
    if [[ "$node_major.$node_minor" == "20.9" ]]; then
        echo -e "${GREEN}[SUCCESS] Node.js v20.9.0 LTS confirmed${NC}"
    else
        echo -e "${YELLOW}[WARNING] Node.js v$node_version found. Recommended version is v20.9.0${NC}"
        echo ""
        read -p "Do you want to continue anyway? (y/n): " continue_anyway
        if [[ ! $continue_anyway =~ ^[Yy]$ ]]; then
            echo "Setup cancelled by user."
            exit 1
        fi
    fi
else
    echo -e "${RED}[ERROR] Node.js not found. Please install Node.js 20.9.0 LTS${NC}"
    echo "Download from: https://nodejs.org/dist/v20.9.0/node-v20.9.0.pkg (macOS) or use your package manager"
    exit 1
fi

# Check for npm
echo ""
echo "Checking for npm..."
if command -v npm &>/dev/null; then
    npm_version=$(npm --version 2>&1)
    echo -e "${GREEN}[SUCCESS] npm $npm_version found${NC}"
else
    echo -e "${RED}[ERROR] npm not found. Please reinstall Node.js 20.9.0 LTS${NC}"
    exit 1
fi

# ===============================================
# Setup Backend
# ===============================================
echo ""
echo "==============================================="
echo "Setting up backend..."
echo "==============================================="

if [ ! -d "backend" ]; then
    echo -e "${RED}[ERROR] backend directory not found${NC}"
    exit 1
fi

cd backend
echo "Current directory: $(pwd)"
echo ""

if [ -f "requirements.txt" ]; then
    echo "Found requirements.txt in backend folder"
    echo ""
    echo "Installing Python dependencies..."
    echo ""
    
    echo "Upgrading pip..."
    python3 -m pip install --upgrade pip
    
    echo ""
    echo "Installing requirements..."
    pip install -r requirements.txt
    pip_error=$?
    
    if [ $pip_error -ne 0 ]; then
        echo -e "${RED}[ERROR] Failed to install Python dependencies${NC}"
        echo "Retrying with --no-cache-dir..."
        pip install --no-cache-dir -r requirements.txt
        pip_error=$?
        if [ $pip_error -ne 0 ]; then
            echo -e "${RED}[ERROR] Failed to install dependencies${NC}"
            BACKEND_STATUS="Failed"
        else
            echo -e "${GREEN}[SUCCESS] Python dependencies installed${NC}"
            BACKEND_STATUS="Success"
        fi
    else
        echo -e "${GREEN}[SUCCESS] Python dependencies installed${NC}"
        BACKEND_STATUS="Success"
    fi
else
    echo -e "${RED}[ERROR] requirements.txt not found in backend folder${NC}"
    BACKEND_STATUS="Failed (requirements.txt missing)"
    exit 1
fi

# Set up NLTK resources
echo ""
echo "Setting up NLTK resources..."
python3 -c "import nltk; resources = ['punkt', 'averaged_perceptron_tagger', 'stopwords']; print('Downloading NLTK resources...'); [nltk.download(r, quiet=True) for r in resources]; print('NLTK resources setup complete')"

if [ $? -ne 0 ]; then
    echo -e "${YELLOW}[WARNING] Some NLTK resources may not have installed correctly${NC}"
    echo "You can manually download them later"
    NLTK_STATUS="Partial"
else
    echo -e "${GREEN}[SUCCESS] NLTK resources set up${NC}"
    NLTK_STATUS="Success"
fi

cd ..
echo ""
echo "Creating data directories..."
mkdir -p "data_layer/uploads"
mkdir -p "data_layer/downloads"
echo -e "${GREEN}[SUCCESS] Data directories created${NC}"
echo ""

# ===============================================
# Setup Frontend
# ===============================================
echo "==============================================="
echo "Setting up frontend..."
echo "==============================================="

if [ ! -d "frontend" ]; then
    echo -e "${RED}[ERROR] frontend directory not found${NC}"
    FRONTEND_STATUS="Failed (directory missing)"
    exit 1
fi

cd frontend
echo "Current directory: $(pwd)"
echo ""

echo "Contents of frontend directory:"
ls -la
echo ""

if [ -f "package.json" ]; then
    echo "Found package.json in frontend folder"
    echo ""
    echo "Installing Node.js dependencies..."
    echo ""
    
    echo "Running npm install..."
    npm install
    npm_error=$?
    
    if [ $npm_error -ne 0 ]; then
        echo -e "${RED}[ERROR] Failed to install Node.js dependencies${NC}"
        echo "Retrying with --force..."
        npm install --force
        npm_error=$?
        if [ $npm_error -ne 0 ]; then
            echo -e "${RED}[ERROR] Failed to install dependencies${NC}"
            FRONTEND_STATUS="Failed"
        else
            echo -e "${GREEN}[SUCCESS] Node.js dependencies installed (with --force)${NC}"
            FRONTEND_STATUS="Success (with --force)"
        fi
    else
        echo -e "${GREEN}[SUCCESS] Node.js dependencies installed${NC}"
        FRONTEND_STATUS="Success"
    fi
    
    if [ ! -f ".env" ]; then
        echo ""
        echo "Creating .env file..."
        cat > .env << EOF
HOST=localhost
PORT=3000
FAST_REFRESH=false
WDS_SOCKET_PORT=0
EOF
        echo -e "${GREEN}[SUCCESS] .env file created${NC}"
    fi
else
    echo -e "${RED}[ERROR] package.json NOT found in frontend folder${NC}"
    echo ""
    echo "The frontend directory exists but doesn't contain a package.json file."
    echo ""
    echo "To fix this:"
    echo "  cd frontend"
    echo "  npx create-react-app ."
    echo ""
    FRONTEND_STATUS="Failed (package.json missing)"
fi

cd ..

# ===============================================
# Final Summary
# ===============================================
echo ""
echo "==============================================="
echo "=         INSTALLATION SUMMARY                 ="
echo "==============================================="
echo ""
echo "Python: $python_version"
echo "Node.js: v$node_version"
echo "npm: $npm_version"
echo ""
echo "Backend Setup: $BACKEND_STATUS"
echo "NLTK Setup: $NLTK_STATUS"
echo "Frontend Setup: $FRONTEND_STATUS"
echo ""
echo "==============================================="
echo ""

if [ "$FRONTEND_STATUS" == "Failed (package.json missing)" ]; then
    echo "FRONTEND SETUP ISSUE DETECTED"
    echo ""
    echo "The frontend directory exists but no package.json was found."
    echo "Run this command to create a React app:"
    echo "  cd frontend"
    echo "  npx create-react-app ."
    echo ""
fi

echo "To start the application:"
echo ""
echo "Backend:"
echo "  cd backend && python3 app.py"
echo ""
if [ -f "frontend/package.json" ]; then
    echo "Frontend:"
    echo "  cd frontend && npm start"
    echo ""
    echo "The frontend will open at http://localhost:3000"
else
    echo "Frontend: Not available - please fix the frontend setup first"
fi
echo ""