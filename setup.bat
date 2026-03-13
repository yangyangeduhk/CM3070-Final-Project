@echo off
setlocal enabledelayedexpansion

echo ===============================================
echo =         Complete Setup Script (Windows)     =
echo ===============================================
echo.

REM Get the script's current directory
set "SCRIPT_DIR=%~dp0"
cd /d "%SCRIPT_DIR%"

REM Initialize status variables
set "BACKEND_STATUS=Not Started"
set "FRONTEND_STATUS=Not Started"
set "NLTK_STATUS=Not Started"

REM Check prerequisites
echo Checking prerequisites...
echo.

REM Check for Python 3.9.6 specifically
echo Checking for Python 3.9.6...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found. Please install Python 3.9.6
    echo Download from: https://www.python.org/downloads/release/python-396/
    pause
    exit /b 1
) else (
    for /f "tokens=*" %%i in ('python --version 2^>^&1') do set python_version=%%i
    echo Found !python_version!
    
    echo !python_version! | findstr /C:"3.9.6" >nul
    if %errorlevel% neq 0 (
        echo [ERROR] Python 3.9.6 is required. Found !python_version!
        echo Please install Python 3.9.6 from: https://www.python.org/downloads/release/python-396/
        pause
        exit /b 1
    ) else (
        echo [SUCCESS] Python 3.9.6 confirmed
    )
)

REM Check for Node.js
echo.
echo Checking for Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found. Please install Node.js 20.9.0 LTS
    echo Download from: https://nodejs.org/dist/v20.9.0/node-v20.9.0-x64.msi
    pause
    exit /b 1
) else (
    for /f "tokens=*" %%i in ('node --version 2^>^&1') do set node_version=%%i
    echo Found Node.js !node_version!
    
    set "node_version_clean=!node_version:v=!"
    for /f "tokens=1,2 delims=." %%a in ("!node_version_clean!") do (
        set "node_major=%%a"
        set "node_minor=%%b"
    )
    
    if "!node_major!.!node_minor!"=="20.9" (
        echo [SUCCESS] Node.js v20.9.0 LTS confirmed
    ) else (
        echo [WARNING] Node.js !node_version! found. Recommended version is v20.9.0
        echo.
        set /p continue_anyway="Do you want to continue anyway? (y/n): "
        if /i "!continue_anyway!" neq "y" (
            echo Setup cancelled by user.
            pause
            exit /b 1
        )
    )
)

REM Check for npm
echo.
echo Checking for npm...
cmd /c "npm --version" > "%TEMP%\npm_version.txt" 2>&1
if %errorlevel% equ 0 (
    set /p npm_version=<"%TEMP%\npm_version.txt"
    del "%TEMP%\npm_version.txt" 2>nul
    echo [SUCCESS] npm !npm_version! found
) else (
    echo [ERROR] npm check failed
    if exist "%TEMP%\npm_version.txt" (
        type "%TEMP%\npm_version.txt"
        del "%TEMP%\npm_version.txt" 2>nul
    )
    echo.
    echo Please reinstall Node.js 20.9.0 LTS
    pause
    exit /b 1
)

REM ===============================================
REM Setup Backend
REM ===============================================
echo.
echo ===============================================
echo Setting up backend...
echo ===============================================

if not exist "backend" (
    echo [ERROR] backend directory not found
    pause
    exit /b 1
)

cd backend
echo Current directory: %CD%
echo.

if exist "requirements.txt" (
    echo Found requirements.txt in backend folder
    echo.
    echo Installing Python dependencies...
    echo.
    
    echo Upgrading pip...
    python -m pip install --upgrade pip
    
    echo.
    echo Installing requirements...
    pip install -r requirements.txt
    set pip_error=%errorlevel%
    
    if !pip_error! neq 0 (
        echo [ERROR] Failed to install Python dependencies
        echo Retrying with --no-cache-dir...
        pip install --no-cache-dir -r requirements.txt
        set pip_error=!errorlevel!
        if !pip_error! neq 0 (
            echo [ERROR] Failed to install dependencies
            set "BACKEND_STATUS=Failed"
        ) else (
            echo [SUCCESS] Python dependencies installed
            set "BACKEND_STATUS=Success"
        )
    ) else (
        echo [SUCCESS] Python dependencies installed
        set "BACKEND_STATUS=Success"
    )
) else (
    echo [ERROR] requirements.txt not found in backend folder
    set "BACKEND_STATUS=Failed (requirements.txt missing)"
    pause
    exit /b 1
)

REM Set up NLTK resources
echo.
echo Setting up NLTK resources...
python -c "import nltk; resources = ['punkt', 'averaged_perceptron_tagger', 'stopwords']; print('Downloading NLTK resources...'); [nltk.download(r, quiet=True) for r in resources]; print('NLTK resources setup complete')"

if %errorlevel% neq 0 (
    echo [WARNING] Some NLTK resources may not have installed correctly
    echo You can manually download them later
    set "NLTK_STATUS=Partial"
) else (
    echo [SUCCESS] NLTK resources set up
    set "NLTK_STATUS=Success"
)

cd ..
echo.
echo Creating data directories...
if not exist "data_layer\uploads" mkdir "data_layer\uploads"
if not exist "data_layer\downloads" mkdir "data_layer\downloads"
echo [SUCCESS] Data directories created
echo.

REM ===============================================
REM Setup Frontend
REM ===============================================
echo ===============================================
echo Setting up frontend...
echo ===============================================

if not exist "frontend" (
    echo [ERROR] frontend directory not found
    set "FRONTEND_STATUS=Failed (directory missing)"
    pause
    exit /b 1
)

cd frontend
echo Current directory: %CD%
echo.

echo Contents of frontend directory:
dir
echo.

if exist "package.json" (
    echo Found package.json in frontend folder
    echo.
    echo Installing Node.js dependencies...
    echo.
    
    echo Running npm install...
    call npm install
    set npm_error=%errorlevel%
    
    if !npm_error! neq 0 (
        echo [ERROR] Failed to install Node.js dependencies
        echo Retrying with --force...
        call npm install --force
        set npm_error=!errorlevel!
        if !npm_error! neq 0 (
            echo [ERROR] Failed to install dependencies
            set "FRONTEND_STATUS=Failed"
        ) else (
            echo [SUCCESS] Node.js dependencies installed (with --force)
            set "FRONTEND_STATUS=Success (with --force)"
        )
    ) else (
        echo [SUCCESS] Node.js dependencies installed
        set "FRONTEND_STATUS=Success"
    )
    
    if not exist ".env" (
        echo.
        echo Creating .env file...
        (
            echo HOST=localhost
            echo PORT=3000
            echo FAST_REFRESH=false
            echo WDS_SOCKET_PORT=0
        ) > .env
        echo [SUCCESS] .env file created
    )
) else (
    echo [ERROR] package.json NOT found in frontend folder
    echo.
    echo The frontend directory exists but doesn't contain a package.json file.
    echo.
    echo To fix this:
    echo   cd frontend
    echo   npx create-react-app .
    echo.
    set "FRONTEND_STATUS=Failed (package.json missing)"
)

cd ..

REM ===============================================
REM Final Summary
REM ===============================================
echo.
echo ===============================================
echo =         INSTALLATION SUMMARY                 =
echo ===============================================
echo.
echo Python: !python_version!
echo Node.js: !node_version!
echo npm: !npm_version!
echo.
echo Backend Setup: !BACKEND_STATUS!
echo NLTK Setup: !NLTK_STATUS!
echo Frontend Setup: !FRONTEND_STATUS!
echo.
echo ===============================================
echo.

if "!FRONTEND_STATUS!"=="Failed (package.json missing)" (
    echo FRONTEND SETUP ISSUE DETECTED
    echo.
    echo The frontend directory exists but no package.json was found.
    echo Run this command to create a React app:
    echo   cd frontend
    echo   npx create-react-app .
    echo.
)

echo To start the application:
echo.
echo Backend:
echo   cd backend
echo   python app.py
echo.
if exist "frontend\package.json" (
    echo Frontend:
    echo   cd frontend
    echo   npm start
    echo.
    echo The frontend will open at http://localhost:3000
) else (
    echo Frontend: Not available - please fix the frontend setup first
)
echo.
pause