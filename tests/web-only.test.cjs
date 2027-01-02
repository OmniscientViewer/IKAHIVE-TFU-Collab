const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
test("website only: downloads, install UI and platform build are absent",()=>{
 for(const file of ["app","web/public/downloads","web/public/download.html","web/public/app-release.json","web/public/install-app.js","web/public/pager.html",".github/workflows/android-qa.yml"]) assert.equal(fs.existsSync(path.join(root,file)),false,file);
 const html=fs.readFileSync(path.join(root,"web/public/index.html"),"utf8");assert.doesNotMatch(html,/id="(?:install|download)-app"|install-guide|watch-qa/);
 const vercel=JSON.parse(fs.readFileSync(path.join(root,"web/vercel.json"),"utf8"));assert.ok(vercel.rewrites.some(x=>x.source==="/sync/tfu/archive-snapshot"));
});
