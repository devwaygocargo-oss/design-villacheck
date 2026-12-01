import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {ImageResponse} from "next/og";

export const runtime="nodejs";
export const dynamic="force-static";
export const alt="VillaCheck — check property information before paying";
export const size={width:1200,height:630};
export const contentType="image/png";

export default async function Image() {
  const [logo,font]=await Promise.all([
    readFile(join(process.cwd(),"public/brand/villacheck-horizontal-white.png")),
    readFile(join(process.cwd(),"src/assets/fonts/montserrat/Montserrat-Regular-share.woff")),
  ]);
  return new ImageResponse(
    <div style={{width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"center",padding:"90px",background:"#0B1F3A",color:"#FFFFFF",fontFamily:"Montserrat"}}>
      <img src={`data:image/png;base64,${logo.toString("base64")}`} width={560} height={112} alt="VillaCheck"/>
      <div style={{display:"flex",fontSize:39,marginTop:45}}>Check property information before paying.</div>
      <div style={{display:"flex",fontSize:25,marginTop:28,color:"#EAF6FF"}}>Property registration · Verification status · QR reference</div>
    </div>,
    {...size,fonts:[{name:"Montserrat",data:new Uint8Array(font).buffer,weight:400,style:"normal"}]},
  );
}
