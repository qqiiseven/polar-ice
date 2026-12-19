"""Package the already built site for offline use in one browser tab."""

import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
OUT = ROOT / "deliver" / "极地生态世界-3D.html"


def asset(filename, mime):
    data = base64.b64encode((SITE / filename).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def stylesheet(match):
    css = (SITE / match[1]).read_text(encoding="utf-8")
    image_types = {"jpg": "image/jpeg", "svg": "image/svg+xml"}
    css = re.sub(
        r'url\(["\']?([\w.-]+\.(jpg|svg))(#[\w-]+)?["\']?\)',
        lambda m: 'url("' + asset(m[1], image_types[m[2]]) + (m[3] or "") + '")',
        css,
    )
    return "<style>\n" + css + "\n</style>"


def package():
    html = (SITE / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="preload" [^>]*>', "", html)
    html = html.replace('"ice.svg"', '"' + asset("ice.svg", "image/svg+xml") + '"')
    html = re.sub(
        r'<link rel="stylesheet" href="([\w.-]+\.css)(?:\?[^"]*)?"\s*/?>',
        stylesheet,
        html,
    )
    # Data URLs preserve the execution order of all the deferred scripts.
    html = re.sub(
        r'src="([\w.-]+\.js)(?:\?[^"]*)?"',
        lambda m: 'src="' + asset(m[1], "application/javascript") + '"',
        html,
    )
    license_text = (SITE / "three-license.txt").read_text(encoding="utf-8")
    html = html.replace("</head>", f"<!-- Three.js\n{license_text}\n-->\n</head>")
    if re.search(r'(?:src="|url\(["\']?)(?!data:|#|["\'])[\w./-]', html):
        raise ValueError("Unbundled image or script in offline HTML")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    package()
