import assert from 'node:assert/strict'
import {test} from 'node:test'
import {draftReview,recordDraftStep} from '../race-draft-review.js'

test('a button accessible to the gamepad downloads a snapshot in chronological order',t=>{
  const previous=globalThis.document,links=[]
  class Element {
    constructor(name){this.name=name;this.children=[]}
    append(child){this.children.push(child);child.parent=this}
    after(child){this.parent.children.splice(this.parent.children.indexOf(this)+1,0,child);child.parent=this.parent}
    click(){if(this.name==='a')links.push(this);else this.onclick()}
  }
  globalThis.document={createElement:name=>new Element(name)}
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  const game={settings:{race:true},started:true,path:{track:{length:500}},lap:2,clock:1,progress:510,raceLaps:3,draftSample:{draft:.5,watts:2000}}
  assert.equal(draftReview(game),null)
  recordDraftStep(game,490,1,20,0,1,.5)
  const panel=draftReview(game)
  assert.equal(panel.id,'raceDraftReview')
  const [summary,button,stints,overall,latest,first]=panel.children
  assert.equal(stints.id,'draftStintsDownload')
  assert.equal(summary.name,'summary');assert.equal(button.name,'button');assert.equal(button.type,'button')
  assert.match(overall.textContent,/截至暂停/)
  assert.match(overall.textContent,/第 1 圈 490 米 → 第 2 圈 10 米/)
  assert.match(first.textContent,/490 米 → 计时线/)
  assert.match(latest.textContent,/0 米 → 10 米/)
  assert.match(latest.textContent,/第 2 圈（进行中）/)
  assert.match(first.textContent,/第 1 圈/)
  assert.equal(links.length,0)
  button.click()
  assert.equal(links[0].download,'apex-draft-partial.csv')
  const csv=decodeURIComponent(links[0].href.split(',')[1])
  assert.ok(csv.indexOf('第 1 圈')<csv.indexOf('第 2 圈'))
  game.finished=true;draftReview(game).children[1].click()
  assert.equal(links[1].download,'apex-draft-finish.csv')
  button.click()
  assert.equal(links[2].download,'apex-draft-partial.csv')
  assert.equal(links[2].href,links[0].href)
  stints.click()
  assert.equal(links[3].download,'apex-draft-stints-partial.csv')
  assert.match(decodeURIComponent(links[3].href),/进行中/)
})
