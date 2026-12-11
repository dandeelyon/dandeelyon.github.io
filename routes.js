function resolvePortfolioFragment(){
 const hash=location.hash.slice(1);
 const routes={lab:"labs.html",projects:"library.html",all:"library.html",matrix:"library.html",edition:"contact.html",credentials:"profile.html#credentials",influences:"profile.html#influences",publications:"profile.html#publications"};
 const dest=routes[hash]||(/^p\d{2}$/.test(hash)?"project.html?id="+hash.slice(1):/^(cash|allocation|muscat|weights|(?:cap|chapter)-.+)$/.test(hash)?"exhibits.html#"+hash:"");
 if(dest)location.replace(dest);
}
resolvePortfolioFragment();
window.addEventListener("hashchange",resolvePortfolioFragment);
