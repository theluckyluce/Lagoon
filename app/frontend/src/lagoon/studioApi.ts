import {hostFetch} from '../lib/hostAuth'
export async function api<T>(url:string,method='GET',body?:unknown,version?:string):Promise<T>{
  const form=body instanceof FormData
  const res=await hostFetch(url,{method,headers:{...(!form&&body?{'Content-Type':'application/json'}:{}),...(version?{'X-Board-Version':version}:{})},
    body:form?body:JSON.stringify(body)})
  if(!res.ok)throw Error((await res.json().catch(()=>null))?.error??'Could not complete the request.')
  return res.status===204?undefined as T:res.json()
}
