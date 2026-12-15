(()=>{
 const root=document.querySelector(".portnav"),toggle=root.querySelector(".menuToggle"),menu=root.querySelector("nav"),dialog=document.querySelector(".searchBox"),search=root.querySelector(".searchToggle"),q=dialog.querySelector("input"),hits=dialog.querySelector(".searchHits");
 const portfolioHome=root.querySelector(".signature").href;
 const file=location.pathname.split("/").pop()||"index.html";
 for(const a of menu.querySelectorAll("a"))if(a.getAttribute("href")===file)a.setAttribute("aria-current","page");
 toggle.onclick=()=>toggle.setAttribute("aria-expanded",String(toggle.getAttribute("aria-expanded")!=="true"));
 root.addEventListener("keydown",e=>{if(e.key==="Escape"){toggle.setAttribute("aria-expanded","false");toggle.focus()}});
 function results(){
  const terms=q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const all=terms.length?portfolioSearch.filter(r=>terms.every(t=>r.join(" ").toLowerCase().includes(t))).sort((a,b)=>Number(b[0].toLowerCase().includes(terms.join(" ")))-Number(a[0].toLowerCase().includes(terms.join(" ")))):portfolioSearch.filter(r=>["Profile","Project Library","Selected Works","Labs & Simulations","Contact"].includes(r[0])&&r[2]==="Portfolio");
  hits.replaceChildren();dialog.querySelector(".searchCount").textContent=terms.length?all.length+" results":"Browse the portfolio";
  for(const [title,url,label] of all){const a=document.createElement("a"),small=document.createElement("small");a.href=new URL(url,portfolioHome).href;a.textContent=title;small.textContent=label;a.append(small);a.onclick=()=>dialog.close();hits.append(a)}
 }
 search.onclick=()=>{q.value="";results();dialog.showModal();q.focus()};
 dialog.querySelector(".searchClose").onclick=()=>dialog.close();q.oninput=results;
})();
document.querySelector(".searchBox").addEventListener("keydown",event=>{
 if(event.key==="Escape"){event.preventDefault();event.currentTarget.close()}
});
