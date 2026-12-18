import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { mainScope,emptyRound,today,type Place,type Round } from './model'

async function download(url:string){
 const result=await fetch(url,{signal:AbortSignal.timeout(12000)})
 if(!result.ok)throw Error('unavailable')
 return result
}
async function air(place:Place){
 const result=await download(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.lat}&longitude=${place.lon}&current=pm2_5`)
 const payload=await result.json()
 const value=payload?.current?.pm2_5
 if(typeof value!=='number'||!Number.isFinite(value)||value<0||!payload.current.time)throw Error('missing')
 return {...mainScope,code:'N3',stream:0,value,estimate:true,source:`Open-Meteo / CAMS · ${payload.current.time} UTC · PM2.5 مدل منطقه‌ای، نه ایستگاه محلی`}
}
type XY={x:number,y:number}
function inside(point:XY,ring:XY[]){
 let contained=false
 for(let index=0,last=ring.length-1;index<ring.length;last=index++){
  const start=ring[index],end=ring[last]
  if((start.y>point.y)!==(end.y>point.y)&&point.x<(end.x-start.x)*(point.y-start.y)/(end.y-start.y)+start.x)contained=!contained
 }
 return contained
}
async function geography(place:Place){
 const tileInfo=await (await download('https://tiles.openfreemap.org/planet')).json()
 const template:string=tileInfo.tiles[0]
 if(!template.startsWith('https://tiles.openfreemap.org/planet/'))throw Error('tiles')
 const size=2**14
 const radians=place.lat*Math.PI/180
 const centerX=(place.lon+180)*size/360,centerY=(1-Math.asinh(Math.tan(radians))/Math.PI)*size/2
 const meters=40075016.69*Math.cos(radians)/size
 const radius=place.radius/meters
 const tiles:{col:number,row:number}[]=[]
 for(let col=Math.floor(centerX-radius);col<=centerX+radius;col++)for(let row=Math.floor(centerY-radius);row<=centerY+radius;row++)tiles.push({col,row})
 if(tiles.length>16)throw Error('extent')
 const points:Round['points']=[]
 const parents=new Map<string,string>(),edges=new Map<string,{node:string,length:number}>()
 const green=new Set<number>()
 const side=80
 const samples:XY[]=[]
 for(let col=0;col<side;col++)for(let row=0;row<side;row++){
  const offsetX=(2*col+1)/side-1,offsetY=(2*row+1)/side-1
  if(Math.hypot(offsetX,offsetY)<1)samples.push({x:centerX+offsetX*radius,y:centerY+offsetY*radius})
 }
 function root(node:string){
  if(!parents.has(node))parents.set(node,node)
  while(parents.get(node)!==node){parents.set(node,parents.get(parents.get(node)!)!);node=parents.get(node)!}
  return node
 }
 await Promise.all(tiles.map(async({col,row})=>{
  const url=template.replace('{z}','14').replace('{x}',String(col)).replace('{y}',String(row))
  const tile=new VectorTile(new PbfReader(new Uint8Array(await (await download(url)).arrayBuffer())))
  for(const layerName of ['transportation','landcover','poi']){
   const layer=tile.layers[layerName]
   if(!layer)continue
   for(let index=0;index<layer.length;index++){
    const feature=layer.feature(index),kind=String(feature.properties.class)
    const [left,top,right,bottom]=feature.bbox().map(value=>value/layer.extent)
    if(col+left>centerX+radius||col+right<centerX-radius||row+top>centerY+radius||row+bottom<centerY-radius)continue
    const lines=feature.loadGeometry().map(line=>line.map(point=>({x:col+point.x/layer.extent,y:row+point.y/layer.extent})))
    if(layerName==='landcover'&&['wood','grass','forest'].includes(kind)){
     samples.forEach((point,sample)=>{
      if(point.x>=col+left&&point.x<=col+right&&point.y>=row+top&&point.y<=row+bottom&&lines.filter(line=>inside(point,line)).length%2)green.add(sample)
     })
    }else if(layerName==='poi'&&['hospital','school','college','library','park','bus','railway','pharmacy','university','museum','theatre','clinic','kindergarten','station','place_of_worship'].includes(kind)){
     const point=lines[0]?.[0]
     if(!point||Math.floor(point.x)!==col||Math.floor(point.y)!==row||Math.hypot(point.x-centerX,point.y-centerY)>radius)continue
     points.push({name:String(feature.properties.name??kind).slice(0,200),kind,lon:point.x/size*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*point.y/size)))*180/Math.PI})
    }else if(layerName==='transportation'&&feature.type===2&&['motorway','trunk','primary','secondary','tertiary','minor','service','path'].includes(kind)){
     const key=(point:XY)=>`${Math.round(point.x*4096)},${Math.round(point.y*4096)},${feature.properties.layer??0}`
     for(const line of lines)for(let segment=1;segment<line.length;segment++){
      const first=line[segment-1],last=line[segment]
      const midX=(first.x+last.x)/2,midY=(first.y+last.y)/2
      if(Math.floor(midX)!==col||Math.floor(midY)!==row||Math.hypot(midX-centerX,midY-centerY)>radius)continue
      const start=key(first),end=key(last)
      parents.set(root(start),root(end))
      edges.set([start,end].sort().join(':'),{node:start,length:Math.hypot(first.x-last.x,first.y-last.y)*meters})
     }
    }
   }
  }
 }))
 const lengths=new Map<string,number>()
 let total=0
 for(const edge of edges.values()){
  const group=root(edge.node)
  total+=edge.length
  lengths.set(group,(lengths.get(group)??0)+edge.length)
 }
 const rows:Round['rows']=[]
 const source=`© OpenStreetMap / OpenFreeMap · ${template.split('/')[4]}`
 if(total>0)rows.push({...mainScope,code:'P2',value:100*Math.max(...lengths.values())/total,stream:1,source:`${source} · اتصال تقریبی رأس‌های مشترک در ${Math.round(total)} متر معبر`,estimate:true})
 if(green.size)rows.push({...mainScope,code:'N2',value:100*green.size/samples.length,stream:1,source:`${source} · نمونه‌برداری شبکه‌ای از پوشش سبز ثبت‌شده، نه سنجش تاج درخت`,estimate:true})
 return {rows,points:points.slice(0,500),message:`${source} · ${points.length} نقطه خدمت ثبت‌شده؛ تعداد نقاط به معنی دسترسی جمعیت نیست.`}
}
export async function collect(place:Place){
 const result=emptyRound(today())
 const [mapData,airData]=await Promise.allSettled([geography(place),air(place)])
 if(mapData.status==='fulfilled'){
  result.rows.push(...mapData.value.rows)
  result.points=mapData.value.points
  result.sources.push(mapData.value.message)
 }else result.sources.push('دریافت داده مکانی ناموفق بود؛ دوباره تلاش کنید یا شعاع را کاهش دهید.')
 if(airData.status==='fulfilled'){
  result.rows.push(airData.value)
  result.sources.push(airData.value.source)
 }else result.sources.push('دریافت داده کیفیت هوا ناموفق بود؛ مقدار تازه‌ای ثبت نشد.')
 result.updated=new Date().toISOString()
 return result
}
