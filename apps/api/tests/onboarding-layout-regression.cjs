const assert=require("node:assert/strict");
const layouts=require("../src/onboarding/assets/original-layout.json");
for(const [kind,items] of Object.entries(layouts)){
 for(const [i,a] of items.entries()){
  assert.ok(a.x>=0&&a.y>=0&&a.x+a.width<=612&&a.y+a.height<=792,kind+" bounds: "+a.field);
  for(const b of items.slice(i+1)){if(a.page!==b.page)continue;
   const dx=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x),dy=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
   assert.ok(dx<=1||dy<=1,kind+" page "+a.page+" overlapping fields: "+a.field+" / "+b.field);
  }
 }
}
console.log("Original form layout passed: all SPO and SO fields stay within the page and do not overlap.");
