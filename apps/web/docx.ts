import { Unzip, UnzipInflate } from "fflate";
import { PDFDocument } from "pdf-lib";

// Extract only the document text. Never execute Office, load relationships or render markup.
function documentText(input:Uint8Array){
  const unsupported=()=>{throw Error("This DOCX needs its original formatting. Export it as PDF and try again.")};
  const parts:Uint8Array[]=[];
  let length=0, entries=0, found=false, ended=false;
  const zip=new Unzip(entry=>{
    if(++entries>600 || /vbaProject|^word\/(media|embeddings|header|footer|footnotes|endnotes)/i.test(entry.name)) unsupported();
    if(entry.name!=="word/document.xml") return;
    if(found || (entry.originalSize??0)>2000000) unsupported();
    found=true;
    entry.ondata=(err,chunk,final)=>{
      if(err || (length+=chunk.length)>2000000) unsupported();
      parts.push(chunk.slice());ended=final;
    };
    entry.start();
  });
  zip.register(UnzipInflate);
  for(let i=0;i<input.length;i+=1024)zip.push(input.subarray(i,i+1024),i+1024>=input.length);
  if(!ended)unsupported();
  const bytes=new Uint8Array(length);let cursor=0;
  for(const p of parts){bytes.set(p,cursor);cursor+=p.length}
  const xml=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))unsupported();
  const tree=new DOMParser().parseFromString(xml,"application/xml");
  if(tree.querySelector("parsererror") || tree.documentElement.localName!=="document")unsupported();
  const nodes=Array.from(tree.getElementsByTagName("*"));
  if(nodes.length>50000 || nodes.some(n=>["tbl","drawing","object","altChunk","fldSimple","instrText","del","numPr","pict","oMath","vanish"].includes(n.localName)))unsupported();
  let text="";
  for(const node of nodes){
    if(node.localName==="p")text+="\n";
    if(node.localName==="br"||node.localName==="cr")text+="\n";
    if(node.localName==="tab")text+="    ";
    if(node.localName==="t")text+=node.textContent;
  }
  if(!text.trim()||text.length>85000)unsupported();
  return text.slice(1);
}

export async function convert(file:File){
  if(file.size>8*1048576)throw Error("For text documents over 8 MB, export as PDF first.");
  const input=new Uint8Array(await file.arrayBuffer());
  const text=/\.docx$/i.test(file.name)?documentText(input):new TextDecoder("utf-8",{fatal:true}).decode(input);
  if(!text.trim()||text.length>85000)throw Error("Use a text document with 1–85,000 characters.");
  const pdf=await PDFDocument.create();
  const canvas=document.createElement("canvas");canvas.width=1240;canvas.height=1754;
  const ctx=canvas.getContext("2d")!;
  async function page(){
    if(pdf.getPageCount()>=40)throw Error("Conversion exceeds 40 pages. Export as PDF instead.");
    const img=await pdf.embedJpg(canvas.toDataURL("image/jpeg",.91));
    pdf.addPage([595,842]).drawImage(img,{x:0,y:0,width:595,height:842});
  }
  let y=0;
  function reset(){ctx.fillStyle="#fff";ctx.fillRect(0,0,1240,1754);ctx.fillStyle="#171717";ctx.font="25px sans-serif";y=120}
  reset();
  for(const para of text.replace(/\r/g,"").split("\n")){
    let line="",width=0;
    for(const ch of para+"\n"){
      const w=ctx.measureText(ch).width;
      if(ch==="\n"||width+w>1040){
        if(y>1650){await page();reset()}
        ctx.fillText(line,100,y,1040);y+=37;line="";width=0;
      }
      if(ch!=="\n"){line+=ch;width+=w}
    }
  }
  await page();
  return new File([new Uint8Array(await pdf.save())],file.name+".pdf",{type:"application/pdf"});
}
