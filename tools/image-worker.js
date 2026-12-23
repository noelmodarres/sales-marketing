const root='https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.47/dist/';
let lib,heif;
async function init(){
 if(lib)return;
 const m=await import(root+'index.js');
 await m.initializeImageMagick(new URL(root+'x86/magick.wasm'));
 m.ResourceLimits.width=16000n;m.ResourceLimits.height=16000n;m.ResourceLimits.memory=480000000n;m.ResourceLimits.disk=0n;
 lib=m;
}
async function prepareHEIC(){
 if(heif)return;
 await import('https://cdn.jsdelivr.net/npm/elheif@0.1.0/pkg/elheif-wasm.js');
 const instance={};
 await new Promise(resolve=>{instance.onRuntimeInitialized=resolve;globalThis.__init__ELHEIF_MODULE(instance)});
 heif=instance;
}
function identify(bytes){
 const s=String.fromCharCode(...bytes.subarray(0,32));
 if(s.startsWith('\xff\xd8\xff'))return 'JPEG';
 if(s.startsWith('\x89PNG'))return 'PNG';
 if(s.startsWith('GIF8'))return 'GIF';
 if(s.startsWith('RIFF')&&s.slice(8,12)==='WEBP')return 'WEBP';
 if(s.startsWith('BM'))return 'BMP';
 if(/^(II\x2a\x00|MM\x00\x2a)/.test(s))return 'TIFF';
 if(s.startsWith('\x00\x00\x01\x00'))return 'ICO';
 if(s.startsWith('\xff\x0a')||s.slice(4,8)==='JXL ')return 'JXL';
 if(s.slice(4,8)==='ftyp'&&/avif|avis|heic|heix|hevc|hevx|mif1|msf1/.test(s))return /avif|avis/.test(s)?'AVIF':'HEIC';
 throw Error('Choose a supported still image. This file type was not recognised.');
}
function write(img,fmt){return img.write(fmt,data=>data.slice())}
function preview(img){
 return img.clone(c=>{if(Math.max(c.width,c.height)>900)c.resize(900,900);return write(c,'PNG')});
}
function processImage(bytes,{format,quality,limit,inspect}){
 const {ImageMagick,MagickReadSettings,AlphaAction,MagickColors}=lib;
 const input=identify(bytes),settings=new MagickReadSettings();settings.frameCount=1;settings.frameIndex=0;settings.format=input;
 return ImageMagick.read(bytes,settings,img=>{
  img.autoOrient();
  if(img.width*img.height>32000000)throw Error('Please choose an image under 32 megapixels.');
  if(inspect)return {input,width:img.width,height:img.height,preview:preview(img)};
  img.strip();
  if(format==='ICO')limit=256;
  if(limit&&Math.max(img.width,img.height)>limit)img.resize(limit,limit);
  if(['JPEG','HEIC','BMP'].includes(format)&&img.hasAlpha){img.backgroundColor=MagickColors.White;img.alpha(AlphaAction.Remove)}
  if(['JPEG','WEBP','AVIF','JXL'].includes(format))img.quality=quality;
  if(format==='PNG')img.quality=95;
  let data;
  if(format==='HEIC'){
   const rgba=img.getPixels(p=>p.toByteArray(0,0,img.width,img.height,'RGBA'));
   const enc=heif.jsEncodeImage(rgba,img.width,img.height);
   if(enc.err||!enc.data.length)throw Error('HEIC encoding failed. Try a smaller picture.');
   data=enc.data.slice();
  }else data=write(img,format);
  return {data,width:img.width,height:img.height,format};
 });
}
self.onmessage=async({data:job})=>{
 try{
  await init();
  if(job.format==='HEIC')await prepareHEIC();
  const res=processImage(new Uint8Array(job.bytes),job);
  if(res.data)res.preview=processImage(res.data,{inspect:true}).preview;
  self.postMessage(res,[res.preview.buffer,...(res.data?[res.data.buffer]:[])]);
 }catch(e){self.postMessage({error:/^(Please choose|Choose a supported|HEIC encoding)/.test(e.message)?e.message:!lib?'Could not load the image tools. Check your connection and retry.':'This image could not be processed. Try a smaller file or another format.'})}
};