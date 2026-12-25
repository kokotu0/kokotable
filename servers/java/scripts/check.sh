#!/bin/sh
# mvn package 뒤 servers/java에서 실행한다. 첫 인수로 쇼핑몰 DB를 주면 데모도 대조한다.
set -eu
node tests/layout.mjs
if ! command -v initdb >/dev/null; then
    PATH="$(pg_config --bindir):$PATH"
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/koko-java.XXXXXXXX")
servers=
checks=
cleanup() {
    for pid in $servers $checks; do kill "$pid" 2>/dev/null || :; done
    wait || :
    if [ -f "$work/db/postmaster.pid" ]; then
        pg_ctl -D "$work/db" -m immediate -w stop >/dev/null || return
    fi
    rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM HUP

initdb -D "$work/db" -U postgres -A trust --no-locale -E UTF8 >"$work/init.log"
port=$(node -e "const s = require('node:net').createServer(); s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
pg_ctl -D "$work/db" -l "$work/postgres.log" -o "-h 127.0.0.1 -k '$work' -p $port" -w start >/dev/null || {
    cat "$work/postgres.log" >&2
    exit 1
}

start() {
    name=$1
    shift
    java -XX:ActiveProcessorCount=2 -cp 'target/classes:target/dependency/*' "$@" --port 0 >"$work/$name.log" 2>&1 &
    servers="$servers $!"
    echo "$!" >"$work/$name.pid"
}
url() {
    pid=$(cat "$work/$1.pid")
    for i in $(seq 1 300); do
        if grep -q '^Java http://127\.0\.0\.1:' "$work/$1.log"; then
            sed -n 's/^Java //p' "$work/$1.log"
            return
        fi
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.1
    done
    cat "$work/$1.log" >&2
    exit 1
}
start sqlite examples.conformance.Main
start pg examples.conformance.Main --pg "jdbc:postgresql://127.0.0.1:$port/postgres?user=postgres"
if [ -n "${1:-}" ]; then start demo examples.demo_shop.Main --db "$1"; fi
sqliteUrl=$(url sqlite)
pgUrl=$(url pg)

check() {
    node "$@" &
    checks="$checks $!"
}
check ../../tests/conformance/conformance.mjs "$sqliteUrl" --without lists
check ../../tests/conformance/conformance.mjs "$pgUrl" --without lists
check tests/parity.mjs "$sqliteUrl" "$pgUrl"
if [ -n "${1:-}" ]; then
    demoUrl=$(url demo)
    check tests/demo.mjs "$demoUrl" "$1"
fi
if [ -n "${PIVOT_CHECK:-}" ]; then check "$PIVOT_CHECK" "$sqliteUrl" "$pgUrl"; fi
failed=0
for pid in $checks; do wait "$pid" || failed=1; done
checks=
if [ "$failed" -ne 0 ]; then
    tail -n 50 "$work/sqlite.log" "$work/pg.log" >&2
    if [ -f "$work/demo.log" ]; then tail -n 50 "$work/demo.log" >&2; fi
    exit 1
fi
