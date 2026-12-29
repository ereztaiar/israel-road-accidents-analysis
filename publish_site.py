"""Build the site and publish it on GitHub Pages, from the branch gh-pages. Run on the computer itself, with the containers up.

    python publish_site.py [commit message]

The branch holds only the built files. This does not change the current branch or the working files.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "site" / "dist"


def run(*command, **options):
    return subprocess.run(command, cwd=ROOT, check=True, stdout=subprocess.PIPE, text=True, **options).stdout.strip()


if __name__ == "__main__":
    source = run("git", "rev-parse", "--short", "HEAD")
    if run("git", "status", "--porcelain", "--", "site", "chart_data"):
        sys.exit("site/ or chart_data/ has changes that are not committed. Commit them first.")
    print(run("docker", "compose", "exec", "-T", "site", "npm", "run", "build"))
    (DIST / ".nojekyll").touch()  # GitHub serves the files as they are

    with tempfile.TemporaryDirectory() as folder:
        env = {**os.environ, "GIT_INDEX_FILE": str(Path(folder) / "index")}
        run("git", "-c", "core.autocrlf=false", f"--work-tree={DIST}", "add", "--all", "--force", ".", env=env)
        tree = run("git", "write-tree", env=env)
    message = " ".join(sys.argv[1:]) or f"Publish the site from {source}"
    parent = run("git", "ls-remote", "origin", "refs/heads/gh-pages").split("\t")[0]
    if parent:
        run("git", "fetch", "--quiet", "origin", "gh-pages")
    commit = run("git", "commit-tree", tree, *(["-p", parent] if parent else []), "-m", message)
    run("git", "push", "origin", f"{commit}:refs/heads/gh-pages")
    print("Published. The site updates in a minute or two: https://ereztaiar.github.io/israel-road-accidents-analysis/")
