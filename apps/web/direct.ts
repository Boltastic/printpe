import { api } from "./client";
import { local } from "./config";

const sleep = (ms:number) => new Promise(resolve => setTimeout(resolve,ms));
type Item = {file: File; key?: string};

export async function sendDirect(code:string, items:Item[], progress:(n:number)=>void) {
  if (!window.RTCPeerConnection) throw Error("Direct transfer needs a browser with WebRTC. Try Chrome or Edge.");
  const pc = new RTCPeerConnection({iceServers:local ? [] : [{urls:"stun:stun.l.google.com:19302"}]});
  const channel = pc.createDataChannel("printpe");
  const deadline = Date.now()+155000;
  let response = "", failed = false;
  channel.onmessage = e => {response = e.data};
  channel.onclose = channel.onerror = () => {failed=true};
  function check() {
    if (response==="invalid") throw Error("The counter could not validate or save the documents. Check your files and retry.");
    if (failed || pc.connectionState==="failed" || Date.now()>deadline)
      throw Error("Direct connection failed. Keep PrintPe open on the shop PC, try the same Wi-Fi and retry.");
  }
  try {
    let shop = "";
    for (const item of items) {
      const r = await api("begin",{code,size:item.file.size,mime:item.file.type});
      if (!r.direct) throw Error("The counter changed. Reload the shop.");
      item.key=r.key;
      shop=r.shop;
    }
    const key=items[0].key;
    await pc.setLocalDescription(await pc.createOffer());
    const until=Date.now()+5000;
    while(pc.iceGatheringState!=="complete" && Date.now()<until) await sleep(60);
    await api("offer",{shop,key,keys:items.map(i=>i.key),offer:pc.localDescription!.sdp});
    const connectBy=Date.now()+45000;
    while(!pc.remoteDescription) {
      check();
      if(Date.now()>connectBy) throw Error("No response from the counter. Check that PrintPe is open and retry.");
      await sleep(1500);
      const {answer}=await api("answerStatus",{shop,key});
      if(answer) await pc.setRemoteDescription({type:"answer",sdp:answer});
    }
    while(channel.readyState!=="open"){
      check();
      if(Date.now()>connectBy) throw Error("Cannot reach the counter directly. Try the same Wi-Fi and retry.");
      await sleep(80);
    }
    const total=items.reduce((n,i)=>n+i.file.size,0);
    let sent=0;
    for (const {file} of items) {
      const bytes=new Uint8Array(await file.arrayBuffer());
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
      channel.send(digest);
      for(let i=0;i<bytes.length;i+=16384){
        while(channel.bufferedAmount>524288){check();await sleep(20)}
        check();
        const block=bytes.subarray(i,i+16384);
        channel.send(block);
        sent+=block.length;
        progress(Math.min(99,Math.ceil(100*sent/total)));
      }
    }
    while(response!=="saved"){check(); await sleep(100)}
  } finally {pc.close()}
}
