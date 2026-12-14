// Shared local A4 renderer, extracted from the registered Business Builder.
export async function makeDaniniPdf({logo,title,sections,disclaimer,brand,de}){
  await logo.decode();
  const canvas=document.createElement('canvas');
  canvas.width=1488;canvas.height=2105;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Canvas unavailable');
  ctx.scale(canvas.width/595,canvas.height/842);
  const pages=[];
  let rows,y;
  function line(text,x,size,color,bold=false){
   ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
   rows.push({text,x,y,size,color,font:ctx.font});
  }
  function page(){
   rows=[];pages.push(rows);y=107;
   wrap(title.replace(/\s+/g,' '),16,'#102e46',true);y+=12;
  }
  function wrap(value,size,color,bold=false){
   const font=(bold?'bold ':'')+size+'px Arial, sans-serif';
   function emit(text){
    if(y>775)page();
    line(text,42,size,color,bold);y+=size+5;ctx.font=font;
   }
   ctx.font=font;
   for(const paragraph of String(value).replace(/\n{3,}/g,'\n\n').split(/\r?\n/)){
    let part='';
    for(const word of paragraph.split(/(\s+)/u)){
     if(part && ctx.measureText(part+word).width>510){emit(part.trimEnd());part=''}
     for(const ch of word){
      if(ctx.measureText(part+ch).width>510){emit(part);part=''}
      part+=ch;
     }
    }
    emit(part.trimEnd());
   }
  }
  page();
  sections.forEach(({heading,fields},i)=>{
   if(heading){
    if(y>615)page();
    line('0'+(i+1)+'   /   '+heading,42,14,'#006972',true);y+=26;
   }
   fields.forEach(({label,value})=>{
    if(y>748)page();
    if(label)wrap(label,10,'#486579',true);
    wrap(value||'—',11,'#132f43');y+=10;
   });
   y+=18;
  });
  if(disclaimer)wrap(disclaimer,9,'#496579');
  const enc=new TextEncoder(),chunks=[],offsets=[0];
  let length=0;
  function add(value){
   const bytes=typeof value==='string'?enc.encode(value):value;
   chunks.push(bytes);length+=bytes.length;
  }
  function object(id,body){
   offsets[id]=length;add(id+' 0 obj\n'+body+'\nendobj\n');
  }
  add('%PDF-1.7\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(4+i*3)+' 0 R').join(' ')+'] >>');
  object(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for(const [index,items] of pages.entries()){
   ctx.fillStyle='white';ctx.fillRect(0,0,595,842);
   ctx.save();ctx.translate(298,425);ctx.rotate(-0.57);ctx.textAlign='center';
   ctx.fillStyle='#eff4f6';ctx.font='bold 104px Arial';ctx.fillText('DANINI',0,0);ctx.restore();
   ctx.drawImage(logo,42,22,126,42);
   ctx.fillStyle='#006972';ctx.fillRect(42,75,511,1.5);ctx.fillRect(42,794,511,1);
   ctx.font='bold 10px Arial';ctx.textAlign='right';ctx.fillText(brand,553,49);
   ctx.fillText((de?'Seite ':'Strana ')+(index+1)+' / '+pages.length,553,815);
   ctx.textAlign='left';ctx.fillText('daninihub.com',42,815);
   const id=4+index*3;
   let stream='q 595 0 0 842 0 0 cm /PageImage Do Q\nBT /F 10 Tf 3 Tr 42 27 Td (DANINI) Tj 460 0 Td ('+(index+1)+' / '+pages.length+') Tj ET\n';
   for(const row of items){
    ctx.font=row.font;ctx.fillStyle=row.color;ctx.fillText(row.text,row.x,row.y,511);
    if(!row.text)continue;
    // UTF-16BE ActualText keeps Unicode text available to PDF extractors.
    let hex='FEFF';
    for(let n=0;n<row.text.length;n++)hex+=row.text.charCodeAt(n).toString(16).padStart(4,'0');
    stream+='/Span << /ActualText <'+hex+'> >> BDC BT /F '+row.size+' Tf 3 Tr '+row.x+' '+(842-row.y)+' Td (x) Tj ET EMC\n';
   }
   const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.95));
   if(!jpeg)throw new Error('PDF image unavailable');
   const bytes=new Uint8Array(await jpeg.arrayBuffer());
   object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> /XObject << /PageImage '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
   offsets[id+1]=length;
   add((id+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n');
   add(bytes);add('\nendstream\nendobj\n');
   object(id+2,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  }
  const xref=length;
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
 }

// The visible link is also a fallback on browsers that require a fresh tap.
export function offerDaniniPdf(pdf,{filename,status,de}){
   const url=URL.createObjectURL(pdf);
   const link=document.createElement('a');link.href=url;link.download=filename;
   link.textContent=de?'PDF erneut herunterladen':'Ponovo preuzmi PDF';
   status.replaceChildren(de?'PDF ist bereit. ':'PDF je spreman. ',link);
   link.click();setTimeout(()=>{URL.revokeObjectURL(url);if(link.isConnected)status.textContent=''},300000);
}
