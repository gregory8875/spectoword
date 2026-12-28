const txt=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08\x0B-\x1F\uFFFE\uFFFF]/.test(v)
const req=(v,n)=>txt(v,n)&&v.trim().length>0
const validColumns=['title','project','status','attempts','duration','evidence']
export function readPack(input) {
  if (input?.format!=='spectoword/1'||!Array.isArray(input.layouts)||!input.layouts.length||input.layouts.length>10)
    throw Error('Choose a SpecToWord layout pack (.json).')
  return input.layouts.map((item,i)=>{
    const fail=()=>{throw Error('Layout '+(i+1)+' is invalid. Check the original pack.')}
    if(!item || !req(item.name,55)||!req(item.kicker,60)||!req(item.title,90)||!req(item.intro,420)||!/^[a-f0-9]{6}$/i.test(item.accent))fail()
    if(!Array.isArray(item.columns)||!validColumns.slice(0,3).every(s=>item.columns.includes(s))||item.columns.some(s=>!validColumns.includes(s))||new Set(item.columns).size!==item.columns.length)fail()
    if(!Array.isArray(item.sections)||item.sections.length>6||!item.sections.length)fail()
    const sections=item.sections.map(s=>{
      if(!s||!req(s.heading,65)||!req(s.prompt,400)||!Array.isArray(s.fields)||!s.fields.length||s.fields.length>8||!s.fields.every(x=>req(x,65)))fail()
      return {heading:s.heading,prompt:s.prompt,fields:s.fields}
    })
    const {name,title,kicker,accent,intro,columns}=item
    return {name,title,kicker,accent,intro,columns,sections}
  })
}
export function profile(input) {
  if(input?.format!=='spectoword-profile/1'||!txt(input.company,80)||!txt(input.client,80)||!txt(input.reviewer,80)||!/^#[0-9a-f]{6}$/i.test(input.color))throw Error('Choose a valid saved profile.')
  const {company,client,reviewer,color}=input
  return {format:input.format,company,client,reviewer,color}
}
