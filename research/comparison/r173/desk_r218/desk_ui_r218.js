(function(){'use strict';
const $=id=>document.getElementById(id),base=$('base'),head=$('head'),consent=$('consent'),start=$('compare'),out=$('rows'),status=$('status'),summary=$('summary'),filter=$('filter');
const names={EXACT:'唯一相同文字行（未認證）',RISK_CHANGED:'相同錨點但風險提示改變',BASE_ONLY:'舊稿未配對（不是已修正）',HEAD_ONLY:'新稿未配對（不是已確認新增）',AMBIGUOUS:'重複文字行：人工核對，不配對',CROSS_LINE:'跨行候選：人工核對',PARTIAL:'涵蓋不完整：不得比較'};
let epoch=0,result=null,busy=false;
function controls(){start.disabled=busy||!consent.checked||!base.value.trim()||!head.value.trim();filter.disabled=!result;}
function invalidate(message){epoch++;result=null;busy=false;out.replaceChildren();summary.textContent='';status.textContent=message;controls();}
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;}
function side(label,item){const box=el('div',undefined,'side');box.append(el('h4',label));if(!item){box.append(el('p','沒有配對證據。','muted'));return box;}
 box.append(el('p',`第 ${item.line} 行｜UTF-16 欄 ${item.column}｜${item.tier}｜${item.reason}`,'muted'));
 if(!item.excerpt){box.append(el('p','跨行位置：請自行查看上方原稿。'));return box;}
 const pre=el('pre');if(item.clipped_before)pre.append('…');pre.append(item.excerpt.slice(0,item.mark_start),el('mark',item.excerpt.slice(item.mark_start,item.mark_end)),item.excerpt.slice(item.mark_end));if(item.clipped_after)pre.append('…');box.append(pre);return box;}
function render(){out.replaceChildren();if(!result)return;summary.textContent=`舊稿待審 ${result.base_count}｜新稿待審 ${result.head_count}｜未涵蓋 ${result.base_omitted} / ${result.head_omitted}`;
 const visible=result.rows.filter(x=>filter.value==='all'||x.kind!=='EXACT');
 for(const r of visible){const card=el('article',undefined,'card');card.dataset.kind=r.kind;card.append(el('h3',names[r.kind]));const cols=el('div',undefined,'two');cols.append(side('修改前',r.base),side('修改後',r.head));card.append(cols);out.append(card);}
 if(!visible.length)out.append(el('p','此篩選下無待核對項目；不代表翻譯品質合格。','muted'));
 status.textContent=result.partial?'涵蓋不完整：全部保留人工複核，不做配對。':result.attention?'需要人工核對未配對或歧義位置。':'無額外錨點警告；仍不代表候選身分或語言品質已驗證。';controls();}
for(const x of [base,head])x.addEventListener('input',()=>invalidate('內容已更動，請重新分析。'));
consent.addEventListener('change',()=>invalidate(consent.checked?'已允許本機比較，尚未分析。':'已撤銷本機比較，已清除分析結果。'));
filter.addEventListener('change',render);
$('clear').addEventListener('click',()=>{base.value='';head.value='';consent.checked=false;filter.value='attention';invalidate('已清除兩份原稿及分析結果。');});
$('demo').addEventListener('click',()=>{base.value='介面 menu。\n功能設定 menu。';head.value='餐廳 menu。\n功能設定 menu。';consent.checked=false;invalidate('已載入原創範例；請自行勾選同意後分析。');});
start.addEventListener('click',async()=>{
 if(start.disabled)return;const x=base.value,y=head.value;invalidate('本機分析中…');const current=epoch;busy=true;controls();
 try{const r=await window.TLSReviewDeskR218.compare(x,y);if(current!==epoch||!consent.checked||base.value!==x||head.value!==y)return;result=r;filter.value='attention';render();}
 catch(_){if(current===epoch)status.textContent='無法分析：請確認兩份非空 Markdown、UTF-8 64 KiB 上限與結構限制。';}
 finally{if(current===epoch){busy=false;controls();}}
});
controls();
})();
