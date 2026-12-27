"use client";
import { useState } from "react";
import { ArrowUpRight, MapPin, Search } from "lucide-react";
import { api } from "../client";

type Shop = {slug:string;name:string;address:string;online:boolean};
export default function ShopSearch(){
  const [results,setResults]=useState<Shop[]>(), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  return <section id="find" className="wrap finder">
    <div className="sectionLabel">For customers</div>
    <h2>Find a print shop</h2>
    <p>Choose a shop to see its prices and send files from home.</p>
    <form onSubmit={async e=>{
      e.preventDefault();
      const f=new FormData(e.currentTarget);
      setBusy(true);setError("");setResults(undefined);
      try{setResults(await api("search",{query:f.get("query"),city:f.get("city")}))}
      catch(e:any){setError(e.message)}
      finally{setBusy(false)}
    }}>
      <label><Search size={19}/><input name="query" placeholder="Shop name or username" aria-label="Shop name or username" maxLength={120}/></label>
      <label><MapPin size={19}/><input name="city" autoComplete="address-level2" placeholder="City" aria-label="City" required maxLength={100}/></label>
      <button disabled={busy}>{busy?"Searching…":"Find shops"}</button>
    </form>
    <div aria-live="polite">
      {error && <p role="alert">{error}</p>}
      {results?.length===0 && <p>No matching shops. Check the city or search without a shop name.</p>}
      {results?.map(s=><a key={s.slug} href={"/"+s.slug}><span><b>{s.name}</b><small>{s.address}</small></span><strong className={s.online?"good":""}>{s.online?"Online":"Closed"}</strong><ArrowUpRight size={19}/></a>)}
    </div>
  </section>
}
