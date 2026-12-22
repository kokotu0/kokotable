from pathlib import Path

from setuptools import setup
from setuptools.command.sdist import sdist

# 심볼릭 링크가 일반 텍스트로 체크아웃되어도 배포본에 원문을 넣는다.
root = Path(__file__).resolve().parent
guide = root / "../../demo-site/docs/server/README.md"
readme = (guide if guide.is_file() else root / "README.md").read_text(encoding="utf-8")


class ServerSdist(sdist):
    def make_release_tree(self, base_dir, files):
        super().make_release_tree(base_dir, files)
        target = Path(base_dir) / "README.md"
        # setuptools가 원본과 하드 링크를 만들 수 있다.
        target.unlink(missing_ok=True)
        target.write_text(readme, encoding="utf-8")


setup(long_description=readme, long_description_content_type="text/markdown", cmdclass={"sdist": ServerSdist})
