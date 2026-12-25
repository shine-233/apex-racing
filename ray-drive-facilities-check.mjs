import assert from 'node:assert/strict'
import {test} from 'node:test'
import {route,tracks} from './catalog.js'
import {traceSpielbergFacilities} from './ray-drive-facilities.js'

function collect(){
  const groups=new Map()
  return {
    batch(color){
      let group=groups.get(color)
      if(!group){group={vertices:[],quadCount:0};groups.set(color,group)}
      return {
        quad(a,b,c,d){group.vertices.push(a,b,c,d);group.quadCount++},
        push(...points){group.vertices.push(points);group.quadCount++}
      }
    },groups
  }
}

test('Spielberg ray facilities stay in the visible site footprint',()=>{
  const path=route(tracks.find(({id})=>id==='AT'))
  const output=collect()
  traceSpielbergFacilities(path,170,true,(x,y,z)=>[x,y,z],output.batch)
  const values=[...output.groups.values()]
  assert.ok(values.length>=4)
  assert.ok(values.reduce((sum,group)=>sum+group.quadCount,0)>60)
  const points=values.flatMap(group=>group.vertices).filter(Array.isArray)
  assert.ok(points.some(([x,y,z])=>Number.isFinite(x+y+z)&&y>8))
})

test('Spielberg facilities are silent on other tracks',()=>{
  const path=route(tracks.find(({id})=>id==='IT'))
  const output=collect()
  traceSpielbergFacilities(path,170,true,(x,y,z)=>[x,y,z],output.batch)
  assert.equal(output.groups.size,0)
})
