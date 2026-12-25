import * as T from 'three'
import {roadPatterns} from './roadTyre.js'
import {finishMoisture} from './vehicle-finish.js'
import {restPanelGeometry} from './rival-panels.js'

export const reflectionHullLimit=6
// Metres from the camera. Keep the culling and shader fade distances paired.
const hullReach=36,hullReduction=4
const localPoint=new T.Vector3(),identity=new T.Matrix4()
const identityTint=new T.Color(1,1,1)
const lightBounds=Array.from({length:3},()=>new T.Box3())
const lampSpan=new Int32Array(322)
const barCoverage=new Uint32Array(64)
const ringBounds=[new T.Box3(),new T.Box3()]
const tailPositions=new WeakMap()
const headPositions=new WeakMap()
const envelopes=new WeakMap()
const probeEnvelopes=new WeakMap()
const brakeColors=new Set([0xd41020,0xff3611,0xb40916])
const hoodSlope=.26,deckSlope=.17,windowSlope=.3
const rimSize=256,rimScale=.45,rimRaster=rimSize*3
const castingWidth=160,castingHeight=80,castingScale=100
const lampColumns=96,lampRows=32
const deckColumns=65,deckCenter=32,deckStep=.025
// The last 32 rows of the green channel are free of caliper and spoke data.
const deckStart=4*lampColumns,centerLampTile=5
const glazingStart=(centerLampTile+1)*lampColumns,paneRows=32,sideColumns=128,endColumns=96
const filmColumns=32,filmRows=192,filmTop=16,filmInfo=deckStart+deckColumns
const exposureInfo=filmInfo+7
const wheelInfoRow=rimSize-lampRows+2
const dentColumns=24,dentRows=16,dentHeight=1.28

function rasterTriangle(mask,width,rows,left,top,right,bottom,corner,height,firstColumn=0,lastColumn=width-1){
  const start=Math.max(0,Math.ceil(Math.min(top,bottom,height))),end=Math.min(rows-1,Math.floor(Math.max(top,bottom,height)))
  if(!(start<=end))return
  const slopeAB=(right-left)/(bottom-top),slopeBC=(corner-right)/(height-bottom),slopeCA=(left-corner)/(top-height)
  for(let row=start;row<=end;row++){
    const acrossAB=(row<top)!==(row<bottom),acrossBC=(row<bottom)!==(row<height)
    if(!acrossAB&&!acrossBC)continue
    const startEdge=acrossAB?left+slopeAB*(row-top):right+slopeBC*(row-bottom)
    const endEdge=acrossBC&&acrossAB?right+slopeBC*(row-bottom):corner+slopeCA*(row-height)
    const begin=Math.max(firstColumn,Math.ceil(Math.min(startEdge,endEdge))),finish=Math.min(lastColumn,Math.floor(Math.max(startEdge,endEdge)))
    for(let column=begin;column<=finish;column++)mask[row*width+column]=1
  }
}

function projectFaces(parts,scratch,width,rows,scale,lamp=null,front=false,casting=null,recessed=false){
  const {mask,point}=scratch,center=(width-1)*.5
  mask.fill(0,0,width*rows)
  for(const {geometry,matrix} of parts){
    const position=geometry.attributes.position,indices=geometry.index?.array
    const edge=lamp?lampEdge(position,matrix,front)*(front?.65:recessed?.55:.72):0
    if(scratch.depths.length<position.count)scratch.depths=new Float32Array(position.count)
    if(scratch.projected.length<position.count*2)scratch.projected=new Float32Array(position.count*2)
    const {projected,depths,polygon}=scratch
    for(let vertex=0;vertex<position.count;vertex++){
      point.fromBufferAttribute(position,vertex).applyMatrix4(matrix)
      if(lamp){
        projected[2*vertex]=width*.5*(1+(point.x-lamp.x)/lamp.w)-.5
        depths[vertex]=(point.z-edge)*(front?-1:1)
        projected[2*vertex+1]=rows*.5-.5+(point.y-lamp.y)*scale
      }else if(casting){
        projected[2*vertex]=center+point.y*scale
        projected[2*vertex+1]=point.z*casting.direction*scale-rows*.5-.5
        depths[vertex]=(point.x*scratch.side-casting.plane)*casting.face
      }else{
        projected[2*vertex]=center+point.y*scale
        projected[2*vertex+1]=center+point.z*scale
        depths[vertex]=point.x*scratch.side
      }
    }
    const count=indices?.length??position.count
    for(let index=0;index<count;index+=3){
      const first=2*(indices?indices[index]:index),second=2*(indices?indices[index+1]:index+1),third=2*(indices?indices[index+2]:index+2)
      const left=projected[first],top=projected[first+1]
      const right=projected[second],bottom=projected[second+1]
      const corner=projected[third],height=projected[third+1]
      if(!lamp&&!casting){
        const across=(left+right+corner)/3-center,vertical=(top+bottom+height)/3-center
        const reach=(across*across+vertical*vertical)/(width*width*rimScale*rimScale)
        if(reach>.42*.42&&reach<.84*.84){
          const depth=(depths[first/2]+depths[second/2]+depths[third/2])/3
          const area=Math.abs((right-left)*(height-top)-(corner-left)*(bottom-top))
          scratch.depthBins[T.MathUtils.clamp(Math.round(depth*500)+128,0,255)]+=area
          scratch.spokeArea+=area
        }
      }
      if(!lamp&&!casting||depths[first/2]>=0&&depths[second/2]>=0&&depths[third/2]>=0){
        rasterTriangle(mask,width,rows,left,top,right,bottom,corner,height)
        continue
      }
      if(depths[first/2]<0&&depths[second/2]<0&&depths[third/2]<0)continue
      let current=third,length=0
      for(let side=0;side<3;side++){
        const next=side===0?first:side===1?second:third,currentDepth=depths[current/2],nextDepth=depths[next/2]
        if((currentDepth>=0)!==(nextDepth>=0)){
          const ratio=currentDepth/(currentDepth-nextDepth)
          polygon[length++]=T.MathUtils.lerp(projected[current],projected[next],ratio)
          polygon[length++]=T.MathUtils.lerp(projected[current+1],projected[next+1],ratio)
        }
        if(nextDepth>=0){polygon[length++]=projected[next];polygon[length++]=projected[next+1]}
        current=next
      }
      for(let cursor=4;cursor<length;cursor+=2)rasterTriangle(mask,width,rows,polygon[0],polygon[1],polygon[cursor-2],polygon[cursor-1],polygon[cursor],polygon[cursor+1])
    }
  }
}

function projectLens(group,slot,scratch,data,stride,origin,front){
  const lamp=group.lamps[slot],height=group.heights.getComponent(slot)
  const enabled=lamp.w&&height&&group.profiles[slot].w>0
  const {mask,counts}=scratch,width=lampColumns*4,rows=lampRows*4
  let contrast=0,changed=false
  if(enabled){
    projectFaces(group.parts,scratch,width,rows,rows*.5/height,lamp,front,null,!front&&slot===1&&group.upperCut>0)
    let covered=0
    for(let row=0;row<lampRows;row++)for(let column=0;column<lampColumns;column++){
      const source=4*(row*width+column)
      let alpha=0
      for(let line=source;line<source+4*width;line+=width)alpha+=mask[line]+mask[line+1]+mask[line+2]+mask[line+3]
      counts[row*lampColumns+column]=alpha
      covered+=alpha
    }
    contrast=T.MathUtils.smoothstep(covered/(width*rows),.015,.11)
  }
  for(let row=0;row<lampRows;row++)for(let column=0;column<lampColumns;column++){
    const index=origin+2*((rimSize-lampRows+row)*stride+column)+1
    const alpha=counts[row*lampColumns+column]
    const value=Math.round((16-alpha)*255/16*contrast)
    if(data[index]!==value){data[index]=value;changed=true}
  }
  return changed
}

function projectLamps(hull,vehicle,scratch,atlas){
  const {rear,front}=hull,{width,data}=atlas.image
  const origin=2*rimSize*vehicle*width
  const row=(vehicle+1)*rimSize-lampRows,region=scratch.region
  for(const tile of [0,1,2,3,centerLampTile]){
    const head=tile===2||tile===3,group=head?front:rear
    if((head?hull.frontRevision:hull.rearRevision)===group.revision)continue
    const slot=head?tile-2:tile===centerLampTile?1:tile*2
    const column=tile*lampColumns
    if(projectLens(group,slot,scratch,data,width,origin+2*column,head)){
      includeTile(region,column,row,lampColumns,lampRows)
    }
  }
  if(rear.upperCut&&(!hull.deckReady||hull.rearRevision!==rear.revision)&&projectDeck(hull,scratch,data,width,origin)){
    includeTile(region,deckStart,row,deckColumns,2)
  }
  const exposureIndex=2*(row*width+exposureInfo)+1
  for(let slot=0;slot<5;slot++){
    const index=exposureIndex+2*slot
    const exposure=slot<3?rear.exposure.getComponent(slot):front.restExposure.getComponent(slot-3)
    const live=slot<3?1:front.exposure.getComponent(slot-3)
    const value=slot<3?Math.round(255*(1-exposure)):Math.round(128*T.MathUtils.clamp(exposure/Math.max(live,.001),0,1.99))
    if(data[index]!==value){data[index]=value;includeTile(region,exposureInfo+slot,row,1,1)}
  }
  hull.rearRevision=rear.revision
  hull.frontRevision=front.revision
}

function includeTile(region,x,y,width,height){
  region.min.x=Math.min(region.min.x,x)
  region.min.y=Math.min(region.min.y,y)
  region.max.x=Math.max(region.max.x,x+width)
  region.max.y=Math.max(region.max.y,y+height)
}

function uploadChanges(renderer,atlas,regions,firstRow){
  let last=regions.length-1
  while(last>=0&&regions[last].isEmpty())last--
  if(last<0)return
  if(!renderer){
    atlas.needsUpdate=true
    return
  }
  // The first bind (also after context recovery) uploads every updated byte already.
  // Avoid both a duplicate transfer and allocating that first texture without mipmaps.
  const texture=renderer.properties?.get(atlas)
  if(texture&&texture.__version!==atlas.version)return
  try{
    for(let index=0;index<=last;index++){
      const region=regions[index]
      if(region.isEmpty())continue
      // Dirty boxes are in full CPU atlas coordinates and reset before the next update.
      region.min.y-=firstRow
      region.max.y-=firstRow
      // Three regenerates the entire mip chain after every level-zero copy by default.
      atlas.generateMipmaps=index===last
      renderer.copyTextureToTexture(atlas,atlas,region,region.min)
    }
  }catch(error){
    atlas.needsUpdate=true
    throw error
  }finally{
    atlas.generateMipmaps=true
  }
}

// Project each pane separately so opposite windows do not fill one another's cutouts.
function projectGlazing(hull,vehicle,scratch,atlas){
  const glass=hull.glass
  if(!glass)return
  // The base silhouette follows the live bounds. Only sample the changing vertices
  // for deformed panels so a small deck adjustment does not rewrite the rear pane.
  const {box,mesh}=glass,{position}=mesh.geometry.attributes
  const displaced=!!mesh.geometry.attributes.panelRest
  if(glass.projectedVertices===position&&glass.projectedIndices===glass.indices&&glass.projectedIndexVersion===glass.indexVersion&&
    glass.projectedMatrix.equals(mesh.matrix)&&glass.displaced===displaced&&(!displaced||glass.revision===glass.projectedRevision)&&
    glass.first===hull.low.z&&glass.last===hull.high.z)return
  glass.projectedVertices=position
  glass.projectedIndices=glass.indices
  glass.projectedIndexVersion=glass.indexVersion
  glass.projectedMatrix??=new T.Matrix4()
  glass.projectedMatrix.copy(mesh.matrix)
  glass.displaced=displaced
  glass.first=hull.low.z;glass.last=hull.high.z
  glass.projectedRevision=glass.revision
  glass.paneMask=0
  const minY=Math.round(box.min.y*125)*.008,maxY=Math.round(box.max.y*125)*.008
  const span=hull.high.z-hull.low.z,width=Math.round((box.max.x-box.min.x)*100)*.01
  if(maxY-minY<.11||span<.4||width<.35)return
  const stride=2*(2*sideColumns+2*endColumns),rows=2*paneRows
  const mask=scratch.panes??=new Uint8Array(stride*rows)
  mask.fill(0)
  const a=scratch.a??=new T.Vector3(),b=scratch.b??=new T.Vector3(),c=scratch.c??=new T.Vector3()
  const indices=mesh.geometry.index?.array,count=indices?.length??position.count
  const direct=directLampPoints(position,mesh.matrix)
  const yScale=rows/(maxY-minY),zScale=2*sideColumns/span,xScale=2*endColumns/width
  const centerZ=(box.min.z+box.max.z)*.5
  for(let i=0;i<count;i+=3){
    a.copy(lampPoint(direct,position,indices?indices[i]:i,mesh.matrix))
    b.copy(lampPoint(direct,position,indices?indices[i+1]:i+1,mesh.matrix))
    c.copy(lampPoint(direct,position,indices?indices[i+2]:i+2,mesh.matrix))
    const across=a.x+b.x+c.x
    const normalX=(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y)
    const normalZ=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
    const side=Math.abs(across)>width*.78&&Math.abs(normalX)>Math.abs(normalZ)
    const origin=side?(across>0?2*sideColumns:0):4*sideColumns+(a.z+b.z+c.z>3*centerZ?2*endColumns:0)
    const scale=side?zScale:xScale,base=origin-.5-(side?hull.low.z:-width*.5)*scale
    rasterTriangle(mask,stride,rows,
      base+(side?a.z:a.x)*scale,(a.y-minY)*yScale-.5,
      base+(side?b.z:b.x)*scale,(b.y-minY)*yScale-.5,
      base+(side?c.z:c.x)*scale,(c.y-minY)*yScale-.5,origin,origin+2*(side?sideColumns:endColumns)-1)
  }
  const {data,width:atlasWidth}=atlas.image,row=(vehicle+1)*rimSize-paneRows
  let offset=0
  for(let pane=0;pane<4;pane++){
    const columns=pane<2?sideColumns:endColumns
    let coverage=0,changed=false
    for(let y=0;y<paneRows;y++)for(let x=0;x<columns;x++){
      const source=2*(y*stride+offset+x)
      const alpha=mask[source]+mask[source+1]+mask[source+stride]+mask[source+stride+1]
      coverage+=alpha
      const index=2*((row+y)*atlasWidth+glazingStart+offset+x)+1
      const value=Math.round(alpha*255/4)
      if(data[index]!==value){data[index]=value;changed=true}
    }
    if(coverage>columns*paneRows*.12)glass.paneMask|=1<<pane
    if(changed)includeTile(scratch.region,glazingStart+offset,row,columns,paneRows)
    offset+=columns
  }
}

// Four body faces fit under the deck and lamp metadata. Track the displacement of
// painted vertices so a second collision can extend a dent without erasing the first.
function projectDents(hull,vehicle,scratch,atlas){
  const panel=hull.paintRegion
  if(!panel)return
  const {position,panelRest}=panel.mesh.geometry.attributes
  if(panel.dentRevision===panel.revision&&panel.dentRest===panelRest)return
  panel.dentRevision=panel.revision
  panel.dentRest=panelRest
  const active=panelRest&&panelRest!==position&&panelRest.count===position.count
  if(!active&&!hull.dented)return
  const stride=dentColumns*4
  const dents=scratch.dents??=new Uint8Array(stride*dentRows)
  dents.fill(0)
  if(active){
    const xScale=dentColumns/(hull.high.x-hull.low.x),zScale=dentColumns/(hull.high.z-hull.low.z)
    const direct=directLampPoints(position,panel.mesh.matrix),rest=directLampPoints(panelRest,panel.mesh.matrix)
    const original=scratch.original??=new T.Vector3()
    for(let vertex=0;vertex<position.count;vertex++){
      original.copy(lampPoint(rest,panelRest,vertex,panel.mesh.matrix))
      const point=lampPoint(direct,position,vertex,panel.mesh.matrix)
      const row=Math.floor(point.y*dentRows/dentHeight)
      if(row<0||row>=dentRows)continue
      const side=(Math.abs(original.x)-Math.abs(point.x))/.14
      const end=(Math.abs(original.z)-Math.abs(point.z))/.235
      const across=Math.min(dentColumns-1,Math.floor((point.x-hull.low.x)*xScale))
      const along=Math.min(dentColumns-1,Math.floor((point.z-hull.low.z)*zScale))
      if(side>.07){
        const index=row*stride+(point.x>0?dentColumns:0)+along
        dents[index]=Math.max(dents[index],Math.min(255,Math.round(side*255)))
      }
      if(end>.07){
        const index=row*stride+(point.z>0?3:2)*dentColumns+across
        dents[index]=Math.max(dents[index],Math.min(255,Math.round(end*255)))
      }
    }
  }
  const {data,width}=atlas.image,top=(vehicle+1)*rimSize-dentRows
  let changed=false
  hull.dented=false
  for(let row=0;row<dentRows;row++)for(let column=0;column<stride;column++){
    const slot=row*stride+column,x=column%dentColumns
    const left=x?dents[slot-1]:0,right=x<dentColumns-1?dents[slot+1]:0
    const below=row?dents[slot-stride]:0,above=row<dentRows-1?dents[slot+stride]:0
    const value=Math.round((4*dents[slot]+left+right+below+above)/8)
    if(value)hull.dented=true
    const index=2*((top+row)*width+deckStart+column)+1
    if(data[index]!==value){data[index]=value;changed=true}
  }
  if(changed)includeTile(scratch.region,deckStart,top,stride,dentRows)
}

// Side graphics occupy the narrow strip to the left of each front brake casting.
function projectFilm(hull,vehicle,scratch,atlas){
  const film=hull.film
  if(!film)return
  const {mesh}=film
  const tint=linearRGB(mesh.material.color)
  const reshaped=regionChanged(mesh,film)
  if(!reshaped&&film.tint===tint)return
  const {data,width}=atlas.image,row=vehicle*rimSize+filmTop
  const infoRow=(vehicle+1)*rimSize-lampRows
  const info=2*(infoRow*width+filmInfo)+1
  if(film.tint!==tint){
    film.tint=tint
    for(let i=0;i<3;i++){
      const value=(tint>>>(8*i))&255,index=info+2*(4+i)
      if(data[index]===value)continue
      data[index]=value
      includeTile(scratch.region,filmInfo+4+i,infoRow,1,1)
    }
  }
  if(!reshaped)return
  const {position}=mesh.geometry.attributes,indices=mesh.geometry.index?.array
  recordRegion(mesh,film)
  const direct=directLampPoints(position,mesh.matrix),bounds=film.bounds.makeEmpty()
  for(let i=0;i<position.count;i++)bounds.expandByPoint(lampPoint(direct,position,i,mesh.matrix))
  const height=bounds.max.y-bounds.min.y,length=bounds.max.z-bounds.min.z
  if(height<.01||length<.02){bounds.makeEmpty();return}
  const columns=filmColumns*3,rows=filmRows*3,stride=columns*2
  const mask=scratch.film??=new Uint8Array(stride*rows)
  mask.fill(0)
  const points=scratch.filmPoints??=new Float32Array(6)
  for(let i=0;i<(indices?.length??position.count);i+=3){
    let across=0
    for(let corner=0;corner<3;corner++){
      const point=lampPoint(direct,position,indices?indices[i+corner]:i+corner,mesh.matrix)
      across+=point.x
      points[2*corner]=(point.y-bounds.min.y)*columns/height-.5
      points[2*corner+1]=(point.z-bounds.min.z)*rows/length-.5
    }
    const origin=across>0?columns:0
    rasterTriangle(mask,stride,rows,points[0]+origin,points[1],points[2]+origin,points[3],points[4]+origin,points[5],origin,origin+columns-1)
  }
  // One byte per component in the unused gap immediately following the deck profile.
  const values=[bounds.min.y*500,bounds.max.y*500,(bounds.min.z+2)*60,(bounds.max.z+2)*60]
  for(let i=0;i<values.length;i++){
    const value=T.MathUtils.clamp(Math.round(values[i]),0,255)
    if(data[info+2*i]!==value){
      data[info+2*i]=value
      includeTile(scratch.region,filmInfo+i,infoRow,1,1)
    }
  }
  for(let side=0;side<2;side++){
    const column=side*2*rimSize
    let changed=false
    for(let y=0;y<filmRows;y++)for(let x=0;x<filmColumns;x++){
      const source=3*(y*stride+x)+side*columns
      let alpha=0
      for(let line=source;line<source+stride*3;line+=stride)alpha+=mask[line]+mask[line+1]+mask[line+2]
      const index=2*((row+y)*width+column+x)+1,value=Math.round(alpha*255/9)
      if(data[index]!==value){data[index]=value;changed=true}
    }
    if(changed)includeTile(film.regions[side],column,row,filmColumns,filmRows)
  }
}

function projectCasting(wheel,scratch,data,stride,origin){
  const pivot=wheel.axle.parent,fit=pivot.userData.brakeFit
  const casting={plane:fit.plane-fit.thickness*.5,direction:pivot.position.z<0?1:-1,face:1}
  const {mask}=scratch,width=castingWidth*2
  for(const face of [1,-1]){
    casting.face=face
    projectFaces([wheel.caliper],scratch,width,castingHeight*2,castingScale*2/fit.rotor,null,false,casting)
    const offset=origin+2*((face>0?16:144)*stride+48)+1
    for(let row=0;row<castingHeight;row++)for(let column=0;column<castingWidth;column++){
      const source=2*(row*width+column)
      const alpha=mask[source]+mask[source+1]+mask[source+width]+mask[source+width+1]
      data[offset+2*(row*stride+column)]=Math.round(alpha*255/4)
    }
  }
}

function projectRim(wheel,scratch,data,stride,origin){
  const size=rimRaster,scale=size*rimScale/wheel.rim
  const {mask,occupied,samples,rings}=scratch
  scratch.side=Math.sign(wheel.axle.parent.position.x)
  scratch.depthBins.fill(0)
  scratch.spokeArea=0
  projectFaces(wheel.faces,scratch,size,size,scale)
  occupied.fill(0)
  for(let row=0;row<rimSize;row++)for(let column=0;column<rimSize;column++){
    const index=origin+2*(row*stride+column),source=3*(row*size+column)
    const middle=source+size,last=middle+size
    const alpha=mask[source]+mask[source+1]+mask[source+2]
      +mask[middle]+mask[middle+1]+mask[middle+2]
      +mask[last]+mask[last+1]+mask[last+2]
    data[index]=Math.round(alpha*255/9)
    occupied[rings[row*rimSize+column]]+=data[index]
  }
  for(let ring=0;ring<rimSize;ring++)if(samples[ring])occupied[ring]=Math.round(occupied[ring]/samples[ring])
  for(let row=rimSize/2-16;row<rimSize/2+16;row++)for(let column=rimSize/2-16;column<rimSize;column++){
    data[origin+2*(row*stride+column)+1]=occupied[rings[row*rimSize+column]]
  }
  const {brakeFit}=wheel.axle.parent.userData
  if(!wheel.rotor||!Number.isFinite(brakeFit?.plane))return
  const side=scratch.side
  const encode=distance=>T.MathUtils.clamp(Math.round(distance*500)+128,0,255)
  data[origin]=encode(brakeFit.plane)
  data[origin+1]=encode(brakeFit.plane-(brakeFit.thickness??0))
  if(brakeFit.hub){
    data[origin+7]=Math.round(brakeFit.hub.inner*1000)
    data[origin+8]=Math.round(brakeFit.hub.outer*1000)
    data[origin+9]=encode(brakeFit.hub.plane)
  }
  let cumulative=0
  data[origin+5]=T.MathUtils.clamp(Math.round((brakeFit.barrel??wheel.rim-.017)*1000)-100,0,255)
  for(let bin=0;bin<scratch.depthBins.length;bin++){
    const area=scratch.depthBins[bin]
    if(area<=0)continue
    cumulative+=area
    if(!data[origin+6]&&cumulative>=scratch.spokeArea*.2)data[origin+6]=Math.max(bin,data[origin])
    if(cumulative>=scratch.spokeArea*.8){data[origin+4]=bin;break}
  }
  if(wheel.caliper){
    const {caliper}=wheel
    if(!caliper.geometry.boundingBox)caliper.geometry.computeBoundingBox()
    if(caliper.matrixAutoUpdate)caliper.updateMatrix()
    const box=caliper.geometry.boundingBox.clone().applyMatrix4(caliper.matrix)
    data[origin+2]=encode(side>0?box.max.x:-box.min.x)
    data[origin+3]=encode(side>0?box.min.x:-box.max.x)
    projectCasting(wheel,scratch,data,stride,origin)
  }
}

// Low-detail rivals can share geometry. Copy the projected tile only when its orientation,
// brake stack and caliper also match, including directional wheels and mirrored castings.
function sameRim(first,second){
  if(first.rim!==second.rim||first.rotor!==second.rotor||first.faces.length!==second.faces.length)return false
  const a=first.axle.parent,b=second.axle.parent
  if(Math.sign(a.position.x)!==Math.sign(b.position.x)||Math.sign(a.position.z)!==Math.sign(b.position.z))return false
  for(let part=0;part<first.faces.length;part++){
    const left=first.faces[part],right=second.faces[part]
    if(left.geometry!==right.geometry||!left.matrix.equals(right.matrix))return false
  }
  if(!first.rotor)return true
  const fit=a.userData.brakeFit,other=b.userData.brakeFit
  if(fit.plane!==other.plane||fit.thickness!==other.thickness||fit.rotor!==other.rotor||fit.barrel!==other.barrel)return false
  if(fit.hub?.inner!==other.hub?.inner||fit.hub?.outer!==other.hub?.outer||fit.hub?.plane!==other.hub?.plane)return false
  if(!first.caliper||!second.caliper)return first.caliper===second.caliper
  if(first.caliper.matrixAutoUpdate)first.caliper.updateMatrix()
  return first.caliper.geometry===second.caliper.geometry&&first.caliper.matrix.equals(second.caliper.matrix)
}

function rimAtlas(hulls){
  if(!hulls.length)return null
  const width=rimSize*4,height=rimSize*hulls.length,data=new Uint8Array(width*height*2)
  const rings=new Uint8Array(rimSize*rimSize),samples=new Uint32Array(rimSize)
  for(let row=0;row<rimSize;row++)for(let column=0;column<rimSize;column++){
    const across=column+.5-rimSize*.5,vertical=row+.5-rimSize*.5
    const ring=Math.floor(Math.sqrt(across*across+vertical*vertical))
    rings[row*rimSize+column]=ring
    samples[ring]++
  }
  const scratch={rings,samples,occupied:new Uint32Array(rimSize),depthBins:new Float64Array(256),depths:new Float32Array(0),mask:new Uint8Array(rimRaster*rimRaster),point:new T.Vector3(),projected:new Float32Array(0),polygon:new Float32Array(8)}
  const projected=new Map()
  hulls.forEach(({wheels},vehicle)=>{
    const origin=2*rimSize*vehicle*width
    wheels.forEach((wheel,index)=>{
      if(!wheel.spokes||!wheel.faces.length)return
      const geometry=wheel.faces[0].geometry,start=origin+2*rimSize*index
      const entries=projected.get(geometry)??[]
      const match=entries.find(entry=>sameRim(wheel,entry.wheel))
      if(match){
        for(let row=0;row<rimSize;row++){
          const offset=2*row*width,source=match.start+offset
          data.copyWithin(start+offset,source,source+2*rimSize)
        }
      }else{
        projectRim(wheel,scratch,data,width,start)
        entries.push({wheel,start})
        projected.set(geometry,entries)
      }
    })
  })
  for(const {wheels} of hulls)for(const wheel of wheels)wheel.faces.length=0
  const atlas=new T.DataTexture(data,width,height,T.RGFormat)
  atlas.minFilter=T.LinearMipmapLinearFilter
  atlas.magFilter=T.LinearFilter
  atlas.generateMipmaps=true
  atlas.needsUpdate=true
  return atlas
}

function wheelGeometry(rig){
  const wheels=[]
  const region=new T.Box3(),transform=new T.Matrix4()
  for(const pivot of rig.root.children){
    if(!pivot.isGroup||pivot===rig.body||!pivot.children[0]?.isGroup)continue
    const axle=pivot.children[0],bounds=new T.Box3(),faces=[]
    let brake=null,alloy=null,tread=null,compound=null
    axle.traverse(part=>{
      if(!part.isMesh)return
      if(part.material.name==='wheel-brake')brake=part
      if(part.material.name==='wheel-alloy')alloy=part
      if(part.material.userData.drainage)tread=part.material.userData
      if(part.name==='wheel-wet-compound')compound=part
      if(!part.geometry.boundingBox)part.geometry.computeBoundingBox()
      transform.identity()
      for(let joint=part;joint!==axle;joint=joint.parent){
        if(joint.matrixAutoUpdate)joint.updateMatrix()
        transform.premultiply(joint.matrix)
      }
      bounds.union(region.copy(part.geometry.boundingBox).applyMatrix4(transform))
      if(part.material.name==='wheel-alloy')faces.push({geometry:part.geometry,matrix:transform.clone()})
    })
    if(bounds.isEmpty())continue
    const radius=(bounds.max.z-bounds.min.z)*.5
    const treadWidth=!compound&&!tread?.compound?.value?tread?.channels?.reach:0
    const halfWidth=treadWidth||Math.min(bounds.max.x,-bounds.min.x)
    if(radius>.18&&radius<.6&&halfWidth>.05){
      const fit=pivot.userData.brakeFit
      const rotor=brake&&fit?.spokes&&!fit.drum?Math.round(fit.rotor/fit.rim*255):0
      const profile=fit?.machining
      const pattern=profile?profile.slotted?1:profile.dimpled?3:2:0
      const caliper=rotor?pivot.children.find(part=>part.material?.name==='wheel-caliper'):null
      wheels.push({pivot,axle,radius,halfWidth,spin:axle.rotation.x,clock:null,rim:fit?.rim??radius*.54,spokes:fit?.spokes??0,faces,rotor,pattern,paired:profile?.pairedSlots===6,brake,caliper,alloy,tread,compound})
    }
    if(wheels.length===4)break
  }
  return wheels
}

// Cached wheel slots survive a temporary removal. A detached assembly has
// no current transform in this rig, even if it is visible under another one.
export function wheelMounted(wheel,root){
  return wheel.axle.parent===wheel.pivot&&wheel.pivot.parent===root
}

function wheelAppearance(wheel){
  if(!wheel?.spokes)return 0
  const tint=wheel.alloy?.material.color
  if(!tint)return wheel.spokes
  const red=Math.round(Math.sqrt(T.MathUtils.clamp(tint.r,0,1))*63)
  const green=Math.round(Math.sqrt(T.MathUtils.clamp(tint.g,0,1))*63)
  const blue=Math.round(Math.sqrt(T.MathUtils.clamp(tint.b,0,1))*63)
  return wheel.spokes+32*(red+64*green+4096*blue)
}

// The row below the deck profile has space for each wheel's alloy and enamel codes.
// Stock wheels share the uniform colours, so only individually refinished wheels sample this row.
function individualFinish(wheel,slot,vehicle,current,atlas,region){
  const appearance=wheelAppearance(wheel)
  const shared=wheel.axle.parent.position.z<0?current.low.w:current.high.w
  const enamel=rimProfile(wheel)
  const custom=appearance!==current.headHeight.w||enamel!==shared
  if(!custom&&current.axleYZ.getComponent(slot)>=0)return false
  const column=deckStart+slot*6,row=vehicle*rimSize+wheelInfoRow
  const {width,data}=atlas.image
  const start=2*(row*width+column)+1
  const alloy=custom?appearance:0,brake=custom&&enamel<0?-enamel:0
  for(let offset=0;offset<6;offset++){
    const code=offset<3?alloy:brake
    const value=(code>>>(8*(offset%3)))&255
    const index=start+offset*2
    if(data[index]!==value){
      data[index]=value
      includeTile(region,column+offset,row,1,1)
    }
  }
  return custom
}

function fitWheelOpenings(hull){
  const paint=hull.meshes.find(mesh=>mesh.material===hull.paint)
  if(!paint||!paint.matrix.equals(identity)||hull.wheels.length!==4)return
  const vertices=paint.geometry.attributes.position
  const sectors=[]
  for(const wheel of hull.wheels){
    const {radius,halfWidth,axle}=wheel,center=axle.parent.position
    const station=Math.round(Math.abs(center.z)*2000)
    if(station<1||station>4095)continue
    const threshold=Math.abs(center.x)+halfWidth*.28
    const slices=new Float32Array(12).fill(Infinity)
    sectors[Number(center.x>0)+2*Number(center.z>0)]={wheel,center,station,threshold,slices,radius,halfWidth}
  }
  for(let index=0;index<vertices.count;index++){
    const east=vertices.getX(index),south=vertices.getZ(index)
    const section=sectors[Number(east>0)+2*Number(south>0)]
    if(!section)continue
    const height=vertices.getY(index)/section.radius
    if(height<.44||height>1.025)continue
    const offset=south-section.center.z
    const lip=height>=.975
    if(lip?Math.abs(east)<section.threshold-section.halfWidth*.56:height>=.94||Math.abs(east)<section.threshold)continue
    const row=lip?10+Number(offset>=0):Math.min(4,Math.floor((height-.44)*10))+(offset<0?0:5)
    section.slices[row]=Math.min(section.slices[row],Math.abs(offset))
  }
  for(const section of sectors){
    if(!section)continue
    const {wheel,center,station,slices,radius,halfWidth}=section
    const forward=slices.subarray(0,5).sort(),rear=slices.subarray(5,10).sort()
    let left=forward[2],right=rear[2]
    if(Math.max(left,right)>radius+.063){
      left=forward[1];right=rear[1]
      if(Math.max(left,right)>radius+.063||left-forward[0]>.01||right-rear[0]>.01){
        left=slices[10];right=slices[11]
        if(Math.abs(left-right)>.0015||Math.min(Math.abs(left-forward[0]),Math.abs(right-rear[0]))>.002)continue
      }
    }
    const margin=Math.round(((left+right)*.5-radius)*1000)
    if(!Number.isFinite(margin)||margin<10||margin>63||Math.abs(left-right)>.01)continue
    const back=T.MathUtils.clamp(Math.round((Math.abs(center.x)-halfWidth-.078-.32)*200),0,63)
    wheel.opening=station+4096*(margin+64*back)
  }
}

function rimProfile(wheel){
  if(!wheel?.caliper)return wheel?.rim??0
  const {caliper,rim}=wheel
  const radius=Math.round(rim/.00635)
  if(radius>=64||Math.abs(radius*.00635-rim)>.00001)return rim
  const {color,vertexColors,userData}=caliper.material
  const pigment=vertexColors&&userData.enamelTint?userData.enamelTint:identityTint
  const channel=value=>Math.round(Math.sqrt(T.MathUtils.clamp(value,0,1))*31)
  return -(radius+64*(channel(color.r*pigment.r)+32*channel(color.g*pigment.g)+1024*channel(color.b*pigment.b)))
}

function tyreProfile(wheel){
  const {halfWidth,tread,compound}=wheel
  if(!tread&&!compound)return halfWidth
  const water=Math.round(T.MathUtils.clamp(tread?.condition?.value.x??0,0,1)*31)
  const soil=Math.round(T.MathUtils.clamp(tread?.dirt?.value??0,0,1)*31)
  const pattern=tread?.channels?.pattern
  const width=Math.round(halfWidth*400)-30
  const widthCode=pattern>0&&Math.abs(halfWidth-.128)<.000125?0:
    width>=2&&width<=63&&Math.abs((width+30)*.0025-halfWidth)<.000125?width:-1
  if(Number.isInteger(pattern)&&pattern>=0&&pattern<32&&widthCode>=0){
    const wear=Math.round(T.MathUtils.clamp(tread.condition?.value.y??0,0,1)*7)
    return widthCode+64*pattern+2048*(water+32*(soil+32*wear))
  }
  let band=tread?.compound?.value??0
  if(compound){
    const tint=compound.material.color
    band=compound.visible?4:tint.b>.5?3:tint.g>.2?2:1
  }else if(!band&&tread?.drainage.value.x>0)band=Math.round(tread.drainage.value.z*2000)>=320?6:5
  if(!water&&!soil&&!band)return halfWidth
  return -(Math.round(halfWidth*4096)+2048*(water+32*(soil+32*band)))
}

export function rollingProfile(wheel){
  const {radius,rim,tread}=wheel,footprint=tread?.footprint?.value
  if(!footprint||footprint.x===0||tread.deformation.value<=0)return radius
  const bulge=Math.round(Math.min(.021,.18*(radius-rim))*footprint.z*2000)
  const drop=Math.min(63,Math.round(footprint.w*2000))
  if(!drop&&!bulge)return wheel.axle.parent.rotation.z===0?radius:radius*4096
  return Math.round(radius*4096)+4096*(drop+64*bulge)
}

export function carrierCode(ground){
  const normal=2048+Math.round(ground.x*2047)+4096*(2048+Math.round(ground.z*2047))
  return ground.y<0?-normal:normal
}

function projectedBounds(mesh,region,wing){
  recordRegion(mesh,region)
  const vertices=mesh.geometry.attributes.position
  const direct=mesh.matrix.equals(identity)&&vertices.itemSize===3&&!vertices.isInterleavedBufferAttribute&&!vertices.normalized
  const coordinates=vertices.array
  let left=Infinity,low=Infinity,nose=Infinity,right=-Infinity,high=-Infinity,tail=-Infinity
  let hood=-Infinity,deck=-Infinity,port=-Infinity,starboard=-Infinity
  const cut=wing?.hinge.position.z-.24,ceiling=wing?.hinge.position.y-.10
  let lid=0
  let sumLowX=Infinity,sumLowY=Infinity,sumLowZ=Infinity,sumHighX=-Infinity,sumHighY=-Infinity,sumHighZ=-Infinity
  let diffLowX=Infinity,diffLowY=Infinity,diffLowZ=Infinity,diffHighX=-Infinity,diffHighY=-Infinity,diffHighZ=-Infinity
  for(let index=0;index<vertices.count;index++){
    let east,height,south
    if(direct){
      east=coordinates[index*3];height=coordinates[index*3+1];south=coordinates[index*3+2]
    }else{
      localPoint.fromBufferAttribute(vertices,index).applyMatrix4(mesh.matrix)
      east=localPoint.x;height=localPoint.y;south=localPoint.z
    }
    if(east<left)left=east
    if(height<low)low=height
    if(south<nose)nose=south
    if(east>right)right=east
    if(height>high)high=height
    if(south>tail)tail=south
    if(wing&&south>cut&&Math.abs(east)<.29&&height<ceiling&&height>lid)lid=height
    if(height-hoodSlope*south>hood)hood=height-hoodSlope*south
    if(height+deckSlope*south>deck)deck=height+deckSlope*south
    if(height-windowSlope*east>port)port=height-windowSlope*east
    if(height+windowSlope*east>starboard)starboard=height+windowSlope*east
    if(height+south<sumLowX)sumLowX=height+south
    if(south+east<sumLowY)sumLowY=south+east
    if(east+height<sumLowZ)sumLowZ=east+height
    if(height+south>sumHighX)sumHighX=height+south
    if(south+east>sumHighY)sumHighY=south+east
    if(east+height>sumHighZ)sumHighZ=east+height
    if(height-south<diffLowX)diffLowX=height-south
    if(south-east<diffLowY)diffLowY=south-east
    if(east-height<diffLowZ)diffLowZ=east-height
    if(height-south>diffHighX)diffHighX=height-south
    if(south-east>diffHighY)diffHighY=south-east
    if(east-height>diffHighZ)diffHighZ=east-height
  }
  region.box.min.set(left,low,nose);region.box.max.set(right,high,tail)
  region.hood=hood;region.deck=deck;region.port=port;region.starboard=starboard
  region.lid=lid
  region.sum.min.set(sumLowX,sumLowY,sumLowZ);region.sum.max.set(sumHighX,sumHighY,sumHighZ)
  region.difference.min.set(diffLowX,diffLowY,diffLowZ);region.difference.max.set(diffHighX,diffHighY,diffHighZ)
  region.revision=(region.revision??0)+1
  region.mesh=mesh
}

function sideWindows(mesh,region){
  const {min,max}=region.box
  const {position,normal}=mesh.geometry.attributes
  const limits=region.limits??=new T.Vector4()
  limits.set(Infinity,-Infinity,Infinity,-Infinity)
  if(!normal||max.y-min.y<.1)return
  for(let index=0;index<position.count;index++){
    if(Math.abs(normal.getX(index))<.68)continue
    const point=localPoint.fromBufferAttribute(position,index).applyMatrix4(mesh.matrix)
    if(Math.abs(point.x)<max.x*.5)continue
    const level=(point.y-min.y)/(max.y-min.y)
    if(level<.15||level>.85)continue
    if(level<.5){
      limits.x=Math.min(limits.x,point.z);limits.y=Math.max(limits.y,point.z)
    }else{
      limits.z=Math.min(limits.z,point.z);limits.w=Math.max(limits.w,point.z)
    }
  }
}

function windowDividers(hull){
  const glass=hull.glass
  if(!glass)return
  glass.middle=glass.quarter=0
  const centerY=(glass.box.min.y+glass.box.max.y)*.5
  for(const mesh of hull.postPanels){
    const geometry=restPanelGeometry(mesh.geometry)
    const {position}=geometry.attributes
    for(const {offset,count} of geometry.userData.windowPosts){
      if(!count||position.getX(offset)<0)continue
      let bottom=Infinity,top=-Infinity
      for(let index=offset;index<offset+count;index++){
        const height=position.getY(index)
        bottom=Math.min(bottom,height);top=Math.max(top,height)
      }
      if(top-bottom<.08)continue
      const step=(top-bottom)*.15,center=(bottom+top)*.5
      let depth=0,width=0,cross=0
      for(let band=-2;band<=2;band++){
        const height=center+band*step
        let front=Infinity,rear=-Infinity
        for(let index=offset;index<offset+count;index++){
          const next=(index-offset)%3===2?index-2:index+1
          const from=position.getY(index),to=position.getY(next)
          if((from>height)===(to>height))continue
          const station=T.MathUtils.lerp(position.getZ(index),position.getZ(next),(height-from)/(to-from))
          front=Math.min(front,station);rear=Math.max(rear,station)
        }
        depth+=(front+rear)*.5;cross+=band*(front+rear)*.5;width+=rear-front
      }
      if(!Number.isFinite(depth))continue
      const rake=T.MathUtils.clamp(Math.round(-14*cross/(10*step))+6,0,31)
      const station=depth/5+(rake-6)/14*(center-centerY)
      if(station<.04||station>1.55)continue
      const breadth=T.MathUtils.clamp(Math.round(width*25),1,15)
      const post=Math.round(station*80)+128*rake+4096*breadth
      if(!glass.middle||station*80<glass.middle%128){
        glass.quarter=glass.middle;glass.middle=post
      }else glass.quarter=post
    }
  }
}

function vehicleBounds(hull){
  const {meshes,regions,box,sum,difference,sphere}=hull
  hull.deckReady=false
  hull.crown=null
  hull.glass=null
  box.makeEmpty();sum.makeEmpty();difference.makeEmpty()
  if(hull.wing)hull.wing.lid=0
  let hood=-Infinity,deck=-Infinity,port=-Infinity,starboard=-Infinity
  for(let part=0;part<meshes.length;part++){
    const mesh=meshes[part]
    const region=regions[part]??={box:new T.Box3(),sum:new T.Box3(),difference:new T.Box3()}
    const glass=!hull.probeOnly&&mesh.material===hull.rig.body.userData.glazing
    if(regionChanged(mesh,region)){
      projectedBounds(mesh,region,hull.wing)
      if(glass)sideWindows(mesh,region)
    }
    if(glass)hull.glass=region
    if(hull.wing)hull.wing.lid=Math.max(hull.wing.lid,region.lid)
    box.union(region.box);sum.union(region.sum);difference.union(region.difference)
    hood=Math.max(hood,region.hood);deck=Math.max(deck,region.deck)
    port=Math.max(port,region.port);starboard=Math.max(starboard,region.starboard)
  }
  hull.sumLow.set(sum.min.x,sum.min.y,sum.min.z,starboard)
  hull.diffLow.set(difference.min.x,difference.min.y,difference.min.z,port)
  hull.low.set(box.min.x,box.min.y,box.min.z,hull.low.w)
  hull.high.set(box.max.x,box.max.y,box.max.z,hull.high.w)
  hull.sumHigh.set(sum.max.x,sum.max.y,sum.max.z,deck)
  hull.diffHigh.set(difference.max.x,difference.max.y,difference.max.z,hood)
  box.getBoundingSphere(sphere)
  windowDividers(hull)
}

function undertray(rig,box,wheels){
  const floor=new T.Vector4((box.max.x-box.min.x)*.34,(box.max.z-box.min.z)*.4,
    (box.max.z+box.min.z)*.5,T.MathUtils.clamp(box.min.y,.052,.115))
  const tray={floor,indices:[],vertices:null,version:0,thickness:.055}
  const liners=[]
  for(const wheel of wheels){
    if(!wheel.opening)continue
    const center=wheel.axle.parent.position
    const slot=Number(center.x>0)+2*Number(center.z>0)
    liners[slot]={wheel,center,planes:new Map(),limit:Math.abs(center.x)-wheel.halfWidth}
  }
  let surface=0,ceiling=Infinity
  for(const mesh of rig.body.children){
    if(!mesh.isMesh||rig.finish.includes(mesh.material))continue
    const geometry=restPanelGeometry(mesh.geometry)
    if(geometry.index)continue
    const vertices=geometry.attributes.position
    if(geometry.userData.podFloors){
      tray.mesh=mesh
      tray.vertices=vertices
      tray.sections=geometry.userData.podFloors
      tray.version=-1
      updateUndertray({tray})
      return tray
    }
    for(let index=0;index+2<vertices.count;index+=3){
      const height=vertices.getY(index)
      if(liners.length&&height>.09&&height<.82){
        const east=vertices.getX(index),distance=Math.abs(east)
        if(distance>=.32&&distance<=.635&&east===vertices.getX(index+1)&&east===vertices.getX(index+2)){
          const station=vertices.getZ(index),liner=liners[Number(east>0)+2*Number(station>0)]
          if(liner&&distance<liner.limit){
            const depth=(station-liner.center.z)/liner.wheel.radius
            if(Math.abs(depth)<1){
              let plane=liner.planes.get(distance)
              if(!plane)liner.planes.set(distance,plane={front:0,back:0})
              if(depth<-.3)plane.front++
              if(depth>.3)plane.back++
            }
          }
        }
      }
      if(height<.02||height>.34||height!==vertices.getY(index+1)||height!==vertices.getY(index+2))continue
      const nose=Math.min(vertices.getZ(index),vertices.getZ(index+1),vertices.getZ(index+2))
      const tail=Math.max(vertices.getZ(index),vertices.getZ(index+1),vertices.getZ(index+2))
      if(nose>-.3||tail<.3||tail-nose<1.3)continue
      const left=Math.min(vertices.getX(index),vertices.getX(index+1),vertices.getX(index+2))
      const right=Math.max(vertices.getX(index),vertices.getX(index+1),vertices.getX(index+2))
      if(left>.01||right<-.01||right-left<.28)continue
      const area=(tail-nose)*(right-left)
      const halfWidth=Math.max(Math.abs(left),Math.abs(right))
      const same=area===surface&&tray.vertices===vertices&&floor.x===halfWidth&&floor.z===(tail+nose)*.5
      if(same&&height>=floor.w){
        if(height===floor.w)tray.indices.push(index)
        else ceiling=Math.min(ceiling,height)
        continue
      }
      if(area*(floor.w+.15)<=surface*(height+.15))continue
      ceiling=same?floor.w:Infinity
      surface=area
      floor.set(halfWidth,(tail-nose)*.5,(tail+nose)*.5,height)
      tray.mesh=mesh;tray.vertices=vertices;tray.version=vertices.version
      tray.indices.length=0;tray.indices.push(index)
    }
  }
  if(ceiling-floor.w>=.005&&ceiling-floor.w<=.12)tray.thickness=ceiling-floor.w
  for(const liner of liners){
    if(!liner)continue
    let support=8
    for(const [distance,{front,back}] of liner.planes){
      const score=Math.min(front,back)
      if(score<=support)continue
      support=score
      liner.wheel.opening=liner.wheel.opening%262144+262144*Math.round((distance-.32)*200)
    }
  }
  return tray
}

function updateUndertray({tray}){
  if(tray.mesh){
    const current=restPanelGeometry(tray.mesh.geometry).attributes.position
    if(current!==tray.vertices){tray.vertices=current;tray.version=-1}
  }
  const {vertices,indices,floor,sections}=tray
  if(!vertices||vertices.version===tray.version)return
  let halfWidth=0,nose=Infinity,tail=-Infinity,height=Infinity
  function measure(offset,count){
    for(let index=offset;index<offset+count;index++){
      halfWidth=Math.max(halfWidth,Math.abs(vertices.getX(index)))
      height=Math.min(height,vertices.getY(index))
      nose=Math.min(nose,vertices.getZ(index))
      tail=Math.max(tail,vertices.getZ(index))
    }
  }
  if(sections)for(const {offset,count} of sections)measure(offset,count)
  else for(const start of indices)measure(start,3)
  floor.set(halfWidth,(tail-nose)*.5,(tail+nose)*.5,height)
  tray.version=vertices.version
}

function directLampPoints(vertices,matrix){
  return vertices.itemSize===3&&!vertices.isInterleavedBufferAttribute&&!vertices.isFloat16BufferAttribute&&!vertices.normalized&&matrix.equals(identity)?vertices.array:null
}

function lampPoint(direct,vertices,index,matrix){
  if(!direct)return localPoint.fromBufferAttribute(vertices,index).applyMatrix4(matrix)
  const offset=index*3
  return localPoint.set(direct[offset],direct[offset+1],direct[offset+2])
}

function lampEdge(vertices,matrix,front){
  let edge=0
  const direct=directLampPoints(vertices,matrix)
  if(direct){
    for(let offset=2;offset<direct.length;offset+=3)edge=front?Math.min(edge,direct[offset]):Math.max(edge,direct[offset])
    return edge
  }
  for(let index=0;index<vertices.count;index++){
    const depth=localPoint.fromBufferAttribute(vertices,index).applyMatrix4(matrix).z
    edge=front?Math.min(edge,depth):Math.max(edge,depth)
  }
  return edge
}

function lampSpanCuts(parts){
  lampSpan.fill(0)
  barCoverage.fill(0)
  for(const mesh of parts){
    const {index,attributes:{position}}=mesh.geometry
    const edge=lampEdge(position,mesh.matrix,false)*.72
    const direct=directLampPoints(position,mesh.matrix)
    let left=Infinity,right=-Infinity,base=Infinity,top=-Infinity
    for(let cursor=0;cursor<(index?.count??position.count);cursor++){
      const point=lampPoint(direct,position,index?index.getX(cursor):cursor,mesh.matrix)
      if(point.z>=edge&&point.y>=.12){
        left=Math.min(left,point.x);right=Math.max(right,point.x)
        base=Math.min(base,point.y);top=Math.max(top,point.y)
      }
      if(cursor%3!==2)continue
      if(left<=right){
        const low=Math.max(0,left,-right),high=Math.max(right,-left)
        lampSpan[Math.min(320,Math.floor(low*250))]++
        lampSpan[Math.min(320,Math.floor(high*250))+1]--
        if(low<.45&&top-base<.09){
          const start=Math.floor(low*50),end=Math.min(23,Math.floor(high*50)+1)
          barCoverage[Math.floor((base+top)*16)]|=(1<<end)-(1<<start)
        }
      }
      left=base=Infinity;right=top=-Infinity
    }
  }
  let center=.105,split=0,depth=0,last=-1
  for(let index=0;index<=320;index++){
    depth+=lampSpan[index]
    if(!depth)continue
    if(last>=0&&index-last>6){
      const cut=(index+last)*.002
      if(last<76&&index>=68&&index-last>17)center=cut
      else if(last>76&&index>center*250)split=cut
    }
    last=index
  }
  let bar=0
  for(let row=1;row<barCoverage.length-1;row++){
    if((barCoverage[row-1]|barCoverage[row]|barCoverage[row+1])===8388607){
      bar=(row+.5)/32
      break
    }
  }
  return {center,split,bar}
}

function ringProfile(group,slot,split){
  const lamp=group.lamps[slot],target=group.profiles[slot]
  if(lamp.w<.045||lamp.w>.275||group.heights.getComponent(slot)<.041)return
  const side=slot===0?-1:1
  for(const box of ringBounds)box.makeEmpty()
  for(const mesh of group.parts){
    const vertices=mesh.geometry.attributes.position
    const direct=directLampPoints(vertices,mesh.matrix)
    for(let index=0;index<vertices.count;index++){
      const point=lampPoint(direct,vertices,index,mesh.matrix)
      if(Math.abs(point.x-lamp.x)>lamp.w+.0001||Math.abs(point.y-lamp.y)>.16||Math.abs(point.z-lamp.z)>.29)continue
      ringBounds[split&&point.x*side>split?1:0].expandByPoint(point)
    }
  }
  const rings=[]
  for(const box of ringBounds){
    if(box.isEmpty())continue
    const radius=(box.max.x-box.min.x)*.5,height=(box.max.y-box.min.y)*.5
    if(radius<.042||radius>.126||height<radius*.81||height>radius*1.19)return
    const center=box.getCenter(new T.Vector3())
    let inner=1,sectors=0
    for(const mesh of group.parts){
      const vertices=mesh.geometry.attributes.position,indices=mesh.geometry.index
      const direct=directLampPoints(vertices,mesh.matrix)
      let firstAcross=0,firstRise=0,previousAcross=0,previousRise=0
      for(let index=0;index<(indices?.count??vertices.count);index++){
        const point=lampPoint(direct,vertices,indices?indices.getX(index):index,mesh.matrix)
        if(!box.containsPoint(point))continue
        const across=(point.x-center.x)/radius,rise=(point.y-center.y)/height
        const radial=across*across+rise*rise
        if(radial<.16||radial>1.28)return
        if(index%3===0){firstAcross=across;firstRise=rise}
        else if(across*previousAcross+rise*previousRise<=0||index%3===2&&across*firstAcross+rise*firstRise<=0)return
        previousAcross=across;previousRise=rise
        inner=Math.min(inner,radial)
        if(radial>.75)sectors|=1<<(Math.floor(Math.atan2(rise,across)*8/Math.PI)&15)
      }
    }
    if(sectors!==65535||inner>.8)return
    rings.push({radius,center,inner:Math.sqrt(inner)})
  }
  if(!rings.length)return
  const [inside,outside]=rings
  const rise=outside?outside.center.y-inside.center.y:0
  if(Math.abs(rise)>.061||lamp.y>2||lamp.z>4)return
  const inner=outside?(inside.inner+outside.inner)*.5:inside.inner
  target.w=-target.w
  target.y=Math.round(inside.center.y*2000)+4096*(Math.round(rise*500)+32+64*Math.round(inner*63))
  target.z=Math.round(lamp.z*1000)+4096*(Math.round(inside.radius*500)+64*Math.round((outside?.radius??0)*500))
}

function reflectedLenses(group,front){
  const {lamps,profiles}=group
  const offsets=group.offsets
  const fit=front?(group.fit??=new Float64Array(8)):null
  if(fit)fit.fill(0)
  offsets.fill(Infinity)
  for(const mesh of group.parts){
    // Lens slope is a weighted fit over triangle corners. Index sharing
    // must not change the sample weights at the first dent or repair.
    const vertices=restPanelGeometry(mesh.geometry).attributes.position
    const direct=directLampPoints(vertices,mesh.matrix)
    for(let index=0;index<vertices.count;index++){
      const point=lampPoint(direct,vertices,index,mesh.matrix)
      const slot=front?(point.x<0?0:1):tailSlot(group,point)
      const lamp=lamps[slot]
      if(lamp.w<=.035||Math.abs(point.y-lamp.y)>group.heights.getComponent(slot)+.01)continue
      const across=(point.x-lamp.x)/lamp.w
      if(Math.abs(across)>1.001)continue
      const depth=(point.z-lamp.z)*(front?1:-1)
      if(fit&&point.z<lamp.z*.65){
        const rise=point.y-lamp.y
        fit[slot*4]+=across*across
        fit[slot*4+1]+=across*rise
        fit[slot*4+2]+=rise*rise
        fit[slot*4+3]++
      }
      if(Math.abs(across)>.24&&Math.abs(across)<.62)continue
      const edge=slot*3+(Math.abs(across)<.25?1:across>0?2:0)
      if(depth>=0&&depth<offsets[edge])offsets[edge]=depth
    }
  }
  for(let slot=0;slot<lamps.length;slot++){
    const target=profiles[slot].copy(lamps[slot])
    if(fit){
      const span=fit[slot*4],cross=fit[slot*4+1],up=fit[slot*4+2],count=fit[slot*4+3]
      if(count>=24&&cross*cross>.61*span*up){
        const rise=T.MathUtils.clamp(Math.round(cross/span*500),-63,63)
        const width=Math.sqrt(Math.max(0,up-cross*cross/span)/count)
        const band=T.MathUtils.clamp(Math.round(width*1000),7,31)
        if(Math.abs(rise)>=11&&band*.002<group.heights.getComponent(slot)){
          target.y=-(Math.round(target.y*2000)+4096*(64+rise+128*band))
        }
      }
    }
    const left=offsets[slot*3],center=offsets[slot*3+1],right=offsets[slot*3+2]
    if(!Number.isFinite(left+right)||Math.max(left,right)<.005)continue
    const port=Math.min(63,Math.round(left*200)),starboard=Math.min(63,Math.round(right*200))
    const divided=center<.008&&Math.min(left,right)>.007
    target.w=Math.min(2047,Math.round(target.w*2048))+(divided?2048:0)+port*4096+starboard*262144
  }
}

function lensGroup(count){
  const lamps=Array.from({length:count},()=>new T.Vector4(0,0,0,0))
  return {lamps,profiles:lamps.map(lamp=>lamp.clone()),heights:new T.Vector4(0,0,0,0),parts:[],sources:[],offsets:new Float32Array(count*3),revision:0}
}

function recordRegion(mesh,source){
  if(mesh.matrixAutoUpdate)mesh.updateMatrix()
  source.matrix??=new T.Matrix4()
  source.matrix.copy(mesh.matrix)
  source.vertices=mesh.geometry.attributes.position
  source.rest=mesh.geometry.attributes.panelRest
  source.version=source.vertices.data?.version??source.vertices.version
  source.indices=mesh.geometry.index
  source.indexVersion=source.indices?.version
}

function recordLight(group,mesh){
  const source=group.sources[group.parts.length]??={}
  recordRegion(mesh,source)
  group.parts.push(mesh)
}

function lightsChanged(group){
  for(let index=0;index<group.parts.length;index++){
    const mesh=group.parts[index],source=group.sources[index]
    if(regionChanged(mesh,source))return true
  }
  return false
}

function tailSlot(group,point){
  const middle=group.upperCut?point.y>group.upperCut:Math.abs(point.x)<group.center
  return middle?1:point.x<0?0:2
}

function separateRoofLight(group,bounds,recessed){
  const [left,middle,right]=bounds
  const floor=Math.max(left.min.y,right.min.y)
  if(!Number.isFinite(floor))return
  if(middle.isEmpty()){
    const ceiling=Math.max(left.max.y,right.max.y)
    const {min,max}=recessed
    if(min.y>ceiling+.09&&min.x<-.08&&max.x>.08&&max.y-min.y<.12){
      group.upperCut=(min.y+ceiling)*.5
      middle.copy(recessed)
    }
    return
  }
  if(middle.min.y-floor<.27)return
  const level=(floor+middle.min.y)*.5
  const bands=group.bands??=bounds.map(()=>new T.Box3())
  for(const band of bands)band.makeEmpty()
  for(const mesh of group.parts){
    const vertices=mesh.geometry.attributes.position
    const direct=directLampPoints(vertices,mesh.matrix)
    for(let index=0;index<vertices.count;index++){
      const point=lampPoint(direct,vertices,index,mesh.matrix)
      if(!bounds[tailSlot(group,point)].containsPoint(point))continue
      bands[point.y>level?1:point.x<0?0:2].expandByPoint(point)
    }
  }
  const [port,strip,starboard]=bands
  if(strip.isEmpty()||port.isEmpty()||starboard.isEmpty())return
  if(strip.min.y-Math.max(port.max.y,starboard.max.y)<.16||strip.min.x<-.45||strip.max.x>.45)return
  if(strip.max.y-strip.min.y>.12||strip.max.x-strip.min.x<=middle.max.x-middle.min.x)return
  group.upperCut=level
  for(let slot=0;slot<3;slot++)bounds[slot].copy(bands[slot])
}

export function tailLamps(body){
  let group=tailPositions.get(body)
  const stopLens=body.userData.stopLens
  const length=stopLens?.userData.tailLight?.z??0
  if(group&&group.length===length&&group.stopLens===stopLens&&!lightsChanged(group))return group
  if(!group){
    group=lensGroup(3)
    group.exposure=new T.Vector3(1,1,1)
    group.samples=new Uint32Array(3)
    tailPositions.set(body,group)
  }
  group.stopLens=stopLens
  group.length=length
  group.revision++
  const {lamps,heights}=group
  group.parts.length=0
  const bounds=lightBounds,point=localPoint
  for(const region of bounds)region.makeEmpty()
  let lens=null
  for(const mesh of body.children){
    if(!mesh.isMesh||!mesh.material.isMeshBasicMaterial)continue
    if(stopLens?mesh.material!==stopLens:!brakeColors.has(mesh.material.color.getHex()))continue
    recordLight(group,mesh)
  }
  const {center,split,bar}=lampSpanCuts(group.parts)
  group.center=center
  group.upperCut=0
  const recessed=ringBounds[0].makeEmpty()
  for(const mesh of group.parts){
    const vertices=mesh.geometry.attributes.position
    const edge=lampEdge(vertices,mesh.matrix,false)
    const direct=directLampPoints(vertices,mesh.matrix)
    for(let index=0;index<vertices.count;index++){
      lampPoint(direct,vertices,index,mesh.matrix)
      if(point.y<.12)continue
      if(point.z<edge*.72){
        if(point.z>edge*.55&&Math.abs(point.x)<.45)recessed.expandByPoint(point)
        continue
      }
      lens=mesh
      bounds[tailSlot(group,point)].expandByPoint(point)
    }
  }
  const middle=bounds[1]
  if(bar&&!middle.isEmpty()&&!bounds[0].isEmpty()&&!bounds[2].isEmpty()){
    const bands=group.bands??=bounds.map(()=>new T.Box3())
    for(const band of bands)band.makeEmpty()
    for(const mesh of group.parts){
      const vertices=mesh.geometry.attributes.position
      const direct=directLampPoints(vertices,mesh.matrix)
      for(let index=0;index<vertices.count;index++){
        lampPoint(direct,vertices,index,mesh.matrix)
        const slot=Math.abs(point.x)<center?1:point.x<0?0:2
        if(Math.abs(point.y-bar)<.145&&bounds[slot].containsPoint(point))bands[slot].expandByPoint(point)
      }
    }
    if(!bands[1].isEmpty()&&bands[0].min.x<-.42&&bands[2].max.x>.42){
      for(let slot=0;slot<3;slot++)bounds[slot].copy(bands[slot])
      bounds[0].max.x=middle.min.x=-center
      bounds[2].min.x=middle.max.x=center
    }
  }else if(middle.max.y-middle.min.y>.25&&middle.max.x-middle.min.x>.24){
    const [bottom,top]=ringBounds
    bottom.makeEmpty();top.makeEmpty()
    const level=(middle.max.y+middle.min.y)*.5
    for(const mesh of group.parts){
      const vertices=mesh.geometry.attributes.position
      const direct=directLampPoints(vertices,mesh.matrix)
      for(let index=0;index<vertices.count;index++){
        lampPoint(direct,vertices,index,mesh.matrix)
        if(middle.containsPoint(point))(point.y>level?top:bottom).expandByPoint(point)
      }
    }
    if(top.min.y-bottom.max.y>.16)middle.copy(top.max.x-top.min.x>bottom.max.x-bottom.min.x?top:bottom)
  }
  if(!bar)separateRoofLight(group,bounds,recessed)
  const continuous=bar&&!group.upperCut&&middle.min.x===-center&&middle.max.x===center
  for(let index=0;index<bounds.length;index++){
    const region=bounds[index]
    if(region.isEmpty()){
      lamps[index].set(0,0,0,0)
      heights.setComponent(index,0)
      continue
    }
    region.getCenter(point)
    const width=(region.max.x-region.min.x)*.5
    lamps[index].set(point.x,point.y,region.max.z,Math.max(.018,width))
    const minimum=index===1&&continuous ? .006 : .014
    heights.setComponent(index,T.MathUtils.clamp((region.max.y-region.min.y)*.5,minimum,.082))
  }
  group.lens=lens
  // The live lamp shader evaluates damage in the undeformed shell's coordinates.
  group.exposure.set(1,1,1)
  if(length>0)tailExposure(group,bounds,length)
  reflectedLenses(group,false)
  for(const slot of [0,2])ringProfile(group,slot,split)
  return group
}

function tailExposure(group,bounds,length){
  const {samples,exposure}=group
  exposure.set(0,0,0)
  samples.fill(0)
  for(const mesh of group.parts){
    const {position,panelRest=position}=restPanelGeometry(mesh.geometry).attributes
    const direct=directLampPoints(position,mesh.matrix)
    for(let index=0;index<position.count;index++){
      const point=lampPoint(direct,position,index,mesh.matrix)
      const slot=tailSlot(group,point)
      if(!bounds[slot].containsPoint(point))continue
      const amount=T.MathUtils.smoothstep(panelRest.getZ(index)/length,.29,.38)
      exposure.setComponent(slot,exposure.getComponent(slot)+amount)
      samples[slot]++
    }
  }
  for(let slot=0;slot<3;slot++){
    exposure.setComponent(slot,samples[slot]?exposure.getComponent(slot)/samples[slot]:1)
  }
}

export function headLens(body){
  return body.children.find(part=>part.material?.isMeshBasicMaterial&&
    (part.material.userData.raceHeadLens||part.material.color.getHex()===0xf3feff))
}

export function headLamps(body){
  let front=headPositions.get(body)
  if(!front){
    front={
      lens:headLens(body),
      exposure:new T.Vector2(1,1),
      restExposure:new T.Vector2(1,1),
      ...lensGroup(2)
    }
    headPositions.set(body,front)
  }
  const {lens:mesh,lamps,heights:height}=front
  if(!mesh)return front
  const {position:vertices,panelRest:rest=vertices}=restPanelGeometry(mesh.geometry).attributes
  const point=localPoint
  const length=mesh.material.userData.headLight?.z??0
  if(front.parts.length&&front.length===length&&!lightsChanged(front))return front
  front.length=length
  front.revision++
  front.parts.length=0
  recordLight(front,mesh)
  const edge=lampEdge(vertices,mesh.matrix,true)
  const direct=directLampPoints(vertices,mesh.matrix)
  const tops=[.16,.16]
  const counts=[0,0],exposure=[0,0],restExposure=[0,0]
  lightBounds[0].makeEmpty();lightBounds[1].makeEmpty()
  for(let pass=0;pass<2;pass++){
    for(let index=0;index<vertices.count;index++){
      lampPoint(direct,vertices,index,mesh.matrix)
      if(point.z>edge*.65||Math.abs(point.x)<.18||point.y<.16||point.y>1.25)continue
      const side=point.x<0?0:1
      if(!pass)tops[side]=Math.max(tops[side],point.y)
      else if(point.y>=tops[side]-.175){
        lightBounds[side].expandByPoint(point)
        if(length>0){
          counts[side]++
          exposure[side]+=T.MathUtils.smoothstep(-vertices.getZ(index)/length,.29,.38)
          restExposure[side]+=T.MathUtils.smoothstep(-rest.getZ(index)/length,.29,.38)
        }
      }
    }
  }
  for(let side=0;side<2;side++){
    const region=lightBounds[side]
    front.exposure.setComponent(side,counts[side]?exposure[side]/counts[side]:1)
    front.restExposure.setComponent(side,counts[side]?restExposure[side]/counts[side]:1)
    if(region.isEmpty()){
      lamps[side].set(0,0,0,0)
      height.setComponent(side,0)
      continue
    }
    region.getCenter(point)
    lamps[side].set(point.x,point.y,region.min.z,Math.max(.016,(region.max.x-region.min.x)*.5))
    height.setComponent(side,T.MathUtils.clamp((region.max.y-region.min.y)*.5,.013,.078))
  }
  reflectedLenses(front,true)
  return front
}

function regionChanged(mesh,region){
  const {position,panelRest}=mesh.geometry.attributes
  if(region.vertices!==position||region.version!==(position.data?.version??position.version))return true
  if(region.rest!==panelRest||region.indices!==mesh.geometry.index||region.indexVersion!==region.indices?.version)return true
  if(mesh.matrixAutoUpdate)mesh.updateMatrix()
  return !region.matrix.equals(mesh.matrix)
}

function shapeChanged(hull){
  for(let index=0;index<hull.meshes.length;index++){
    if(regionChanged(hull.meshes[index],hull.regions[index]))return true
  }
  return false
}

function wingProfile(body){
  const {flap,spoiler,formulaWing,activeWing}=body.userData
  const hinge=flap??spoiler??formulaWing?.hinge??activeWing?.hinge
  if(!hinge)return null
  const panels=hinge.children.filter(part=>part.isMesh&&part.visible).map(part=>({part,revision:-1}))
  if(!panels.length)return null
  return {hinge,panels,center:new T.Vector3(),point:new T.Vector3()}
}

function fitWing(wing){
  const {panels,point}=wing
  let count=0,depth=0,height=0,squared=0,cross=0,halfSpan=0
  for(const panel of panels){
    const {part}=panel,positions=part.geometry.attributes.position
    const indices=part.geometry.index
    part.updateMatrix()
    panel.revision=positions.version
    for(let index=0;index<(indices?.count??positions.count);index++){
      point.fromBufferAttribute(positions,indices?indices.getX(index):index).applyMatrix4(part.matrix)
      halfSpan=Math.max(halfSpan,Math.abs(point.x))
      count++;depth+=point.z;height+=point.y;squared+=point.z*point.z;cross+=point.z*point.y
    }
  }
  const tilt=Math.atan2(count*cross-depth*height,Math.max(.00001,count*squared-depth*depth))
  const sine=Math.sin(tilt),cosine=Math.cos(tilt)
  let low=Infinity,high=-Infinity,nose=Infinity,tail=-Infinity
  for(const {part} of panels){
    const positions=part.geometry.attributes.position
    for(let index=0;index<positions.count;index++){
      point.fromBufferAttribute(positions,index).applyMatrix4(part.matrix)
      const along=point.z*cosine+point.y*sine,up=point.y*cosine-point.z*sine
      nose=Math.min(nose,along);tail=Math.max(tail,along)
      low=Math.min(low,up);high=Math.max(high,up)
    }
  }
  wing.tilt=tilt
  wing.halfSpan=halfSpan
  wing.halfChord=(tail-nose)*.5
  wing.thickness=T.MathUtils.clamp((high-low)*.5,.006,.063)
  const up=(low+high)*.5,along=(nose+tail)*.5
  wing.center.set(0,up*cosine+along*sine,along*cosine-up*sine)
}

function updateWing(wing,profile,center){
  profile.w=0
  if(!wing?.hinge.visible)return 0
  const {hinge,panels,point}=wing
  for(const panel of panels)if(panel.revision!==panel.part.geometry.attributes.position.version){fitWing(wing);break}
  if(!(wing.halfSpan>.2&&wing.halfChord>.02))return 0
  const angle=wing.tilt-hinge.rotation.x
  const packed=T.MathUtils.clamp(Math.round(angle*1000)+2048,0,4095)
    +4096*T.MathUtils.clamp(Math.round(wing.halfChord*1000),1,1023)+4194304*Math.round((wing.thickness-.006)/.019)
  point.copy(wing.center).applyQuaternion(hinge.quaternion).add(hinge.position)
  const width=T.MathUtils.clamp(Math.round(wing.halfSpan*2048),1,4095)
  const lid=T.MathUtils.clamp(Math.round(wing.lid*2048),0,4095)
  profile.set(point.y,point.z,width+4096*lid,packed)
  return point.distanceTo(center)+Math.hypot(wing.halfSpan,wing.halfChord,wing.thickness)
}

function encloseBody(rig,probeOnly){
  const meshes=rig.body.children.filter(mesh=>mesh.isMesh&&rig.finish.includes(mesh.material))
  const hull={rig,meshes,probeOnly,regions:[],sphere:new T.Sphere(),box:new T.Box3(),sum:new T.Box3(),difference:new T.Box3(),
    low:new T.Vector4(),high:new T.Vector4(),sumLow:new T.Vector4(),diffLow:new T.Vector4(),sumHigh:new T.Vector4(),diffHigh:new T.Vector4()}
  hull.wing=wingProfile(rig.body)
  if(!probeOnly)hull.postPanels=rig.body.children.filter(mesh=>restPanelGeometry(mesh.geometry)?.userData.windowPosts)
  vehicleBounds(hull)
  if(hull.box.isEmpty())return null
  hull.wheels=wheelGeometry(rig)
  hull.paint=rig.finish.find(surface=>surface.isMeshPhysicalMaterial)
  const axles=hull.wheels.map(wheel=>wheel.axle.parent.position.z)
  if(axles.length===4&&(hull.box.max.z<Math.max(...axles)||hull.box.min.z>Math.min(...axles))){
    let longest=hull.box.max.z-hull.box.min.z,shell=null
    const bounds=new T.Box3()
    for(const mesh of rig.body.children){
      if(!mesh.isMesh||!mesh.material.isMeshStandardMaterial||meshes.includes(mesh))continue
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
      mesh.updateMatrix()
      bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrix)
      const length=bounds.max.z-bounds.min.z
      if(length>longest&&bounds.max.y-bounds.min.y>.4){shell=mesh;longest=length}
    }
    if(shell){meshes.push(shell);hull.paint=shell.material;vehicleBounds(hull)}
  }
  return hull
}

function encloseVehicle(rig){
  const hull=encloseBody(rig,false)
  if(!hull)return null
  const film=rig.body.children.find(mesh=>mesh.isMesh&&mesh.material.userData?.panelFilm)
  if(film)hull.film={mesh:film,bounds:new T.Box3(),regions:[new T.Box2(),new T.Box2()]}
  hull.paintRegion=hull.regions.find(region=>region.mesh.material===hull.paint)
  hull.rear=tailLamps(rig.body)
  hull.front=headLamps(rig.body)
  fitWheelOpenings(hull)
  hull.frontWheel=hull.wheels.find(wheel=>wheel.axle.parent.position.z<0)
  hull.rearWheel=hull.wheels.find(wheel=>wheel.axle.parent.position.z>=0)
  hull.low.w=rimProfile(hull.frontWheel)
  hull.high.w=rimProfile(hull.rearWheel)
  hull.tray=undertray(rig,hull.box,hull.wheels)
  envelopes.set(rig,hull)
  return hull
}

// Both probes can borrow the detailed wet-pass envelope. A dry track or a
// native mirror needs no emissive masks, damage decals or spoke atlas.
export function probeEnvelope(rig,wing){
  if(!rig?.body||!rig.finish)return null
  let hull=envelopes.get(rig)??probeEnvelopes.get(rig)
  if(!hull){
    hull=encloseBody(rig,true)
    if(!hull)return null
    fitWheelOpenings(hull)
    hull.tray=undertray(rig,hull.box,hull.wheels)
    probeEnvelopes.set(rig,hull)
  }else if(shapeChanged(hull))vehicleBounds(hull)
  if(wing){
    updateUndertray(hull)
    updateWing(hull.wing,wing,hull.sphere.center)
  }
  return hull.box.isEmpty()?null:hull
}

export function trafficEnvelope(rig,wing){
  if(!rig?.body||!rig.finish)return null
  rig.root.updateMatrixWorld(true)
  const hull=envelopes.get(rig)??encloseVehicle(rig)
  if(!hull)return null
  if(shapeChanged(hull))vehicleBounds(hull)
  updateUndertray(hull)
  if(wing)updateWing(hull.wing,wing,hull.sphere.center)
  return hull.box.isEmpty()?null:hull
}

function lampProfile(height,tilt,side){
  if(!height||!tilt)return height
  const horizontal=Math.round(T.MathUtils.clamp(tilt.getComponent(side*2)*400,-63,63))
  const vertical=Math.round(T.MathUtils.clamp(tilt.getComponent(side*2+1)*400,-63,63))
  if(!horizontal&&!vertical)return height
  return -(Math.round(height*8192)+1024*(horizontal+64)+131072*(vertical+64))
}

function projectDeck(hull,scratch,data,stride,origin){
  const lamp=hull.rear.lamps[1]
  const slopes=scratch.slopes??=new Float32Array(deckColumns)
  const distances=scratch.distances??=new Float32Array(deckColumns)
  slopes.fill(Infinity)
  const depth=Math.max(.08,hull.high.z-lamp.z)
  distances.fill(depth)
  const start=scratch.start??=new T.Vector3(),end=scratch.end??=new T.Vector3()
  for(const [part,mesh] of hull.meshes.entries()){
    if(hull.regions[part].box.max.z<=lamp.z+.08)continue
    const vertices=mesh.geometry.attributes.position,indices=mesh.geometry.index?.array
    const direct=mesh.matrix.equals(identity)&&vertices.itemSize===3&&!vertices.isInterleavedBufferAttribute&&!vertices.normalized
    const coordinates=vertices.array
    const count=indices?.length??vertices.count
    for(let index=0;index<count;index++){
      const endIndex=index%3===2?index-2:index+1
      const first=indices?indices[index]:index,last=indices?indices[endIndex]:endIndex
      if(direct){
        const near=coordinates[first*3+2],far=coordinates[last*3+2]
        if(near<=lamp.z+.08&&far<=lamp.z+.08)continue
        start.set(coordinates[first*3]-lamp.x,coordinates[first*3+1]-lamp.y,near-lamp.z)
        end.set(coordinates[last*3]-lamp.x,coordinates[last*3+1]-lamp.y,far-lamp.z)
      }else{
        start.fromBufferAttribute(vertices,first).applyMatrix4(mesh.matrix).sub(lamp)
        end.fromBufferAttribute(vertices,last).applyMatrix4(mesh.matrix).sub(lamp)
      }
      if(Math.max(start.z,end.z)<=.08||start.x===end.x)continue
      const left=Math.max(-deckCenter,Math.ceil(Math.min(start.x,end.x)/deckStep))
      const right=Math.min(deckCenter,Math.floor(Math.max(start.x,end.x)/deckStep))
      for(let sample=left;sample<=right;sample++){
        const fraction=(sample*deckStep-start.x)/(end.x-start.x)
        const distance=T.MathUtils.lerp(start.z,end.z,fraction)
        if(distance<=.08)continue
        const limit=-T.MathUtils.lerp(start.y,end.y,fraction)/distance
        const slot=sample+deckCenter
        if(limit>=slopes[slot])continue
        slopes[slot]=limit
        distances[slot]=distance
      }
    }
  }
  hull.deckReady=true
  const center=T.MathUtils.clamp(Math.round(slopes[deckCenter]*512)+128,1,2047)
  const base=(center-128)/512
  hull.deckLimit=center+2048*16
  let changed=false
  for(let slot=0;slot<deckColumns;slot++){
    const index=origin+2*((rimSize-lampRows)*stride+deckStart+slot)+1
    const offset=T.MathUtils.clamp(Math.round((slopes[slot]-base)*2000)+32,1,255)
    const distance=T.MathUtils.clamp(Math.round(distances[slot]/depth*255),1,255)
    if(data[index]===offset&&data[index+stride*2]===distance)continue
    data[index]=offset
    data[index+stride*2]=distance
    changed=true
  }
  return changed
}

function linearRGB(color){
  if(!color)return 0
  return Math.round(T.MathUtils.clamp(color.r,0,1)*255)+256*Math.round(T.MathUtils.clamp(color.g,0,1)*255)+65536*Math.round(T.MathUtils.clamp(color.b,0,1)*255)
}

function finishCode(value,lower,upper){
  const shade=Math.round(Math.sqrt(T.MathUtils.clamp(value,0,1))*255)
  return shade+256*T.MathUtils.clamp(Math.round(lower),0,255)+65536*T.MathUtils.clamp(Math.round(upper),0,255)
}

export function reflectionHulls(vehicles){
  const hulls=vehicles.slice(0,reflectionHullLimit).sort((first,second)=>first.root.id-second.root.id).map(encloseVehicle).filter(Boolean)
  const shape=hulls.map(({low,high,sumLow,diffLow,sumHigh,diffHigh,tray,rear,front})=>({
    low,high,sumLow,sumHigh,diffLow,diffHigh,
    materials:new T.Vector4(0,0,0,0),
    rotation:new T.Quaternion(),translation:new T.Vector4(),brakeGlow:new T.Vector4(0,0,0,0),color:new T.Vector4(),sphere:new T.Vector4(),floorBox:tray.floor.clone(),
    lamps:[rear.profiles[0],rear.profiles[1].clone(),rear.profiles[2]],lampHeight:rear.heights.clone(),headlamps:front.profiles,headHeight:front.heights.clone(),
    hubs:Array.from({length:4},()=>new T.Vector4(0,0,0,0)),
    axleX:new T.Vector4(),axleYZ:new T.Vector4(),treads:new T.Vector4(),
    wheelMotion:new T.Vector4(),wing:new T.Vector4(0,0,0,0)
  }))
  // Retain exact CPU axes for callers inspecting wheel alignment. Only the packed
  // axleX/axleYZ/treads vectors belong to the shader uniform layout.
  for(const current of shape)Object.defineProperty(current,'axes',{
    value:Array.from({length:4},()=>new T.Vector4(1,0,0,0))
  })
  const uniforms={vehicleHulls:{value:shape},rimAtlas:{value:rimAtlas(hulls)}}
  // Keep CPU projections in stable slots. Bind the smallest contiguous, aligned
  // range containing the visible vehicles, using a view of the original bytes.
  const atlas=uniforms.rimAtlas.value,source=atlas?.image
  const projections={image:source}
  let firstRow=0,allocated=0,shrinkAt=0,priorClock=0
  let pendingStart=0,pendingEnd=0
  function fitAtlas(start,end,clock,renderer){
    if(!renderer?.isWebGLRenderer){start=0;end=hulls.length}
    if(start!==pendingStart||end!==pendingEnd||clock<priorClock)shrinkAt=clock+3
    pendingStart=start
    pendingEnd=end
    priorClock=clock
    if(allocated>=rimSize&&clock<shrinkAt){
      // Keep the last view briefly so repeated camera cuts reuse the same rows.
      if(!end||start>=firstRow/rimSize&&end<=(firstRow+allocated)/rimSize)return
      start=Math.min(start,firstRow/rimSize)
      end=Math.max(end,(firstRow+allocated)/rimSize)
    }
    let count=end?end-start:0
    // A whole number of pages before the view lets the shader address it by modulo.
    while(count&&Math.floor(start/count)!==Math.floor((end-1)/count))count++
    const offset=count?Math.floor(start/count)*count*rimSize:0
    const size=Math.max(1,count*rimSize)
    if(offset===firstRow&&size===allocated)return
    firstRow=offset
    allocated=size
    // Equal-sized views can begin on different vehicles after a camera cut.
    if(atlas.image===source&&allocated===source.height)return
    if(renderer?.properties?.get(atlas)?.__webglTexture)atlas.dispose()
    const {data,width,height}=source
    const pixels=data.subarray(2*width*firstRow,2*width*(firstRow+allocated))
    atlas.image=allocated===height?source:{width,height:allocated,data:pixels}
    atlas.needsUpdate=true
  }
  const changes=hulls.map(()=>new T.Box2())
  for(const hull of hulls)if(hull.film)changes.push(...hull.film.regions)
  const lampScratch={mask:new Uint8Array(lampColumns*lampRows*16),counts:new Uint8Array(lampColumns*lampRows),projected:new Float32Array(0),depths:new Float32Array(0),polygon:new Float32Array(8),point:new T.Vector3()}
  hulls.forEach((hull,index)=>{
    lampScratch.region=changes[index]
    projectLamps(hull,index,lampScratch,projections)
    projectGlazing(hull,index,lampScratch,projections)
    projectFilm(hull,index,lampScratch,projections)
    projectDents(hull,index,lampScratch,projections)
  })
  const viewCenter=new T.Vector3(),local=new T.Matrix4(),hub=new T.Vector3(),axis=new T.Vector3(),fromView=new T.Matrix4(),ground=new T.Vector3()
  function update(camera,clock=0,renderer=null,keepAtlas=false,pressure=0){
    if(!atlas)return
    const range=hullReach-hullReduction*pressure
    let first=hulls.length,end=0
    for(const region of changes)region.makeEmpty()
    for(let index=0;index<hulls.length;index++){
      const region=changes[index]
      lampScratch.region=region
      const hull=hulls[index],{rig,sphere,paint,wheels}=hull,current=shape[index]
      const continuous=current.sphere.w>0
      current.sphere.w=0
      if(!rig.root.visible||!rig.body.visible)continue
      const matrix=rig.body.matrixWorld
      viewCenter.copy(sphere.center).applyMatrix4(matrix).applyMatrix4(camera.matrixWorldInverse)
      if(viewCenter.lengthSq()>=(range+1)**2)continue
      const reshaped=shapeChanged(hull)
      if(reshaped){
        vehicleBounds(hull)
        viewCenter.copy(sphere.center).applyMatrix4(matrix).applyMatrix4(camera.matrixWorldInverse)
      }
      if(hull.box.isEmpty()||viewCenter.lengthSq()>=range*range)continue
      first=Math.min(first,index)
      end=index+1
      projectGlazing(hull,index,lampScratch,projections)
      projectFilm(hull,index,lampScratch,projections)
      projectDents(hull,index,lampScratch,projections)
      const {lens,heights:tailSize}=tailLamps(rig.body)
      const {lens:head,heights:headSize}=headLamps(rig.body)
      if(hull.rearRevision!==hull.rear.revision||hull.frontRevision!==hull.front.revision||hull.rear.upperCut&&!hull.deckReady)projectLamps(hull,index,lampScratch,projections)
      current.lampHeight.copy(tailSize)
      if(hull.rear.upperCut)current.lampHeight.y=Math.round(tailSize.y*3000)+256*hull.deckLimit
      current.headHeight.copy(headSize)
      for(let side=0;side<2;side++){
        current.lampHeight.setComponent(side*2,lampProfile(tailSize.getComponent(side*2),lens?.material.userData.beamTilt,side))
        current.headHeight.setComponent(side,lampProfile(headSize.getComponent(side),head?.material.userData.beamTilt,side))
      }
      current.headHeight.w=wheelAppearance(wheels[0])
      current.low.w=rimProfile(hull.frontWheel)
      current.high.w=rimProfile(hull.rearWheel)
      const output=head?.visible&&head.material.visible?head.material.color.b:0
      const beam=head?.material.userData.headLight
      const leftBeam=beam?T.MathUtils.lerp(1,beam.x,hull.front.exposure.x):1
      const rightBeam=beam?T.MathUtils.lerp(1,beam.y,hull.front.exposure.y):1
      current.headHeight.z=Math.round(output*leftBeam*4095)+4096*Math.round(output*rightBeam*4095)
      const {center,radius}=sphere
      fromView.copy(matrix).invert()
      updateUndertray(hull)
      const floor=hull.tray.floor
      current.floorBox.copy(floor).w=Math.round(floor.w*10000)+4096*Math.round(hull.tray.thickness*10000)
      let extent=Math.max(radius,Math.hypot(floor.x+Math.abs(center.x),center.y-floor.w,floor.y+Math.abs(center.z-floor.z)))
      extent=Math.max(extent,updateWing(hull.wing,current.wing,center))
      for(let wheel=0;wheel<wheels.length;wheel++){
        const state=wheels[wheel],{axle,radius,halfWidth}=state
        if(!wheelMounted(state,rig.root)){
          current.hubs[wheel].w=0
          current.brakeGlow.setComponent(wheel,0)
          state.clock=null
          continue
        }
        local.multiplyMatrices(fromView,axle.matrixWorld)
        hub.setFromMatrixPosition(local)
        axis.setFromMatrixColumn(local,0).normalize()
        const profile=rollingProfile(state)
        current.hubs[wheel].set(hub.x,hub.y,hub.z,profile)
        const axleData=current.axes[wheel].set(state.opening&&axis.x>.4?state.opening:axis.x,axis.y,axis.z,tyreProfile(state))
        // The magnitude holds two 12-bit direction components. The sign selects the wheel's own finish.
        current.axleX.setComponent(wheel,axleData.x)
        const direction=2048+Math.round(axis.y*2047)+4096*(2048+Math.round(axis.z*2047))
        const custom=individualFinish(state,wheel,index,current,projections,region)
        current.axleYZ.setComponent(wheel,custom?-direction:direction)
        current.treads.setComponent(wheel,axleData.w)
        if(!axle.visible||!axle.parent.visible){
          current.hubs[wheel].w=-radius
          current.brakeGlow.setComponent(wheel,0)
          state.clock=null
          continue
        }
        if(state.rotor){
          const {brake,rotor,caliper}=state,{emissive,visible}=brake.material
          const red=Math.round(T.MathUtils.clamp(emissive.r*110,0,255))
          const green=Math.round(T.MathUtils.clamp(emissive.g*700,0,255))
          const heat=rotor+red*256+green*65536
          const exposed=caliper?.visible&&caliper.material.visible
          current.brakeGlow.setComponent(wheel,brake.visible&&visible?(exposed?heat:-heat):0)
        }
        const sweep=state.tread?.spokeSweep?.value
        if(state.clock!==clock||state.spin!==axle.rotation.x||state.sweep!==sweep){
          const elapsed=continuous?clock-state.clock:0
          const rate=state.clock!==null&&elapsed>0&&elapsed<.5?Math.abs(axle.rotation.x-state.spin)/elapsed:0
          state.spin=axle.rotation.x;state.clock=clock;state.sweep=sweep
          const exposure=sweep??rate/360*T.MathUtils.smoothstep(rate,8,42)
          const blur=state.spokes?T.MathUtils.smoothstep(exposure*state.spokes/(2*Math.PI),.012,.47):T.MathUtils.smoothstep(rate,8,42)
          state.detail=Math.round((1-blur)*126)
        }
        const forward=local.elements[6]*axis.x-local.elements[4]*axis.z
        const phase=Math.round(Math.atan2(forward,local.elements[5])*512/(2*Math.PI))&511
        const dust=Math.round((state.tread?.brakeDust?.value??0)*7)
        const damage=Math.round((state.tread?.beadDamage?.value??0)*7)
        const motion=phase+512*dust+4096*damage+32768*state.pattern+131072*state.detail
        current.wheelMotion.setComponent(wheel,state.paired?-motion:motion)
        const expanded=halfWidth+Math.floor(profile/262144)*.0005
        extent=Math.max(extent,hub.distanceTo(center)+Math.hypot(radius,expanded))
      }
      current.sphere.set(viewCenter.x,viewCenter.y,viewCenter.z,extent*extent)
      ground.setFromMatrixColumn(rig.root.matrixWorld,1).transformDirection(fromView)
      fromView.multiply(camera.matrixWorld)
      current.rotation.setFromRotationMatrix(fromView).normalize()
      current.translation.fromArray(fromView.elements,12).w=carrierCode(ground)
      const color=paint?.color??rig.finish[0].color
      const power=lens?.visible&&lens.material.visible?lens.material.color.r:0
      const glazing=rig.body.userData.glazing
      const glass=hull.glass?.mesh.visible&&glazing?.visible&&(!glazing.transparent||glazing.opacity>0)?hull.glass:null
      const opacity=glazing?.transparent?glazing.opacity:1
      const coat=T.MathUtils.clamp((finishMoisture(paint)?.value??1)*(paint?.clearcoat??0),0,1)
      const film=hull.film,visible=film?.mesh.visible&&film.mesh.material.visible&&!film.bounds.isEmpty()
      const flags=Math.round(opacity*255)+256*(glass?.paneMask??0)+4096*Math.round(coat*255)+(visible?1048576:0)
      const loss=lens?.material.userData.tailLight
      const damage=(loss?2097152:0)+(beam?4194304:0)+(hull.dented?8388608:0)
      current.materials.set(power?linearRGB(lens.material.color):0,output?linearRGB(head.material.color):0,linearRGB(glazing?.color),flags+damage)
      const strip=current.lamps[1].copy(hull.rear.profiles[1])
      if(hull.rear.upperCut&&strip.w>=1)strip.w=hull.rear.lamps[1].w
      if(hull.rear.upperCut&&loss?.z>0&&power>0&&strip.z<.38*loss.z){
        const exposure=T.MathUtils.smoothstep(strip.z/loss.z,.29,.38)
        const port=power*T.MathUtils.lerp(1,loss.x,exposure)
        const starboard=power*T.MathUtils.lerp(1,loss.y,exposure)
        strip.x=2048+Math.round(strip.x*2000)+4096*Math.round(port*4095)
        strip.y=Math.round(strip.y*2000)+4096*Math.round(starboard*4095)
      }
      current.color.set(color.r,color.g,color.b,power*(loss?.x??1))
      current.lampHeight.w=power*(loss?.y??1)
      if(glass&&!glass.box.isEmpty()){
        const {box:{min,max},limits}=glass
        const sides=limits.y-limits.x>.38&&limits.w-limits.z>.3
        const nose=sides?T.MathUtils.clamp(Math.round((limits.z-limits.x)*32),0,15):0
        const rear=sides?T.MathUtils.clamp(Math.round((limits.w-limits.y)*24)+8,0,15):0
        current.color.x=finishCode(color.r,min.y*125,max.y*125)
        current.color.y=finishCode(color.g,sides?64-limits.x*128:0,sides?limits.y*100:0)
        current.color.z=finishCode(color.b,(max.x-min.x)*100,nose+16*rear)
        if(sides&&glass.middle){
          current.color.w=256*glass.middle+Math.round(current.color.w*255)
          current.lampHeight.w=256*glass.quarter+Math.round(current.lampHeight.w*255)
        }
      }
    }
    // On a 4K race the full six-car atlas is only 4 MiB with mipmaps.
    // Keep it resident across camera cuts and changes in the nearby field.
    if(keepAtlas)fitAtlas(0,hulls.length,clock,renderer)
    else fitAtlas(first,end,clock,renderer)
    uploadChanges(renderer,atlas,changes,firstRow)
  }
  return {uniforms,update,count:hulls.length}
}

export const hullPlanes=`
    vec3 turnVector(vec4 rotation,vec3 point){
      return point+2.*cross(rotation.xyz,cross(rotation.xyz,point)+rotation.w*point);
    }
    bool clipSlabs(vec3 pos,vec3 direction,vec3 low,vec3 high,inout vec2 interval){
      vec3 divisor=mix(vec3(-1.),vec3(1.),step(vec3(0.),direction))*max(abs(direction),vec3(.000001));
      vec3 front=(low-pos)/divisor,back=(high-pos)/divisor;
      vec3 nearPlane=min(front,back),farPlane=max(front,back);
      interval.x=max(interval.x,max(nearPlane.x,max(nearPlane.y,nearPlane.z)));
      interval.y=min(interval.y,min(farPlane.x,min(farPlane.y,farPlane.z)));
      return interval.x<interval.y;
    }
    bool clipFloor(vec3 start,vec3 dir,vec4 floorBox,inout vec2 interval){
      float bottom=mod(floorBox.w,4096.)*.0001,thickness=floor(floorBox.w/4096.)*.0001;
      vec3 low=vec3(-floorBox.x,bottom,floorBox.z-floorBox.y);
      vec3 high=vec3(floorBox.x,bottom+thickness,floorBox.z+floorBox.y);
      return clipSlabs(start,dir,low,high,interval);
    }
    bool clipAxle(float axial,float rate,float width,inout vec2 interval){
      if(abs(rate)<.00001)return abs(axial)<=width;
      vec2 caps=(vec2(-width,width)-axial)/rate;
      interval.x=max(interval.x,min(caps.x,caps.y));
      interval.y=min(interval.y,max(caps.x,caps.y));
      return interval.x<interval.y;
    }
    bool clipTire(vec3 offset,vec3 dir,vec4 axis,float radius,inout vec2 interval){
      float axial=dot(offset,axis.xyz),rate=dot(dir,axis.xyz);
      if(!clipAxle(axial,rate,axis.w,interval))return false;
      vec3 along=offset-axis.xyz*axial,across=dir-axis.xyz*rate;
      float quadratic=dot(across,across),slope=dot(along,across),radial=dot(along,along)-radius*radius;
      if(quadratic<.000001)return radial<=0.;
      float discriminant=slope*slope-quadratic*radial;
      if(discriminant<=0.)return false;
      float root=sqrt(discriminant);
      interval.x=max(interval.x,(-slope-root)/quadratic);
      interval.y=min(interval.y,(-slope+root)/quadratic);
      return interval.x<interval.y;
    }
    bool clipRoof(vec3 start,vec3 dir,vec4 ceiling,inout vec2 interval){
      const vec4 slope=vec4(-${hoodSlope},${deckSlope},-${windowSlope},${windowSlope});
      vec4 room=ceiling-(start.y+slope*start.zzxx);
      vec4 rate=dir.y+slope*dir.zzxx;
      vec4 leaving=step(vec4(0.),rate);
      vec4 travel=room/mix(min(rate,vec4(-.000001)),max(rate,vec4(.000001)),leaving);
      vec4 entry=mix(travel,vec4(0.),leaving);
      vec4 exitTime=mix(vec4(18.),travel,leaving);
      interval.x=max(interval.x,max(max(entry.x,entry.y),max(entry.z,entry.w)));
      interval.y=min(interval.y,min(min(exitTime.x,exitTime.y),min(exitTime.z,exitTime.w)));
      return interval.x<interval.y;
    }
    vec3 carrierUp(float packedUp){
      float code=abs(packedUp);
      vec2 tilt=(vec2(mod(code,4096.),floor(code/4096.))-2048.)/2047.;
      return vec3(tilt.x,sign(packedUp)*sqrt(max(0.,1.-dot(tilt,tilt))),tilt.y);
    }
    vec4 contactPatch(vec3 offset,vec3 dir,vec3 up,float radius,float rimRadius,float deflation,float nominal,vec4 axis,vec2 tread){
      float shoulderLight=0.;
      bool valid=true;
      if(axis.w>nominal){
        vec3 initial=offset+tread.x*dir;
        vec3 radial=initial-axis.xyz*dot(initial,axis.xyz);
        float reach=length(radial),height=max(.01,radius-rimRadius);
        vec3 vertical=up-axis.xyz*dot(axis.xyz,up);
        vertical*=inversesqrt(max(.000001,dot(vertical,vertical)));
        float gap=reach+dot(radial,vertical);
        float belt=(reach-rimRadius)/height;
        float inner=clamp((belt-.12)/.36,0.,1.),outer=clamp((belt-.56)/.37,0.,1.);
        float compression=1.-smoothstep(.003,.071,gap);
        float bulge=smoothstep(.12,.48,belt)*(1.-smoothstep(.56,.93,belt))*compression;
        float slope=6.*(inner*(1.-inner)/.36-outer*(1.-outer)/.37)*(axis.w-nominal)*compression/height;
        shoulderLight=slope*inversesqrt(1.+slope*slope);
        axis.w=mix(nominal,axis.w,bulge);
        valid=clipAxle(dot(offset,axis.xyz),dot(dir,axis.xyz),axis.w,tread);
      }
      float bottom=mod(deflation,64.)*.0005-radius;
      float climb=dot(dir,up),clearance=dot(offset,up)-bottom;
      if(climb>.0001)tread.x=max(tread.x,-clearance/climb);
      else if(climb<-.0001)tread.y=min(tread.y,-clearance/climb);
      else if(clearance<0.)valid=false;
      return valid?vec4(tread,axis.w,shoulderLight):vec4(0.);
    }
    bool clipBody(vec3 start,vec3 dir,vec4 low,vec4 high,vec4 sumLow,vec4 sumHigh,vec4 diffLow,vec4 diffHigh,inout vec2 interval){
      if(!clipSlabs(start,dir,low.xyz,high.xyz,interval))return false;
      if(!clipSlabs(start.yzx+start.zxy,dir.yzx+dir.zxy,sumLow.xyz,sumHigh.xyz,interval))return false;
      if(!clipSlabs(start.yzx-start.zxy,dir.yzx-dir.zxy,diffLow.xyz,diffHigh.xyz,interval))return false;
      return clipRoof(start,dir,vec4(diffHigh.w,sumHigh.w,diffLow.w,sumLow.w),interval);
    }
    bool clipWing(vec3 start,vec3 dir,vec4 wing,inout vec2 plate,out float edge){
      float angle=(mod(wing.w,4096.)-2048.)*.001;
      float chord=mod(floor(wing.w/4096.),1024.)*.001;
      float thickness=.006+.019*floor(wing.w/4194304.);
      mat2 rotate=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
      vec3 localStart=vec3(start.x,rotate*(start.yz-wing.xy));
      vec3 localDir=vec3(dir.x,rotate*dir.yz);
      vec3 span=vec3(mod(wing.z,4096.)/2048.,thickness,chord);
      if(!clipSlabs(localStart,localDir,-span,span,plate))return false;
      edge=abs(localStart.z+localDir.z*plate.x)/chord;
      return plate.x>.025;
    }
    bool openDeck(vec3 start,vec3 dir,vec4 wing,vec4 high,inout vec2 interval){
      if(wing.w<=0.||wing.x<=high.y*.8)return true;
      float deck=floor(wing.z/4096.)/2048.;
      if(deck<high.y*.45)deck=high.y*.73;
      float span=mod(wing.z,4096.)/2048.-.022;
      vec3 gapLow=vec3(-span,deck,wing.y-.37);
      vec3 gapHigh=vec3(span,high.y+.01,high.z+.01);
      vec3 entry=start+interval.x*dir;
      if(all(greaterThanEqual(entry,gapLow))&&all(lessThanEqual(entry,gapHigh))){
        vec2 opening=interval;
        if(clipSlabs(start,dir,gapLow,gapHigh,opening))interval.x=opening.y;
      }
      return interval.x<interval.y;
    }
    float openArch(vec3 offset,vec3 dir,vec4 axis,float radius,inout vec2 interval){
      float archRadius=radius+.027;
      axis.w+=.078;
      vec3 entry=offset+interval.x*dir;
      float depth=dot(entry,axis.xyz);
      vec3 radial=entry-depth*axis.xyz;
      if(abs(depth)>axis.w||dot(radial,radial)>archRadius*archRadius)return 0.;
      vec2 opening=interval;
      if(!clipTire(offset,dir,axis,archRadius,opening))return 0.;
      interval.x=opening.y;
      return smoothstep(0.,.032,opening.y-opening.x);
    }
`

const roadLayout=roadPatterns.map(({ribs,halfGap,halfGaps,depth},index)=>{
  const offsets=Array.from({length:4},(_,slot)=>(ribs[slot]??2).toFixed(5))
  const widths=Array.from({length:4},(_,slot)=>(slot<ribs.length?halfGaps?.[slot]??halfGap??.003:0).toFixed(6))
  const last=ribs.length>4?`extra=vec2(${ribs[4].toFixed(5)},${(halfGaps?.[4]??halfGap??.003).toFixed(6)});`:''
  return `case ${index}: centers=vec4(${offsets}); widths=vec4(${widths}); ${last} depth=${depth}; break;`
}).join('\n')

const lensAndLayers=`
    vec3 behindRim(vec3 radial,vec3 axis,vec3 ray,float depth,float plane){
      float along=dot(ray,axis);
      float distanceIn=max(0.,abs(depth)-plane*sign(depth));
      return radial+(ray-along*axis)*(distanceIn/max(.04,abs(along)));
    }
    float rimCoverage(sampler2D atlas,vec2 tile,vec2 grid,float angle,float reach,float footprint,float detail,float sweep){
      float radial=${rimScale}*min(reach,1.);
      float sharp=detail*(1.-smoothstep(.09,.34,footprint));
      float level=clamp(log2(max(1.,footprint*${rimScale*rimSize})),0.,4.);
      float average=0.;
      if(sharp<1.)average=textureLod(atlas,(tile+.5+vec2(radial,0.))/grid,level).g;
      if(sharp<=0.)return average;
      vec2 uv=radial*vec2(cos(angle),sin(angle));
      float face=textureLod(atlas,(tile+.5+uv)/grid,level).r;
      // Resolve the shutter arc across the spoke before it becomes a full ring.
      // Suppress extra taps when the pixel footprint already spans the arc.
      float coverage=smoothstep(.35,1.,reach*sweep/max(.0001,footprint));
      if(coverage>0.){
        vec2 center=uv*(1.-.5*sweep*sweep);
        vec2 tangent=sweep*vec2(-uv.y,uv.x);
        float early=textureLod(atlas,(tile+.5+center-tangent)/grid,level).r;
        float late=textureLod(atlas,(tile+.5+center+tangent)/grid,level).r;
        face=mix(face,(early+late)*.5,coverage*(2./3.));
      }
      return mix(average,face,sharp);
    }
    float rimCoverage(sampler2D atlas,vec2 tile,vec2 grid,float angle,float reach,float footprint,float detail){
      return rimCoverage(atlas,tile,grid,angle,reach,footprint,detail,0.);
    }
    float lensMask(sampler2D atlas,vec2 origin,vec2 scale,vec2 size,vec2 pixel,float level){
      vec2 inset=vec2(.5*exp2(ceil(level)));
      vec2 coarse=clamp(pixel,inset,size-inset);
      float coverage=0.;
      if(fract(level)>0.&&any(notEqual(coarse,pixel))){
        vec2 fine=clamp(pixel,.5*inset,size-.5*inset);
        coverage=mix(textureLod(atlas,(origin+fine)*scale,floor(level)).g,textureLod(atlas,(origin+coarse)*scale,ceil(level)).g,fract(level));
      }else coverage=textureLod(atlas,(origin+coarse)*scale,level).g;
      return coverage;
    }
    float castingMask(sampler2D atlas,vec2 tile,vec2 grid,vec2 point,float footprint,bool outside){
      vec2 size=vec2(${castingWidth}.,${castingHeight}.);
      vec2 pixel=(point-vec2(0.,.8))*${castingScale}.+.5*size;
      vec2 margin=min(pixel,size-pixel);
      float edge=min(margin.x,margin.y);
      if(edge<=0.)return 0.;
      vec2 origin=tile*${rimSize}.+vec2(48.,outside?16.:144.);
      float level=clamp(log2(max(1.,footprint*${castingScale}.)),0.,4.);
      return smoothstep(0.,8.,edge)*lensMask(atlas,origin,1./(${rimSize}.*grid),size,pixel,level);
    }
    float lensCoverage(sampler2D atlas,vec2 tile,vec2 grid,vec2 local,vec2 radii,float footprint){
      vec2 size=vec2(${lampColumns}.,${lampRows}.);
      vec2 density=.5*size/radii;
      vec2 span=clamp(footprint*density,vec2(1.),size);
      float major=max(span.x,span.y);
      float width=max(min(span.x,span.y),.25*major);
      vec2 origin=vec2(size.x*tile.x,${rimSize}.*tile.y+${rimSize-lampRows}.);
      vec2 scale=1./(${rimSize}.*grid);
      vec2 pixel=.5*size+local*density;
      float level=log2(width);
      float mask;
      if(major>width){
        vec2 reach=.5*max(vec2(0.),span-width);
        vec2 inset=reach*(4./3.);
        pixel=clamp(pixel,inset,size-inset);
        mask=0.;
        for(int tap=0;tap<4;tap++){
          vec2 offset=reach*(float(tap)*2./3.-1.);
          mask+=.25*lensMask(atlas,origin,scale,size,pixel+offset,level);
        }
      }else mask=lensMask(atlas,origin,scale,size,pixel,level);
      return 1.-.86*mask;
    }
    float rotorMarks(float pattern,bool paired,bool outside,float angle,float radial,float radius,float blur,float detail){
      if(pattern<=0.||radius<=0.||(!outside&&(pattern==3.||(pattern==1.&&!paired))))return 0.;
      float gap,width,average;
      if(pattern==1.){
        float slots=paired?6.:12.;
        float rotation=(fract(angle*(slots/6.2831853)+.5-(outside?0.:.5))-.5)*(6.2831853/slots);
        vec2 sector=radial*vec2(cos(rotation),sin(rotation))-vec2(.77*radius,0.);
        vec2 along=vec2(.932327,.361615);
        gap=length(sector-along*clamp(dot(sector,along),-.172*radius,.172*radius));
        width=.002;
        float reach=abs(radial-.77*radius)-.172*radius*along.x;
        average=(1.-smoothstep(-blur,width+blur,reach))*min(1.,2.*width*slots/(6.2831853*radial*along.x));
      }else{
        float row=clamp(floor((radius-radial-.011)/(.115*radius)+.5),0.,3.);
        float center=radius*(1.-.115*row)-.011;
        float rotation=fract((1.5707963-angle)*(28./6.2831853)-row*.18+.5)-.5;
        float pitch=.2243995*center;
        float offset=radial-center;
        width=.0042;
        gap=length(vec2(rotation*pitch,offset));
        float distance=max(0.,abs(offset)-.5*blur);
        average=min(1.,2.*sqrt(max(0.,width*width-distance*distance))/pitch)
          *(1.-smoothstep(width,width+.5*blur,abs(offset)));
      }
      float mark=(1.-smoothstep(width-blur,width+blur,gap))*min(1.,width/blur);
      return mix(average,mark,detail)*(pattern==3.?.55:1.);
    }
    float roadTread(float code,float offset,float halfWidth,float footprint,float wear){
      vec4 centers=vec4(0.),widths=vec4(0.);
      vec2 extra=vec2(0.);
      float depth=0.;
      switch(int(mod(floor(code/64.),32.))){
        ${roadLayout}
        default:break;
      }
      vec4 gap=abs(offset-halfWidth*centers);
      vec4 cover=clamp((widths+.5*footprint-gap)/footprint,vec4(0.),min(vec4(1.),2.*widths/footprint));
      float coverage=dot(cover,vec4(1.));
      if(extra.y>0.){
        float distanceToGroove=abs(offset-halfWidth*extra.x);
        coverage+=clamp((extra.y+.5*footprint-distanceToGroove)/footprint,0.,min(1.,2.*extra.y/footprint));
      }
      float trench=mix(depth,.0016,wear);
      return min(1.,coverage)*(.19+.54*smoothstep(.001,.006,trench));
    }
    float compoundBand(float radial,float radius,float rimRadius,float footprint){
      float offset=(rimRadius<.2?.055:.043)*.56;
      float center=(rimRadius+radius)*.5-.003;
      vec2 distanceToBand=abs(radial-center+vec2(offset,-offset));
      vec2 cover=clamp((.0017+.5*footprint-distanceToBand)/footprint,0.,min(1.,.0034/footprint));
      return cover.x+cover.y;
    }
    float rainChannels(float band,bool rear,float offset,float halfWidth,float footprint){
      vec3 channels=band<4.5?vec3(.17,.52,.74):band<5.5?vec3(47.,118.,0.)/215.:vec3(41.,104.,140.)/215.;
      float width=halfWidth*(band<4.5?.019:4./215.);
      vec3 widths=vec3(width,width,band>5.5||(band<4.5&&rear)?width:0.);
      vec3 centers=channels*halfWidth;
      vec3 limit=min(vec3(1.),2.*widths/footprint);
      vec3 left=clamp((widths+.5*footprint-abs(centers+offset))/footprint,vec3(0.),limit);
      vec3 right=clamp((widths+.5*footprint-abs(centers-offset))/footprint,vec3(0.),limit);
      return .73*min(1.,dot(left+right,vec3(1.)));
    }
    float sweepLamp(inout vec4 lamp,inout float height){
      if(lamp.y>=0.)return 0.;
      float shape=floor(-lamp.y/4096.);
      height=floor(shape/128.)*.002;
      lamp.y=mod(-lamp.y,4096.)*.0005;
      return (mod(shape,128.)-64.)*.002;
    }
    float beamCoverage(vec2 offset,vec2 radii,float rise,float diffusion){
      offset.y-=rise*clamp(offset.x/radii.x,-1.,1.);
      offset/=radii+.55*diffusion;
      return 1.-smoothstep(.45,1.27,dot(offset,offset));
    }
    vec4 lampRings(inout vec4 lamp){
      vec2 shape=floor(lamp.yz/4096.);
      vec4 rings=vec4(mod(shape.y,64.),floor(shape.y/64.),mod(shape.x,64.)-32.,floor(shape.x/64.));
      lamp.yz=mod(lamp.yz,4096.)*vec2(.0005,.001);
      lamp.w=-lamp.w;
      return rings*vec4(.002,.002,.002,1./63.);
    }
    float ringDistance(vec4 rings,vec4 lamp,vec2 hit){
      vec2 local=vec2((hit.x-lamp.x)*sign(lamp.x),hit.y-lamp.y);
      float radius=length(local+vec2(rings.y>0.?lamp.w-rings.x:0.,0.));
      float gap=max(radius-rings.x,rings.x*rings.w-radius);
      if(rings.y>0.){
        radius=length(local-vec2(lamp.w-rings.y,rings.z));
        gap=min(gap,max(radius-rings.y,rings.y*rings.w-radius));
      }
      return gap;
    }
    void vehicleLayer(float travel,vec3 finish,float weight,inout vec4 front,inout vec4 behind,inout float first,inout float cutoff){
      if(weight<=0.||travel>=cutoff)return;
      if(travel<first){
        behind=front;
        front=vec4(finish,weight);
        cutoff=weight>=1.?travel:first;
        first=travel;
      }else if(travel>first){
        behind=vec4(finish,weight);
        cutoff=travel;
      }
    }
    vec3 vehicleComposite(vec3 background,vec4 front,vec4 behind){
      return mix(mix(background,behind.rgb,behind.a),front.rgb,front.a);
    }
`

export const archGeometry=`
    float roadTyreSpan(float code){
      float width=mod(code,64.);
      return width==0.?.128:(width+30.)*.0025;
    }
    float axleWidth(float code){
      if(code<0.)return mod(-code,2048.)/4096.;
      if(code>1.)return roadTyreSpan(code);
      return code;
    }
    vec4 axleSize(vec4 axis){
      if(axis.x>1.)axis.x=sqrt(max(0.,1.-dot(axis.yz,axis.yz)));
      axis.w=axleWidth(axis.w);
      return axis;
    }
    float fixedArch(vec3 start,vec3 dir,vec4 hub,float code,inout vec2 interval){
      vec3 point=start+interval.x*dir;
      float reach=point.x*sign(hub.x)-(.32+floor(code/262144.)*.005);
      if(reach<=0.)return 0.;
      float width=hub.w+mod(floor(code/4096.),64.)*.001;
      vec2 local=point.yz-vec2(hub.w,sign(hub.z)*mod(code,4096.)*.0005);
      vec2 lower=vec2(max(0.,local.x),local.y);
      float inside=width*width-dot(lower,lower);
      if(inside<=0.)return smoothstep(-2.*width*min(.026,.008+.005*interval.x),0.,inside);
      float stepBack=reach/max(.00001,-dir.x*sign(hub.x));
      float stepEnd=(width-local.y*sign(dir.z))/max(.00001,abs(dir.z));
      float span=min(interval.y-interval.x,min(stepBack,stepEnd));
      if(local.x+span*dir.y>0.){
        float speed=dot(dir.yz,dir.yz),slope=dot(local,dir.yz);
        float discriminant=slope*slope+speed*(width*width-dot(local,local));
        if(speed>.000001)span=min(span,(-slope+sqrt(max(0.,discriminant)))/speed);
      }
      interval.x+=span;
      return 1.;
    }
`

export const vehicleLayers=lensAndLayers+archGeometry

export const hullIntersection=`
  #ifdef VEHICLE_COUNT
    ${hullPlanes}
    ${vehicleLayers}
    struct VehicleHull {
      vec4 low,high;
      vec4 sumLow,diffLow,sumHigh,diffHigh;
      vec4 rotation,brakeGlow;
      vec4 translation;
      vec4 color,materials;
      vec4 sphere,floorBox,lamps[3],lampHeight;
      vec4 headlamps[2];
      vec4 headHeight;
      vec4 hubs[4],axleX,axleYZ,treads,wheelMotion,wing;
    };
    uniform VehicleHull vehicleHulls[VEHICLE_COUNT];
    uniform sampler2D rimAtlas;
    vec2 atlasGrid(){return vec2(textureSize(rimAtlas,0))/${rimSize}.;}
    int atlasRow(int vehicle){return vehicle%max(1,textureSize(rimAtlas,0).y/${rimSize});}
    vec4 wheelAxis(VehicleHull hull,int wheel){
      float code=abs(hull.axleYZ[wheel]);
      vec2 yz=(vec2(mod(code,4096.),floor(code/4096.))-2048.)/2047.;
      vec3 axis=vec3(hull.axleX[wheel],yz);
      if(axis.x<=1.)axis=normalize(axis);
      return vec4(axis,hull.treads[wheel]);
    }
    bool vehicleAt(vec3 position){
      for(int index=0;index<VEHICLE_COUNT;index++){
        vec4 sphere=vehicleHulls[index].sphere;
        vec3 offset=position-sphere.xyz;
        if(sphere.w<=0.||dot(offset,offset)>sphere.w)continue;
        vec3 local=turnVector(vehicleHulls[index].rotation,position)+vehicleHulls[index].translation.xyz;
        if(all(greaterThan(local,vehicleHulls[index].low.xyz-.18))&&all(lessThan(local,vehicleHulls[index].high.xyz+.18)))return true;
      }
      return false;
    }
    vec3 wheelFinish(vec3 hit,vec3 dir,vec4 axis,float radius,float motion,float rimRadius,float caliper,float packedUp,float appearance,float heat,float tread,bool rear,float side,float distanceToEye,vec2 tile){
      float depth=dot(hit,axis.xyz);
      vec3 radial=hit-depth*axis.xyz;
      float reach=length(radial)/max(.02,rimRadius);
      float cap=smoothstep(.92,1.,abs(depth)/axis.w);
      float facing=mix(abs(dot(radial/radius,dir)),abs(dot(dir,axis.xyz)),cap);
      float projected=projection[2][3]==0.?1.:distanceToEye;
      float footprint=max(.0001,2.*pixelSize.y*projected/(projection[1][1]*max(.18,facing)));
      float sheen=pow(1.-clamp(facing,0.,1.),3.);
      vec3 rubber=vec3(.006,.007,.009)+vec3(.014,.017,.021)*sheen;
      float moisture=0.,dirt=0.;
      vec3 mud=vec3(0.);
      if(tread<0.||tread>1.){
        float code=floor(abs(tread)/2048.);
        moisture=mod(code,32.)/31.;
        dirt=mod(floor(code/32.),32.)/31.;
        float band=tread<0.?floor(code/1024.):0.;
        rubber=mix(rubber,rubber*.74+vec3(.026,.032,.038)*sheen,moisture);
        if((tread>1.||band>=4.)&&cap<1.&&distanceToEye<12.){
          float groove;
          if(tread>1.){
            groove=roadTread(tread,depth*side,roadTyreSpan(tread),footprint,floor(code/1024.)/7.);
          }else{
            groove=rainChannels(band,rear,depth,axis.w,footprint);
          }
          rubber*=1.-groove*(1.-cap)*(1.-smoothstep(5.,12.,distanceToEye));
        }
        if(band>0.&&band<=4.&&cap>0.&&depth*side>0.){
          float label=compoundBand(length(radial),radius,rimRadius,footprint);
          vec3 ink=band>3.5?vec3(.0185,.262,.913):band>2.5?vec3(.768,.776,.716):band>1.5?vec3(1.,.61,.0296):vec3(1.,.0343,.0497);
          rubber=mix(rubber,.33*ink,label*cap);
        }
        mud=mix(vec3(.172,.117,.068),vec3(.064,.039,.021),moisture);
        rubber=mix(rubber,.49*mud,dirt*mix(.93,.64,cap)*smoothstep(.93,1.06,reach));
      }
      if(cap<=0.||reach>1.05)return rubber;
      float rim=smoothstep(.87,.95,reach)*(1.-smoothstep(.98,1.05,reach));
      float hub=1.-smoothstep(.18,.28,reach);
      float spokes=mod(appearance,32.);
      if(spokes<=0.)return rubber+cap*vec3(.052,.058,.065)*(.41+.59*rim+.28*hub);
      vec3 tint=mod(floor(appearance/vec3(32.,2048.,131072.)),64.)/63.;
      vec3 alloy=vec3(.047,.052,.058)+tint*tint*vec3(.34,.37,.4);
      bool paired=motion<0.;
      motion=abs(motion);
      float phase=mod(motion,512.)*(6.2831853/512.);
      float dust=mod(floor(motion/512.),8.)/7.;
      float damage=mod(floor(motion/4096.),8.)/7.;
      float pattern=mod(floor(motion/32768.),4.);
      float detail=floor(motion/131072.)/126.;
      if(dust>0.){
        vec3 powder=mix(vec3(.027,.023,.02),vec3(.013,.011,.01),moisture);
        float deposit=.065+.29*smoothstep(.031,.085,reach*rimRadius)*(1.-.55*rim)+.18*(1.-rim);
        alloy=mix(alloy,powder,dust*deposit);
      }
      float rotor=mod(heat,256.)/255.;
      float hotRed=mod(floor(heat/256.),256.)/110.;
      float hotGreen=floor(heat/65536.)/700.;
      vec3 emission=vec3(hotRed,hotGreen,.07*hotGreen);
      vec3 discPoint=radial,caliperPoint=radial,spokePoint=radial;
      float barrel=rimRadius,castingDepth=0.;
      if(rotor>0.){
        ivec2 origin=ivec2(tile)*${rimSize};
        vec2 discPlanes=texelFetch(rimAtlas,origin,0).rg*.51-.256;
        vec2 coverPlanes=texelFetch(rimAtlas,origin+ivec2(1,0),0).rg*.51-.256;
        vec2 rimPlanes=texelFetch(rimAtlas,origin+ivec2(2,0),0).rg*vec2(.51,.255)+vec2(-.256,.1);
        bool outside=side*depth>0.;
        float discPlane=outside?discPlanes.x:discPlanes.y;
        float coverPlane=outside?coverPlanes.x:coverPlanes.y;
        discPoint=behindRim(radial,axis.xyz,dir,depth,side*discPlane);
        caliperPoint=behindRim(radial,axis.xyz,dir,depth,side*coverPlane);
        castingDepth=abs(coverPlane-discPlane);
        barrel=rimPlanes.y;
        if(rimPlanes.x>-.255)spokePoint=behindRim(radial,axis.xyz,dir,depth,side*rimPlanes.x);
      }
      float contact=length(discPoint)/max(.001,rimRadius*rotor);
      float disc=rotor>0.?1.-smoothstep(.94,1.04,contact):1.-smoothstep(.67,.82,reach);
      vec3 forward=normalize(vec3(-axis.z,0.,axis.x));
      float angle=reach>.08?atan(dot(radial,forward),dot(radial,cross(forward,axis.xyz)))-phase:0.;
      if(dirt>0.){
        float spread=smoothstep(.32,.94,reach);
        float streak=.87+.13*sin(108.*reach*rimRadius+2.9*detail*sin(7.*angle));
        float stain=dirt*spread*streak*(.215+.105*rim);
        alloy=mix(alloy,mud,stain);
      }
      if(damage>0.&&reach>.74){
        float sector=.8*(rear?-1.:1.)*cos(angle)+.6*sign(depth)*sin(angle);
        float arc=smoothstep(.96-1.22*damage,1.-.69*damage,sector);
        float face=smoothstep(-.009-.033*damage,-.004,rimRadius*(reach-1.));
        float scour=mix(.08+.4*damage,arc,detail)*face*smoothstep(0.,.25,damage);
        alloy=mix(alloy,vec3(.55,.52,.47),.79*scour);
      }
      float spokeReach=length(spokePoint)/rimRadius;
      float spokeAngle=spokeReach>.08?atan(dot(spokePoint,forward),dot(spokePoint,cross(forward,axis.xyz)))-phase:0.;
      vec2 grid=atlasGrid();
      // One third of the exposure angle, estimated from the packed spoke contrast.
      float sweep=.98*sqrt(1.-detail)/(spokes*(1.+.59*sqrt(detail)));
      float spoke=rimCoverage(rimAtlas,tile,grid,spokeAngle,spokeReach,footprint/rimRadius,detail,sweep);
      float edge=max(.002,.5*footprint);
      if(rotor>0.&&depth*side>0.&&spoke<1.){
        ivec2 origin=ivec2(tile)*${rimSize};
        vec2 back=texelFetch(rimAtlas,origin+ivec2(3,0),0).rg;
        if(back.y>0.){
          vec2 flange=texelFetch(rimAtlas,origin+ivec2(4,0),0).rg;
          vec3 centerPoint=behindRim(radial,axis.xyz,dir,depth,side*(flange.y*.51-.256));
          float clearance=min(length(discPoint)-back.y*.255,length(centerPoint)-flange.x*.255);
          spoke=max(spoke,1.-smoothstep(-edge,edge,clearance));
        }
        float inner=back.x*.51-.256;
        if(inner>-.255&&spoke<1.&&detail>0.&&footprint<rimRadius*.34){
          vec3 backPoint=behindRim(radial,axis.xyz,dir,depth,side*inner);
          float blend=smoothstep(.5*footprint,1.5*footprint,length(backPoint-spokePoint));
          if(blend>0.){
            float backReach=length(backPoint)/rimRadius;
            float backAngle=backReach>.08?atan(dot(backPoint,forward),dot(backPoint,cross(forward,axis.xyz)))-phase:0.;
            float innerMask=rimCoverage(rimAtlas,tile,grid,backAngle,backReach,footprint/rimRadius,detail,sweep);
            spoke=mix(spoke,max(spoke,innerMask),blend);
          }
        }
      }
      float spokeBand=1.-smoothstep(.88,1.,spokeReach);
      float vent=0.;
      if(pattern>0.&&contact>.5&&contact<1.02&&distanceToEye<10.){
        float discAngle=atan(dot(discPoint,forward),dot(discPoint,cross(forward,axis.xyz)))-phase;
        float blur=max(.0005+.00046*distanceToEye,.5*footprint);
        vent=rotorMarks(pattern,paired,depth*side>0.,discAngle,length(discPoint),rotor*rimRadius,blur,detail)
          *(1.-smoothstep(5.,10.,distanceToEye));
      }
      float steel=max(0.,.18*disc-.12*vent);
      vec3 rotorMetal=vec3(.116,.131,.145)*steel;
      float wall=rotor>0.?smoothstep(barrel-edge,barrel+edge,length(discPoint)):0.;
      rotorMetal=mix(rotorMetal,alloy*(.075+.055*sheen),wall);
      float cover=0.;
      if(caliper>0.&&rotor>0.&&distanceToEye<14.){
        vec3 fixedForward=normalize(cross(axis.xyz,carrierUp(packedUp)));
        vec3 fixedUp=cross(fixedForward,axis.xyz);
        if(rear)fixedForward=-fixedForward;
        vec3 displacement=discPoint-caliperPoint;
        vec2 delta=vec2(dot(displacement,fixedUp),dot(displacement,fixedForward))/(rimRadius*rotor);
        vec2 fixedPoint=vec2(dot(caliperPoint,fixedUp),dot(caliperPoint,fixedForward))/(rimRadius*rotor);
        float spread=footprint/(rimRadius*rotor);
        float interval=min(.8,.017/max(.001,castingDepth));
        float separation=smoothstep(.2*spread,.8*spread,length(delta)*interval);
        vec2 first=fixedPoint+delta*(.15+.5*interval*(1.-separation));
        float housing=castingMask(rimAtlas,tile,grid,first,spread,side*depth>0.);
        if(separation>0.&&housing<1.){
          vec2 last=first+delta*(interval*separation);
          housing=max(housing,castingMask(rimAtlas,tile,grid,last,spread,side*depth>0.));
        }
        cover=housing*(1.-smoothstep(7.,14.,distanceToEye));
        vec3 enamel=mod(floor(caliper/vec3(64.,2048.,65536.)),32.)/31.;
        vec3 finish=enamel*enamel;
        vec3 radiance=vec3(0.);
        if((heat>=256.||dust>0.)&&cover>0.){
          float overhang=max(0.,(length(fixedPoint)-1.)*rimRadius*rotor);
          float gap=length(vec2(overhang,.55*castingDepth));
          float proximity=1.-smoothstep(.002,.042,gap);
          float flank=clamp(1.-abs(dot(dir,axis.xyz)),0.,1.);
          float wet=moisture*(1.-smoothstep(0.,.46,hotRed));
          vec3 powder=mix(vec3(.026,.022,.018),vec3(.012,.011,.01),wet);
          finish=mix(finish,powder,dust*(.18+.25*proximity+.12*flank));
          radiance=emission*proximity*(.018+.145*flank)*(.34+.66*finish);
        }
        vec3 paint=vec3(.014,.015,.017)+.29*finish+radiance;
        rotorMetal=mix(rotorMetal,paint,cover);
      }
      if(rotor>0.){
        float aperture=1.-smoothstep(barrel-edge,barrel+edge,length(radial));
        if(side*depth<0.)spoke*=1.-max(disc,cover);
        else aperture*=1.-smoothstep(barrel-edge,barrel+edge,length(spokePoint));
        spoke=1.-(1.-spoke)*aperture;
      }
      vec3 radialMetal=rotorMetal*(1.-spoke)+alloy*(rim+.29*hub+.22*spoke*spokeBand*(1.-hub));
      if(heat>=256.){
        float band=smoothstep(.44,.62,contact)*(1.-smoothstep(.87,1.04,contact));
        rubber+=emission*cap*band*(1.-spoke)*.61*(1.-.76*vent)*(1.-cover)*(1.-wall);
      }
      return rubber+cap*radialMetal*(.64+.36*sheen);
    }
    vec3 lensProfile(float code){
      if(code>=0.)return vec3(0.,0.,code);
      vec2 tilt=vec2(mod(floor(-code/1024.),128.),floor(-code/131072.));
      return vec3((tilt-64.)*.0025,mod(-code,1024.)/8192.);
    }
    vec3 lensSurface(inout vec4 lamp,vec3 axis,vec3 start,vec3 dir){
      if(lamp.w<1.)return axis;
      vec2 depth=vec2(mod(floor(lamp.w/4096.),64.),floor(lamp.w/262144.))*.005;
      bool divided=mod(lamp.w,4096.)>=2048.;
      lamp.w=mod(lamp.w,2048.)/2048.;
      float slope=.5*(depth.y-depth.x);
      if(divided){
        float reach=dot(start-lamp.xyz,axis)/max(.08,-dot(axis,dir));
        float bend=max(.005,.17*lamp.w);
        slope=mix(-depth.x,depth.y,smoothstep(-bend,bend,start.x+reach*dir.x-lamp.x));
      }else lamp.z-=axis.z*.5*(depth.x+depth.y);
      axis.x+=clamp(slope/lamp.w,-1.4,1.4);
      return normalize(axis);
    }
    float windowPost(float code,float depth,float height,float softness){
      float center=mod(code,128.)*.0125-(mod(floor(code/128.),32.)-6.)*height/14.;
      float halfWidth=floor(code/4096.)*.004;
      return clamp(.5+.5*(halfWidth-abs(depth-center))/softness,0.,min(1.,halfWidth/softness));
    }
    vec3 materialRGB(float code){
      return mod(floor(code/vec3(1.,256.,65536.)),256.)/255.;
    }
    vec3 tailSpectrum(float code){
      vec3 color=materialRGB(code);
      return color.r>0.?color/color.r:vec3(1.,.037,.0056);
    }
    float paneCoverage(int vehicle,int pane,vec2 local,vec2 dimensions,float softness){
      float column=pane<2?float(pane)*${sideColumns}.:${2*sideColumns}.+float(pane-2)*${endColumns}.;
      vec2 size=vec2(pane<2?${sideColumns}.:${endColumns}.,${paneRows}.);
      vec2 origin=vec2(${glazingStart}.+column,float(vehicle)*${rimSize}.+${rimSize-paneRows}.);
      vec2 density=size/dimensions;
      float level=clamp(log2(max(1.,softness*min(density.x,density.y))),0.,4.);
      return lensMask(rimAtlas,origin,1./vec2(textureSize(rimAtlas,0)),size,local*density,level);
    }
    float panelDent(VehicleHull hull,int vehicle,vec3 hit,vec3 edge,float softness){
      if((int(hull.materials.w)&8388608)==0||hit.y>=${dentHeight})return 0.;
      float side=smoothstep(-softness,softness,edge.z-edge.x);
      vec2 offset=(hit.xz-hull.low.xz)/(hull.high.xz-hull.low.xz);
      vec2 size=vec2(${dentColumns}.,${dentRows}.);
      float row=size.y*hit.y/${dentHeight};
      vec2 origin=vec2(${deckStart}.,float(vehicle+1)*${rimSize}.-size.y);
      vec2 scale=1./vec2(textureSize(rimAtlas,0));
      float level=clamp(log2(max(1.,softness*size.y/${dentHeight})),0.,3.);
      float pressure=0.;
      if(side>0.){
        vec2 panel=origin+vec2(hit.x>0.?size.x:0.,0.);
        pressure=side*lensMask(rimAtlas,panel,scale,size,vec2(offset.y*size.x,row),level);
      }
      if(side<1.){
        vec2 panel=origin+vec2((hit.z>0.?3.:2.)*size.x,0.);
        pressure+=(1.-side)*lensMask(rimAtlas,panel,scale,size,vec2(offset.x*size.x,row),level);
      }
      return smoothstep(.09,.77,pressure)*(1.-smoothstep(.12,.42,min(edge.x,edge.z)));
    }
    vec3 coatedPaint(VehicleHull hull,int vehicle,vec3 hit,vec3 dir,float softness,vec3 pigment){
      float coat=mod(floor(hull.materials.w/4096.),256.)/255.;
      vec3 nearEdge=hit-hull.low.xyz,farEdge=hull.high.xyz-hit;
      vec3 edge=min(nearEdge,farEdge);
      float wear=panelDent(hull,vehicle,hit,edge,softness);
      if((int(hull.materials.w)&1048576)!=0&&edge.x<.21&&hit.y<.51+softness){
        ivec2 info=ivec2(${filmInfo},vehicle*${rimSize}+${rimSize-lampRows});
        vec2 y=vec2(texelFetch(rimAtlas,info,0).g,texelFetch(rimAtlas,info+ivec2(1,0),0).g)*.51;
        vec2 z=vec2(texelFetch(rimAtlas,info+ivec2(2,0),0).g,texelFetch(rimAtlas,info+ivec2(3,0),0).g)*4.25-2.;
        vec2 base=vec2(y.x,z.x),end=vec2(y.y,z.y);
        vec2 gap=min(hit.yz-base,end-hit.yz);
        if(min(gap.x,gap.y)>-softness&&all(greaterThan(end,base))){
          vec2 size=vec2(${filmColumns}.,${filmRows}.);
          vec2 density=size/(end-base);
          vec2 origin=vec2(hit.x>0.?${2*rimSize}.:0.,float(vehicle)*${rimSize}.+${filmTop}.);
          float level=clamp(log2(max(1.,softness*min(density.x,density.y))),0.,4.);
          float ink=lensMask(rimAtlas,origin,1./vec2(textureSize(rimAtlas,0)),size,(hit.yz-base)*density,level);
          ink*=smoothstep(-softness,softness,min(gap.x,gap.y))*(1.-smoothstep(.08,.21,edge.x));
          vec3 film=vec3(texelFetch(rimAtlas,info+ivec2(4,0),0).g,texelFetch(rimAtlas,info+ivec2(5,0),0).g,texelFetch(rimAtlas,info+ivec2(6,0),0).g);
          pigment=mix(pigment,film,ink*(1.-smoothstep(.04,.5,wear)));
        }
      }
      if(wear>0.){
        pigment=mix(pigment,vec3(.055,.049,.04),.56*wear);
        pigment=mix(pigment,vec3(.26,.23,.19),.48*smoothstep(.4,.9,wear));
        coat*=1.-.86*wear;
      }
      vec3 paint=pigment*.42+vec3(.009);
      if(coat<=0.)return paint;
      vec3 normal=sign(nearEdge-farEdge)*max(vec3(0.),1.-(edge-min(min(edge.x,edge.y),edge.z))/.19);
      float facing=clamp(-dot(normal,dir)*inversesqrt(max(.0001,dot(normal,normal))),0.,1.);
      float grazing=1.-facing;
      float sheen=grazing*grazing*grazing*coat;
      return paint*(1.-.11*sheen)+vec3(.029,.036,.045)*sheen;
    }
    vec3 glassFinish(VehicleHull hull,int vehicle,vec3 hit,float softness,vec2 posts,vec3 paint,vec2 levels){
      vec3 low=mod(floor(hull.color.rgb/256.),256.),high=floor(hull.color.rgb/65536.);
      float rise=(hit.y-levels.x)/(levels.y-levels.x);
      vec2 tilt=vec2(mod(high.z,16.)/32.,(floor(high.z/16.)-8.)/24.);
      vec2 edges=vec2((64.-low.y)/128.,high.y*.01)+tilt*clamp((rise-.15)/.35,-.25,1.6);
      float lateral=hit.x>0.?min(hull.high.x,min(hull.sumHigh.z-hit.y,(hull.sumLow.w-hit.y)/${windowSlope})):
        min(-hull.low.x,min(-hull.diffLow.z-hit.y,(hull.diffLow.w-hit.y)/${windowSlope}));
      float front=max(hull.low.z,max(hit.y-hull.diffHigh.x,(hit.y-hull.diffHigh.w)/${hoodSlope}));
      float rear=min(hull.high.z,min(hull.sumHigh.x-hit.y,(hull.sumHigh.w-hit.y)/${deckSlope}));
      float side=smoothstep(-softness,softness,min(hit.z-front,rear-hit.z)-(lateral-abs(hit.x)));
      float span=mix(low.z*.005-abs(hit.x),min(hit.z-edges.x,edges.y-hit.z),side);
      int panes=int(floor(hull.materials.w/256.));
      bool aft=hit.z-front>rear-hit.z;
      int pane=side>.5?(hit.x>0.?1:0):(aft?3:2);
      bool mapped=(panes&(1<<pane))!=0;
      bool window=mapped||high.y>0.||(!aft&&side<=.5);
      vec3 tint=vec3(.028,.037,.04)+materialRGB(hull.materials.z)*mix(.46,.85,mod(hull.materials.w,256.)/255.);
      float glass=smoothstep(-softness,softness,min(span,min(hit.y-levels.x,levels.y-hit.y)));
      if(mapped){
        float reach=pane<2?hull.high.z-hull.low.z:low.z*.01;
        float across=pane<2?hit.z-hull.low.z:hit.x+.5*reach;
        vec2 dimensions=vec2(reach,levels.y-levels.x);
        float inset=min(min(across,reach-across),min(hit.y-levels.x,levels.y-hit.y));
        float mask=paneCoverage(vehicle,pane,vec2(across,hit.y-levels.x),dimensions,softness);
        float confidence=smoothstep(.04,.39,abs(side-.5));
        float edge=smoothstep(-softness,softness,inset);
        if(high.y>0.)confidence*=1.-smoothstep(.6,.96,glass);
        glass=mix(glass,mask*edge,confidence);
      }
      if(posts.x>0.&&side*glass>0.){
        float offset=hit.y-.5*(levels.x+levels.y);
        float divider=windowPost(posts.x,hit.z,offset,softness);
        divider=max(divider,windowPost(posts.y,hit.z,offset,softness));
        tint=mix(tint,vec3(.006,.008,.011),side*divider);
        glass=max(glass,side*divider);
      }
      return window?mix(paint,tint,glass):paint;
    }
    vec3 bodyFinish(VehicleHull hull,int vehicle,vec3 hit,vec3 dir,float softness,vec2 posts){
      vec3 code=hull.color.rgb;
      bool glazed=code.r>=1.1;
      vec3 pigment=mod(code,256.)/255.;
      vec3 paint=coatedPaint(hull,vehicle,hit,dir,softness,glazed?pigment*pigment:code);
      vec2 levels=vec2(mod(floor(code.r/256.),256.),floor(code.r/65536.))*.008;
      if(glazed&&levels.y-levels.x>=.11&&hit.y>=levels.x-softness&&hit.y<=levels.y+softness){
        paint=glassFinish(hull,vehicle,hit,softness,posts,paint,levels);
      }
      return paint;
    }
    float deckSample(int vehicle,float offset,float row){
      vec2 pixel=vec2(${deckStart+deckCenter}.5+clamp(offset/${deckStep},-${deckCenter}.,${deckCenter}.),float(vehicle)*${rimSize}.+${rimSize-lampRows}.5+row);
      return textureLod(rimAtlas,pixel/vec2(textureSize(rimAtlas,0)),0.).g;
    }
    float lensFootprint(float travel,float angle,float diffusion,float eye);
    float lampProtection(int vehicle,int slot){
      return texelFetch(rimAtlas,ivec2(${exposureInfo}+slot,vehicle*${rimSize}+${rimSize-lampRows}),0).g;
    }
    vec2 roofGlow(VehicleHull hull,int vehicle,vec3 start,vec3 dir,float cone,float eye){
      vec4 lamp=hull.lamps[1];
      if(lamp.x>1.)lamp.xy=(mod(lamp.xy,4096.)-vec2(2048.,0.))*.0005;
      float code=hull.lampHeight.y;
      float slope=(mod(floor(code/256.),2048.)-128.)/512.;
      float thickness=mod(code,256.)/3000.;
      float travel=(lamp.z-start.z)/dir.z;
      if(travel<=.025||travel>=18.)return vec2(0.);
      vec2 hit=start.xy+travel*dir.xy-lamp.xy;
      // Only rays in the softened outline need the two deck atlas lookups.
      float diffusion=min(.09,travel*cone);
      float softness=.014+.004*travel+diffusion;
      vec2 excess=abs(hit)-vec2(lamp.w,thickness);
      float gap=length(max(excess,vec2(0.)))+min(max(excess.x,excess.y),0.);
      if(gap>=softness)return vec2(0.);
      float depth=max(.08,hull.high.z-lamp.z);
      float across=dir.x/dir.z;
      float reach=deckSample(vehicle,hit.x+across*depth,1.);
      if(reach>0.){
        depth*=reach;
        slope+=(deckSample(vehicle,hit.x+across*depth,0.)*255.-32.)*.0005;
      }
      float clearance=(slope+dir.y/dir.z)*depth+clamp(hit.y,-thickness,thickness);
      if(clearance<=-.01)return vec2(0.);
      float mask=smoothstep(-.01,.01,clearance)*(1.-smoothstep(-.009-.38*diffusion,softness,gap));
      if(mask>0.){
        float footprint=lensFootprint(travel,-dir.z,diffusion+.002*travel,eye);
        mask*=lensCoverage(rimAtlas,vec2(${centerLampTile}.,vehicle),atlasGrid(),hit,vec2(lamp.w,thickness),footprint);
      }
      return vec2(travel,mask*thickness/(thickness+.6*diffusion)*smoothstep(.35,.76,-dir.z));
    }
    float lensVisibility(float travel,float cutoff,float diffusion){
      return smoothstep(0.,.012+min(.045,diffusion),cutoff-travel);
    }
    float lensFootprint(float travel,float angle,float diffusion,float eye){
      float span=projection[2][3]==0.?1.:eye+travel;
      float pixel=2.*pixelSize.y*span/projection[1][1];
      return max(pixel,diffusion)/max(.35,angle);
    }
    vec3 tailGlow(VehicleHull hull,int vehicle,vec3 start,vec3 dir,float nearest,vec3 finish,float cone,float cutoff,float eye){
      if(dir.z>=-.12||max(hull.color.w,hull.lampHeight.w)<=0.)return finish;
      float aspect=smoothstep(.12,.38,-dir.z);
      float light=0.,emission=0.;
      for(int index=0;index<3;index++){
        vec4 lamp=hull.lamps[index];
        if(lamp.w==0.||hull.lampHeight[index]>=1.)continue;
        bool circular=lamp.w<0.;
        vec4 rings=vec4(0.);
        if(circular)rings=lampRings(lamp);
        vec3 profile=lensProfile(hull.lampHeight[index]);
        vec3 axis=lensSurface(lamp,vec3(profile.xy,1.),start,dir);
        float angle=-dot(axis,dir);
        if(angle<=.09)continue;
        float travel=dot(start-lamp.xyz,axis)/angle;
        float depthFade=1.-smoothstep(.21,.44,abs(travel-nearest));
        if(travel<=0.||travel>=cutoff||depthFade<=0.)continue;
        vec2 hit=start.xy+travel*dir.xy;
        vec2 excess=abs(hit-lamp.xy)-vec2(lamp.w,profile.z);
        float diffusion=min(.09,travel*cone);
        float softness=.014+.004*travel+diffusion;
        float distanceToLamp=length(max(excess,vec2(0.)))+min(max(excess.x,excess.y),0.);
        float thickness=profile.z;
        if(circular){
          distanceToLamp=ringDistance(rings,lamp,hit);
          thickness=max(rings.x,rings.y)*(1.-rings.w);
          softness=.005+.002*travel+diffusion;
        }
        float intensity=thickness/(thickness+.6*diffusion)*smoothstep(.25,.68,angle);
        float coverage=aspect*lensVisibility(travel,cutoff,diffusion+.002*travel)*depthFade*intensity*(1.-smoothstep(-.009-.38*diffusion,softness,distanceToLamp));
        if(coverage>0.&&!circular){
          float footprint=lensFootprint(travel,angle,diffusion+.002*travel,eye);
          int tile=index==1?${centerLampTile}:index/2;
          coverage*=lensCoverage(rimAtlas,vec2(tile,vehicle),atlasGrid(),hit-lamp.xy,vec2(lamp.w,thickness),footprint);
        }
        float power=mix(hull.color.w,hull.lampHeight.w,smoothstep(-.12,.12,hit.x));
        if((int(hull.materials.w)&2097152)!=0&&coverage>0.)power=mix(power,materialRGB(hull.materials.x).r,lampProtection(vehicle,index));
        light=max(light,coverage);
        emission=max(emission,coverage*power);
      }
      return finish*(1.-light)+tailSpectrum(hull.materials.x)*emission;
    }
    vec3 headGlow(VehicleHull hull,int vehicle,vec3 start,vec3 dir,float nearest,vec3 finish,float cone,float cutoff,float eye){
      if(dir.z<=.15||hull.headHeight.z<=0.)return finish;
      int side=start.x+nearest*dir.x<0.?0:1;
      vec4 lamp=hull.headlamps[side];
      if(lamp.w<=0.)return finish;
      float power=(side==0?mod(hull.headHeight.z,4096.):floor(hull.headHeight.z/4096.))/4095.;
      vec3 profile=lensProfile(hull.headHeight[side]);
      float lensHeight=profile.z;
      float rise=sweepLamp(lamp,profile.z);
      vec3 axis=lensSurface(lamp,vec3(profile.xy,-1.),start,dir);
      float angle=-dot(axis,dir);
      if(angle<=.09)return finish;
      float travel=dot(start-lamp.xyz,axis)/angle;
      float alignment=1.-smoothstep(.29,.64,abs(travel-nearest));
      if(travel<=0.||travel>=cutoff||alignment<=0.)return finish;
      float diffusion=min(.1,travel*cone)+.003*travel;
      vec2 radii=vec2(lamp.w,profile.z);
      vec2 offset=start.xy+travel*dir.xy-lamp.xy;
      float glow=beamCoverage(offset,radii,rise,diffusion);
      if(glow<=0.)return finish;
      float footprint=lensFootprint(travel,angle,diffusion,eye);
      float covered=lensCoverage(rimAtlas,vec2(side+2,vehicle),atlasGrid(),offset,vec2(lamp.w,lensHeight),footprint);
      glow*=mix(.35,1.,covered)*smoothstep(.15,.41,dir.z)*lensVisibility(travel,cutoff,diffusion);
      glow*=alignment*smoothstep(.28,.8,angle)*radii.y/(radii.y+.7*diffusion);
      if(hull.headHeight[side]<0.){
        vec2 beam=dir.xy/dir.z;
        vec2 shifted=beam+profile.xy;
        glow*=min(1.,(.075+dot(beam,beam))/(.075+dot(shifted,shifted)));
      }
      vec3 spectrum=hull.materials.y>0.?materialRGB(hull.materials.y):vec3(.897,.991,1.);
      if((int(hull.materials.w)&4194304)!=0)power=max(0.,1.-(1.-power)*lampProtection(vehicle,3+side)*(255./128.));
      return mix(finish,spectrum*power,glow);
    }
    float wheelColor(ivec2 pos){
      vec3 bytes=vec3(texelFetch(rimAtlas,pos,0).g,texelFetch(rimAtlas,pos+ivec2(1,0),0).g,texelFetch(rimAtlas,pos+ivec2(2,0),0).g);
      return dot(round(bytes*255.),vec3(1.,256.,65536.));
    }
    vec3 resolveWheel(vec3 layer,float nearest,vec3 origin,vec3 ray,vec3 base,float strength){
      int slot=int(-layer.x)-1,index=slot/4,wheel=slot%4;
      vec4 rotation=vehicleHulls[index].rotation;
      vec4 hub=vehicleHulls[index].hubs[wheel];
      vec4 axis=axleSize(wheelAxis(vehicleHulls[index],wheel));
      vec4 translation=vehicleHulls[index].translation;
      float code=vehicleHulls[index].treads[wheel];
      axis.w=layer.y;
      if(hub.w>1.)hub.w=mod(hub.w,4096.)/4096.;
      vec3 dir=turnVector(rotation,ray);
      vec3 offset=turnVector(rotation,origin)+translation.xyz-hub.xyz;
      vec3 hit=offset+nearest*dir;
      float rimProfile=hub.z<0.?vehicleHulls[index].low.w:vehicleHulls[index].high.w;
      float rimRadius=rimProfile<0.?mod(-rimProfile,64.)*.00635:rimProfile;
      float motion=vehicleHulls[index].wheelMotion[wheel];
      float heat=vehicleHulls[index].brakeGlow[wheel];
      int row=atlasRow(index);
      float alloy=vehicleHulls[index].headHeight.w,enamel=-rimProfile;
      if(vehicleHulls[index].axleYZ[wheel]<0.){
        ivec2 info=ivec2(${deckStart}+wheel*6,row*${rimSize}+${wheelInfoRow});
        alloy=wheelColor(info);
        enamel=wheelColor(info+ivec2(3,0));
      }
      vec3 tire=wheelFinish(hit,dir,axis,hub.w,motion,rimRadius,heat>0.?enamel:0.,translation.w,alloy,abs(heat),code,hub.z>0.,sign(hub.x),length(origin)+nearest,vec2(wheel,row));
      if(layer.z!=0.){
        float face=smoothstep(.92,1.,abs(dot(hit,axis.xyz))/axis.w);
        tire*=1.+.64*face*min(0.,layer.z);
        tire+=vec3(.061,.073,.084)*max(0.,layer.z)*face;
      }
      float contact=1.-smoothstep(.0,.24,nearest);
      return mix(base,tire,max(strength*.84,contact*.54));
    }
    // Deferred layer IDs 1..4*N are wheels. The next N are car bodies, with the arch
    // coverage and lamp cutoff saved before this surface changed the depth interval.
    const int bodyLayerStart=4*VEHICLE_COUNT+1;
    vec3 resolveBody(vec3 layer,float nearest,vec3 origin,vec3 ray,vec3 base,float strength,float cone){
      int index=int(-layer.x)-bodyLayerStart;
      VehicleHull hull=vehicleHulls[index];
      vec3 start=turnVector(hull.rotation,origin)+hull.translation.xyz;
      vec3 dir=turnVector(hull.rotation,ray);
      vec3 hit=start+nearest*dir;
      vec2 posts=floor(vec2(hull.color.w,hull.lampHeight.w)/256.);
      if(posts.x>0.){
        hull.color.w=mod(hull.color.w,256.)/255.;
        hull.lampHeight.w=mod(hull.lampHeight.w,256.)/255.;
      }
      vec3 well=vec3(.006,.007,.009);
      if(layer.y>=1.)return mix(base,well,strength*.7);
      float height=clamp((hit.y-hull.low.y)/max(hull.high.y-hull.low.y,.01),0.,1.);
      int row=atlasRow(index);
      vec3 finish=bodyFinish(hull,row,hit,dir,.027+nearest*(.004+cone),posts);
      finish*=.12+.88*smoothstep(.04,.21,height);
      if(dir.z<-.12)finish=tailGlow(hull,row,start,dir,nearest,finish,cone,layer.z,length(origin));
      else if(dir.z>.15)finish=headGlow(hull,row,start,dir,nearest,finish,cone,layer.z,length(origin));
      return mix(base,mix(finish,well,layer.y),strength*.7);
    }
    vec3 missingReflection(vec3 origin,vec3 ray,vec3 base,float strength,inout float limit,vec3 background,float cone){
      float cutoff=min(limit,18.),first=cutoff;
      vec4 front=vec4(0.),behind=vec4(0.);
      for(int index=0;index<VEHICLE_COUNT;index++){
        vec4 sphere=vehicleHulls[index].sphere;
        if(sphere.w<=0.)continue;
        vec3 delta=sphere.xyz-origin;
        float along=clamp(dot(delta,ray),0.,cutoff);
        vec3 miss=delta-along*ray;
        if(dot(miss,miss)>sphere.w)continue;
        VehicleHull hull=vehicleHulls[index];
        vec3 start=turnVector(hull.rotation,origin)+hull.translation.xyz;
        vec3 dir=turnVector(hull.rotation,ray);
        #ifdef tracePressure
        float farLimit=${hullReach}.-${hullReduction}.*tracePressure;
        #else
        float farLimit=${hullReach}.;
        #endif
        float visibility=1.-smoothstep(farLimit-8.,farLimit,length(sphere.xyz));
        for(int wheel=0;wheel<4;wheel++){
          vec4 hub=hull.hubs[wheel];
          if(hub.w<=0.)continue;
          vec3 offset=start-hub.xyz;
          vec3 lateral=offset+dir*clamp(-dot(offset,dir),0.,cutoff);
          // The bounding sphere needs only the tread width. Decode the packed
          // orientation and normalise it after ruling out missed wheels.
          float nominal=axleWidth(hull.treads[wheel]);
          bool loaded=hub.w>1.;
          float deflation=floor(hub.w/4096.);
          float halfWidth=nominal+floor(deflation/64.)*.0005;
          if(loaded)hub.w=mod(hub.w,4096.)/4096.;
          if(dot(lateral,lateral)>hub.w*hub.w+halfWidth*halfWidth)continue;
          vec4 axis=wheelAxis(hull,wheel);
          axis.w=halfWidth;
          if(axis.x>1.)axis.x=sqrt(max(0.,1.-dot(axis.yz,axis.yz)));
          vec2 tread=vec2(0.,18.);
          if(!clipTire(offset,dir,axis,hub.w,tread))continue;
          if(tread.x>=cutoff)continue;
          float shoulderLight=0.;
          if(loaded){
            float rimProfile=hub.z<0.?hull.low.w:hull.high.w;
            float rimRadius=rimProfile<0.?mod(-rimProfile,64.)*.00635:rimProfile;
            vec3 up=carrierUp(hull.translation.w);
            vec4 contactSpan=contactPatch(offset,dir,up,hub.w,rimRadius,deflation,nominal,axis,tread);
            if(contactSpan.x>=contactSpan.y||contactSpan.x>=cutoff)continue;
            tread=contactSpan.xy;
            axis.w=contactSpan.z;
            shoulderLight=contactSpan.w;
          }
          float nearest=tread.x;
          float weight=visibility*(1.-smoothstep(11.,18.,nearest))*smoothstep(.0,.035,tread.y-tread.x);
          vec3 wheelLayer=vec3(-float(1+4*index+wheel),axis.w,shoulderLight);
          vehicleLayer(nearest,wheelLayer,weight,front,behind,first,cutoff);
        }
        if(hull.hubs[3].w!=0.&&cutoff>.0){
          vec2 underside=vec2(0.,18.);
          if(clipFloor(start,dir,hull.floorBox,underside)&&underside.x<cutoff){
            float nearest=underside.x;
            float shade=visibility*(1.-smoothstep(5.,11.,nearest))*smoothstep(0.,.045,underside.y-nearest);
            float occlusion=1.-smoothstep(0.,.48,nearest);
            vehicleLayer(nearest,mix(base,min(base,vec3(.007,.008,.01)),max(.72*strength,.48*occlusion)),shade,front,behind,first,cutoff);
          }
        }
        if(hull.wing.w>0.){
          float edge;
          vec2 plate=vec2(0.,18.);
          if(clipWing(start,dir,hull.wing,plate,edge)&&plate.x<cutoff){
            float nearest=plate.x;
            vec3 finish=mix(vec3(.014,.017,.021),vec3(.06,.07,.082),smoothstep(.8,1.,edge));
            float weight=visibility*(1.-smoothstep(11.,18.,nearest))*smoothstep(0.,.013,plate.y-plate.x);
            vehicleLayer(nearest,mix(base,finish,strength*.84),weight,front,behind,first,cutoff);
          }
        }
        vec2 interval=vec2(0.,18.);
        bool bodyHit=clipBody(start,dir,hull.low,hull.high,hull.sumLow,hull.sumHigh,hull.diffLow,hull.diffHigh,interval);
        if(hull.lampHeight.y>=1.&&hull.lamps[1].w>0.&&dir.z<-.35){
          if(hull.color.w>=256.){
            hull.color.w=mod(hull.color.w,256.)/255.;
            hull.lampHeight.w=mod(hull.lampHeight.w,256.)/255.;
          }
          float lampTravel=(hull.lamps[1].z-start.z)/dir.z;
          if(lampTravel<cutoff&&(hull.lamps[1].x>1.||max(hull.color.w,hull.lampHeight.w)>0.)){
            int row=atlasRow(index);
            vec2 strip=roofGlow(hull,row,start,dir,cone,length(origin));
            if(strip.y>0.&&strip.x<cutoff){
              vec2 sides=vec2(hull.color.w,hull.lampHeight.w);
              if((int(hull.materials.w)&2097152)!=0)sides=mix(sides,vec2(materialRGB(hull.materials.x).r),lampProtection(row,1));
              else if(hull.lamps[1].x>1.)sides=floor(hull.lamps[1].xy/4096.)/4095.;
              float power=mix(sides.x,sides.y,smoothstep(-.12,.12,start.x+strip.x*dir.x));
              float weight=strip.y*visibility*(1.-smoothstep(11.,18.,strip.x))*lensVisibility(strip.x,cutoff,strip.x*cone);
              float depth=bodyHit?min(strip.x,interval.x-.0001):strip.x;
              vehicleLayer(depth,mix(base,tailSpectrum(hull.materials.x)*power,strength*.7),weight,front,behind,first,cutoff);
            }
          }
        }
        if(!bodyHit)continue;
        if(interval.x<.025||!openDeck(start,dir,hull.wing,hull.high,interval)||interval.x>=cutoff)continue;
        float wheelWell=0.;
        for(int wheel=0;wheel<4;wheel++){
          // Both arch routines can only advance the entry point.
          if(interval.x>=cutoff||interval.x>=interval.y)break;
          vec4 hub=hull.hubs[wheel];
          if(hub.w==0.)continue;
          hub.w=abs(hub.w);
          if(hub.w>1.)hub.w=mod(hub.w,4096.)/4096.;
          float opening=hull.axleX[wheel];
          if(opening>1.)wheelWell=max(wheelWell,fixedArch(start,dir,hub,opening,interval));
          else wheelWell=max(wheelWell,openArch(start-hub.xyz,dir,axleSize(wheelAxis(hull,wheel)),hub.w,interval));
        }
        if(interval.x>=cutoff||interval.x>=interval.y)continue;
        float nearest=interval.x;
        float weight=(1.-smoothstep(11.,18.,nearest))*visibility;
        float chord=interval.y-interval.x;
        vec3 middle=start+dir*(nearest+.5*chord);
        float lateral=min(middle.x-hull.low.x,hull.high.x-middle.x);
        float depth=min(middle.z-hull.low.z,hull.high.z-middle.z);
        float softness=.045+min(.095,nearest*(.012+cone));
        float coverage=smoothstep(0.,softness,min(min(lateral,depth),chord*.5));
        weight*=smoothstep(.025,.115,nearest)*coverage;
        vec3 bodyLayer=vec3(-float(bodyLayerStart+index),wheelWell,cutoff);
        vehicleLayer(nearest,bodyLayer,weight,front,behind,first,cutoff);
      }
      if(front.x<0.||behind.x<0.){
        for(int layer=0;layer<2;layer++){
          vec3 sampleColor=layer==0?front.rgb:behind.rgb;
          if(sampleColor.x>=0.||(layer==1&&front.a>=1.))continue;
          float travel=layer==0?first:cutoff;
          vec3 color;
          if(-sampleColor.x>=float(bodyLayerStart))color=resolveBody(sampleColor,travel,origin,ray,base,strength,cone);
          else color=resolveWheel(sampleColor,travel,origin,ray,base,strength);
          if(layer==0)front.rgb=color;
          else behind.rgb=color;
        }
      }
      if(front.a>0.)limit=first;
      return vehicleComposite(background,front,behind);
    }
  #else
    vec3 missingReflection(vec3 origin,vec3 ray,vec3 base,float strength,inout float limit,vec3 background,float cone){return background;}
  #endif
`
