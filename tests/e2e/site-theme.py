"""npm run site:theme — 로컬 쇼핑몰과 사이트 빌드는 실행마다 따로 둔다."""

import os
import re
import select
import socket
import subprocess
import sys
from contextlib import ExitStack, contextmanager
from multiprocessing import Process
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn


def demo_shop(listener: socket.socket) -> None:
    sys.path.insert(0, str(Path("servers/python").resolve()))
    config = uvicorn.Config("examples.demo_shop.app:app", access_log="KOKO_SITE_SCRIPT" not in os.environ)
    uvicorn.Server(config).run(sockets=[listener])


@contextmanager
def shop_backend(command: list[str], database: Path, cwd: str):
    with subprocess.Popen(
        [*command, "--db", str(database), "--port", "0"], cwd=cwd,
        stdout=subprocess.PIPE, text=True,
    ) as process:
        try:
            if not select.select([process.stdout], [], [], 15)[0]:
                raise TimeoutError(f"{cwd}: 서버 주소를 받지 못했습니다")
            ready = process.stdout.readline()
            match = re.search(r"http://127\.0\.0\.1:\d+", ready)
            if not match:
                raise RuntimeError(f"{cwd}: 기동 실패 {ready}")
            yield match[0]
        finally:
            process.terminate()
            process.wait()


if __name__ == "__main__":
    with TemporaryDirectory() as work, socket.socket() as listener, ExitStack() as services:
        os.environ["DEMO_DATA_DIR"] = work
        if "--runtimes" in sys.argv:
            sys.path.insert(0, str(Path("servers/python").resolve()))
            from examples.demo_shop.app import DB_PATH

            # 셸 설정을 읽지 않고 띄우면 rustup 이 깐 cargo 가 PATH 에 없다
            os.environ["PATH"] += os.pathsep + str(Path.home() / ".cargo/bin")
            subprocess.run(["cargo", "build", "--features", "axum", "--example", "demo_shop"], cwd="servers/rust", check=True)
            os.environ["VITE_DEMO_NODE_API"] = services.enter_context(
                shop_backend(["node", "--import", "tsx", "examples/demo-shop.ts"], DB_PATH, "servers/node")
            )
            os.environ["VITE_DEMO_RUST_API"] = services.enter_context(
                shop_backend(["target/debug/examples/demo_shop"], DB_PATH, "servers/rust")
            )
        # 포트를 먼저 열어 두면 시드 생성 중에 온 요청도 다른 프로세스와 경쟁하지 않는다.
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        os.environ["VITE_DEMO_API"] = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = Process(target=demo_shop, args=(listener,))
        server.start()
        listener.close()
        # click-all-vm.sh 는 같은 서버 · 빌드에서 다른 시험을 돌린다
        script = os.environ.get("KOKO_SITE_SCRIPT", "tests/e2e/site-theme.e2e.mjs")
        try:
            result = subprocess.run(["node", script, str(Path(work) / "site"), *sys.argv[1:]])
            sys.exit(result.returncode)
        finally:
            server.terminate()
            server.join()
