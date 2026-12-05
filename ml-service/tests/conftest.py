import sys
from pathlib import Path

# make "app" importable when running pytest from ml-service/
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
