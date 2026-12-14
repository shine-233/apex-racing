import {wrap} from './catalog.js'

const layouts=new WeakMap()
function layout(canvas,track,path,inset){
  const {width,height}=canvas
  const cached=layouts.get(canvas)
  if(cached?.track===track&&cached.path===path&&cached.width===width&&cached.height===height&&cached.inset===inset)return cached
  const points=path?.points??track.points
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const point of points){
    left=Math.min(left,point.x);right=Math.max(right,point.x)
    top=Math.min(top,point.z);bottom=Math.max(bottom,point.z)
  }
  const scale=Math.min(width/(right-left||1),(height-inset)/(bottom-top||1))*0.84
  const coords=points.map(point=>[(point.x-(left+right)/2)*scale+width/2,(point.z-(top+bottom)/2)*scale+(height+inset)/2])
  const course=new Path2D()
  for(const pair of coords)course.lineTo(...pair)
  course.closePath()
  const entry={track,path,width,height,inset,coords,course}
  layouts.set(canvas,entry)
  return entry
}

export function drawMap(canvas,track,light=false,game=null){
  const ctx=canvas.getContext('2d')
  const {width,height,coords,course}=layout(canvas,track,game?.path,game?.drsZones?.length?38:0)
  ctx.clearRect(0,0,width,height);ctx.lineCap=ctx.lineJoin='round'
  if(game){ctx.lineWidth=17;ctx.strokeStyle='#101b2acf';ctx.stroke(course)}
  ctx.strokeStyle=light?'#f5f9ff':'#244de0';ctx.lineWidth=game?8:6;ctx.stroke(course)
  const mark=(index,color,radius)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(...coords[wrap(index,coords.length)],radius,0,Math.PI*2);ctx.fill()
  }
  if(game?.drsZones?.length){
    const {step}=game.path
    const station=wrap(game.progress,track.length)
    let nearest=Infinity,active=false
    for(const {start,end} of game.drsZones){
      const span=wrap(end-start,track.length)
      const inside=wrap(station-start,track.length)<span
      active||=inside
      nearest=Math.min(nearest,wrap(start-station,track.length))
      ctx.strokeStyle=game.settings.wet?'#98a9bf':inside&&game.drsReady?'#80ff50':'#00dcb5'
      ctx.lineWidth=10;ctx.beginPath()
      for(let index=Math.round(start/step);index<=Math.round((start+span)/step);index+=2)ctx.lineTo(...coords[index%coords.length])
      ctx.stroke()
    }
    const status=game.settings.wet?'雨天禁用':game.trim>0.05?Math.round(game.trim*100)+'%':game.drsReady?'就绪':game.settings.race&&game.lap===1?'首圈禁用':active?'区内待命':Math.ceil(nearest)+' m'
    ctx.font='bold 24px Arial, sans-serif';ctx.textBaseline='top'
    ctx.fillStyle='#101b2ae6';ctx.fillRect(0,0,186,38)
    ctx.fillStyle=game.settings.wet?'#98a9bf':game.drsReady?'#80ff50':'#54f5d7'
    ctx.fillText('DRS  '+status,9,7,168)
  }
  mark(0,'#ff6033',game?9:10)
  if(game){
    for(const rival of game.rivals)mark(Math.floor(rival.distance/game.path.step),'#ff9a44',9)
    mark(game.index,'white',15);mark(game.index,'#1d53ed',11)
  }
}
