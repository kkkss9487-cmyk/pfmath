import sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8').read()
R=[
# A) 인쇄 맞춤: 화면 레이아웃으로 재던 zoom → 실제 인쇄 레이아웃에서 재서 표에 적용
("if(h>630){wraps[i].style.zoom=(630/h).toFixed(3);}}",
 "if(h>630){wraps[i].style.zoom=(630/h).toFixed(3);}}if(!window.__pfFitBound&&window.matchMedia){window.__pfFitBound=1;var mq=window.matchMedia('print');var fit=function(e){if(!e.matches)return;var ws=document.querySelectorAll('#printTwoWrap .p2-grid-wrap');for(var j=0;j<ws.length;j++){var g=ws[j],t=g.querySelector('.p2-table');if(!t)continue;g.style.zoom='1';t.style.zoom='1';var av=g.clientHeight,nd=t.scrollHeight;if(av>0&&nd>av+1)t.style.zoom=String(Math.floor(av/nd*1000)/1000);}};if(mq.addEventListener)mq.addEventListener('change',fit);else if(mq.addListener)mq.addListener(fit);}"),
# B) 개학 2개교 이하일 때 학교명 없이 '개학'만 찍히던 문제
("}else{rest=opens.concat(rest);}",
 "}else{rest=opens.map(function(x){var tt=String(x.title||\"\");return (x.school&&x.school!==\"공통\"&&tt.indexOf(x.school)<0)?Object.assign({},x,{title:tt+\" · \"+x.school}):x;}).concat(rest);}"),
# C) 모바일 점 색: 특강=파랑, PF 전체평가=골드 (막대 색과 통일)
('function evDotColor(ev){if(ev.kind==="prep")return "#ea580c";',
 'function evDotColor(ev){var _t=String(ev.title||"");if(_t.indexOf("전체평가")>=0)return "#eab308";if(ev.kind==="acad"&&_t.indexOf("특강")>=0)return "#2563eb";if(ev.kind==="prep")return "#ea580c";'),
]
for a,b in R:
    n=s.count(a); assert n==1,(n,a[:50]); s=s.replace(a,b)
css=open(sys.argv[3],encoding='utf-8').read()
i=s.index('</style>'); s=s[:i]+css+s[i:]
open(dst,'w',encoding='utf-8').write(s); print('ok')
