import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { spawn } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import sharp from "sharp";

const origin = "http://127.0.0.1:" + Number(process.argv[2] || 3000);
const health = await fetch(origin+"/api",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"op":"health"}'});
assert.equal((await health.json()).mode, "Local emulators");
const dir=mkdtempSync(resolve(".tools","rtc-"));
const log=resolve(dir,"PrintPe/Data/direct.log");
const read=()=>{try{return readFileSync(log,"utf8")}catch{return ""}};
async function waitFor(pattern) {
  for(let i=0;i<100;i++){
    const text=read();
    if(text.includes("ERROR"))throw Error(text);
    if(pattern.test(text))return text;
    await sleep(600);
  }
  throw Error("Windows receiver timeout. "+read());
}
const receiver=spawn(resolve(process.argv[3]||"artifacts/desktop/PrintPe.exe"),["--test-direct"],{
  windowsHide:true,env:{...process.env,PRINTPE_DATA:dir,PRINTPE_URL:origin}
});
let browser,page;
try{
  const slug=(await waitFor(/^test-/)).split("\n")[0];
  browser=await chromium.launch({channel:"msedge",headless:true,args:["--disable-gpu"]});
  page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(75000);
  const ops=[];
  page.on("request",r=>{
    if(r.url()===origin+"/api"){
      const op=r.postDataJSON().op;
      ops.push(op);
      if(!ops.slice(0,-1).includes(op))console.log(op);
    }
  });
  await page.goto(origin+"/"+slug);
  const pdf=await PDFDocument.create();
  for(let i=0;i<3;i++)pdf.addPage().drawText("Generated direct transfer "+i);
  const png=await sharp({create:{width:900,height:750,channels:3,noise:{type:"gaussian",mean:128,sigma:36}}}).png().toBuffer();
  await page.locator("input[type=file]").setInputFiles([
    {name:"pages.pdf",mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())},
    {name:"blue.png",mimeType:"image/png",buffer:png}
  ]);
  await page.getByText("2. blue.png",{exact:false}).waitFor();
  await page.getByLabel("Copies").first().fill("2");
  await page.getByLabel("Sides").first().selectOption("long");
  await page.getByText("Order total · ₹14").waitFor();
  await page.getByRole("button",{name:"Review order"}).click();
  await page.getByRole("button",{name:"Submit order"}).click();
  await page.getByText("Pending approval").or(page.locator(".error[role=alert]")).first().waitFor();
  assert.ok(await page.getByText("Pending approval").count());
  assert.ok(ops.includes("offer") && ops.includes("submit") && !ops.includes("chunk"));
  await waitFor(/Rendered 2 documents/);
  await page.reload();
  await page.getByRole("button",{name:"Cancel order"}).click();
  await page.getByText("Cancelled",{exact:true}).waitFor();
  await waitFor(/PASS/);
  console.log("PASS WebRTC PDF and PNG, local rendering, tracking and deletion",png.length);
}catch(e){
  console.error(read(),await page?.locator("body").innerText().catch(()=>""));
  throw e;
}finally{
  await browser?.close();
  if(receiver.exitCode===null)receiver.kill();
}
