#!/usr/bin/env bash
set -e

echo "=== Bengal Safety Map: Local Bootstrap ==="

if [ ! -d ".venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv .venv
fi
source .venv/bin/activate

echo "Installing Python dependencies..."
pip install --upgrade pip
pip install -r apps/api/requirements.txt

echo "Installing Web npm dependencies..."
npm --prefix apps/web install

echo "Initializing Database Tables & Seeding Synthetic Pilot Demo..."
PYTHONPATH=apps/api/src python3 -m bengal_safety_map.cli db init
PYTHONPATH=apps/api/src python3 -m bengal_safety_map.cli seed demo
PYTHONPATH=apps/api/src python3 -m bengal_safety_map.cli package build --area kolkata_metro

echo "=== Bootstrap Complete ==="
echo "Start Backend:  source .venv/bin/activate && PYTHONPATH=apps/api/src uvicorn bengal_safety_map.main:app --reload --port 8000"
echo "Start Frontend: npm --prefix apps/web run dev"
