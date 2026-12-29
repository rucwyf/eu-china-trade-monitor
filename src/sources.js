function link(raw,label){
 if(!raw)return esc(label);
 let url=String(raw).trim();
 if(/^[?#]/.test(url)){
  const base=location.protocol==='file:'?catalog.urls.site:location.href;
  url=new URL(url,base).href;
 }
 const caption=label&&label!==url?'<span class="sourceTitle">'+esc(label)+'</span>':'';
 return '<span class="sourceRef">'+caption+'<span class="sourceLine"><bdi class="sourceUrl" dir="ltr">'+esc(url)+'</bdi>'+
  '<button type="button" class="copyUrl" aria-label="复制链接 '+esc(label||url)+'" aria-live="polite">复制链接</button></span></span>';
}
for(const span of document.querySelectorAll('[data-source]')){
 const entry=catalog.sources[span.dataset.source];
 if(!entry)throw Error('Missing source '+span.dataset.source);
 span.outerHTML=link(...entry);
}
const feedback=new WeakMap();
async function copySource(button){
 const node=button.previousElementSibling;
 const url=node.textContent;
 let done=false;
 try{await navigator.clipboard.writeText(url);done=true}catch{
  // Some browsers only permit copying the current selection.
  const selection=window.getSelection();
  const range=document.createRange();range.selectNodeContents(node);
  selection.removeAllRanges();selection.addRange(range);
  try{done=document.execCommand('copy')}catch{}
  if(done)selection.removeAllRanges();
 }
 const message=done?'已复制':'已选中，请手动复制';
 button.textContent=message;
 button.setAttribute('aria-label',message);
 clearTimeout(feedback.get(button));
 feedback.set(button,setTimeout(()=>{
  button.textContent='复制链接';
  button.setAttribute('aria-label','复制链接 '+(button.closest('.sourceRef').querySelector('.sourceTitle')?.textContent||url));
 },2400));
}
document.addEventListener('click',e=>{
 const button=e.target.closest('.copyUrl');
 if(button){e.preventDefault();e.stopPropagation();copySource(button);return}
 if(e.target.closest('.sourceRef'))e.stopPropagation();
},true);