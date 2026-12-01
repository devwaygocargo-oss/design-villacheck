// The guest receipt is generated on the device from the result and the last two digits only.
export async function downloadComparisonImage(data:{description:string;numberLabel:string;ending:string;at:number;locale:"en"|"th";title:string;disclaimer:string}){
  const canvas=document.createElement("canvas"), ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Canvas unavailable");
  await document.fonts.ready;
  const family=getComputedStyle(document.body).fontFamily;
  const date=new Intl.DateTimeFormat(data.locale==="en"?"en-GB":"th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(data.at));
  const fields=[
    {text:"VillaCheck",size:30,weight:700},
    {text:data.title,size:38,weight:800},
    {text:data.description,size:24,weight:400},
    {text:`${data.numberLabel}   •••• ${data.ending.slice(-2)}`,size:24,weight:700},
    {text:(data.locale==="en"?"Checked at ":"เวลาที่เทียบ ")+date+(data.locale==="en"?" (Bangkok)":" (เวลาไทย)"),size:21,weight:400},
    {text:data.disclaimer,size:21,weight:400},
  ];
  const width=760, margin=42, lines:{text:string;font:string;y:number}[]=[];let y=margin;
  for(const field of fields){
    const font=`${field.weight} ${field.size}px ${family}`;ctx.font=font;
    let line="";
    for(const character of field.text){
      if(line&&ctx.measureText(line+character).width>width-2*margin){
        lines.push({text:line.trimEnd(),font,y});y+=Math.ceil(field.size*1.5);line="";
      }
      line+=character;
    }
    lines.push({text:line.trim(),font,y});y+=Math.ceil(field.size*1.5)+18;
  }
  canvas.width=width;canvas.height=y+margin-18;
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#0B1F3A";ctx.textBaseline="top";
  for(const row of lines){ctx.font=row.font;ctx.fillText(row.text,margin,row.y);}
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error("Image unavailable")),"image/png"));
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  try{link.href=url;link.download="villacheck-comparison.png";document.body.append(link);link.click();}
  finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),10000);}
}
