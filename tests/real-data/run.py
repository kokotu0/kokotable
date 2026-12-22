"""저장소 루트에서 네 데모 서버를 준비한 뒤 servers/python/.venv/bin/python으로 실행한다."""

import os
import runpy
import shutil
import socket
import sqlite3
import subprocess
import sys
from contextlib import ExitStack, closing, contextmanager
from multiprocessing import get_context
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
PYTHON = sys.executable
RUST = Path(os.environ.get("CARGO_TARGET_DIR", "servers/rust/target")).resolve() / "debug/examples/demo_shop"
BACKENDS = {
    "node": ["node", "--import", "tsx", "examples/demo-shop.ts"],
    "rust": [str(RUST)],
    "java": ["java", "-XX:ActiveProcessorCount=2", "-cp", "target/classes:target/dependency/*",
             "koko.examples.demo_shop.Main"],
}


@contextmanager
def python_backend(demo_shop):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = get_context("fork").Process(target=demo_shop, args=(listener,))
        server.start()
        listener.close()
        try:
            with urlopen(url + "/health", timeout=30):
                pass
            yield url
        finally:
            server.terminate()
            server.join()


def compare_sample(full, expected, shop_backend):
    # Rust는 기동할 때 쇼핑몰의 스키마와 표본 행도 읽는다.
    sample = full.parent / "sample.db"
    shutil.copyfile(full, sample)
    prepare = runpy.run_path("scripts/real-data/prepare.py")
    with closing(sqlite3.connect(sample)) as db, db:
        for table in prepare["TABLES"]:
            db.execute(f'DROP TABLE "{table}"')
        prepare["load"](db, sample=True)
    with shop_backend(BACKENDS["rust"], sample, "servers/rust") as url:
        subprocess.run([PYTHON, HERE / "parity.py", expected, "sample", url], check=True)


if __name__ == "__main__":
    for schema in ("schema", "shop"):
        subprocess.run([PYTHON, f"scripts/real-data/{schema}.py", "--check"], check=True)
    theme = runpy.run_path("tests/e2e/site-theme.py")
    shop_backend = theme["shop_backend"]
    with TemporaryDirectory() as work, ExitStack() as services:
        os.environ["DEMO_DATA_DIR"] = work
        expected = Path(work) / "expected.json"
        with expected.open("w") as out:
            subprocess.run([PYTHON, HERE / "check.py"], stdout=out, check=True)
        full = runpy.run_path("scripts/demo_db.py")["build_database"]()
        urls = [services.enter_context(python_backend(theme["demo_shop"]))]
        os.environ["VITE_DEMO_API"] = urls[0]
        for name, command in BACKENDS.items():
            url = services.enter_context(shop_backend(command, full, f"servers/{name}"))
            os.environ[f"VITE_DEMO_{name.upper()}_API"] = url
            urls.append(url)
        if "--browser-only" not in sys.argv:
            subprocess.run([PYTHON, HERE / "parity.py", expected, "full", *urls], check=True)
            compare_sample(full, expected, shop_backend)
        if "--api-only" not in sys.argv:
            subprocess.run(["node", HERE / "browser.mjs", expected], check=True)
