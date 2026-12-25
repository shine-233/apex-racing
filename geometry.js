import {Vector3,CatmullRomCurve3} from 'three'
import {profile} from './monza.js'

const eifel=[
  [0,0],[0,-95],[0,-156],[-24,-206,'Nordkehre'],[-68,-210],[-121,-174],[-167,-172],[-216,-194],[-258,-256],
  [-330,-371],[-409,-414],[-501,-442,'Hatzenbach'],[-557,-507],[-580,-614],[-618,-699],[-687,-738],[-733,-792],
  [-744,-851],[-723,-907],[-682,-944],[-668,-1000],[-680,-1057],[-653,-1108],[-582,-1148,'Hocheichen'],[-540,-1202],
  [-515,-1298],[-490,-1486],[-493,-1674],[-517,-1838],[-529,-1955,'Quiddelbacher Höhe'],[-506,-2070],[-463,-2148],
  [-391,-2205,'Flugplatz'],[-294,-2246],[-162,-2270],[-20,-2284],[141,-2328],[297,-2398],[495,-2502],[707,-2596],
  [820,-2684,'Schwedenkreuz'],[871,-2802],[893,-2970],[897,-3050],[918,-3096],[960,-3118,'Aremberg'],[1008,-3100],
  [1044,-3028],[1091,-2892],[1156,-2740],[1212,-2673],[1278,-2570],[1308,-2442],[1362,-2310],[1451,-2185,'Fuchsröhre'],
  [1478,-2100],[1482,-1985],[1525,-1892],[1618,-1828],[1662,-1766],[1691,-1734,'Adenauer Forst'],[1736,-1735],
  [1768,-1769],[1811,-1783],[1851,-1759],[1935,-1675],[2017,-1619],[2110,-1602],[2221,-1633],[2311,-1716,'Metzgesfeld'],
  [2331,-1800],[2309,-1888],[2229,-1950],[2178,-2020],[2195,-2101],[2286,-2190],[2380,-2290],[2399,-2370],
  [2362,-2410],[2308,-2420],[2228,-2399],[2146,-2409,'Kallenhard'],[2065,-2492],[2046,-2591],[1989,-2676],
  [1885,-2721],[1803,-2795],[1780,-2890],[1801,-2960],[1838,-3032],[1843,-3080],[1812,-3119,'Wehrseifen'],[1756,-3130],
  [1701,-3149],[1689,-3193],[1715,-3244],[1800,-3402],[1818,-3521],[1800,-3616,'Breidscheid'],[1788,-3677],[1837,-3720],
  [1989,-3763],[2052,-3828],[2046,-3907],[2006,-4006,'Ex-Mühle'],[2005,-4141],[2055,-4281],[2191,-4461,'Lauda-Links'],
  [2232,-4589],[2239,-4706],[2266,-4784],[2333,-4802,'Bergwerk'],[2405,-4771],[2549,-4682],[2706,-4628],[2894,-4601],
  [3034,-4544],[3142,-4454],[3236,-4322],[3353,-4235],[3505,-4186,'Kesselchen'],[3657,-4178],[3843,-4225],[3992,-4298,'Mutkurve'],
  [4107,-4409],[4184,-4519],[4274,-4618],[4396,-4663],[4588,-4670],[4749,-4648],[4882,-4567],[4959,-4454],
  [4978,-4379,'Klostertal'],[4953,-4315],[4858,-4243],[4806,-4164],[4790,-4052],[4807,-3896],[4836,-3837],
  [4875,-3802],[4923,-3794,'Karussell'],[4968,-3816],[4997,-3861],[4996,-3944],[4989,-4037],[5018,-4114],
  [5103,-4178],[5249,-4216],[5317,-4287],[5340,-4362],[5408,-4435],[5488,-4455,'Hohe Acht'],[5598,-4424],
  [5655,-4348],[5660,-4279],[5629,-4191],[5651,-4118],[5724,-4046,'Hedwigshöhe'],[5731,-3982],[5704,-3928],
  [5618,-3878],[5574,-3827],[5576,-3765,'Wippermann'],[5620,-3716],[5717,-3680],[5760,-3628],[5753,-3569],
  [5661,-3462],[5635,-3391],[5652,-3327,'Eschbach'],[5727,-3266],[5758,-3204],[5743,-3130],[5649,-3044],
  [5581,-3010],[5551,-2942],[5553,-2878],[5607,-2794],[5602,-2719,'Brünnchen'],[5531,-2661],[5415,-2614],
  [5325,-2548],[5279,-2453,'Eiskurve'],[5273,-2312],[5295,-2135],[5276,-1961],[5208,-1827,'Pflanzgarten I'],[5068,-1722],
  [5017,-1627],[5030,-1522],[5082,-1426],[5069,-1328],[4977,-1243,'Pflanzgarten II'],[4865,-1195],[4753,-1120],
  [4673,-1016],[4602,-948],[4494,-887],[4396,-815],[4340,-733],[4310,-603],[4303,-456],[4342,-309,'Schwalbenschwanz'],
  [4345,-239],[4307,-183],[4220,-152],[4176,-117],[4164,-56,'Kleines Karussell'],[4183,0],[4251,56],
  [4298,126],[4292,218],[4219,297,'Galgenkopf'],[4118,343],[3988,367],[3870,372],[3570,382],[1800,441],[1440,453],
  [1236,460],[1070,466],[834,534,'Antoniusbuche'],[679,612],[556,704],[440,762],[341,765,'Tiergarten'],[240,732],
  [173,668],[147,596],[150,503],[117,436],[42,403,'Hohenrain'],[9,355],[22,299],[62,262],[67,224],[45,193],
  [13,166],[0,122],[0,65]
]

let eifelSamples

function sampleEifel(){
  const knots=eifel.map(([east,south])=>new Vector3(east,0,south))
  const curve=new CatmullRomCurve3(knots,true)
  const divisions=knots.length*8,coordinates=new Float64Array((divisions+1)*2)
  const current=new Vector3(),previous=new Vector3(),corners=[]
  let distance=0
  for(let sample=0;sample<=divisions;sample++){
    curve.getPoint(sample/divisions,current)
    if(sample)distance+=current.distanceTo(previous)
    coordinates[sample*2]=current.x
    coordinates[sample*2+1]=current.z
    previous.copy(current)
    if(sample%8===0&&sample<divisions){
      const [east,south,name]=eifel[sample/8]
      if(name)corners.push({name,east,south,distance,offset:sample*2})
    }
  }
  for(const corner of corners){
    const {east,south,offset}=corner
    const cross=(east-coordinates[offset-4])*(coordinates[offset+5]-south)-(south-coordinates[offset-3])*(coordinates[offset+4]-east)
    corner.direction=cross>0?'R':'L'
  }
  return {coordinates,corners,distance}
}

export function nordschleife(length){
  const {coordinates,corners,distance}=eifelSamples??=sampleEifel()
  const points=new Array(coordinates.length/2)
  for(let index=0;index<points.length;index++)points[index]=new Vector3(coordinates[index*2],0,coordinates[index*2+1])
  const landmarks=corners.map(corner=>({name:corner.name,turn:0,distance:corner.distance*length/distance,direction:corner.direction}))
  const station=name=>landmarks.find(mark=>mark.name===name).distance/length
  const heightAt=profile([[0,0],[0.048,-56],[0.087,-82],[0.12,-47],[0.16,-37],[station('Fuchsröhre'),-132],[0.242,-97],[0.276,-121],[station('Breidscheid'),-259],[station('Bergwerk'),-211],[0.48,-134],[0.54,-33],[station('Hohe Acht'),44],[0.636,9],[0.676,-34],[0.70,-23],[0.744,-67],[0.81,-36],[0.915,15],[0.964,-21],[1,0]])
  const widthAt=profile([[0,6.1],[0.02,5],[0.053,4.45],[0.127,5.2],[0.2,4.89],[0.244,4.6],[0.31,4.85],[0.391,4.36],[0.432,5.13],[0.5,4.65],[0.605,4.48],[0.646,5],[0.71,4.45],[0.769,4.58],[0.843,5.18],[0.918,5.5],[0.97,4.46],[1,6.1]])
  return {points,landmarks,width:5,widthAt,heightAt}
}
