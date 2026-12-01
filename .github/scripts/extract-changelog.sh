#!/usr/bin/env bash
# 從 CHANGELOG.md 擷取指定版本的段落（不含標題行），輸出到 stdout。
# 用法：extract-changelog.sh <version> [changelog-path]
#   version 可帶或不帶 v 前綴，例如 4.1.0 或 v4.1.0
# 找不到該版本或段落為空時以非零狀態結束。
set -euo pipefail

version="${1:?usage: extract-changelog.sh <version> [changelog-path]}"
version="${version#v}"
file="${2:-CHANGELOG.md}"

notes="$(awk -v header="## [${version}]" '
  # 下一個版本標題或底部的連結定義即為段落結尾
  found && (/^## \[/ || /^\[[^]]+\]: /) { exit }
  found { print; next }
  index($0, header) == 1 { found = 1 }
' "$file")"

# 去除前後空行
notes="$(printf '%s\n' "$notes" | sed -e '/./,$!d' | sed -e :a -e '/^\n*$/{$d;N;ba' -e '}')"

if [ -z "$notes" ]; then
  echo "CHANGELOG.md 中找不到版本 ${version} 的段落，或段落為空" >&2
  exit 1
fi

printf '%s\n' "$notes"
