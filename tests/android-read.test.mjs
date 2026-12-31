import test from "node:test";
import assert from "node:assert/strict";
import { batches } from "../src/studio/android-read.ts";

test("resume and page changes share one Android utterance",()=>{
  const chunks=[...batches(["skip","start here","then continue","to the end."],1,6)];
  assert.equal(chunks.length,1);
  assert.equal(chunks[0].text.trim(),"here then continue to the end.");
  assert.deepEqual(chunks[0].spans.map(s=>[s.page,s.offset,s.start]),[[1,6,0],[2,0,5],[3,0,19]]);
});
test("long passages preserve every character and complete each page once",()=>{
  const pages=["One sentence. ".repeat(260),"a".repeat(1199)+"😀"+"b".repeat(1300),"Last."];
  const chunks=[...batches(pages,0,0)];
  assert.ok(chunks.length>3);
  const recovered=pages.map(()=>"");
  for(const {text,spans} of chunks){
    assert.ok(text.length<=1200 && text.isWellFormed());
    for(const span of spans) recovered[span.page]+=text.slice(span.start,span.end);
  }
  assert.deepEqual(recovered,pages);
  assert.deepEqual(chunks.flatMap(c=>c.spans.filter(s=>s.last).map(s=>s.page)),[0,1,2]);
});
