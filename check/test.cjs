const {chromium}=require("playwright"), assert=require("node:assert/strict"), {execFileSync}=require('child_process');
const pg=(sql)=>execFileSync('sudo',['-u','postgres','psql','-AtqX','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8'}).trim();
(async()=>{
const browser=await chromium.launch();
const base="https://legacylinks-git-preview-simulator-0d6bf1-calebthomasgs-projects.vercel.app";
async function screen(name,view,w,h){
 const page=await browser.newPage({viewport:{width:w,height:h}});
 page.on('pageerror',e=>console.error(e.message));
 page.setDefaultTimeout(8500);
 await page.exposeFunction('rpc',a=>{
 const args=['op','unit','token','entry','person','guardian'].map(k=>a[k]==null?'null':"'"+String(a[k]).replaceAll("'","''")+"'");
 return {data:JSON.parse(pg("begin;set local request.jwt.claim.sub='"+pg("select id from auth.users where email='"+name+"@example.invalid'")+"';set local role authenticated;select public.sim_registration("+args+");commit;"))}
 });
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<div id="root"></div>'}));
 await page.goto(base+view);
 await page.addStyleTag({path:'bundle.css'});
 await page.addScriptTag({path:'bundle.js'});
 return page
}
const admin=await screen('owner','/inventory',1280,850), click=(p,name)=>p.getByText(name,{exact:true}).click();
await admin.getByLabel("Inventory label").fill("Bench 02");
await click(admin,"Register Dinglehopper");await click(admin,"Prepare for activation");
let href=await admin.locator("article").filter({hasText:"Bench 02"}).getByText("Open simulator →").getAttribute("href");
const sim=await screen('owner',href,1280,850);
await click(sim,"Activate");
const qr=sim.getByRole('img'), url=await sim.getByText("Open phone setup ↗").getAttribute("href");
const png=require("pngjs").PNG.sync.read(await qr.screenshot());
assert.equal(require("jsqr")(new Uint8ClampedArray(png.data),png.width,png.height).data,url);
console.log("QR decoded");
const pin=(await sim.getByText(/^PIN /).innerText()).slice(4);
const phone=await screen('guest',url.slice(base.length),390,844);
await phone.getByLabel(/8-digit/).fill(pin);
await phone.getByText("River").click();
await phone.getByRole('checkbox').check();
await click(phone,"Link to my account");
await sim.getByText("Same code?").waitFor();
assert.equal(await phone.locator('strong.tracking-widest').innerText(),await sim.locator('strong.tracking-widest').innerText());
await click(sim,"Confirm link");
await sim.getByText("All linked!").waitFor();await phone.getByText('Dinglehopper linked').waitFor();
const devices=await screen('guest','/mine',390,844);
await devices.getByText("Assigned to River").first().waitFor();
await devices.getByText('Change assignment').first().click();
await click(devices,"Myself");await click(devices,"Save assignment");await devices.getByText("Simulator assignment saved.").waitFor();
assert.equal(await devices.getByText("Assigned to Myself").count(),2);
console.log("Browser handoff passed");
await browser.close()
})().catch(e=>{console.error(e.message.slice(0,300));process.exit(1)})