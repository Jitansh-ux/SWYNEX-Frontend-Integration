export class ApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export async function api(path,{method='GET',body,signal}={}){
  let response;
  try {
    response=await fetch('/api'+path,{method,credentials:'same-origin',signal,headers:{
      'X-TaskFlow-Request':'1',...(body===undefined?{}:{'Content-Type':'application/json'})
    },body:body===undefined?undefined:JSON.stringify(body)});
  } catch(e) {if(e.name==='AbortError')throw e;throw new ApiError(0,'Could not connect to TaskFlow. Check the server and try again.');}
  if(response.status===204)return null;
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new ApiError(response.status,data?.error||'Request failed. Please try again.');
  if(data===null)throw new ApiError(response.status,'Unexpected server response.');
  return data;
}
