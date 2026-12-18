import { z } from 'zod'
import { all, area, capitals, catalog, stages } from './catalog'

const text = z.string().trim().max(500)
const required = text.min(1)
const coords = {lat:z.number().min(-80).max(80),lon:z.number().min(-180).max(180)}
export const locationSchema = z.object({...coords,name:required,city:text,radius:z.number().int().min(200).max(1500)})
export type Place = z.infer<typeof locationSchema>
const scope = {group:required,place:required,time:required}
const metric = z.object({...scope,code:required,value:z.number().nonnegative(),stream:z.number().int().min(0).max(3),source:required,estimate:z.boolean()}).refine(row=>{
 const item=catalog.find(entry=>entry.code===row.code)
 return item && (item.unit!=='لیکرت'||row.value>=1&&row.value<=5) && (!['درصد','امتیاز'].includes(item.unit)||row.value<=100)
})
export type Observation = z.infer<typeof metric>
const fields = z.record(z.string().max(60),text)
const survey = z.object({...scope,answers:z.array(z.number().int().min(1).max(5)).length(15),notes:fields})
export type Survey = z.infer<typeof survey>
export const pointSchema = z.object({...coords,name:text,kind:text})
const roundSchema = z.object({date:z.iso.date(),rows:z.array(metric).max(3000),surveys:z.array(survey).max(3000),points:z.array(pointSchema).max(500),sources:z.array(text).max(10),updated:text})
export type Round = z.infer<typeof roundSchema>
export const caseSchema = z.object({location:locationSchema,rounds:z.array(roundSchema).min(1).max(180),bounds:z.record(z.string(),z.tuple([z.number(),z.number()]).refine(([low,high])=>low<high)),plans:z.array(fields).max(200),journal:z.array(fields).max(500),learning:fields,evidence:fields})
export type Study = z.infer<typeof caseSchema>
export type Fields = Record<string,string>
export type Score = number|null
export const mainScope = {group:all,place:area,time:'کل دوره'}
export const today = ()=>new Date().toISOString().slice(0,10)
export const emptyRound = (date:string):Round=>({date,rows:[],surveys:[],points:[],sources:[],updated:''})
export const newStudy=(location:Place):Study=>({location,rounds:[emptyRound(today())],bounds:{},plans:[],journal:[],learning:{},evidence:{}})
export const fa=(value:Score,digits=0)=>value==null?'—':value.toLocaleString('fa-IR',{maximumFractionDigits:digits})
export const dateLabel=(date:string,short=false)=>new Date(`${date}T12:00Z`).toLocaleDateString('fa-IR',{timeZone:'UTC',month:'long',...short?{}:{day:'numeric',year:'numeric'}})
export const band=(score:Score)=>score===null?'داده ناکافی':score<40?'بحرانی':score<60?'ضعیف':score<75?'متوسط':score<90?'خوب':'ممتاز'
export const bandColor=(score:Score)=>score===null?'#768392':score<40?'#d54f51':score<60?'#e68427':score<75?'#ae7912':score<90?'#008877':'#1374b5'
export function mean(values:Score[]): Score {
 const present=values.filter((value):value is number=>value!==null)
 return present.length?present.reduce((sum,value)=>sum+value,0)/present.length:null
}
export function normalize(value:number,index:number,bounds:Study['bounds']){
 const item=catalog[index]
 const [low,high]=bounds[item.code]??[item.min,item.max]
 const fraction=Math.max(0,Math.min(1,(value-low)/(high-low)))
 return Math.round((item.reverse?1-fraction:fraction)*10000)/100
}
export function profile(rows:Observation[],bounds:Study['bounds']){
 const scores=catalog.map((item,index)=>mean(rows.filter(row=>row.code===item.code).map(row=>normalize(row.value,index,bounds))))
 const select=(test:(item:typeof catalog[number])=>boolean)=>scores.filter((_,index)=>test(catalog[index]))
 const byTag=(tags:string)=>select(item=>[...tags].some(tag=>item.tags.includes(tag)))
 const layers=[...'KAUEO'].map(tag=>mean(byTag(tag)))
 const gaps=layers.slice(1).map((value,index)=>value==null||layers[index]==null?null:Math.max(0,layers[index]!-value))
 const capital=capitals.map((_,index)=>mean(select(item=>item.capital===index)))
 const axisSets=['AUEO','T','R'].map(byTag)
 const axis=axisSets.map(values=>values.includes(null)?null:mean(values))
 const count=scores.filter(value=>value!==null).length
 const stock=count===40?mean(capital):null
 const [,transform,renew]=axis
 let type='خارج از تیپ‌های تعریف‌شده'
 if(stock===null||transform===null||renew===null) type='شواهد ناکافی'
 else if(stock<60&&transform<60&&renew<60)type='A · کمبود پایه'
 else if(stock>=75&&transform<60&&renew<60)type='B · سرمایه محبوس'
 else if(stock>=75&&transform>=75&&renew<60)type='C · موفقیت شکننده'
 else if(stock>=75&&transform>=75&&renew>=75)type='D · محله مولد'
 else if(stock>=75&&transform>=60&&transform<75&&renew>=75)type='E · مشکل محدود در یک حلقه'
 const maxGap=Math.max(0,...gaps.map(value=>value??0))
 const bottleneck=layers[0]!=null&&layers[0]<60?0:maxGap>0?gaps.indexOf(maxGap)+1:-1
 return {axis,axisSets,capital,scores,layers,gaps,count,stock,type,bottleneck}
}
export const overall=(row:Observation)=>row.group===all&&row.place===area&&row.time===mainScope.time
export const sameRow=(first:Observation,other:Observation)=>first.code===other.code&&first.group===other.group&&first.place===other.place&&first.time===other.time
export function analyze(round:Round,bounds:Study['bounds']){
 const result=profile(round.rows.filter(overall),bounds)
 const cells=round.rows.filter(row=>!overall(row)).map(row=>{
  const index=catalog.findIndex(item=>item.code===row.code)
  return {...row,index,score:normalize(row.value,index,bounds)}
 })
 const equity=cells.flatMap(cell=>['group','place'].flatMap(key=>{
   const dimension=key as 'group'|'place'
   const other=dimension==='group'?'place':'group'
   if(cell[dimension]===mainScope[dimension])return []
   const peers=cells.filter(peer=>peer.code===cell.code&&peer.time===cell.time&&peer[other]===cell[other]&&peer[dimension]!==mainScope[dimension])
   if(peers.length<2||peers[0]!==cell)return []
   peers.sort((first,second)=>first.score-second.score)
   return [{low:peers[0],high:peers.at(-1)!,dimension,gap:peers.at(-1)!.score-peers[0].score}]
 })).sort((first,second)=>second.gap-first.gap)
 const step=result.bottleneck
 const relevant=step<0?[]:round.rows.flatMap(row=>{
   const index=catalog.findIndex(item=>item.code===row.code)
   if(!catalog[index].tags.includes('KAUEO'[step]))return []
   const score=normalize(row.value,index,bounds)
   const upstream=round.rows.filter(peer=>peer.group===row.group&&peer.place===row.place&&peer.time===row.time&&peer.code[0]===row.code[0])
   const previous=step>0?profile(upstream,bounds).layers[step-1]:null
   return [{...row,index,score,drop:previous==null?null:previous-score}]
 }).sort((first,second)=>(second.drop??0)-(first.drop??0)||first.score-second.score)
 return {...result,equity,weak:relevant[0],transition:step<0?'شکاف مثبت مشخص نیست':step===0?'کمبود ظرفیت پایه':`${stages[step-1]} به ${stages[step]}`}
}
export function surveyScores(surveys:Survey[]){
 const answers=Array.from({length:15},(_,index)=>mean(surveys.map(row=>[2,13].includes(index)?(5-row.answers[index])*25:(row.answers[index]-1)*25)))
 return {layers:stages.map((_,step)=>mean(answers.slice(step*3,step*3+3).filter((_,number)=>step!==4||number!==1))),supplement:answers[13]}
}
export const priorityFields=['شدت','جمعیت متأثر','قدرت اهرمی','امکان اجرا','عدالت']
export function priority(plan:Fields){
 const parts=priorityFields.map(key=>plan[key])
 return parts.every(part=>part?.trim()&&Number(part)>=0&&Number(part)<=100)?mean(parts.map(Number)):null
}
export function decision(plan:Fields){
 if(plan.damage==='yes'||plan.displacement==='yes'||plan.transfer==='yes'||plan.harm==='yes')return 'توقف و بازبینی'
 if(['damage','displacement','transfer','harm'].some(key=>plan[key]!=='no')||!plan.review||!plan.owner||!plan.output||!plan.effect||!plan.result||!plan.baseline||!plan.target||!plan.deadline||!plan.risk||!plan.resources||!plan.rule||!plan.mechanism||!plan.scope||!plan.problem||priority(plan)===null)return 'تکمیل شناسنامه و فیلترهای حفاظتی'
 if(!plan.after||!plan.observed)return 'نیازمند ارزیابی آزمایشی'
 const change=(+plan.after-+plan.baseline)*Math.sign(+plan.target-+plan.baseline)
 return change<=0?'توقف و بازبینی':change>=Math.abs(+plan.target- +plan.baseline)?'بررسی برای توسعه':'اصلاح سبد'
}
