const $=id=>document.getElementById(id),compress=document.body.dataset.compress==='true';
const ext={JPEG:'jpg',PNG:'png',WEBP:'webp',GIF:'gif',BMP:'bmp',TIFF:'tiff',ICO:'ico',AVIF:'avif',HEIC:'heic',JXL:'jxl'};
let outputBlob,file,worker,original,result,download,busy=false,seq=0;
const size=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
function show(after){$('preview').src=after?result:original;$('before').setAttribute('aria-pressed',!after);$('after').setAttribute('aria-pressed',after)}
function invalidate(){
 for(const url of [result,download])if(url)URL.revokeObjectURL(url);
 destination.textContent='';outputBlob=null;$('saveAs').hidden=true;result=download=null;$('save').hidden=$('tabs').hidden=true;$('save').removeAttribute('href');$('size').textContent=$('status').textContent='';
 if(original)show(false);
 const fmt=$('format').value;
 $('range').hidden=!['JPEG','WEBP','AVIF','JXL'].includes(fmt);$('value').textContent=$('quality').value+'%';$('dimensions').hidden=fmt==='ICO';
 $('hint').textContent=({JPEG:'Ideal for photos. Transparent areas become white.',PNG:'Keeps transparency and detail. Photos may be larger.',WEBP:'A good balance of detail and file size, with transparency support.',AVIF:'Compact photos with fine detail. Encoding may take longer.',JXL:'High image quality. Some apps cannot open JPEG XL.',HEIC:'Fixed quality. Transparent areas become white. Encoding can take longer.',GIF:'One frame with up to 256 colours.',ICO:'Fits the image within 256 × 256 pixels for an icon.',BMP:'Uncompressed bitmap. Transparent areas become white.',TIFF:'A single, high-detail image. Files can be large.'})[fmt];
}
function wait(on){busy=on;$('controls').disabled=$('pick').disabled=$('change').disabled=on}
function clear(){
 seq++;if(worker)worker.terminate();worker=null;wait(false);
 if(original)URL.revokeObjectURL(original);original=file=null;invalidate();$('file').value='';$('preview').removeAttribute('src');$('view').hidden=true;$('pick').hidden=false;
}
function fail(message){wait(false);if(worker)worker.terminate();worker=null;$('status').textContent=message}
async function run(inspect){
 if(busy)return;
 if(!file){$('file').click();return}
 invalidate();wait(true);const ticket=++seq;
 $('status').textContent=inspect?'Loading image tools and preparing preview…':compress?'Compressing image…':'Converting image…';
 try{
 if(!worker)worker=new Worker('/tools/image-worker.js',{type:'module'});
 worker.onerror=()=>fail('Processing stopped. Please try a smaller file or reload the page.');
 worker.onmessage=({data:r})=>{
 if(ticket!==seq)return;
 if(r.error){fail(r.error);if(inspect)file=null;return}
 wait(false);
 const url=URL.createObjectURL(new Blob([r.preview],{type:'image/png'}));
 if(inspect){
 original=url;show(false);$('pick').hidden=true;$('view').hidden=false;
 $('source').textContent=file.name+' · '+size(file.size)+' · '+r.width+' × '+r.height+' px';
 if(!compress&&r.input===$('format').value)$('format').value=r.input==='JPEG'?'PNG':'JPEG';
 invalidate();if(compress)run(false);else $('status').textContent='Ready to convert.';
 }else{
 result=url;show(true);$('tabs').hidden=false;
 const suffix=ext[r.format],bytes=r.data.byteLength,diff=(1-bytes/file.size)*100;
 outputBlob=new Blob([r.data],{type:'image/'+(r.format==='ICO'?'x-icon':r.format.toLowerCase())});
 download=URL.createObjectURL(outputBlob);
 $('saveAs').hidden=typeof window.showSaveFilePicker!=='function';
 $('save').href=download;$('save').download=file.name.replace(/\.[^.]+$/,'')+(compress?'-compressed':'-converted')+'.'+suffix;
 $('save').textContent='Download '+r.format+' · '+size(bytes);$('save').hidden=false;
 $('status').textContent=diff>0?(diff<.1?'Under 0.1':diff.toFixed(1))+'% smaller':diff===0?'Same file size':'Larger than the original'+(compress?'. Try lower quality or smaller dimensions.':'.');
 $('size').textContent=size(file.size)+' → '+size(bytes)+' · '+r.width+' × '+r.height+' px';
 }
 };
 const bytes=await file.arrayBuffer();if(ticket!==seq)return;
 worker.postMessage({bytes,inspect,format:inspect?null:$('format').value,quality:+$('quality').value,limit:+$('limit').value},[bytes]);
 }catch{fail('Unable to process this file. Please try again.')}
}
function choose(f){if(!f||busy)return;clear();if(!f.size||f.size>30*1024*1024){$('status').textContent='Choose a non-empty file up to 30 MB.';return}file=f;run(true)}
$('file').onchange=()=>choose($('file').files[0]);$('pick').onclick=$('change').onclick=()=>{$('file').value='';$('file').click()};
$('pick').ondragover=e=>{e.preventDefault();$('pick').classList.add('over')};$('pick').ondragleave=()=>$('pick').classList.remove('over');
$('pick').ondrop=e=>{e.preventDefault();$('pick').classList.remove('over');choose(e.dataTransfer.files[0])};
$('remove').onclick=clear;$('before').onclick=()=>show(false);$('after').onclick=()=>show(true);
$('run').onclick=()=>run(false);$('format').onchange=$('limit').onchange=$('quality').oninput=invalidate;
const picker=document.createElement('button');
picker.id='saveAs';picker.hidden=true;picker.textContent='Save as…';picker.style.marginTop='10px';$('save').after(picker);
const destination=document.createElement('small');destination.setAttribute('role','status');destination.style.marginTop='10px';picker.after(destination);
picker.onclick=async()=>{
 const blob=outputBlob,name=$('save').download;if(!blob)return;
 picker.disabled=true;
 try{
  const handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Image file',accept:{[blob.type]:['.'+name.split('.').pop()]}}]});
  const stream=await handle.createWritable();
  await stream.write(blob);await stream.close();
  if(blob===outputBlob)destination.textContent='Saved '+handle.name;
 }catch(e){if(e.name!=='AbortError'&&blob===outputBlob)destination.textContent='Unable to save here. Try Download instead.'}
 finally{picker.disabled=false}
};
invalidate();