"""Write a DataFrame to chart_data/chart_data.json, which the site build reads.

Same file format as police_crimes, so site components can be shared.
"""
import json
from pathlib import Path

CHART_DATA = Path("chart_data/chart_data.json")


def export_chart_data(chart_id, title, explanation, notebook, chart_type, data):
    charts = json.loads(CHART_DATA.read_text(encoding="utf-8")) if CHART_DATA.exists() else []
    entry = dict(
        id=chart_id, title=title, explanation=explanation, notebook=notebook, chart_type=chart_type,
        columns=list(data.columns), data=json.loads(data.to_json(orient="records")),
    )
    charts = [c for c in charts if c["id"] != chart_id] + [entry]
    CHART_DATA.parent.mkdir(exist_ok=True)
    CHART_DATA.write_text(json.dumps(charts, ensure_ascii=False, indent=2), encoding="utf-8")


def clear_charts(notebook):
    """Remove the charts one notebook saved before, so renamed ones don't stay. Other notebooks' charts are kept."""
    if CHART_DATA.exists():
        charts = [c for c in json.loads(CHART_DATA.read_text(encoding="utf-8")) if c["notebook"] != notebook]
        CHART_DATA.write_text(json.dumps(charts, ensure_ascii=False, indent=2), encoding="utf-8")
