export async function sharePublicLink(url:string,title:string) {
  if(navigator.share){
    try{
      await navigator.share({url,title});
      return "shared";
    }catch(failure){
      if(failure instanceof Error&&failure.name==="AbortError")return "cancelled";
    }
  }
  try{
    await navigator.clipboard.writeText(url);
    return "copied";
  }catch{
    return "manual";
  }
}
