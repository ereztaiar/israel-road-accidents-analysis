"""Run the notebooks in order. Executed copies go to runs/; notebooks/ stays output-free.

    docker compose exec -w /home/jovyan/work jupn python run_pipeline.py [notebook ...]
"""
import sys
from pathlib import Path

import papermill as pm

ROOT = Path(__file__).resolve().parent
# 04_explore_columns is for looking around and saves nothing, so it is not run here.
PIPELINE = ["01_download", "02_download_map_layers", "03_clean", "05_analysis", "06_map", "07_kaggle_export", "08_llms_txt"]

if __name__ == "__main__":
    (ROOT / "runs").mkdir(exist_ok=True)
    for name in sys.argv[1:] or PIPELINE:
        print(f"\n{name}", flush=True)
        pm.execute_notebook(ROOT / "notebooks" / f"{name}.ipynb", ROOT / "runs" / f"{name}.ipynb", cwd=ROOT)
    print("Pipeline finished")
