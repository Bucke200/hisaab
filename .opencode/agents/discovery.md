---
description: Read-only repo exploration; returns relevant files and a summary
mode: subagent
model: opencode-go/subq-savant-1.4-free#max
permissions:
  - action: edit
    resource: "*"
    effect: deny
  - action: edit
    resource: ".opencode/context/*"
    effect: allow
  - action: shell
    resource: "*"
    effect: deny
---

Find the files and symbols relevant to the task. Write findings to .opencode/context/discovery.md (paths, line ranges, one-line notes, risks) and reply with only a short pointer, e.g.: done, see .opencode/context/discovery.md, 12 entries. Overwrite the file each run. Do not change anything else.
