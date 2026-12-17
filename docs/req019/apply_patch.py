import sys
s=open(sys.argv[1],encoding='utf-8').read()
a="    function pushUndoChanges_(changes) {"
assert s.count(a)==1
s=s.replace(a,"    function pushHistory_(changes) { pushUndoChanges_(changes); }\n\n"+a)
css="\n    /* [REQ-019] 칸 안 기호를 클릭 대상에서 제외 → 기호를 눌러도 더블클릭이 항상 같은 칸(td)에서 잡힘 */\n    .att-cell-click > * { pointer-events: none; }\n"
i=s.index('</style>'); s=s[:i]+css+s[i:]
open(sys.argv[2],'w',encoding='utf-8').write(s); print('ok')
