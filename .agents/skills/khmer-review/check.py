"""Report Khmer encoding differences without modifying source files."""
from pathlib import Path
import sys

workspace = Path(__file__).resolve().parents[4]
source = workspace / "betterkhmer/python/betterkhmer/src"
if not (source / "betterkhmer/__init__.py").is_file():
    sys.exit("Missing BetterKhmer checkout. See SKILL.md for setup.")
sys.path.insert(0, str(source))
from betterkhmer import normalize

differences = 0
checked = 0
for project in ("sport-heaven", "sport-backend"):
    for path in (workspace / project / "src").rglob("*.ts*"):
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if not any("\u1780" <= c <= "\u17ff" for c in line):
                continue
            checked += 1
            if normalize(line) != line:
                print(f"{path.relative_to(workspace)}:{number}")
                differences += 1
print(f"Checked {checked} lines, found {differences} differences")
sys.exit(int(bool(differences) or not checked))
