#!/usr/bin/env sh
# shadcn 레지스트리 부품 코드의 타입 검사 — kokotable 선언 파일을 만들어 앱이 보는 것과 같은 d.ts 위에서 본다.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
rm -rf packages/registry/shadcn/.types
npx tsc -p tsconfig.build.json --emitDeclarationOnly --outDir packages/registry/shadcn/.types
# 앱이 받는 모양 그대로(경로 바꾼 뒤, 레지스트리판 ui.tsx) 본다
rm -rf packages/registry/shadcn/staged
node --input-type=module -e 'import { stageRegistry } from "./scripts/registry-stage.mjs"; stageRegistry("packages/registry/shadcn/staged");'
npx tsc -p packages/registry/shadcn/tsconfig.json
echo "registry:typecheck 통과"
