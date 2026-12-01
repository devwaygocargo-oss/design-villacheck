// Registry references may have a short legacy suffix. Publication and access are checked separately.
export function isVillaReference(value, {caseInsensitivePrefix=false}={}) {
  if(typeof value!=='string')return false;
  const prefix=value.slice(0,3);
  return (caseInsensitivePrefix ? prefix.toUpperCase() : prefix)==='VC-'&&/^[A-Za-z0-9-]{1,100}$/.test(value.slice(3));
}
