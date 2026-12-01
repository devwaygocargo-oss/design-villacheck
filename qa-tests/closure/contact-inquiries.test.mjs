import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {merchantFixture} from "./helpers/merchant-test-fixture.mjs";
import {openDatabase} from "../../server/database.mjs";
import {contactEvidenceMaxBytes, contactFieldLimits} from "../../server/contact-fields.mjs";
import {authorizeFixtureFinance} from "../phase2/finance-fixture.mjs";
import {safeReturn} from "../../server/oauth.mjs";
import {publicLoginHash, publicLoginReturn} from "../../server/public-login-return.mjs";
import {productionRequestAllowed} from "../../server/production-runtime.mjs";

test("contact inquiries preserve submitted text, old callback requests and reviewer-only visibility", async t => {
  const f = await merchantFixture();
  t.after(() => f.close());
  const legacy = {type: "USER", name: "Contact test", email: "contact@example.test", phone: ""};
  const inquiry = {subject: "สอบถามสถานะที่พัก", message: "ขอข้อมูลเพิ่มเติม\nสะดวกตอบทางอีเมล"};
  assert.deepEqual((await f.expect("/leads", {...legacy, ...inquiry})).body, {ok: true});
  await f.expect("/leads", {...legacy, type: "MERCHANT"});
  await f.expect("/leads", {...legacy, attachment: null});
  await f.expect("/leads", {...legacy, subject: "a".repeat(contactFieldLimits.subject), message: "ม".repeat(contactFieldLimits.message)});
  for (const invalid of [
    {subject: " ", message: "present"}, {subject: "present"}, {message: "present"},
    {...inquiry, subject: "a".repeat(contactFieldLimits.subject + 1)},
    {...inquiry, message: "ม".repeat(contactFieldLimits.message + 1)},
    {...inquiry, subject: "two\nlines"}, {...inquiry, message: {}},
  ]) await f.expect("/leads", {...legacy, ...invalid}, null, 400);

  await f.expect("/admin/leads", undefined, null, 401);
  const member = await f.login(f.other);
  const denied = await f.request("/admin/leads", undefined, member);
  assert.ok([401, 403].includes(denied.status));
  const admin = await f.login(f.admin);
  const {body: {leads}} = await f.expect("/admin/leads?search=contact%40example.test", undefined, admin);
  assert.equal(leads.length, 4);
  const item = leads.find(row => row.subject === inquiry.subject);
  assert.equal(item.message, inquiry.message);
  assert.equal(leads.find(row => row.type === "MERCHANT").message, "");
  await f.expect("/admin/leads/" + item.id, {status: "CONTACTED", notes: "Internal follow-up"}, admin);
  const found = (await f.expect("/admin/leads?search=" + encodeURIComponent(inquiry.subject), undefined, admin)).body.leads;
  assert.equal(found.length, 1);
  assert.equal(found[0].notes, "Internal follow-up");
  assert.equal(found[0].message, inquiry.message);
});

test("existing lead rows survive the SQLite upgrade and repeated startup", async () => {
  const temp = mkdtempSync(join(tmpdir(), "villa-contact-test-")), filename = join(temp, "legacy.sqlite");
  try {
    const legacy = new DatabaseSync(filename);
    legacy.exec(`CREATE TABLE leads (id TEXT PRIMARY KEY, user_id TEXT UNIQUE, type TEXT NOT NULL, name TEXT,
      email TEXT, phone TEXT, source TEXT, status TEXT DEFAULT 'NEW', notes TEXT DEFAULT '', created TEXT, updated TEXT);
      INSERT INTO leads(id,type,name,email,source,created,updated) VALUES('old','USER','Existing','old@example.test','CONTACT','past','past');`);
    legacy.close();
    for (let attempt = 0; attempt < 2; attempt++) {
      const upgraded = openDatabase(filename);
      try {
        const row = await upgraded.prepare("SELECT name, subject, message FROM leads WHERE id='old'").get();
        assert.deepEqual({...row}, {name: "Existing", subject: "", message: ""});
      } finally { await upgraded.close(); }
    }
  } finally { rmSync(temp, {recursive: true, force: true}); }
});

test("one private contact attachment is atomic, size/signature checked and only downloadable by finance", async t => {
  const f = await merchantFixture();
  t.after(() => f.close());
  const inquiry = {type:"USER",name:"Synthetic contact",email:"files@example.test",subject:"Attachment test",message:"Sample only"};
  const file = (type, bytes) => ({name:"synthetic",type,data:`data:${type};base64,${bytes.toString("base64")}`});
  const pdf = Buffer.alloc(contactEvidenceMaxBytes,32);
  pdf.write("%PDF-1.4\n");
  const accepted = [["application/pdf",pdf],["image/jpeg",Buffer.from([255,216,255,217])],["image/png",Buffer.from([137,80,78,71,13,10,26,10])]];
  for (const [type, bytes] of accepted)
    assert.deepEqual((await f.expect("/leads",{...inquiry,attachment:file(type,bytes)})).body,{ok:true});
  const limitPlusOne=Buffer.concat([pdf,Buffer.from(" ")]);
  await f.expect("/leads",{...inquiry,attachment:file("application/pdf",limitPlusOne)},null,413);
  await f.expect("/leads",{...inquiry,attachment:file("image/jpeg",Buffer.from("plain text"))},null,400);
  await f.expect("/leads",{...inquiry,attachment:{...file("image/png",accepted[2][1]),type:"image/jpeg"}},null,400);
  await f.expect("/leads",{...inquiry,attachments:[file("image/png",accepted[2][1])]},null,400);
  const valid={...inquiry,attachment:file("image/jpeg",accepted[1][1])};
  for(const headers of [{Origin:"https://other.example.test"},{}, {Origin:f.config.appUrl,"Sec-Fetch-Site":"cross-site"}]){
    const response=await fetch(f.base+"/api/leads",{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(valid)});
    assert.equal(response.status,403);
  }
  const admin=await f.login(f.admin);
  const reviewerList=async()=> (await f.expect("/admin/leads?search=files%40example.test",undefined,admin)).body.leads;
  const ordinary=await reviewerList();
  assert.equal(ordinary.length,3);
  assert.ok(ordinary.every(row=>row.message===inquiry.message&&!Object.hasOwn(row,"evidence_type")));
  const route=id=>"/admin/leads/"+id+"/evidence";
  for (const mode of ["PHASE1_PUBLIC","PRODUCTION","MEMBER_PREVIEW","PHASE1","PRELAUNCH"])
    assert.equal(productionRequestAllowed("GET","/api"+route(ordinary[0].id),mode),productionRequestAllowed("GET","/api/admin/leads",mode));
  await f.expect(route(ordinary[0].id),undefined,null,401);
  await f.expect(route(ordinary[0].id),undefined,admin,403);
  await f.expect("/public/villa-photo/"+ordinary[0].id,undefined,null,404);
  await authorizeFixtureFinance(f.db,f.admin);
  const finance=await reviewerList();
  for(const [type, bytes] of accepted) {
    const row=finance.find(item=>item.evidence_type===type);
    assert.ok(row);
    assert.ok(!Object.keys(row).some(key=>/^(bytes|url|data)$/i.test(key)));
    const res=await fetch(f.base+"/api"+route(row.id),{headers:{Cookie:admin.cookie,Origin:f.config.appUrl}});
    assert.equal(res.status,200);assert.equal(res.headers.get("content-type"),type);
    assert.match(res.headers.get("content-disposition"),/^attachment;/);assert.match(res.headers.get("cache-control"),/private, no-store/);
    assert.equal(res.headers.get("x-content-type-options"),"nosniff");
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(bytes));
  }
  await f.db.prepare("DELETE FROM system_settings WHERE key=?").run("finance_access:"+f.admin.id);
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM audits WHERE action='payment.contact_evidence.download' AND actor_id=?").get(f.admin.id)).n,3);
  await f.expect(route(ordinary[0].id),undefined,admin,403);
  await f.db.exec("CREATE UNIQUE INDEX contact_test_one_mime ON contact_inquiry_attachments(mime)");
  await f.expect("/leads",{...valid,subject:"Synthetic failed write"},null,500);
  assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM leads WHERE subject='Synthetic failed write'").get()).n,0);
  await f.db.exec("DROP INDEX contact_test_one_mime");
  await f.db.prepare("UPDATE rate_limits SET count=30").run();
  await f.expect("/leads",valid,null,429);
});

test("public login returns only to a fixed local activity with an optional property reference", () => {
  assert.deepEqual(publicLoginReturn("precheck:VC-TEST-1234"), {page: "user-precheck", item: "VC-TEST-1234"});
  assert.equal(publicLoginHash("precheck:"), "#page=user-precheck");
  assert.equal(safeReturn(publicLoginHash("VC-TEST-1234")), "#page=verify&item=VC-TEST-1234");
  assert.equal(safeReturn(publicLoginHash("precheck:VC-TEST-1234")), "#page=user-precheck&item=VC-TEST-1234");
  assert.equal(publicLoginHash("precheck:arbitrary text"), "#page=user-dashboard");
  assert.equal(safeReturn("#page=user-precheck&item=arbitrary"), "#page=user-dashboard");
});
