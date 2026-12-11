(()=>{
 const form=document.querySelector("#filters"),query=form.querySelector("#query"),field=form.querySelector("#field"),collection=form.querySelector("#collection"),tier=form.querySelector("#tier"),rows=[...document.querySelectorAll(".record")];
 function update(){
  const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);let count=0;
  for(const row of rows){
   const item=libraryFields[row.dataset.id],value=(field.value?item[field.value]:Object.values(item).join(" ")).toLowerCase();
   row.hidden=!terms.every(t=>value.includes(t))||!!collection.value&&!row.dataset.collections.split("|").includes(collection.value)||!!tier.value&&row.dataset.tier!==tier.value;
   if(!row.hidden)count++;
  }
  document.querySelector("#matches").textContent=count+" of "+rows.length+" projects"+(count?"":" · Try another term or clear filters.");
  document.querySelectorAll("[data-collection]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.collection===collection.value));
 }
 form.oninput=update;form.onsubmit=e=>e.preventDefault();form.onreset=()=>setTimeout(update);
 document.querySelectorAll("[data-collection]").forEach(b=>b.onclick=()=>{collection.value=b.dataset.collection;update();query.focus();document.querySelector("#index").scrollIntoView()});
 document.querySelector("#exportRecords").onclick=()=>{const ids=rows.filter(r=>!r.hidden).map(r=>r.dataset.id),data=[["ID","Project","Employer or setting","Method","Technology"],...ids.map(id=>{const r=libraryFields[id];return [id,r.project,r.employer,r.method,r.technology]})];const csv=data.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(",")).join("\r\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="portfolio-projects.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 update();
})();
